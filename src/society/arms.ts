import { bygone } from '../modern/state';
import { FireFirst, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { modernArms, uniformOf } from '../modern/army';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { isVillage } from './cohesion';
import { metalOf, smelt } from './ores';
import { Job } from './trades';
import { type Shop, shopWork } from './workshops';

/**
 * Lances, arcs, frondes, boucliers, cuirasses et chars : de vrais objets, faits, usés, perdus et pris un par un.
 * (Les armes de métal sortent de la forge : voir forgeArms dans war.ts.)
 *
 * Lois du monde :
 * - chacun fait sa lance et son arc le soir, avec du bois. On les use à la chasse, et il faut en refaire ;
 * - un bouclier de bois et de cuir n'attend pas le métal, mais on n'en fait que lorsqu'on craint quelqu'un ;
 * - une arbalète perce ce qui arrête les flèches, et s'apprend en un mois ; mais elle tire une fois quand l'arc tire six fois ;
 * - une cotte de mailles arrête presque toutes les lames et presque aucun carreau. Elle coûte un hiver de forge ;
 * - la poudre ne demande ni force ni années : un bâton à feu perce tout ce qui se porte, et un canon ce qui se bâtit ;
 * - une arquebuse a une crosse et une détente : on vise, et cela s'apprend en quelques semaines. Un mousquet perce la meilleure armure à cent pas ;
 *   il faut une minute pour recharger, sauf si l'on tire par rangs, chacun son tour (le feu roulant). Un pistolet se tient d'une main, à cheval ;
 * - une cuirasse de cuir mange des peaux, un char beaucoup de bois, deux chevaux et des roues : peu de gens en ont ;
 * - les flèches et les pierres volent avant le choc, les boucliers en arrêtent, et des lances serrées
 *   arrêtent les chevaux ;
 * - qui s'enfuit jette ce qui le ralentit : le vainqueur ramasse.
 */
export interface Kit {
  spears: number;
  bows: number;
  slings: number;
  shields: number;
  armour: number;
  /** Chars de guerre : deux chevaux et deux hommes chacun. */
  chariots: number;
  crossbows: number;
  mail: number;
  /** Bâtons à feu, et canons (six personnes et deux chevaux chacun). */
  guns: number;
  cannons: number;
  /** Arquebuses, mousquets et pistolets (voir firearms.ts). */
  arquebuses: number;
  muskets: number;
  pistols: number;
}
export type Piece = keyof Kit;
export const PIECES: Piece[] = ['spears', 'bows', 'slings', 'shields', 'armour', 'chariots', 'crossbows', 'mail', 'guns', 'cannons', 'arquebuses', 'muskets', 'pistols'];
export const noKit = (): Kit => ({ spears: 0, bows: 0, slings: 0, shields: 0, armour: 0, chariots: 0, crossbows: 0, mail: 0, guns: 0, cannons: 0, arquebuses: 0, muskets: 0, pistols: 0 });
/** Un objet, plusieurs objets. */
export const PIECE_NAMES: Record<Piece, [string, string]> = {
  spears: ['lance', 'lances'],
  bows: ['arc', 'arcs'],
  slings: ['fronde', 'frondes'],
  shields: ['bouclier', 'boucliers'],
  armour: ['cuirasse', 'cuirasses'],
  chariots: ['char', 'chars'],
  crossbows: ['arbalète', 'arbalètes'],
  mail: ['cotte de mailles', 'cottes de mailles'],
  guns: ['bâton à feu', 'bâtons à feu'],
  cannons: ['canon', 'canons'],
  arquebuses: ['arquebuse', 'arquebuses'],
  muskets: ['mousquet', 'mousquets'],
  pistols: ['pistolet', 'pistolets'],
};

export function freshArms() {
  return {
    kit: noKit(),
    /** Part des chasseurs qui ont vraiment leur lance, leur arc (0..1). */
    speared: 1,
    bowed: 1,
    kitTold: 0,
  };
}

export const CREW = 2;
export const TEAM = 2;
const ROUND = 10;
/** Ce que coûte un objet : du bois (en charges), des peaux. */
const COST: Record<Piece, { wood: number; hides: number }> = {
  spears: { wood: 0.1, hides: 0 },
  bows: { wood: 0.1, hides: 0 },
  slings: { wood: 0, hides: 0.05 },
  shields: { wood: 0.3, hides: 0.5 },
  armour: { wood: 0, hides: 1.5 },
  chariots: { wood: 5, hides: 1 },
  crossbows: { wood: 0.3, hides: 0.05 },
  mail: { wood: 0.5, hides: 0 },
  guns: { wood: 0.2, hides: 0 },
  cannons: { wood: 3, hides: 0.5 },
  arquebuses: { wood: 0.3, hides: 0 },
  muskets: { wood: 0.4, hides: 0 },
  pistols: { wood: 0.1, hides: 0 },
};
/** Ce que la forge y met, en parts d'arme. */
export const IRON: Partial<Record<Piece, number>> = { crossbows: 0.3, mail: 3, guns: 0.8, cannons: 14, arquebuses: 0.8, muskets: 1.2, pistols: 0.6 };
/** Ce qui se coule comme une cloche : le bronze fait l'affaire, quand on manque de fer. */
const CAST = new Set<Piece>(['guns', 'cannons']);
/** Coule du bronze ; faux s'il n'y a pas assez de cuivre d'avance (ou si le fer ne manque pas). */
function pour(t: Tribe, amount: number): boolean {
  if (t.ores.iron >= amount || t.ores.copper < amount + 5) return false;
  t.ores.copper -= amount;
  return true;
}
/** L'atelier sans lequel on n'en fait pas (voir workshops.ts). */
export const MADE_IN: Partial<Record<Piece, Shop>> = { armour: 'tannerie', crossbows: 'armurerie', mail: 'armurerie', guns: 'fonderie', cannons: 'fonderie', arquebuses: 'fonderie', muskets: 'fonderie', pistols: 'fonderie' };
/** Ce que cent adultes peuvent en faire en dix jours, le soir. */
const PACE: Kit = { spears: 25, bows: 15, slings: 20, shields: 5, armour: 1.5, chariots: 0.3, crossbows: 2.5, mail: 0.6, guns: 1.2, cannons: 0.08, arquebuses: 1.8, muskets: 1.4, pistols: 0.6 };
/** Ce que cent adultes tirent de la mine en dix jours, quand on le leur demande. */
const DIG = 1.2;
/** Ce que dix jours usent. */
const WEAR = 0.01;

const TOLD_SHIELDS = 1;
const TOLD_CHARIOTS = 2;
const TOLD_CROSSBOWS = 4;
const TOLD_CANNONS = 8;
/** Ceux qui servent un canon. */
export const GUNNERS = 6;

/** Craint-elle quelqu'un ? On ne fait pas de boucliers pour chasser. */
const wary = (t: Tribe, tick: number) => t.atWar.length > 0 || tick - t.attackedAt < 24 * 360 * 15;

/** Ce que la tribu voudrait avoir de chaque arme. */
export function armsWanted(p: People, t: Tribe, tick: number): Kit {
  let adults = 0, spears = 0, bows = 0, knights = 0;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 12) continue;
    adults++;
    if (p.know.spear[i] >= KNOWS) spears++;
    if (p.know.bow[i] >= KNOWS) bows++;
    if (p.job[i] === Job.Knight) knights++;
  }
  // Environ un adulte sur deux irait se battre.
  const has = (s: string) => t.found.includes(s as Tribe['found'][number]), guns = isVillage(t) && has('matchlock');
  const fighters = 0.5 * adults, war = t.atWar.length > 0, fear = wary(t, tick), village = isVillage(t);
  // Ce que la poudre met au grenier : la fronde et le char d'abord, puis l'arc, l'arbalète et le bouclier. On fait des fusils à la place.
  const old = guns ? t.age : 0, shots = old >= 10 ? 1.7 : 1;
  return {
    spears,
    bows: old >= 11 ? 0 : old >= 10 ? 0.3 * bows : bows,
    slings: old >= 9 ? 0 : t.found.includes('cord') ? (t.herd > 0.1 * t.population ? 0.15 : 0.04) * adults : 0,
    shields: old >= 10 ? 0 : fear && t.fireFirsts & FireFirst.Tool ? (war ? 1 : 0.7) * fighters : village && metalOf(t) ? 0.35 * fighters : 0,
    armour: village && metalOf(t) && t.fireFirsts & FireFirst.Clothes && (fear || t.levy > 0) ? (war ? 0.6 : 0.3) * fighters : 0,
    // Un char est une affaire de chef : il faut des artisans, des chevaux et du grain pour tout cela.
    chariots: t.age < 9 && village && t.found.includes('wheel') && t.found.includes('horse') && ['bronze', 'iron'].includes(metalOf(t)) && (t.levy > 0 || t.city) && !knights ? Math.min(t.horses / 4, fighters / 6) : 0,
    // L'arme des villes et des gens à pied : pas besoin d'années d'entraînement.
    crossbows: old < 10 && village && t.found.includes('crossbow') ? (fear ? 0.35 : t.city ? 0.2 : 0.1) * fighters * (guns ? 0.1 : t.found.includes('powder') ? 0.6 : 1) : 0,
    mail: village && t.found.includes('mail') ? knights + (t.city || war ? (guns ? 0.04 : 0.15) * fighters : 0) : 0,
    guns: village && t.found.includes('powder') && !guns ? (fear ? 0.25 : 0.08) * fighters : 0,
    // Personne n'a besoin d'être né pour cela : un tisserand en fait autant qu'un fils de seigneur.
    arquebuses: guns ? (fear ? 0.35 : 0.15) * fighters * shots * (has('musket') ? 0.5 : 1) : 0,
    muskets: guns && has('musket') ? (fear ? 0.25 : 0.1) * fighters * shots : 0,
    pistols: guns && has('wheellock') ? Math.min(t.horses, knights + 0.04 * fighters) + (t.city ? 2 : 0) : 0,
    // Un canon coûte le fer de cent charrues : c'est l'arme des rois et des villes riches.
    cannons: village && t.found.includes('powder') && (t.city || t.rank === 'royaume') && t.population >= 100 ? Math.min(6, 1 + t.population / (fear ? 90 : 180)) : 0,
  };
}

/** Prend des peaux à ceux qui en ont d'avance, sinon une bête du troupeau. */
function takeHides(p: People, t: Tribe, n: number): boolean {
  if (n <= 0) return true;
  const from = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.hides[i] >= 1 && p.clothes[i] > 0.3);
  if (from.length >= n) {
    for (let k = 0; k < n; k++) p.hides[from[k]] -= 1;
    return true;
  }
  if (t.herd < 0.3 * t.population + 0.5 * n) return false;
  t.herd -= 0.4 * n;
  return true;
}

/** Tous les dix jours : on refait ce qui est usé ou perdu, avec le bois et les peaux du camp. */
export function dailyArms(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id) % ROUND) continue;
    const want = armsWanted(p, t, tick), hands = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 12).length / 100;
    // Ce qui est parti avec l'armée compte : on ne refait pas les lances de ceux qui marchent.
    const out = noKit();
    for (const a of p.armies) if (a.tribe === t.id) for (const k of PIECES) out[k] += a.kit[k];
    if (uniformOf(t)) {
      modernArms(t, out, 100 * hands);
      continue;
    }
    // La mine est à côté, et l'armurier réclame : on y envoie du monde. (Sans cela, les outils et les épées prenaient tout le fer.)
    if (t.lodes.includes('iron') && metalOf(t) === 'iron' && t.ores.iron < 15 && PIECES.some((k) => IRON[k] && want[k] > t.kit[k] + out[k] + 0.5)) t.ores.iron += DIG * hands;
    for (const k of PIECES) {
      t.kit[k] *= want[k] || t.age < 9 ? 1 - WEAR : 0.94;
      let n = Math.min(want[k] - t.kit[k] - out[k], PACE[k] * hands * (t.atWar.length ? 1.5 : 1));
      const shop = MADE_IN[k];
      if (n <= 0 || (shop && !shopWork(t, shop))) continue;
      const c = COST[k], iron = IRON[k];
      if (iron && !(CAST.has(k) && pour(t, n * iron)) && !smelt(t, n * iron)) continue;
      // Une perche se coupe toujours quelque part, mais plus lentement quand le tas est vide.
      if (c.wood && t.wood < n * c.wood) n = k === 'chariots' || k === 'cannons' ? 0 : n * 0.5;
      else t.wood -= n * c.wood;
      const cut = n * c.hides, hides = Math.floor(cut) + (cut % 1 > 0 && rng.chance(cut % 1) ? 1 : 0);
      if (n > 0 && takeHides(p, t, hides)) t.kit[k] += n;
    }
    t.speared = want.spears ? Math.min(1, (t.kit.spears + out.spears) / want.spears) : 1;
    t.bowed = want.bows ? Math.min(1, (t.kit.bows + out.bows) / want.bows) : 1;
    if (t.kit.shields >= 5 && !(t.kitTold & TOLD_SHIELDS)) {
      t.kitTold |= TOLD_SHIELDS;
      chronicle.add(tick, `La tribu ${t.name} tend du cuir sur des cadres de bois : ce sont ses premiers boucliers.`, t.id);
    }
    if (t.kit.crossbows >= 4 && !(t.kitTold & TOLD_CROSSBOWS)) {
      t.kitTold |= TOLD_CROSSBOWS;
      chronicle.add(tick, `Les boulangers et les tisserands de la tribu ${t.name} s'exercent à l'arbalète, le soir, derrière le rempart. Un mois suffit pour savoir s'en servir.`, t.id);
    }
    if (t.kit.cannons >= 1 && !(t.kitTold & TOLD_CANNONS)) {
      t.kitTold |= TOLD_CANNONS;
      const first = !p.tribes.some((o) => o !== t && o.kitTold & TOLD_CANNONS);
      if (first || !bygone(t)) chronicle.add(tick, !first ? `${t.city || `La tribu ${t.name}`} a maintenant ses canons.` : `Ceux qui coulaient des cloches ${t.city ? `à ${t.city}` : `pour la tribu ${t.name}`} en font une couchée, percée d’un petit trou, et la remplissent de poudre. La pierre traverse le mur d’essai, le mur d’après et un poulailler : c’est un canon.`, t.id);
    }
    if (t.kit.chariots >= 2 && !(t.kitTold & TOLD_CHARIOTS)) {
      t.kitTold |= TOLD_CHARIOTS;
      chronicle.add(tick, `Deux roues légères, deux chevaux, un homme qui conduit et un autre qui se bat : la tribu ${t.name} a ses premiers chars de guerre.`, t.id);
    }
  }
}

/** Une nouvelle tribu emporte sa part des armes. */
export function shareArms(from: Tribe, to: Tribe, part: number): void {
  for (const k of PIECES) {
    const n = k === 'chariots' || k === 'cannons' ? 0 : from.kit[k] * part;
    from.kit[k] -= n;
    to.kit[k] += n;
  }
}

/** Ce que n personnes emportent quand elles partent se battre (`sea` : pas de chars dans une pirogue). */
export function takeKit(t: Tribe, n: number, sea: boolean): Kit {
  const chariots = sea ? 0 : Math.floor(Math.min(t.kit.chariots, t.horses / TEAM, n / (2 * CREW)));
  const kit: Kit = { spears: Math.min(n, t.kit.spears), bows: Math.min(0.4 * n, t.kit.bows), slings: Math.min(0.3 * n, t.kit.slings), shields: Math.min(n, t.kit.shields), armour: Math.min(n, t.kit.armour), chariots, crossbows: Math.min(0.35 * n, t.kit.crossbows), mail: Math.min(n, t.kit.mail), guns: Math.min(0.3 * n, t.kit.guns), cannons: Math.floor(Math.min(t.kit.cannons, n / GUNNERS)), arquebuses: Math.min(0.45 * n, t.kit.arquebuses), muskets: Math.min((uniformOf(t) ? 1 : 0.35) * n, t.kit.muskets), pistols: Math.min(0.2 * n, t.kit.pistols) };
  for (const k of PIECES) t.kit[k] -= kit[k];
  return kit;
}

export function addKit(to: Kit, from: Kit, part = 1): void {
  for (const k of PIECES) to[k] += from[k] * part;
}

/** Ôte une part de ces armes et la renvoie. */
export function dropKit(from: Kit, part: number): Kit {
  const out = noKit();
  for (const k of PIECES) (out[k] = from[k] * part), (from[k] -= out[k]);
  return out;
}

const per = (v: number, n: number) => Math.min(1, v / Math.max(1, n));

/** Ce que ces armes ajoutent à n personnes ; des lances en face (0..1) arrêtent une partie des chars. */
export const kitPower = (k: Kit, n: number, pikes = 0): number =>
  n <= 0 ? 1 : 1 + 0.2 * per(k.spears, n) + 0.1 * per(k.bows + 0.6 * k.slings, n) + 0.1 * per(k.crossbows, n) + 0.12 * per(k.guns, n) + 0.22 * per(k.arquebuses, n) + 0.3 * per(k.muskets, n) + 0.15 * per(k.pistols, n) + 0.5 * per(3 * k.cannons, n) + 0.12 * per(k.shields, n) + 0.18 * per(k.armour, n) + 0.35 * per(k.mail, n) + 0.8 * per(CREW * k.chariots, n) * (1 - 0.5 * pikes);

/** Chance qu'un coup ne porte pas : le bouclier d'abord, la cuirasse ou les mailles ensuite. Un carreau d'arbalète (`bolt` : leur part, 0..1) traverse presque tout. */
export const guardOf = (k: Kit, n: number, bolt = 0): number => (0.22 * per(k.shields, n) + 0.13 * per(k.armour, n) + 0.32 * per(k.mail, n)) * (1 - 0.7 * bolt);
/** Ce que portent les balles : le bâton à feu fait surtout peur, l'arquebuse tue, le mousquet tue de loin. */
const shot = (k: Kit) => 1.3 * k.guns + 1.9 * k.arquebuses + 2.7 * k.muskets + 1.1 * k.pistols;
/** Tous ceux qui ont une arme à feu dans les mains. */
export const shooters = (k: Kit) => k.guns + k.arquebuses + k.muskets;
/** Une volée : combien de traits arrivent sur ceux d'en face, à travers leurs boucliers (`drill` : ils tirent par rangs, sans jamais s'arrêter). */
export const volley = (k: Kit, foes: Kit, m: number, drill = false): number => 0.09 * ((k.bows + 0.6 * k.slings + k.chariots) * (1 - 0.55 * per(foes.shields, m)) + 1.1 * k.crossbows * (1 - 0.15 * per(foes.shields, m)) + shot(k) * (drill ? 1.6 : 1) + 5 * k.cannons);
/** La part de ce que rien n'arrête dans une volée : carreaux, balles et boulets. */
export const boltShare = (k: Kit): number => {
  const hard = 1.1 * k.crossbows + shot(k) + 5 * k.cannons;
  return hard / Math.max(0.01, hard + k.bows + 0.6 * k.slings + k.chariots);
};

/** « 12 lances, 3 boucliers » : ce qu'il y a d'entier dans ce lot. */
export function kitWords(k: Kit, metal = 0): string {
  const out = PIECES.filter((x) => k[x] >= 1).map((x) => `${Math.floor(k[x])} ${PIECE_NAMES[x][k[x] >= 2 ? 1 : 0]}`);
  if (metal >= 1) out.unshift(`${Math.floor(metal)} arme${metal >= 2 ? 's' : ''} de métal`);
  return out.length < 2 ? (out[0] ?? '') : `${out.slice(0, -1).join(', ')} et ${out[out.length - 1]}`;
}
