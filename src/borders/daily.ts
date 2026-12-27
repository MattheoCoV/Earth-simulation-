import { Action, dist, leaderOf, tileAt, type People, type Tribe } from '../agents/people';
import { localHour } from '../climate/sun';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, worthTelling } from '../events/news';
import { rivalry } from '../modern/concert';
import { bygone } from '../modern/state';
import { isBound } from '../society/bondage';
import { isVillage } from '../society/cohesion';
import { allied, atWar, avgHunger, balance } from '../society/diplomacy';
import { figureOf } from '../society/figures';
import type { Material } from '../society/materials';
import { markets, usesCoin } from '../society/money';
import { yardOf } from '../modern/edifices';
import { countryAt } from '../society/monuments';
import { isOutlaw } from '../society/outlaws';
import { will } from '../society/polity';
import { netOf, roadBetween, sameRealm } from '../society/realm';
import { between } from '../society/rivals';
import { isAway } from '../society/roamers';
import { wayTo } from '../society/seafaring';
import { holdLand } from '../society/territory';
import { Job } from '../society/trades';
import { routeTo } from '../society/war';
import type { Stuff } from '../modern/ids';
import { direct } from '../world/network';
import { landPath } from '../world/paths';
import { roadPath } from '../world/roads';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { atPost, bestRank, nameOf, ofPost, RANKS, SPOTS } from './ranks';
import { scene } from './scenes';
import { abandon, awake, crewOf, note, postsOf, sendHome, type Post, type Why } from './state';

/**
 * Les frontières gardées.
 *
 * Lois du monde :
 * - on ne bâtit pas une tour parce que l'on en a les moyens, mais parce que quelqu'un, en face, ne nous laisse pas dormir : une rivale, un
 *   vieux compte, un voisin qui a grandi trop vite, ou sa tour à lui ;
 * - elle se dresse sur la route par où l'on viendrait, au bout des terres, au sec et si possible sur une hauteur ;
 * - ceux qui y vivent sont de vrais habitants. Ils manquent aux champs, ils mangent, et l'on vient les relever deux ou trois fois par an ;
 * - une tour n'arrête pas une armée. Elle la voit, elle allume son feu, et elle lui prend quelques jours (voir road.ts) ;
 * - quand plus personne ne fait peur, on oublie de relever les gardes. Puis on oublie la tour, et les chèvres la trouvent.
 */
const YEAR = 360 * TICKS_PER_DAY, DAY = TICKS_PER_DAY;
/** À partir de quelle peur on bâtit, et en dessous de quoi l'on dort. */
const AFRAID = 0.3, ASLEEP = 0.12;
const FOLK = 60;
/** Jusqu'où l'on se méfie, en cases. */
const FAR = 24;
/** Combien de temps on garde une frontière où il ne se passe plus rien. */
const HABIT = 7 * YEAR;
const RELIEF = 130 * DAY;
/** Entre deux petites nouvelles des frontières. */
const HUSH = 25 * DAY;
/** Ce que dure une ruine, en années, selon ce que c'était. */
const LASTS = [6, 90, 80, 120, 30];
const MOST_RUINS = 30;

const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** Combien de tours elle peut faire vivre. */
const room = (t: Tribe) => Math.min(5, 1 + Math.floor(t.population / 260));

/** Ce qui empêche une ville de dormir, et à quel point (0 : rien, 1 : tout le temps). */
export interface Worry {
  why: Why;
  over: number;
  f: number;
}
/** Ce que T craint d'un voisin. */
export function fear(p: People, T: Tribe, O: Tribe, W: number, tick: number): Worry | null {
  const r = T.relations[O.id];
  if (O === T || O.population <= 0 || r === undefined || !isVillage(O)) return null;
  const near = between(p, T, O), kin = sameRealm(p, T, O);
  // Sous une même couronne, on ne craint que sa rivale. On ne se fera pas la guerre ; mais on aime savoir qui passe.
  if ((kin || allied(T, O)) && (near?.heat ?? 0) < 0.3) return null;
  const heat = Math.max(near?.heat ?? 0, rivalry(p, T, O)?.heat ?? 0);
  const f = Math.max(atWar(T, O) ? 0.9 : 0, 0.75 * heat) + 0.5 * Math.max(0, -r) + 0.3 * Math.min(1, balance(T, O).grief)
    + (O.veins.aim[T.id] !== undefined ? 0.2 : 0) + (tick - T.attackedAt < 12 * YEAR ? 0.12 : 0) + Math.min(0.15, 0.05 * Math.max(0, O.population / T.population - 1))
    // Une frontière entre deux pays qui se connaissent mal.
    + (!kin && T.age >= 6 && r < 0.35 ? 0.2 : 0)
    // La tour d'en face n'est là que pour voir la nôtre. On dit la même chose de l'autre côté.
    + (p.borders.list.some((o) => o.tribe === O.id && o.over === T.id && o.fallen < 0) ? 0.14 : 0);
  const why = heat > 0.3 ? 'rivale' : 'voisin', most = f * wary(p, T);
  // Si peu qu'on en dormirait même porte à porte : inutile de chercher par où il viendrait.
  if (most < ASLEEP) return { why, over: O.id, f: Math.max(0, 0.6 * most) };
  const d = wayTo(p, T, O, W);
  return d > FAR ? null : { why, over: O.id, f: clamp(most * clamp(1.25 - d / 28, 0.4, 1)) };
}
const wary = (p: People, t: Tribe) => 0.7 + 0.6 * will(p, t).caution;
/** Tout ce qui l'inquiète, le pire d'abord. */
export function worries(p: People, t: Tribe, W: number, tick: number): Worry[] {
  const out: Worry[] = [];
  for (const key in t.relations) {
    const w = p.tribes[Number(key)] && fear(p, t, p.tribes[Number(key)], W, tick);
    if (w && w.f > 0.02) out.push(w);
  }
  // Une ville qui vit de la mer veut savoir ce qui en vient : des pirates, des inconnus, ou des sardines.
  if (t.harbour >= 0 && t.port >= 0.5 && t.age >= 6) out.push({ why: 'cote', over: -1, f: clamp((0.2 + 0.02 * Math.min(6, t.ships) + 0.6 * t.preyed + (t.city ? 0.06 : 0)) * wary(p, t)) });
  if (t.outlaws.length) out.push({ why: 'route', over: -1, f: clamp((0.3 + 0.05 * t.robbed) * (t.kindly ? 0.7 : 1.1) * wary(p, t)) });
  return out.sort((a, b) => b.f - a.f || a.over - b.over);
}
const same = (o: Post, w: Worry) => (w.over >= 0 ? o.over === w.over : o.why === w.why);

/** Une fois par jour. */
export function dailyBorders(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const B = p.borders;
  for (const o of B.list) if (o.fallen < 0) daily(p, o, rng, tick);
  if (!B.open) return void (openBook(p, world, rng, tick), (B.open = true));
  for (const t of p.tribes) {
    if ((day + t.id * 11) % 30 !== 7) continue;
    if (t.population <= 0) {
      for (const o of postsOf(p, t)) abandon(p, o, tick);
      continue;
    }
    const own = postsOf(p, t), builds = t.population >= FOLK && t.age >= 4 && isVillage(t) && t.besieged < 0;
    if (!own.length && !builds) continue;
    const all = worries(p, t, world.width, tick);
    for (const o of own) month(p, o, t, all, world, rng, chronicle, tick);
    if (builds) found(p, t, all, world, rng, chronicle, tick);
  }
  if (day % 30 === 11) {
    B.list = B.list.filter((o) => o.fallen < 0 || tick - o.fallen < LASTS[o.rank] * YEAR);
    const ruins = B.list.filter((o) => o.fallen >= 0);
    if (ruins.length > MOST_RUINS) B.list = B.list.filter((o) => o.fallen < 0 || !ruins.slice(0, ruins.length - MOST_RUINS).includes(o));
  }
  if (day % 5 === 3) scene(p, world, rng, chronicle, tick);
}

/** Une planète d'avant ouvre son livre : les tours que l'on y aurait déjà bâties sont là, avec leurs gardes, et personne n'en fait une nouvelle. */
function openBook(p: People, world: World, rng: Rng, tick: number): void {
  const list = p.tribes.filter((t) => t.population >= FOLK && t.age >= 4 && isVillage(t) && t.besieged < 0).map((t) => ({ t, w: worst(p, t, worries(p, t, world.width, tick)) })).filter((o) => o.w && o.w.f >= AFRAID).sort((a, b) => b.w!.f - a.w!.f);
  for (const { t, w } of list.slice(0, 12)) {
    const at = site(p, world, t, w!, rng), rank = bestRank(t);
    if (!at || rank < 0) continue;
    const o = raise(p, t, w!, at, rank, world, rng, tick - 4 * YEAR);
    o.built = 1;
    crew(p, o, t, rng, tick);
    for (const i of o.men) (p.x[i] = p.targetX[i] = o.x), (p.y[i] = p.targetY[i] = o.y);
  }
}

/** Ce qui l'inquiète le plus, et qu'aucune de ses tours ne regarde encore. */
const worst = (p: People, t: Tribe, all: Worry[]): Worry | null => {
  const own = postsOf(p, t);
  return all.find((w) => !own.some((o) => same(o, w))) ?? null;
};

const pays = (t: Tribe, rank: number, take = false): boolean => {
  const { cost, stuff } = RANKS[rank];
  if (!take) return (Object.keys(cost) as Material[]).every((k) => t[k] >= cost[k]!) && (Object.keys(stuff) as Stuff[]).every((k) => t.modern.stock[k] >= stuff[k]!);
  for (const k of Object.keys(cost) as Material[]) t[k] -= cost[k]!;
  for (const k of Object.keys(stuff) as Stuff[]) t.modern.stock[k] -= stuff[k]!;
  return true;
};

/** Faut-il une tour de plus ? */
function found(p: People, t: Tribe, all: Worry[], world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (postsOf(p, t).length >= room(t) || leaderOf(p, t) < 0) return;
  const w = worst(p, t, all);
  if (!w || w.f < AFRAID || !rng.chance(0.25 * w.f) || avgHunger(p, t) > 0.45) return;
  // Si la pierre manque, on bâtit en bois : c'est toujours mieux que de regarder depuis son lit.
  let rank = bestRank(t);
  while (rank >= 0 && !pays(t, rank)) rank--;
  if (rank < 0) return;
  const at = site(p, world, t, w, rng);
  if (!at) return;
  pays(t, rank, true);
  const W = world.width, ruin = p.borders.list.find((o) => o.fallen >= 0 && o.rank > 0 && o.rank < 4 && dist(o.x, o.y, at[0], at[1], W) < 1.3 && clear(p, o.x, o.y, W, o)), first = !p.borders.list.length && p.borders.next === 1;
  let o: Post, again = 0;
  if (ruin) {
    // Les pierres sont déjà là-haut : il n'y a qu'à les remettre les unes sur les autres.
    (o = ruin), (again = Math.max(1, Math.round((tick - ruin.fallen) / YEAR)));
    Object.assign(o, { tribe: t.id, why: w.why, over: w.over, rank: Math.max(rank, 1), built: 0.45, began: tick, men: [], relief: tick, calm: -1, fallen: -1, lit: -1, foe: -1, toll: 0, last: tick });
    note(o, 'repris', tick, t.id, again);
  } else {
    o = raise(p, t, w, at, rank, world, rng, tick);
    note(o, 'bati', tick, w.over, rank);
  }
  crew(p, o, t, rng, tick);
  // Une vigie de plus au bord de l'eau ne fait pas les nouvelles ; une tour devant chez une rivale, si.
  if (!first && (!worthTelling(p, t) || tick - p.borders.told < (w.over < 0 ? 8 : 1) * HUSH)) return;
  p.borders.told = tick;
  const O = p.tribes[w.over] ?? null, n = nameOf(o), chief = p.names[leaderOf(p, t)], men = o.men.length;
  if (!O && !again) return void chronicle.add(tick, w.why === 'cote' ? anew(p, 'tour-cote', [
    `Sur le dernier rocher avant l’eau, ${the(t)} installe ${count(men)} personnes et un feu : ${n}. Elles doivent crier deux mots différents, l’un pour les voiles, l’autre pour les sardines. On craint surtout de se tromper de mot.`,
    `${cap(the(t))} veut savoir ce qui vient de la mer avant que cela n’arrive. ${cap(count(men))} personnes iront vivre ${atPost(o)}, avec du vent, du bois sec, et une vue que personne ne leur envie en février.`,
    `« On ne voit rien, d’ici, que de l’eau. » C’est justement ce que l’on demande. ${cap(the(t))} bâtit ${n}, et le premier soir, on y compte onze voiles, une baleine et beaucoup trop d’étoiles.`,
  ]) : anew(p, 'tour-route', [
    `Encore une mule rentrée sans son marchand. ${cap(the(t))} plante ${n} au bord de la route, là où les arbres se serrent. Les brigands ont trouvé cela très contrariant : ${count(men)} paires d’yeux, et un cor.`,
    `${cap(the(t))} bâtit ${n} à la lisière. On coupe aussi les arbres sur dix pas de chaque côté de la route. Les marchands sifflent de nouveau en passant, un peu trop fort.`,
  ]), t.id);
  const face = O ?? t;
  chronicle.add(tick, first ? `${chief} ne dort plus depuis trois nuits, et regarde du côté ${towards(face)}. Au bout des terres de ${the(t)}, on monte quatre troncs, un plancher et un tas de bois sec : ${n}. ${cap(count(men))} personnes iront y vivre, pour que toutes les autres puissent dormir.`
    : again ? anew(p, 'tour-reprise', [
      `Depuis ${again} ans, il n’y avait plus ${atPost(o)} que des orties et une chouette. ${cap(the(t))} y remonte une échelle, un toit et du bois sec : on veut revoir la route ${towards(face)}. La chouette a déménagé d’un étage.`,
      `${cap(the(t))} rallume le feu ${ofPost(o)}, éteint depuis ${again} ans. Sous la mousse, on retrouve un banc, et des bâtons gravés que quelqu’un comptait encore.`,
    ])
    : rank === 0 ? anew(p, 'tour-guet', [
      `${cap(the(t))} dresse une plate-forme au bout de ses terres, du côté ${towards(face)}. C’est ${n} : ${count(men)} personnes, un chien, et du bois sec que l’on n’a pas le droit de brûler pour se chauffer.`,
      `On tire au sort qui ira. ${cap(the(t))} veut des yeux ${atPost(o)}, là où la route arrive ${from(face)}. ${cap(count(men))} noms sortent du pot, et trois mères disent du mal du pot.`,
      `« Et s’ils viennent la nuit ? » demande un enfant. Personne n’avait de réponse. Un mois plus tard, ${the(t)} a ${n}, face ${towardsTo(face)}, et la réponse est un feu.`,
    ])
    : rank === 1 ? anew(p, 'tour-pierre', [
      `${cap(the(t))} commence ${n}, au bout de ses terres. La porte est au premier étage : quand on n’attend personne, on remonte l’échelle. On n’attend personne ${from(face)}, et surtout pas la nuit.`,
      `Des pierres, de la chaux, et ${count(men)} volontaires que l’on a un peu aidés à l’être. ${cap(the(t))} élève ${n}, d’où l’on voit la route ${towards(face)} jusqu’au dernier tournant.`,
      `Les maçons de ${the(t)} montent ${n}, et saluent de la main ceux d’en face, qui les regardent faire. ${cap(the(face))} ne salue pas.`,
    ])
    : rank === 2 ? anew(p, 'tour-redoute', [
      `De loin, on dirait une taupinière. De près, ce sont des murs bas, de la terre par-dessus et des canons : ${the(t)} creuse ${n}, sur la route ${towards(face)}.`,
      `Un ingénieur trace une étoile dans l’herbe avec de la ficelle, et regarde ${the(face)} par-dessus son épaule. Ce sera ${n}. On prévient les vaches.`,
    ])
    : rank === 3 ? anew(p, 'tour-fort', [
      `Trois étages, tous vers le bas. ${cap(the(t))} coule ${n} dans le béton, face ${towardsTo(face)} : une coupole, des couchettes, une cuisine, et une horloge, parce que là-dessous on ne sait plus s’il fait jour.`,
      `Officiellement, on construit un réservoir d’eau. Il a des créneaux. ${cap(the(t))} achève de couler ${n}, et ${the(face)} demande poliment à combien de litres.`,
    ])
    : anew(p, 'tour-radar', [
      `Une assiette de fer tourne au bout des terres de ${the(t)}, jour et nuit. ${cap(n)} voit passer les avions, l’orage et les canards. On apprend vite à reconnaître les canards.`,
      `${cap(the(t))} allume ${n}. Dans une pièce sans fenêtre, ${count(men)} personnes regardent un trait vert faire le tour d’un écran, du côté ${towards(face)}, et boivent trop de café.`,
    ]), t.id);
}
/** « d’Olroshol », « de la tribu X » ; la chronique met la ville à la place de la tribu. */
const from = (O: Tribe) => `de chez ${the(O)}`;
const towards = (O: Tribe) => `de ${the(O)}`;
const towardsTo = (O: Tribe) => `à ${the(O)}`;
const WORDS = ['zéro', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize'];
export const count = (n: number) => WORDS[n] ?? `${n}`;

function raise(p: People, t: Tribe, w: Worry, at: [number, number], rank: number, world: World, rng: Rng, tick: number): Post {
  const o: Post = { id: p.borders.next++, tribe: t.id, why: w.why, over: w.over, x: at[0], y: at[1], rank, spot: spotName(p, world, at, rng), built: 0, began: tick, men: [], relief: tick, calm: -1, fallen: -1, lit: -1, foe: -1, toll: 0, last: tick, past: [] };
  p.borders.list.push(o);
  return o;
}
function spotName(p: People, world: World, [x, y]: [number, number], rng: Rng): string {
  const shore = [[2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx, dy]) => world.elevation[tileAt(world, x + dx, clamp(y + dy, 0, world.height - 1))] < 0);
  const used = new Set(p.borders.list.map((o) => o.spot)), own = SPOTS[shore ? 'cote' : countryAt(world, x, y)], free = own.filter((n) => !used.has(n)), rest = free.length ? free : Object.values(SPOTS).flat().filter((n) => !used.has(n));
  return rest.length ? rest[rng.int(rest.length)] : own[rng.int(own.length)];
}

// --- Où ? ---

/** Les routes qui partent de chez elle, point par point : on se met au bord, pas dessus. */
function lanes(p: People, world: World, t: Tribe): [number, number][] {
  const W = world.width, net = netOf(p, W), out: [number, number][] = [];
  for (const o of p.tribes) if (o !== t && o.population > 0 && dist(o.campX, o.campY, t.campX, t.campY, W) < 14 && roadBetween(t, o) && direct(net, t.id, o.id))
    for (const q of roadPath(...((t.id < o.id ? [t, o] : [o, t]) as [Tribe, Tribe]), W, waterways(world))) if (dist(q[0], q[1], t.campX, t.campY, W) < 6) out.push(q);
  return out;
}
/** L'aqueduc, à peu près : il serpente un peu autour de cette ligne (voir render/canals.ts). */
function underArches(t: Tribe, x: number, y: number, W: number): boolean {
  const s = t.springAt;
  if (!s || t.aqueduct <= 0) return false;
  const dx = x - t.campX - Math.round((x - t.campX) / W) * W, dy = y - t.campY, long = Math.hypot(s.x, s.y) || 1, along = (dx * s.x + dy * s.y) / long;
  return along > 0 && along < long + 0.3 && Math.abs(dy * s.x - dx * s.y) / long < 0.42;
}
/** Rien d'autre n'est bâti là, et l'on n'est pas dans la cour de quelqu'un. */
function clear(p: People, x: number, y: number, W: number, self: Post | null = null): boolean {
  const far = (o: { x: number; y: number }, r: number) => dist(o.x, o.y, x, y, W) >= r;
  return p.tribes.every((t) => t.population <= 0 || (dist(t.campX, t.campY, x, y, W) >= t.reach + 0.85 && t.farms.every((f) => far(f, 0.6)) && t.hamlets.every((h) => far(h, 0.45))))
    && p.monuments.every((m) => far(m, yardOf(m) + 0.24)) && p.lodes.list.every((v) => far(v, 0.5)) && p.borders.list.every((o) => o === self || far(o, o.fallen < 0 ? 0.9 : 0.4));
}

/** Par où ils viendraient, au bout de nos terres, au sec et plutôt en hauteur. */
export function site(p: People, world: World, t: Tribe, w: Worry, rng: Rng): [number, number] | null {
  const W = world.width, waters = waterways(world), O = p.tribes[w.over], least = t.reach + 0.95, most = Math.max(least + 0.8, Math.min(4.8, 1.7 + 0.16 * Math.sqrt(t.population)));
  const pts: { x: number; y: number; d: number }[] = [], held = (x: number, y: number) => p.land?.holder(tileAt(world, x, y)) ?? -1;
  const add = (x: number, y: number) => {
    const d = dist(x, y, t.campX, t.campY, W), h = held(x, y);
    if (d >= least && d <= most && (h < 0 || h === t.id) && (!O || dist(x, y, O.campX, O.campY, W) > O.reach + 0.9)) pts.push({ x: ((x % W) + W) % W, y, d });
  };
  /** Un chemin, pas à pas. */
  const along = (way: (readonly [number, number, boolean])[]) => {
    for (let k = 1; k < way.length; k++) {
      const [ax, ay] = way[k - 1], [bx, by, sea] = way[k], dx = bx - ax - Math.round((bx - ax) / W) * W, n = Math.max(1, Math.ceil(Math.hypot(dx, by - ay) / 0.2));
      if (!sea) for (let j = 0; j < n; j++) add(ax + (dx * j) / n, ay + ((by - ay) * j) / n);
    }
  };
  if (w.why === 'cote') {
    // Un cap plutôt qu'un fond de baie : plus il y a d'eau autour, mieux on voit.
    for (let k = 0; k < 90; k++) {
      const a = (k / 90) * Math.PI * 2;
      for (let d = least; d <= most; d += 0.2) if (waters.inSea(t.campX + Math.cos(a) * (d + 0.45), t.campY + Math.sin(a) * (d + 0.45))) { add(t.campX + Math.cos(a) * d, t.campY + Math.sin(a) * d); break; }
    }
  } else if (w.why === 'route') {
    if (t.den < 0) return null;
    along([[(t.den % W) + 0.5, Math.floor(t.den / W) + 0.5, false], [t.campX, t.campY, false]]);
  } else {
    const lane = routeTo(p, world, O, t);
    if (lane && !lane.path.some((s) => s.air)) along(lane.path.map((s) => [s.x, s.y, s.sea] as const));
    if (!pts.length) along(landPath(world, O.campX, O.campY, t.campX, t.campY).map(([x, y]) => [x, y, false] as const));
  }
  if (!pts.length) return null;
  const roads = lanes(p, world, t), away = pts.reduce((a, b) => (b.d > a.d ? b : a)).d;
  let best: [number, number] | null = null, top = -1e9;
  for (let k = 0; k < 90; k++) {
    const c = pts[rng.int(pts.length)], a = rng.next() * Math.PI * 2, r = 0.15 + 0.6 * rng.next(), x = (((c.x + Math.cos(a) * r) % W) + W) % W, y = c.y + Math.sin(a) * r;
    if (y < 2 || y > world.height - 2) continue;
    const i = tileAt(world, x, y), h = held(x, y);
    if (world.elevation[i] < 0 || (h >= 0 && h !== t.id) || [0.17, 0.27, 0.36].some((r) => waters.afloat(x, y, r)) || !clear(p, x, y, W) || underArches(t, x, y, W) || roads.some(([a2, b2]) => dist(a2, b2, x, y, W) < 0.24)) continue;
    let s = clamp((world.elevation[i] - world.elevation[tileAt(world, c.x, c.y)]) / 500, -0.4, 0.4) - 0.5 * r;
    if (w.why === 'cote') for (let q = 0; q < 12; q++) s += waters.inSea(x + 0.55 * Math.cos(q * 0.5236), y + 0.55 * Math.sin(q * 0.5236)) ? 0.09 : 0;
    else s -= 0.5 * (w.why === 'route' ? Math.abs(c.d - least - 0.4) : away - c.d);
    if (s > top) (top = s), (best = [x, y]);
  }
  return best;
}

// --- Qui y va ? ---

/** Peut-on l'envoyer là-bas, ou l'y laisser ? */
const able = (p: People, t: Tribe, i: number) => p.alive[i] === 1 && p.tribe[i] === t.id && p.army[i] < 0 && p.pregnantSince[i] < 0 && i !== t.chief && i !== t.ruler && !isAway(t, i) && !isOutlaw(t, i) && !isBound(p, i) && !p.joust[i];

/** On complète l'équipe : ceux dont c'est le métier, puis des bras qui n'en ont pas. */
function crew(p: People, o: Post, t: Tribe, rng: Rng, tick: number, wanted = RANKS[o.rank].men, leaving = 0): void {
  const most = Math.floor(0.05 * t.population) + 1 - t.posted.length + leaving, n = Math.min(most, wanted - o.men.length);
  if (n <= 0) return;
  const members = p.members[t.id] ?? [], nursing = new Set<number>(), open = bygone(t) && t.age >= 14;
  for (const i of members) if (p.alive[i] && p.age[i] < 4) nursing.add(p.mother[i]);
  const like = (i: number) => (p.job[i] === Job.Soldier ? 1.6 : p.job[i] === Job.Knight ? 0.4 : p.job[i] === Job.Guard ? 1 : 0) - (p.partner[i] >= 0 ? 0.5 : 0) - 0.4 * p.caution[i] + 0.9 * rng.next();
  const list = members.filter((i) => able(p, t, i) && !t.posted.includes(i) && p.age[i] >= 17 && p.age[i] < 44 && p.health[i] > 0.65 && p.sick[i] <= 0 && p.caution[i] < 0.75 && !nursing.has(i) && (open || p.sex[i] === 1 || p.job[i] === Job.Guard || p.job[i] === Job.Soldier)
    && (!p.job[i] || p.job[i] === Job.Guard || p.job[i] === Job.Soldier || p.job[i] === Job.Knight) && !((figureOf(p, i)?.rank ?? 0) > 1)).map((i) => [like(i), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of list.slice(0, n)) {
    o.men.push(i);
    t.posted.push(i);
    p.post[i] = -1;
    p.homeward.delete(i);
  }
  // La ou le plus respecté commande.
  o.men.sort((a, b) => p.prestige[b] - p.prestige[a] || a - b);
  if (o.relief <= tick) o.relief = tick + RELIEF;
}

/** Une journée : on mange, on bâtit, et l'on compte qui est encore là. */
function daily(p: People, o: Post, rng: Rng, tick: number): void {
  const t = p.tribes[o.tribe], gone = o.men.filter((i) => !able(p, t, i) || p.health[i] < 0.25 || p.age[i] >= 52);
  if (gone.length) sendHome(p, o, gone);
  if (t.population <= 0) return abandon(p, o, tick);
  const R = RANKS[o.rank], n = o.men.length;
  t.grain = Math.max(0, t.grain - 0.25 * n);
  if (o.built < 1 && n) o.built = Math.min(1, o.built + n / (R.men * R.days));
  if (tick < o.relief || t.besieged >= 0 || o.foe >= 0) return;
  // La relève : les nouveaux arrivent, puis les anciens s'en vont, sauf un, qui explique.
  const old = o.men.slice();
  crew(p, o, t, rng, tick, old.length + R.men, old.length - 1);
  const fresh = o.men.length - old.length, leave = old.slice(1, 1 + fresh);
  for (const i of leave) p.provisions[i] = 1;
  if (leave.length) sendHome(p, o, leave);
  o.relief = tick + RELIEF;
}

// --- Un mois de plus ---

function month(p: People, o: Post, t: Tribe, all: Worry[], world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const O = p.tribes[o.over] ?? null, W = world.width, f = all.find((w) => same(o, w))?.f ?? 0, R = RANKS[o.rank], hungry = avgHunger(p, t) > 0.5;
  o.toll = 0;
  if (hungry && !t.atWar.length) return void sendHome(p, o);
  if (o.men.length < 0.7 * R.men && t.besieged < 0 && !hungry) crew(p, o, t, rng, tick);
  if (awake(o)) {
    if (p.land) holdLand(p.land, world, t.id, tileAt(world, o.x, o.y));
    // En paix, on lève la barrière contre une pièce.
    if (O && o.rank < 4 && usesCoin(p, t) && !atWar(t, O)) {
      const use = markets(p, t).find(([x]) => x === O)?.[1] ?? 0, paid = Math.min(0.01 * O.silver, 0.04 * Math.min(O.population, t.population)) * Math.min(1, use);
      if (paid > 0.05) (O.silver -= paid), (t.silver += paid), (o.toll = Math.round(paid * 10) / 10);
    }
    // Du haut des rochers, on voit la mer changer de couleur : « Les sardines ! »
    if (o.why === 'cote' && o.rank < 3) t.store += 0.35 * Math.min(t.population, 160) * crewOf(o);
  }
  if (f >= ASLEEP) o.calm = -1;
  else if (o.calm < 0) o.calm = tick;
  // Le voisin n'est plus à craindre, mais un autre l'est devenu, du même côté.
  if (o.calm >= 0) {
    const own = postsOf(p, t), w = all.find((x) => x.over >= 0 && !own.some((q) => same(q, x)));
    if (w && w.f >= AFRAID && lineOf(o, p.tribes[w.over], t, W)) return void ((o.over = w.over), (o.why = w.why), (o.calm = -1));
    if (tick - o.calm > (f > 0 ? HABIT : 0.6 * HABIT)) return close(p, o, t, O, chronicle, tick);
  }
  const best = bestRank(t);
  if (best <= o.rank || o.built < 1 || f < 0.2 || tick - o.began < 5 * YEAR || t.atWar.length || o.foe >= 0 || !rng.chance(0.12)) return;
  let rank = best;
  while (rank > o.rank && !pays(t, rank)) rank--;
  if (rank <= o.rank) return;
  pays(t, rank, true);
  const was = nameOf(o), ofWas = ofPost(o), rose = rank;
  Object.assign(o, { rank, built: 0.05, began: tick });
  crew(p, o, t, rng, tick);
  note(o, 'mieux', tick, o.over, rank);
  if (!worthTelling(p, t) || tick - p.borders.told < HUSH) return;
  p.borders.told = tick;
  const now = nameOf(o);
  chronicle.add(tick, rose === 1 ? anew(p, 'tour-mieux1', [
    `${cap(was)} penchait depuis deux hivers. ${cap(the(t))} le remplace par de la pierre : ce sera ${now}. Avec les vieux troncs, les gardes se font des lits.`,
    `On démonte ${was}, planche par planche, et l’on trouve, gravés dessous, les noms de tous ceux qui s’y sont ennuyés. ${cap(the(t))} les fait mettre dans le premier mur ${ofPost(o)}.`,
  ]) : rose === 2 ? anew(p, 'tour-mieux2', [
    `Un seul boulet, pour essayer, et l’on a vu le jour à travers ${was}. ${cap(the(t))} abat ce qui dépasse et entasse de la terre : voici ${now}, beaucoup moins belle, et beaucoup plus difficile à faire tomber.`,
    `${cap(the(t))} coupe ${was} en deux, et garde la moitié du bas. Avec des talus et des canons, cela devient ${now}. Les hirondelles sont très contrariées.`,
  ]) : rose === 3 ? anew(p, 'tour-mieux3', [
    `${cap(the(t))} coule du béton pendant tout un été à la place ${ofWas}. ${cap(now)} ne se voit presque pas, et ne sent pas bon, mais on y a mis l’électricité avant l’école.`,
    `Sous les orties de l’ancien fossé, ${the(t)} creuse trois étages. ${cap(now)} a une coupole, un ascenseur à obus et un chat, qui était là avant tout le monde.`,
  ]) : anew(p, 'tour-mieux4', [
    `${cap(the(t))} perce le toit ${ofWas} pour y poser une antenne. On regarde maintenant plus loin que la route, plus loin que les nuages, et les canons servent de portemanteaux.`,
    `${cap(the(t))} remplace les canons par une assiette qui tourne. Un ancien demande par où l’on tire. On lui explique longtemps. ${cap(now)} écoute, et cela suffit.`,
  ]), t.id);
}
const lineOf = (o: Post, O: Tribe, t: Tribe, W: number) => dist(o.x, o.y, O.campX, O.campY, W) < dist(t.campX, t.campY, O.campX, O.campY, W);

/** On oublie d'envoyer la relève, et personne ne s'en plaint. */
function close(p: People, o: Post, t: Tribe, O: Tribe | null, chronicle: Chronicle, tick: number): void {
  const name = nameOf(o), shut = name.startsWith('la') ? 'fermée' : 'fermé', last = o.men[0] ?? -1, years = Math.max(1, Math.round((tick - (o.past.find((n) => n.what === 'bati' || n.what === 'repris')?.tick ?? o.began)) / YEAR));
  abandon(p, o, tick);
  note(o, 'ferme', tick, o.over, years);
  if (!worthTelling(p, t) || tick - p.borders.told < HUSH) return;
  p.borders.told = tick;
  const far = O ? towards(O) : o.why === 'cote' ? 'de la mer' : 'de la forêt', who = last >= 0 ? p.names[last] : 'Le dernier garde', e = last >= 0 && !p.sex[last] ? 'e' : '';
  chronicle.add(tick, o.rank >= 3 ? anew(p, 'tour-ferme-tard', [
    `On rend les clefs ${ofPost(o)}. En ${years} ans, on y a repoussé surtout l’humidité. ${cap(the(t))} propose d’y faire pousser des champignons, et cette fois tout le monde est d’accord.`,
    `${who} éteint la dernière lampe ${ofPost(o)}, et vérifie trois fois. ${cap(the(t))} n’a plus peur ${far}. On visitera le dimanche, avec un gilet.`,
  ]) : anew(p, 'tour-ferme', [
    `Personne n’est venu relever ${who} ${atPost(o)}. ${last >= 0 && !p.sex[last] ? 'Elle' : 'Il'} a attendu un mois, puis est rentré${e} chez ${the(t)}, un peu vexé${e}. La frontière ${far} est tranquille, et les chèvres ont trouvé l’escalier.`,
    `Chez ${the(t)}, on cherche pourquoi l’on envoyait du pain ${atPost(o)}. Personne ne sait plus. On garde le pain. Voilà ${years} ans que rien n’a bougé du côté ${far}.`,
    `${cap(name)} est ${shut} : les amoureux de ${the(t)} s’y donnaient rendez-vous, et l’échelle ne servait plus qu’à cela. ${who} redescend le dernier fagot, jamais brûlé.`,
  ]), t.id);
}

// --- Heure par heure ---

/** Ce que l'on fait là-haut : le jour, la nuit, et quand on attend son tour. */
const HOURS: { watch: string[]; rest: string[]; night: string }[] = [
  { watch: ['guette la route, assis au bord de la plate-forme', 'compte les corbeaux, et vérifie que ce sont des corbeaux'], rest: ['coupe du bois sec pour le feu d’alarme', 'fait cuire une soupe au pied de l’échelle'], night: 'veille près du tas de bois, une braise à portée de main' },
  { watch: ['regarde la route, appuyé entre deux créneaux', 'fait le tour du haut des murs, encore une fois'], rest: ['remonte de l’eau avec la corde', 'joue aux osselets au premier étage'], night: 'marche en haut des murs, sans lanterne, pour ne pas être vu' },
  { watch: ['regarde la route par une longue-vue', 'compte les boulets, qui n’ont pas bougé depuis hier'], rest: ['graisse un canon qui n’a jamais tiré', 'fait sécher ses bas sur un canon'], night: 'monte la garde sur le talus, le col relevé' },
  { watch: ['regarde dehors par une fente large comme la main', 'note au crayon : « rien à signaler »'], rest: ['joue aux cartes à deux étages sous terre', 'attend le train de la soupe'], night: 'écoute le téléphone, qui ne sonne pas' },
  { watch: ['regarde un trait vert tourner sur un écran', 'appelle la ville pour demander si cet avion est à nous'], rest: ['refait du café', 'dessine des moustaches sur la carte du monde'], night: 'suit des yeux un point vert, qui est sans doute une oie' },
];

export function postHour(p: People, i: number, t: Tribe, W: number, tick: number, hours: number): void {
  const o = p.borders.list.find((x) => x.tribe === t.id && x.men.includes(i));
  if (!o) return;
  const k = o.men.indexOf(i), hour = localHour(tick, o.x, W), light = hour >= 7 && hour < 20, shift = (k + Math.floor(tick / 8)) % 3, asleep = !light && shift !== 0 && o.lit < tick;
  p.hunger[i] = Math.min(p.hunger[i], 0.4);
  p.thirst[i] = Math.min(p.thirst[i], 0.3);
  p.cold[i] = Math.min(p.cold[i], 0.45);
  p.boredom[i] = p.loneliness[i] = 0;
  p.fatigue[i] = asleep ? Math.max(0, p.fatigue[i] - 0.1 * hours) : 0.3;
  let dx = o.x - p.x[i];
  dx -= Math.round(dx / W) * W;
  const far = Math.hypot(dx, o.y - p.y[i]);
  // La relève est encore en route.
  if (far > 0.5) {
    const f = !light ? 0 : Math.min(1, (0.16 * hours) / far);
    p.x[i] = p.targetX[i] = (((p.x[i] + dx * f) % W) + W) % W;
    p.y[i] = p.targetY[i] = p.y[i] + (o.y - p.y[i]) * f;
    p.action[i] = light ? Action.Explore : Action.Sleep;
    p.reason[i] = light ? `monte ${atPost(o)}, un sac sur le dos` : 'dort au bord du chemin, la tête sur son sac';
    return;
  }
  const watch = shift === 0 || (light && k % 2 === 0), a = watch ? k * 2.1 + Math.floor(tick / 3) * 0.6 : k * 2.4 + 0.5, r = o.rank > 1 ? 0.27 + 0.015 * (k % 3) : watch ? 0.15 + 0.02 * (k % 3) : 0.1 + 0.012 * (k % 3), R = HOURS[o.rank];
  p.x[i] = p.targetX[i] = (((o.x + Math.cos(a) * r) % W) + W) % W;
  p.y[i] = p.targetY[i] = o.y + 0.05 + Math.sin(a) * r * 0.75;
  p.action[i] = asleep ? Action.Sleep : o.built < 1 ? Action.Build : watch ? Action.Idle : Action.Socialize;
  p.reason[i] = o.foe >= 0 ? `tient ${nameOf(o)}, et ne regarde pas combien ils sont` : o.lit >= tick ? 'jette du bois sur le feu d’alarme' : asleep ? `dort ${atPost(o)}, tout habillé${p.sex[i] ? '' : 'e'}` : o.built < 1 ? `bâtit ${nameOf(o)}` : !light ? R.night : (watch ? R.watch : R.rest)[(k + Math.floor(tick / 48)) % 2];
}
