import { SHOPS } from './workshops';
import { addHomes, farmHomes } from './homes';
import { dist, type People, type Tribe } from '../agents/people';
import type { Anomalies, AnomalyKind } from '../climate/anomaly';
import type { Fire } from '../climate/fire';
import { TICKS_PER_DAY, tickToDate } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { named } from '../events/nations';
import { witness } from './beliefs';
import { bygone } from '../modern/state';
import { isVillage } from './cohesion';
import { tillage } from '../mind/farm';
import { anew, worthTelling } from '../events/news';
import { campBurns, greatFire, spared } from '../events/telling';
import { tellOnce } from '../veins/state';

/**
 * Ce que les catastrophes font aux tribus, et ce qu'en dit la chronique :
 * - une grande sécheresse ou un hiver terrible sur la région du camp (début, fin, ce que ça a coûté) ;
 * - un incendie qui atteint le camp : abris, réserves, champ et bêtes y passent.
 */

/** Une fois par semaine (après le climat) : début et fin des mauvaises années pour chaque tribu. */
export function tellAnomalies(p: People, anomalies: Anomalies, chronicle: Chronicle, tick: number, day: number): void {
  // Une même mauvaise année touche dix villages d'un coup : la chronique le dit une fois, pour tous.
  const starts = new Map<AnomalyKind, Tribe[]>(), ends = new Map<AnomalyKind, { t: Tribe; lost: number }[]>();
  const push = <T>(map: Map<AnomalyKind, T[]>, kind: AnomalyKind, x: T) => map.set(kind, [...(map.get(kind) ?? []), x]);
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const now = anomalies.at(t.campX, t.campY, day);
    // Celles qui sont finies (ou loin du camp, si la tribu est partie).
    t.hardship = t.hardship.filter((h) => {
      // Tant qu'une anomalie du même genre touche encore le camp, c'est la même épreuve.
      if (anomalies.list.some((a) => a.kind === h.kind && anomalies.strengthAt(a, t.campX, t.campY, day) > 0.08)) return true;
      push(ends, h.kind as AnomalyKind, { t, lost: Math.max(0, t.deaths - h.deaths) });
      return false;
    });
    if (!now || t.hardship.some((h) => h.kind === now.a.kind)) continue;
    // Chez qui ne sème pas, l'herbe est belle après la pluie : on ne le raconte qu'une fois.
    const quiet = now.a.kind === 'pluie' && !sows(t) && p.tribes.some((o) => o !== t && o.population > 0 && o.hardship.some((h) => h.id === now.a.id));
    t.hardship.push({ id: now.a.id, kind: now.a.kind, deaths: t.deaths });
    witness(t, now.a.kind === 'froid' ? 'feu' : 'nourriture', now.a.kind === 'secheresse' ? 0.8 : now.a.kind === 'pluie' ? 0.6 : 0.5);
    if (!quiet) push(starts, now.a.kind, t);
  }
  for (const [kind, list] of ends) {
    const lost = list.reduce((n, e) => n + e.lost, 0), all = list.map((e) => e.t).sort(bySize);
    chronicle.add(tick, over(p, kind, all, lost), all[0].id);
  }
  for (const [kind, list] of starts) chronicle.add(tick, begins(p, kind, list.sort(bySize)), list[0].id);
}

const bySize = (a: Tribe, b: Tribe) => b.population - a.population;
const sows = (t: Tribe) => t.field > 0 || t.tilled > 0;

function begins(p: People, kind: AnomalyKind, list: Tribe[]): string {
  const who = named(list), late = bygone(list[0]);
  if (kind === 'secheresse') {
    const hit = `ne grande sécheresse frappe ${list.length > 1 ? `toute une région, chez ${who}` : `la région de ${who}`}`;
    return anew(p, late ? 'canicule' : 'sec', [
      `U${hit} : la pluie ne vient plus, ${late ? 'on n’a plus le droit d’arroser, et le blé jaunit sur pied' : "l'herbe jaunit et le gibier s'en va"}.`,
      `Le ciel est bleu depuis si longtemps que plus personne ne dit qu’il fait beau. U${hit}.`,
      late ? `On arrose la nuit, en cachette du voisin, qui fait pareil. U${hit}.` : `Chaque matin, il faut descendre un peu plus loin pour l’eau : u${hit}.`,
      `La rivière n’est plus qu’un chemin de cailloux, où les enfants jouent. U${hit}.`,
    ]);
  }
  if (kind === 'pluie') return `Il pleut chez ${who}, et cela ne s’arrête plus. ${!sows(list[0]) ? 'Le bois ne prend plus, et rien ne sèche.' : late ? 'Les blés se couchent dans la boue, les caves se remplissent, et les trains roulent au pas.' : 'Les blés se couchent dans la boue, le sel ne sèche pas, et le foin moisit.'}`;
  return `Un hiver terrible s'abat sur ${who} : ${late ? 'les conduites éclatent, les routes sont bloquées, et l’on se couche tout habillé' : "un froid comme personne n'en a connu"}.`;
}
function over(p: People, kind: AnomalyKind, list: Tribe[], lost: number): string {
  const who = named(list), she = kind === 'secheresse' ? 'Elle a' : kind === 'pluie' ? 'Cette pluie a' : 'Il a';
  const toll = lost > 0 ? ` ${she} coûté la vie à ${lost} ${lost > 1 ? 'personnes' : 'personne'}.` : ' Tout le monde a tenu bon.';
  if (kind === 'pluie') return `Le soleil revient chez ${who}. On avait fini par oublier la couleur du ciel.${toll}`;
  if (kind === 'secheresse')
    return anew(p, 'averse', [
      `La pluie revient enfin chez ${who} : la sécheresse est finie.`,
      `Il pleut, et personne ne rentre s’abriter. Chez ${who}, la sécheresse est finie.`,
      `La première goutte fait un trou dans la poussière, la deuxième aussi, puis on ne les compte plus. Chez ${who}, la sécheresse est finie.`,
    ]) + toll;
  return `Le grand froid lâche enfin ${who}.${toll}`;
}

/** Après chaque pas du feu : un incendie qui atteint un camp y détruit tout ce qui brûle. */
export function burnCamps(p: People, fire: Fire, chronicle: Chronicle, tick: number, W: number, H: number): void {
  if (p.wildfires.length) sumUp(p, chronicle, tick);
  if (!fire.active.length) return;
  for (const t of p.tribes) {
    if (t.population <= 0 || tick - t.lastBurn < 360 * TICKS_PER_DAY) continue;
    const cx = Math.floor(t.campX), cy = Math.floor(t.campY);
    let flame = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const y = cy + dy;
      if (y < 0 || y >= H) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const x = (((cx + dx) % W) + W) % W;
        const f = fire.flame[y * W + x] * (dx === 0 && dy === 0 ? 1 : 0.6);
        if (f > flame) flame = f;
      }
    }
    // Autour d'un village, la terre défrichée et piétinée arrête une partie des flammes, et tout le monde vient les éteindre.
    const village = isVillage(t);
    if (village) flame *= 0.85 - 0.3 * tillage(t) - Math.min(0.2, t.population / 500);
    if (flame < 0.4) continue;
    // Un village qui a déjà brûlé, et qui a des haches de métal, tient depuis une bande de terre nue entre lui et les bois.
    if (village && t.age >= 5 && t.lastBurn > 0 && flame * BREAK < 0.4) {
      if (worthTelling(p, t) && tellOnce(t, 'coupe-feu', tick, 25)) chronicle.add(tick, spared(p, t, tickToDate(t.lastBurn).year), t.id);
      continue;
    }
    t.lastBurn = tick;
    if (village) t.lastBlaze = tick;
    const lost: string[] = [];
    if (t.shelter > 0.1) lost.push('les abris');
    if (t.granary > 0.5) lost.push('le grenier');
    if (t.hall > 0.5) lost.push(t.hallKind === 'temple' ? 'le temple' : 'la maison du chef');
    if (t.store + t.grain > 0.3) lost.push('les réserves');
    if (t.field > 0) lost.push('le champ');
    const beasts = Math.ceil(t.herd * 0.4);
    if (beasts > 0) lost.push(`${beasts} bête${beasts > 1 ? 's' : ''}`);
    addHomes(t, farmHomes(t) - t.homes); // les fermes, au loin, sont épargnées
    t.store *= 0.3;
    t.grain *= 0.3;
    t.reserved *= 0.3;
    t.granary *= 0.2;
    for (const s of SHOPS) if (t.shops[s] >= 1) t.shops[s] = 0.35;
    t.hall *= 0.2;
    t.wall *= 0.7;
    t.wood *= 0.1;
    t.field = 0;
    t.crop = 0;
    t.herd -= beasts;
    witness(t, 'feu', 1.5);
    const plural = lost.length > 1 || /^les |bêtes/.test(lost[0] ?? '');
    const what = lost.length ? `${lost.length > 1 ? `${lost.slice(0, -1).join(', ')} et ${lost[lost.length - 1]}` : lost[0]} ${plural ? 'partent' : 'part'}` : '';
    // Le même feu court de village en village : on raconte le premier, puis tous les autres d'un coup quand c'est fini.
    const same = p.wildfires.find((f) => f.burnt.some((o) => dist(p.tribes[o].campX, p.tribes[o].campY, t.campX, t.campY, W) < SPREAD));
    if (same) same.burnt.push(t.id), (same.last = tick);
    else {
      p.wildfires.push({ since: tick, last: tick, burnt: [t.id] });
      if (worthTelling(p, t)) chronicle.add(tick, campBurns(p, t, what), t.id);
    }
  }
}

/** Ce qui reste d'un feu derrière une bande de terre nue. */
const BREAK = 0.7;
/** Deux camps brûlés à moins de tant de cases, à quelques jours près : le même feu. */
const SPREAD = 14, OVER = 8 * TICKS_PER_DAY;
export interface Wildfire {
  since: number;
  last: number;
  burnt: number[];
}

function sumUp(p: People, chronicle: Chronicle, tick: number): void {
  p.wildfires = p.wildfires.filter((f) => {
    if (tick - f.last < OVER) return true;
    const others = f.burnt.slice(1).map((id) => p.tribes[id]).filter((t) => t.population > 0).sort(bySize);
    if (others.length && (others.length > 1 || worthTelling(p, others[0]))) chronicle.add(tick, greatFire(p, others, Math.max(1, Math.round((f.last - f.since) / TICKS_PER_DAY)), tickToDate(f.since).year), others[0].id);
    return false;
  });
}
