import type { PeopleView, TribeView } from '../agents/people';
import { shortName } from '../events/nations';
import { icon } from './icons';

/** Quelque chose à voir ailleurs, et ce que l'on en dit. */
export interface Sight {
  /** Toujours la même tant que c'est la même chose. */
  key: string;
  x: number;
  y: number;
  /** Largeur à montrer, en cases. */
  span: number;
  title: string;
  line: string;
  weight: number;
  /** Combien de temps on la montre au plus, en millisecondes. */
  most: number;
}

const NEWS_MS = 13000;
/** Un village entier, ou le cœur d'une ville : assez près pour voir les gens. */
const townSpan = (t: TribeView) => Math.max(1.3, Math.min(2.4, 1.4 * t.reach + 0.5));
const at = (t: TribeView) => ({ x: t.campX, y: t.campY, span: townSpan(t) });

const atSea = (a: number, b: number) => `mer-${Math.min(a, b)}-${Math.max(a, b)}`;
const SKY = { bombes: 'Des avions', fusées: 'Des fusées', drones: 'Des drones' };

/** Ce qui dure et se passe en ce moment : batailles, sièges, incendies de ville, émeutes, raids. Le plus fort d'abord. */
export function sightsOf(v: PeopleView, tick: number, own = -1): Sight[] {
  const out: Sight[] = [], name = (id: number) => shortName(v.tribes[id]), mine = (...ids: number[]) => (ids.includes(own) ? 4 : 0);
  for (const b of v.battles) {
    if (b.end >= 0) continue;
    const n = b.men[0] + b.men[1] - b.dead[0] - b.dead[1];
    out.push({ key: b.kind === 'mer' ? atSea(b.a, b.b) : `bataille-${b.id}`, x: b.x, y: b.y, span: b.kind === 'mer' ? 1.6 : 1.3, title: b.kind === 'assaut' ? `Assaut de ${name(b.b)}` : `${name(b.a)} contre ${name(b.b)}`, line: `${n} ${b.kind === 'mer' ? 'navires' : 'combattants'}`, weight: 12 + mine(b.a, b.b), most: 60000 });
  }
  // (Une bataille en mer est aussi un combat de navires, qui dure un peu plus : c'est la même chose à voir.)
  for (const f of v.seaFights) if (!out.some((s) => s.key === atSea(f.a, f.b))) out.push({ key: atSea(f.a, f.b), x: f.x, y: f.y, span: 1.4, title: f.kind === 'abordage' ? 'Un abordage' : 'Bataille en mer', line: `${name(f.a)} contre ${name(f.b)}`, weight: 10 + mine(f.a, f.b), most: 40000 });
  const besieged = new Set<number>();
  for (const a of v.armies) {
    if (a.state !== 'siège' || besieged.has(a.target)) continue;
    besieged.add(a.target);
    const t = v.tribes[a.target];
    out.push({ key: `siège-${a.id}`, ...at(t), title: `Siège de ${name(a.target)}`, line: `${a.days > 1 ? `${Math.round(a.days)}e jour, ` : ''}${a.men} ${a.men > 1 ? 'hommes' : 'homme'} de ${name(a.tribe)}`, weight: 7 + mine(a.tribe, a.target), most: 25000 });
  }
  for (const r of v.raids) if (tick - r.tick < 9) out.push({ key: `raid-${r.to}-${r.tick}`, ...at(v.tribes[r.to]), title: `${SKY[r.kind]} sur ${name(r.to)}`, line: `Tout cela vient de ${name(r.from)}`, weight: 11 + mine(r.from, r.to), most: 30000 });
  for (const c of v.convoys) if (c.goal === 'fonder') out.push({ key: `convoi-${c.id}`, x: c.x, y: c.y, span: 1.1, title: `Partis de ${name(c.tribe)}`, line: `${c.folk} personnes, encore ${c.days} jour${c.days > 1 ? 's' : ''}`, weight: 5 + mine(c.tribe), most: 15000 });
  for (const t of v.tribes) {
    if (t.population < 40) continue;
    if (t.blaze > 0.12) out.push({ key: `feu-${t.id}`, ...at(t), title: `${shortName(t)} brûle`, line: 'Le feu saute de toit en toit', weight: 9 + mine(t.id), most: 30000 });
    if (t.factions.riot) out.push({ key: `émeute-${t.id}`, ...at(t), title: `Émeute à ${shortName(t)}`, line: 'On se bat dans les rues', weight: 8 + mine(t.id), most: 30000 });
  }
  return out.sort((a, b) => b.weight - a.weight);
}

/** Un temps avant de rouvrir la lunette ; combien de temps on reste après la fin ; avant d'en changer pour mieux. */
const REST = 7000, LINGER = 3500, SETTLE = 5000, BETTER = 2;
/** Finie depuis ce temps, une chose est oubliée : le prochain incendie de la même ville sera montré. */
const FORGET = 30000;

/** Choisit quoi regarder, sans jamais sauter d'une chose à l'autre. */
export class Lookout {
  now: Sight | null = null;
  /** La ville que l'on garde à l'œil quand il ne se passe rien d'autre (-1 : aucune). */
  pinned = -1;
  private readonly spent = new Map<string, number>();
  /** Quand on a su pour la dernière fois que cela durait. */
  private readonly lasted = new Map<string, number>();
  private news: (Sight & { until: number })[] = [];
  private since = 0;
  private gone = 0;
  private quiet = 0;
  private last = 0;

  /** Une nouvelle vient d'arriver de là-bas. */
  hear(t: TribeView, text: string, weight: number, now: number): void {
    if (this.news.some((n) => n.key === `nouvelle-${t.id}`)) return;
    this.news.push({ key: `nouvelle-${t.id}`, ...at(t), title: shortName(t), line: text, weight: weight / 2, most: NEWS_MS, until: now + NEWS_MS });
    this.spent.delete(`nouvelle-${t.id}`);
  }

  /** On ne veut plus voir cela. */
  shut(now: number): void {
    if (!this.now) return;
    if (this.now.key.startsWith('garde-')) this.pinned = -1;
    this.spent.set(this.now.key, 1e9);
    this.now = null;
    this.quiet = now + 2 * REST;
  }

  clear(): void {
    this.now = null;
    this.pinned = -1;
    this.news = [];
    this.spent.clear();
    this.lasted.clear();
  }

  /** @param seen vrai si on le voit déjà sur la grande carte. */
  look(sights: Sight[], tribes: TribeView[], seen: (s: Sight) => boolean, now: number): Sight | null {
    const dt = Math.max(0, Math.min(1000, now - this.last));
    this.last = now;
    this.news = this.news.filter((n) => n.until > now);
    const t = tribes[this.pinned], all = [...sights, ...this.news];
    if (t && t.population > 0) all.push({ key: `garde-${t.id}`, ...at(t), title: shortName(t), line: `${t.population} habitants`, weight: 0, most: Infinity });
    for (const s of all) this.lasted.set(s.key, now);
    for (const [key, when] of this.lasted) if (now - when > FORGET) this.lasted.delete(key), this.spent.delete(key);
    const free = all.filter((s) => (this.spent.get(s.key) ?? 0) < s.most && !seen(s)).sort((a, b) => b.weight - a.weight);
    if (this.now) {
      const key = this.now.key, live = all.find((s) => s.key === key), better = free.find((s) => s.key !== key && s.weight >= this.now!.weight + BETTER);
      if (live) (this.now = live), (this.gone = 0), this.spent.set(key, (this.spent.get(key) ?? 0) + dt);
      else this.gone ||= now;
      const over = this.gone ? now - this.gone > LINGER : seen(this.now) || (this.spent.get(key) ?? 0) >= this.now.most;
      if (over || (better && now - this.since > SETTLE)) {
        this.now = null;
        // (Un temps d'arrêt, sauf si l'on passe à plus important.)
        this.quiet = better && !over ? 0 : now + REST;
      }
    }
    // Ce que l'on garde à l'œil n'attend pas.
    const next = !this.now && free.find((s) => now >= this.quiet || s.weight === 0 || s.weight >= 10);
    if (next) (this.now = next), (this.since = now), (this.gone = 0);
    return this.now;
  }
}

/** Dix images par seconde suffisent à voir des gens bouger. */
const FRAME_MS = 100;

/** La lunette : une petite vue, en direct, sur ce qui se passe ailleurs. On y touche pour y aller. */
export class Spyglass {
  onGo: ((s: Sight) => void) | null = null;
  /** Dessine cet endroit sur cette toile (largeur et hauteur en points). */
  paint: ((ctx: CanvasRenderingContext2D, s: Sight, w: number, h: number) => void) | null = null;
  readonly lookout = new Lookout();
  on = true;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly title: HTMLElement;
  private readonly line: HTMLElement;
  private readonly see: HTMLElement;
  private drawnAt = -1e9;
  private wait = 0;

  constructor(private readonly el: HTMLElement) {
    // (Jamais refait : un toucher se perdrait entre deux images.)
    el.innerHTML = `<button class="see"><canvas></canvas><span><b></b><i></i></span></button><button class="shut" aria-label="Fermer la lunette" title="Fermer">${icon('x', 16)}</button>`;
    this.canvas = el.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.title = el.querySelector('b')!;
    this.line = el.querySelector('i')!;
    this.see = el.querySelector('.see')!;
    this.see.addEventListener('click', () => this.lookout.now && this.onGo?.(this.lookout.now));
    el.querySelector('.shut')!.addEventListener('click', () => {
      this.lookout.shut(performance.now());
      this.el.hidden = true;
    });
  }

  update(sights: Sight[], tribes: TribeView[], seen: (s: Sight) => boolean, now: number): void {
    // Une page ouverte cache tout ce coin : la lunette attend qu'on la referme.
    if (!this.el.parentElement?.getClientRects().length) return;
    const s = this.on ? this.lookout.look(sights, tribes, seen, now) : null;
    if (this.el.hidden !== !s) this.el.hidden = !s;
    if (!s || now - this.drawnAt < this.wait) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w) return;
    this.drawnAt = now;
    if (this.title.textContent !== s.title) (this.title.textContent = s.title), (this.see.title = `Aller voir : ${s.title}`);
    if (this.line.textContent !== s.line) this.line.textContent = s.line;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) (this.canvas.width = W), (this.canvas.height = H);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const before = performance.now();
    this.paint?.(this.ctx, s, w, h);
    // Sur un petit appareil, elle se fait plus rare : jamais plus d'un dixième du temps.
    this.wait = Math.max(FRAME_MS, 10 * (performance.now() - before));
  }
}
