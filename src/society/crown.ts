import { childHeir } from './throne';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import { atWar, declareWar, remember, strength } from './diplomacy';
import { hasLaw } from './laws';
import { entrust, isKin } from './lords';
import { title, will } from './polity';
import { free, moveHome, realmOf, vassalHelp, vassalsOf } from './realm';

/**
 * Rois, ducs et comtes.
 *
 * Lois du monde :
 * - un roi ne peut pas juger et défendre trop de seigneurs à la fois. Il confie ceux d'une région à l'un d'eux, qui devient leur maître
 *   et reste son vassal. Le vassal de mon vassal n'est pas mon vassal : le roi souffle, et le duc devient fort ;
 * - un seigneur mort sans héritier rend sa terre au roi, qui la donnera à quelqu'un d'autre. L'héritier, lui, paie pour la garder ;
 * - qui trahit son roi et perd la guerre perd aussi ses vassaux ;
 * - au début, les enfants d'un roi se partagent son royaume, comme n'importe quel héritage (Verdun, 843). Qui a vu ce que cela coûte
 *   finit par tout laisser à un seul. Les autres reçoivent une terre, ou cherchent un allié pour prendre la couronne.
 *
 * Personne ne décide « ici, un duché » : le rang se lit dans les liens (qui a juré à qui, et qui lui a juré), et change avec eux.
 */
export type Rank = '' | 'seigneurie' | 'comté' | 'duché' | 'royaume';
/** Comment une couronne passe aux enfants. */
export type Custom = 'partage' | 'aîné';

const YEAR = 360 * TICKS_PER_DAY;
/** Au-delà, un roi n'arrive plus à s'occuper de chacun. */
const DIRECT = 3;
/** Un duc tient au moins tant de vassaux. */
const DUKE = 2;
/** Un roi ne confie jamais plus de vassaux que cela d'un coup. */
const GIFT = 3;
/** Ce que l'héritier verse à son suzerain, en part de son grain. */
const RELIEF = 0.04;
/** On se souvient tant d'années d'une trahison. */
const FELONY = 15 * YEAR;

export function freshCrown() {
  return {
    rank: '' as Rank,
    /** Rangs déjà racontés (un duché qui se défait et se refait n'est raconté qu'une fois). */
    rankTold: '',
    /** La dernière personne vue à la tête de cette tribu. */
    crowned: -1,
    custom: 'partage' as Custom,
    /** Partages dont la famille se souvient. */
    splits: 0,
    /** La terre est revenue au roi, faute d'héritier : il peut la donner de nouveau. */
    lapsed: false,
    /** Le suzerain trahi (-1 : aucun), et quand. */
    felon: -1,
    felonAt: -1e9,
  };
}

const childOf = (p: People, i: number, parent: number) => parent >= 0 && (p.mother[i] === parent || p.father[i] === parent);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const listFr = (a: string[]) => (a.length < 2 ? (a[0] ?? '') : `${a.slice(0, -1).join(', ')} et ${a[a.length - 1]}`);
const named = (list: Tribe[]) => `${list.length > 1 ? 'des tribus' : 'de la tribu'} ${listFr(list.map((t) => t.name))}`;
const far = (A: Tribe, B: Tribe, W: number) => dist(A.campX, A.campY, B.campX, B.campY, W);

/** Le rang se lit dans les liens. */
export function rankOf(p: People, t: Tribe): Rank {
  if (t.population <= 0 || t.rule !== 'chef') return '';
  if (t.overlord < 0) return t.lords ? 'royaume' : '';
  if (t.bond !== 'fief') return '';
  const n = vassalsOf(p, t).length;
  return n >= DUKE ? 'duché' : n || t.city ? 'comté' : 'seigneurie';
}

/** V passe sous l'autorité de D, qui dépend du même roi. */
function hand(p: People, V: Tribe, D: Tribe): void {
  V.overlord = D.id;
  V.swornTo = leaderOf(p, D);
  if (V.bond === 'fief') V.kin = isKin(p, leaderOf(p, V), leaderOf(p, D)) ? Math.max(V.kin, 0.6) : V.kin * 0.8;
}

/** Une fois par jour, après les seigneurs (voir lords.ts). */
export function dailyCrown(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const now = leaderOf(p, t), before = t.crowned;
    if (now >= 0 && now !== before) {
      t.crowned = now;
      if (before >= 0 && !p.alive[before] && t.rule === 'chef') {
        if (childHeir(p, t, before, now, chronicle, tick)) continue;
        if (t.overlord < 0 && t.lords) succession(p, t, before, now, W, rng, chronicle, tick);
        else if (t.bond === 'fief') inherit(p, t, before, now, chronicle, tick);
      }
    }
    if (t.felon >= 0) felony(p, t, chronicle, tick);
    if ((day + t.id * 11) % 30 === 0 && t.rule === 'chef' && t.lords && t.overlord < 0) delegate(p, t, W, rng, chronicle, tick);
  }
  // Tous les liens du jour sont faits : on relit les rangs.
  for (const t of p.tribes) {
    const rank = rankOf(p, t);
    if (rank === t.rank) continue;
    t.rank = rank;
    if ((rank !== 'duché' && rank !== 'comté') || t.rankTold.includes(rank)) continue;
    t.rankTold += rank;
    const under = vassalsOf(p, t);
    chronicle.add(tick, `${title(p, t)} tient sa terre de la tribu ${p.tribes[t.overlord].name}${under.length ? `, et reçoit à son tour le serment ${named(under)}` : `, et sa ville, ${t.city}, vaut plusieurs villages`} : c'est un ${rank}.`, t.id);
  }
}

/** Trop de seigneurs pour un seul roi : l'un d'eux, sûr et bien placé, reçoit le serment de ses voisins. */
function delegate(p: People, K: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const direct = vassalsOf(p, K).filter((v) => v.bond !== 'alliance' && v.bond !== 'province');
  if (direct.length <= DIRECT || !rng.chance(0.06 * (direct.length - DIRECT))) return;
  let duke: Tribe | null = null, gift: Tribe[] = [], best = 0;
  for (const D of direct) {
    if (D.bond !== 'fief' || D.strain > 0.4 || !isVillage(D)) continue;
    const near = direct
      .filter((v) => v !== D && far(v, D, W) < 0.85 * far(v, K, W) && strength(p, v) < 1.5 * strength(p, D))
      .sort((a, b) => far(a, D, W) - far(b, D, W))
      .slice(0, GIFT);
    const s = near.length * (0.5 + D.kin) * (1 - 0.5 * D.strain);
    if (near.length && s > best) (best = s), (duke = D), (gift = near);
  }
  if (!duke) return;
  const lord = leaderOf(p, duke);
  if (lord < 0) return;
  const many = direct.length;
  for (const v of gift) hand(p, v, duke);
  duke.strain = Math.max(0, duke.strain - 0.15);
  remember(duke, K, 'confiance', 0.3, 'le roi nous a confié ses terres voisines', tick, 1);
  chronicle.add(tick, `${title(p, K)} a ${many} seigneurs à entendre, et n'y suffit plus. ${p.names[lord]}, qui tient la tribu ${duke.name}, recevra désormais à sa place le serment ${named(gift)}.`, K.id);
}

/** Un seigneur est mort. Son enfant paie pour garder la terre ; sans famille, elle revient au roi. */
function inherit(p: People, V: Tribe, before: number, now: number, chronicle: Chronicle, tick: number): void {
  const L = p.tribes[V.overlord];
  if (childOf(p, now, before) || isKin(p, now, before)) {
    const due = RELIEF * V.grain;
    V.grain -= due;
    V.reserved = Math.min(V.reserved, V.grain);
    L.grain += due;
    return;
  }
  // Il faut encore que le roi soit assez fort pour la reprendre, et que cette famille ne soit pas la sienne.
  if (isKin(p, now, leaderOf(p, L)) || strength(p, L) < 1.2 * (strength(p, V) + vassalHelp(p, V))) return;
  // Le lien se relâche un moment : c'est de nouveau un simple serment, avec sa part de grain (celle d'un vassal ordinaire).
  V.bond = 'serment';
  V.tribute = 0.06;
  V.lord = -1;
  V.kin = V.lineage = 0;
  V.lapsed = true;
  V.bondSince = tick;
  chronicle.add(tick, `${p.names[before]} est ${p.sex[before] ? 'mort' : 'morte'} sans personne de son sang pour tenir la tribu ${V.name} : la terre revient à la tribu ${L.name}, qui pourra la confier à quelqu'un d'autre.`, L.id);
}

/** Celui qui a trahi son suzerain, et que celui-ci a vaincu, perd aussi ceux qui lui avaient juré. */
function felony(p: People, V: Tribe, chronicle: Chronicle, tick: number): void {
  const L = p.tribes[V.felon];
  if (L.population <= 0 || tick - V.felonAt > FELONY) return void (V.felon = -1);
  if (V.overlord !== L.id) return;
  V.felon = -1;
  if (V.bond !== 'conquête') return; // il est revenu de lui-même
  const lost = vassalsOf(p, V);
  if (!lost.length) return;
  for (const v of lost) hand(p, v, L);
  V.strain = Math.min(1, V.strain + 0.1);
  chronicle.add(tick, `${title(p, V)} avait rompu son serment, et paie sa trahison : la tribu ${L.name} lui retire l'hommage ${named(lost)}.`, L.id);
}

/** Les autres enfants du roi mort, adultes, qui vivent encore dans le royaume, du plus écouté au moins écouté. */
function heirs(p: People, K: Tribe, dead: number, king: number): number[] {
  const out: number[] = [];
  for (const t of realmOf(p, K)) for (const i of p.members[t.id] ?? []) if (i !== king && p.alive[i] && p.age[i] >= 18 && p.army[i] < 0 && childOf(p, i, dead)) out.push(i);
  return out.sort((a, b) => p.prestige[b] - p.prestige[a]);
}

/** Quelqu'un de la maison du roi prend la tête d'un village, avec l'autorité de son nom. */
function install(p: People, i: number, V: Tribe): void {
  const from = p.tribes[p.tribe[i]], old = leaderOf(p, V);
  if (from !== V) moveHome(p, i, from, V);
  p.prestige[i] = Math.max(p.prestige[i], (old >= 0 ? p.prestige[old] : 0) + 2.5);
  if (old >= 0 && old !== i) p.prestige[old] *= 0.6;
  V.chief = V.ruler = V.crowned = i;
}

function succession(p: People, K: Tribe, dead: number, king: number, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!childOf(p, king, dead)) return;
  const other = heirs(p, K, dead, king)[0];
  if (other === undefined) return;
  // (Un village où l'on vote ou que garde un gouverneur ne se donne pas.)
  const direct = vassalsOf(p, K).filter((v) => v.bond !== 'alliance' && v.bond !== 'province' && isVillage(v));
  const male = p.sex[other] === 1, sibling = male ? 'son frère' : 'sa sœur';

  if (K.custom === 'partage' && !hasLaw(K, 'heritage') && direct.length >= 2) {
    // Chacun sa part : le village que l'autre tient déjà, sinon le plus éloigné, avec les vassaux qui en sont plus proches.
    const seat = direct.find((v) => leaderOf(p, v) === other) ?? direct.reduce((a, b) => (far(b, K, W) > far(a, K, W) ? b : a));
    const with_ = direct.filter((v) => v !== seat && far(v, seat, W) < far(v, K, W));
    install(p, other, seat);
    free(seat);
    seat.rule = 'chef';
    for (const v of with_) hand(p, v, seat);
    K.splits++;
    seat.splits = K.splits;
    seat.custom = K.custom;
    for (const [A, B] of [[K, seat], [seat, K]]) remember(A, B, 'partage', -0.25, 'leur part de l’héritage aurait dû nous revenir', tick, 0.6);
    chronicle.add(tick, `${p.names[dead]} n'est plus, et ses enfants se partagent le royaume. ${p.names[king]} garde la tribu ${K.name} ; ${sibling} ${p.names[other]} emporte la tribu ${seat.name}${with_.length ? ` et l'hommage ${named(with_)}` : ''}, et ne doit rien à personne.`, K.id);
    return;
  }

  // Une terre pour consoler l'autre enfant : un village que personne de la famille ne tient.
  if (p.tribe[other] !== K.id) return; // il a déjà sa place ailleurs
  const vacant = direct.find((v) => v.bond !== 'fief' && v.strain < 0.6);
  if (vacant && rng.chance(0.4 + 0.6 * will(p, K).generosity)) {
    install(p, other, vacant);
    entrust(vacant, other);
    vacant.rule = 'chef';
    chronicle.add(tick, `${p.names[king]} garde tout le royaume, et donne à ${sibling} ${p.names[other]} la tribu ${vacant.name}, pour ${male ? 'lui' : 'elle'} et ses enfants : une terre plutôt qu'une guerre.`, K.id);
    return;
  }
  // Rien à recevoir, de l'ambition, et un seigneur mécontent qui a les moyens de l'écouter.
  const drive = (p.drive[other] + 1 - p.caution[other]) / 2;
  const host = direct.filter((v) => v.strain > 0.3 && !atWar(v, K)).sort((a, b) => b.strain - a.strain)[0];
  if (!host || drive < 0.5 || strength(p, host) + vassalHelp(p, host) < 0.5 * strength(p, K) || !rng.chance(drive)) return;
  install(p, other, host);
  free(host);
  host.rule = 'chef';
  host.felon = K.id;
  host.felonAt = tick;
  chronicle.add(tick, `${p.names[other]} n'a rien reçu à la mort de ${p.names[dead]}. La tribu ${host.name} ${male ? "l'accueille comme le vrai roi" : "l'accueille comme la vraie reine"}, contre ${p.names[king]}.`, host.id);
  declareWar(p, host, K, other, [`${p.names[other]} réclame la couronne`], p.tribes.filter((x) => x.population > 0), chronicle, tick, '', 'tribut');
}

/** Un partage se paie longtemps : une famille qui s'en souvient finit par tout laisser à un seul enfant. */
export function monthlyCustom(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || !t.splits || t.custom === 'aîné' || !t.lords || t.overlord >= 0 || (day + t.id * 17) % 30) continue;
    const king = leaderOf(p, t);
    if (king < 0 || p.age[king] < 35 || !rng.chance(0.01 * (0.4 + will(p, t).caution) * t.splits)) continue;
    t.custom = 'aîné';
    chronicle.add(tick, `${title(p, t)} se souvient du partage qui a coupé la terre de ses parents en deux, et fait jurer ses seigneurs : après ${p.sex[king] ? 'lui' : 'elle'}, un seul enfant aura tout.`, t.id);
  }
}

/** « duché de Nou », « comté de Brolgat ». */
export const rankTitle = (rank: Rank, name: string) => (rank ? `${cap(rank)} de ${name}` : name);
