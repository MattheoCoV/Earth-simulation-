import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import type { CrisisId } from '../modern/concert';
import { capital, VEINS } from '../veins/kinds';
import type { Aim } from './pacts';

/**
 * Le livre des guerres.
 *
 * Une guerre dure des années, se bat loin d'ici et finit un jour de pluie. Ce livre la garde en entier : qui, pourquoi, avec qui,
 * les batailles et les villes prises, combien n'en sont pas revenus, et le nom qu'on lui donne après coup.
 *
 * Il ne fait que noter : rien ici ne change une bataille ni une paix, et rien ne touche au hasard de la partie.
 */
export type DeedKind = 'plaine' | 'assaut' | 'secours' | 'mer' | 'prise' | 'sac' | 'ciel' | 'bombe';
export interface Deed {
  kind: DeedKind;
  tick: number;
  /** Où, tel qu'on le nommait ce jour-là. */
  place: string;
  /** Le camp qui l'emporte (0 ou 1). */
  won: number;
  /** Combien ils étaient (des navires, en mer), et combien n'en sont pas revenus. */
  men: [number, number];
  dead: [number, number];
  sunk?: [number, number];
}
export interface War {
  id: number;
  name: string;
  aim: Aim;
  /** Ceux dont c'est l'affaire, puis tous ceux qui les ont suivis, camp par camp. */
  a: number;
  b: number;
  sides: [number[], number[]];
  tick: number;
  /** -1 : elle dure encore. */
  end: number;
  /** Le camp qui l'a gagnée (-1 : personne, ou pas encore). */
  won: number;
  /** Qui a l'avantage (plus de 0 : le premier camp), noté tant qu'elle dure. */
  tally: number;
  dead: [number, number];
  /** Navires envoyés par le fond. */
  sunk: [number, number];
  deeds: Deed[];
}
export const freshAnnals = () => ({ next: 0, wars: [] as War[], names: {} as Record<string, number> });
export type Annals = ReturnType<typeof freshAnnals>;

/** Combien de guerres finies on garde, et combien de pages chacune. */
const KEPT = 60, PAGES = 24;
/** Ce qu'il faut d'avance pour dire que l'on a gagné. */
const CLEAR = 0.8;

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const FROM_CRISIS: Record<CrisisId, string> = {
  salut: 'la guerre du Salut', fenetre: 'la guerre de la Fenêtre', dot: 'la guerre de la Dot', oreille: 'la guerre de l’Oreille', couloir: 'la guerre du Couloir',
  carte: 'la guerre des Atlas', filon: 'la guerre du Filon', cargo: 'la guerre des Machines à coudre', protege: 'la guerre de la Lettre', espion: 'la guerre du Comptable',
  attentat: 'la guerre des Dix Jours', avion: 'la guerre des Betteraves', fusees: 'la guerre des Fusées', match: 'la guerre du But refusé',
};
const FROM_AIM: Record<Aim, string[]> = {
  terres: ['la guerre des Bornes', 'la guerre des Champs', 'la guerre de la Haie'],
  gisement: ['la guerre des Pioches'],
  tribut: ['la guerre du Tribut', 'la guerre des Trois Sacs'],
  serment: ['la guerre du Serment', 'la guerre de la Parole'],
  vengeance: ['la guerre des Rancunes', 'la guerre du Vieux Compte'],
  pirates: ['la guerre des Pirates'],
  butin: ['la guerre des Greniers', 'la guerre des Coffres'],
  aide: ['la guerre des Autres'],
  défense: ['la guerre des Voisins'],
  puissance: ['la guerre des Deux Drapeaux'],
  couronne: ['la guerre des Deux Couronnes', 'la guerre des Seigneurs', 'la guerre du Trône', 'la guerre des Cousins'],
};
const NTH = ['', '', 'deuxième', 'troisième', 'quatrième', 'cinquième', 'sixième', 'septième', 'huitième', 'neuvième', 'dixième'];

/** Le nom que l'on donne à une guerre, d'après ce qui l'a commencée. */
function baptize(p: People, A: Tribe, B: Tribe, aim: Aim, tick: number): string {
  const vein = p.lodes.list[A.veins.aim[B.id] ?? -1], list = FROM_AIM[aim];
  let name = list[Math.floor(hash(A.id * 131 + B.id, Math.floor(tick / 24)) * list.length)];
  if (aim === 'gisement' && vein) name = `la guerre ${VEINS[vein.kind].some}`;
  if (aim === 'puissance') {
    const last = p.concert.pairs.find((r) => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id))?.past.filter((o) => o.how === 'guerre').at(-1)?.what;
    if (last && last !== 'guerre') name = FROM_CRISIS[last];
  }
  // Les mêmes, pour la même raison : on compte.
  const key = `${Math.min(A.id, B.id)}-${Math.max(A.id, B.id)}-${name}`, n = (p.annals.names[key] = (p.annals.names[key] ?? 0) + 1);
  return n > 1 ? name.replace('la guerre', `la ${NTH[n] ?? `${n}e`} guerre`) : name;
}

const campOf = (w: War, id: number) => (w.sides[0].includes(id) ? 0 : w.sides[1].includes(id) ? 1 : -1);
/** La guerre où ces deux-là sont face à face. */
export const warOf = (p: People, x: number, y: number): War | undefined => p.annals.wars.find((w) => w.end < 0 && campOf(w, x) >= 0 && campOf(w, y) === 1 - campOf(w, x));

function open(p: People, A: Tribe, B: Tribe, aim: Aim, tick: number): void {
  p.annals.wars.push({ id: p.annals.next++, name: baptize(p, A, B, aim, tick), aim, a: A.id, b: B.id, sides: [[A.id], [B.id]], tick: A.warSince[B.id] ?? tick, end: -1, won: -1, tally: 0, dead: [0, 0], sunk: [0, 0], deeds: [] });
}

/** Une fois par jour : quelles guerres commencent, qui les rejoint, lesquelles sont finies. */
export function dailyAnnals(p: People, chronicle: Chronicle, tick: number): void {
  const live = new Set<War>(), fresh: [Tribe, Tribe][] = [];
  for (const X of p.tribes) for (const id of X.atWar) {
    if (X.id > id) continue;
    const w = warOf(p, X.id, id);
    if (w) live.add(w);
    else fresh.push([X, p.tribes[id]]);
  }
  const own = (X: Tribe, Y: Tribe) => { const aim = X.aims[Y.id]; return !!aim && aim !== 'aide' && aim !== 'défense'; };
  // Celles qui ont leur propre raison d'abord ; ceux qui suivent trouvent ensuite leur camp.
  for (const [X, Y] of [...fresh].sort((a, b) => Number(own(b[0], b[1]) || own(b[1], b[0])) - Number(own(a[0], a[1]) || own(a[1], a[0])))) {
    // (Qui se bat pour sa couronne a commencé, même si c'est l'autre qui a déclaré la guerre.)
    const [A, B] = Y.aims[X.id] !== 'couronne' && (own(X, Y) || (!own(Y, X) && X.aims[Y.id] === 'aide')) ? [X, Y] : [Y, X];
    let w = warOf(p, A.id, B.id);
    if (!w && !own(A, B)) {
      const near = p.annals.wars.filter((o) => o.end < 0 && campOf(o, A.id) >= 0 !== campOf(o, B.id) >= 0).sort((o, q) => q.tick - o.tick)[0];
      if (near) {
        const [known, comer] = campOf(near, A.id) >= 0 ? [A, B] : [B, A];
        near.sides[1 - campOf(near, known.id)].push(comer.id);
        w = near;
      }
    }
    if (!w) open(p, A, B, A.aims[B.id] ?? 'défense', tick), (w = p.annals.wars.at(-1)!);
    live.add(w);
  }
  for (const w of p.annals.wars) {
    if (w.end >= 0) continue;
    const A = p.tribes[w.a], B = p.tribes[w.b], great = p.concert.wars.find((g) => g.end < 0 && ((g.a === w.a && g.b === w.b) || (g.a === w.b && g.b === w.a)));
    if (great) w.name = great.name;
    if (live.has(w)) w.tally = A.tally[B.id] ?? w.tally;
    else close(p, w, chronicle, tick);
  }
}

/** Les armes se taisent : on compte. */
function close(p: People, w: War, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[w.a], B = p.tribes[w.b], under = (X: Tribe, Y: Tribe) => X.population <= 0 || X.overlord === Y.id;
  w.end = tick;
  w.won = under(B, A) ? 0 : under(A, B) ? 1 : w.tally >= CLEAR ? 0 : w.tally <= -CLEAR ? 1 : -1;
  // Une guerre où personne ne s'est battu ne laisse pas une page.
  if (!w.deeds.length) return void (p.annals.wars = p.annals.wars.filter((o) => o !== w));
  const over = p.annals.wars.filter((o) => o.end >= 0);
  if (over.length > KEPT) {
    const least = over.slice(0, -10).reduce((x, y) => (weight(y) < weight(x) ? y : x));
    p.annals.wars = p.annals.wars.filter((o) => o !== least);
  }
  const dead = w.dead[0] + w.dead[1], fought = w.deeds.filter((d) => d.kind !== 'prise' && d.kind !== 'sac').length;
  if (dead < 12 || fought < 2 || p.concert.wars.some((g) => g.name === w.name)) return;
  const years = Math.max(1, Math.round((tick - w.tick) / 8640)), long = years > 1 ? `${years} ans` : 'un an', V = w.won < 0 ? null : w.won ? B : A, L = V === A ? B : A;
  chronicle.add(tick, anew(p, 'livre-des-guerres', [
    `On cherche un nom pour ce qui vient de finir entre ${placeOf(A)} et ${placeOf(B)}. Ce sera ${w.name} : ${long}, ${dead} morts, et ${V ? `${placeOf(V)} pour l’écrire` : 'deux façons de la raconter'}.`,
    `Dans les livres, ${placeOf(A)} et ${placeOf(B)} auront fait ${w.name}. ${dead} noms à graver. ${V ? `${capital(placeOf(V))} les lit à voix haute, et ${placeOf(L)} tout bas.` : 'Personne n’a gagné, et chacun le dit de l’autre.'}`,
    `Un vieux soldat demande comment s’appelait sa guerre. ${capital(w.name)}, lui répond-on. Entre ${placeOf(A)} et ${placeOf(B)}, ${dead} personnes ne sauront jamais qu’elle avait un nom.`,
  ]), (V ?? A).id);
}
/** Ce qu'une guerre pèse, pour choisir lesquelles on garde. */
export const weight = (w: War) => w.dead[0] + w.dead[1] + 12 * w.deeds.filter((d) => d.kind === 'prise').length + 5 * (w.sides[0].length + w.sides[1].length);

/** Une page de plus : une bataille, une ville prise, une nuit de bombes. `X` est celui qui attaque. */
export function noteDeed(p: People, X: Tribe, Y: Tribe, kind: DeedKind, won: boolean, men: [number, number], dead: [number, number], tick: number, sunk?: [number, number]): void {
  let w = warOf(p, X.id, Y.id);
  if (!w) {
    // La guerre a commencé ce matin : le livre n'était pas encore ouvert.
    if (!X.atWar.includes(Y.id)) return;
    open(p, X, Y, X.aims[Y.id] ?? 'défense', tick);
    w = p.annals.wars.at(-1)!;
  }
  const side = campOf(w, X.id), pair = (v: [number, number]): [number, number] => (side === 0 ? [v[0], v[1]] : [v[1], v[0]]), d = pair(dead);
  for (const k of [0, 1] as const) (w.dead[k] += d[k]), (w.sunk[k] += sunk ? pair(sunk)[k] : 0);
  // Des nuits d'alerte qui se suivent ne font qu'une page.
  const last = w.deeds.at(-1), place = placeOf(Y);
  if (kind === 'ciel' && last?.kind === 'ciel' && last.place === place) return void ((last.dead[0] += d[0]), (last.dead[1] += d[1]));
  w.deeds.push({ kind, tick, place, won: won ? side : 1 - side, men: pair(men), dead: d, ...(sunk && { sunk: pair(sunk) }) });
  if (w.deeds.length > PAGES) w.deeds.splice(w.deeds.findIndex((o) => o.kind !== 'prise' && o.kind !== 'bombe'), 1);
}
