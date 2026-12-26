import { shortName } from '../events/nations';
import { said } from '../modern/words';
import { rungOf } from '../society/stature';
import type { ChronicleEvent } from '../events/chronicle';
import { ACTION_LABELS, Action, type PeopleView } from '../agents/people';
import { localHour } from '../climate/sun';
import { momentKind } from './moments';

/** Un plan : où regarder, qui suivre, quoi écrire, et si le temps ralentit. */
export interface Shot {
  kind: 'ensemble' | 'événement' | 'lieu' | 'personne';
  cx: number;
  cy: number;
  /** Largeur du plan : 1 = le camp ou le village entier, plus petit = plus près, 0 = toute la région. */
  scale: number;
  tribe: number;
  follow: number;
  title: string;
  line: string;
  slow: boolean;
  ms: number;
}

/** Des gestes que l'on voit bien de près. */
const DULL = new Set<Action>([Action.Idle, Action.Sleep, Action.Shelter, Action.Fallen]);

/**
 * Le mode cinéma : le temps file, vu de haut, jusqu'à ce qu'il se passe quelque chose ; alors il ralentit,
 * la caméra descend voir, s'attarde sur les gens, puis repart. Il ne change rien à l'histoire.
 */
export class Director {
  on = false;
  private shot: Shot | null = null;
  private until = 0;
  /** Plans qu'il reste à tourner sur place avant de reprendre de la hauteur. */
  private scenes: ('lieu' | 'personne')[] = [];
  private at = -1;
  private news: ChronicleEvent | null = null;
  private last = '';

  constructor(private readonly play: (s: Shot) => void) {}

  start(): void {
    this.on = true;
    this.shot = null;
    this.until = 0;
    this.news = null;
    this.scenes = ['lieu', 'personne'];
    this.at = -1;
  }

  stop(): void {
    this.on = false;
  }

  hear(events: ChronicleEvent[], v: PeopleView): void {
    if (!this.on) return;
    for (const e of events) {
      const w = momentKind(e.text).weight;
      if (e.tribe < 0 || !v.tribes[e.tribe]?.population || w < 4 || e.text === this.last) continue;
      if (!this.news || w >= momentKind(this.news.text).weight) this.news = e;
    }
  }

  /** Coupe tout de suite vers ce plan. */
  cut(s: Shot, now: number): void {
    this.shot = s;
    this.until = now + s.ms;
    this.news = null;
    this.play(s);
  }

  update(now: number, v: PeopleView, tick: number, date: string, worldW: number, random: () => number = Math.random): void {
    if (!this.on) return;
    const wide = this.shot?.kind === 'ensemble';
    // En plan large, une nouvelle coupe tout de suite ; en plan serré, on finit d'abord ce qu'on regarde.
    if (now < this.until && !(wide && this.news && now > this.until - (this.shot!.ms - 2500))) return;
    const s = this.next(v, tick, date, worldW, random);
    this.shot = s;
    this.until = now + s.ms;
    this.play(s);
  }

  private next(v: PeopleView, tick: number, date: string, worldW: number, random: () => number): Shot {
    const alive = v.tribes.filter((t) => t.population > 0);
    if (this.news && v.tribes[this.news.tribe]?.population) {
      const e = this.news, t = v.tribes[e.tribe];
      this.news = null;
      this.last = e.text;
      this.at = t.id;
      this.scenes = random() < 0.5 ? ['personne', 'personne'] : ['personne', 'lieu'];
      return { kind: 'événement', cx: t.campX, cy: t.campY, scale: 1.1, tribe: t.id, follow: -1, title: t.city || `Tribu ${t.name}`, line: e.text, slow: true, ms: 9500 };
    }
    const kind = this.scenes.shift();
    if (kind && alive.length) {
      // De jour si possible : la nuit, on ne verrait que des dormeurs.
      const day = alive.filter((t) => Math.abs(localHour(tick, t.campX, worldW) - 11) < 5);
      const pool = day.length ? day : alive;
      const t = this.at >= 0 && v.tribes[this.at]?.population ? v.tribes[this.at] : pool[Math.floor(random() * pool.length)];
      this.at = t.id;
      if (kind === 'personne') {
        const folk: number[] = [];
        for (let k = 0; k < v.id.length; k++) if (v.tribe[k] === t.id) folk.push(k);
        const busy = folk.filter((k) => !DULL.has(v.action[k]) && Math.hypot(v.x[k] - t.campX, v.y[k] - t.campY) < 3), from = busy.length ? busy : folk;
        if (from.length) {
          const k = from[Math.floor(random() * from.length)], age = Math.floor(v.age[k]);
          const lead = v.leaders[t.id] === v.id[k];
          return { kind, cx: v.x[k], cy: v.y[k], scale: 0.42, tribe: t.id, follow: v.id[k], title: `${v.names[k]}, ${age < 1 ? 'quelques mois' : `${age} an${age > 1 ? 's' : ''}`}`, line: `${said(ACTION_LABELS[v.action[k] as Action], t.modern.open && t.ageRank >= 11).replace(/^./, (c) => c.toUpperCase())}. ${shortName(t) === t.city ? `${lead ? 'Gouverne' : 'Vit à'} ${t.city}` : `${lead ? 'Mène la' : 'De la'} tribu ${t.name}`}.`, slow: true, ms: 8000 };
        }
      }
      return { kind: 'lieu', cx: t.campX, cy: t.campY, scale: 0.8, tribe: t.id, follow: -1, title: t.city || `Tribu ${t.name}`, line: `${t.population} personnes, ${t.village || t.city ? rungOf(Math.max(1, t.stature)).name : 'un camp'}. ${t.age}.`, slow: true, ms: 8000 };
    }
    // On reprend de la hauteur, et le temps file.
    const t = alive.length ? alive[Math.floor(random() * alive.length)] : null;
    this.at = -1;
    this.scenes = ['lieu', 'personne'];
    const all = alive.reduce((n, o) => n + o.population, 0);
    return { kind: 'ensemble', cx: t?.campX ?? worldW / 2, cy: t?.campY ?? 0, scale: 0, tribe: -1, follow: -1, title: date, line: `${all.toLocaleString('fr-FR')} habitants, ${alive.length} tribu${alive.length > 1 ? 's' : ''}.`, slow: false, ms: 9000 };
  }
}
