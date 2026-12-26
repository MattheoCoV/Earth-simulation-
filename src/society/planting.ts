import { dist, tileAt, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { atWar } from './diplomacy';
import { honor } from './prestige';

/**
 * Planter des arbres que l'on ne verra pas grands.
 *
 * Lois du monde :
 * - personne ne plante tant qu'il suffit de tendre le bras pour avoir du bois. L'idée vient à ceux qui l'ont vu reculer, qui savent déjà
 *   qu'une graine pousse, et à qui il reste assez de pain pour penser à leurs petits-enfants ;
 * - une branche de saule ou de peuplier, enfoncée dans la terre humide, prend racine. Une haie garde les jeunes pousses des chèvres ;
 * - cela demande du travail à l'automne et au printemps, tous les ans, et ne rend rien avant longtemps ;
 * - l'habitude passe d'un village à l'autre, et se perd quand le bois revient ou quand on a trop faim.
 *
 * Caton l'écrivait au IIe siècle avant notre ère : planter des ormes et des peupliers au bord des chemins et des champs, des boutures de
 * peuplier là où la terre est humide. Et : planter ne demande pas que l'on y pense, mais qu'on le fasse.
 */
export function freshPlanting() {
  return {
    /** À quel point on y a pris l'habitude de replanter (0..1), où l'on plante en ce moment, et les heures passées depuis un mois. */
    planting: 0,
    grove: null as [number, number] | null,
    saplings: 0,
    plantTold: 0,
  };
}
export type PlantingState = ReturnType<typeof freshPlanting>;

const TOLD_FIRST = 1;
const TOLD_BACK = 2;
/** Ce que rapporte une heure de plantation, en points de forêt (255 : une case couverte d'arbres). */
const YIELD = 1 / 70;
/** Jusqu'où l'on plante autour du village. */
const REACH = 3;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Plante-t-on en cette saison ? Ni dans la terre gelée, ni en plein été. */
export const plantingSeason = (warmth: number) => warmth > 2 && warmth < 19;

/** Est-ce son tour ? Quelques-uns y vont chaque jour, pas toute la ville à la fois. */
export const plantsToday = (t: Tribe, i: number, day: number): boolean => hash(i, Math.floor(day)) < 0.04 + 0.08 * t.planting;

/** Ce qu'il dit en plantant. */
export const plantWords = (p: People, i: number): string =>
  p.age[i] >= 55 ? `plante des arbres ${p.sex[i] ? 'qu’il' : 'qu’elle'} ne verra pas grands` : p.age[i] < 14 ? 'tient les jeunes plants bien droits' : i % 2 ? 'enfonce des branches de saule dans la terre humide' : 'plante de jeunes arbres et les entoure d’épines';

/** Une fois par mois, dans chaque village (après la coupe, voir forest.ts). */
export function monthlyPlanting(p: People, t: Tribe, world: World, warmth: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const forest = (world.forest ??= world.wood.slice()), W = world.width;
  const need = clamp01(1.4 * (0.6 - t.nearWood)) * clamp01(3 * t.bare), fed = t.grain + t.store > 6 * t.population;
  if (!t.planting) {
    if (need < 0.1 || !fed) return;
    const taught = p.tribes.find((o) => o !== t && o.population > 0 && o.planting > 0.35 && (t.relations[o.id] ?? -1) > 0.15 && !atWar(t, o) && dist(t.campX, t.campY, o.campX, o.campY, W) < 14);
    const who = elder(p, t);
    if (who < 0 || !rng.chance((taught ? 0.08 : 0.02 * (p.curiosity[who] + p.generosity[who])) * (0.5 + need))) return;
    t.planting = 0.15;
    if (t.plantTold & TOLD_FIRST) return;
    t.plantTold |= TOLD_FIRST;
    if (taught && p.tribes.filter((o) => o.plantTold & TOLD_FIRST).length > 4) return;
    honor(p, who, 0.4, 'a appris aux siens à replanter');
    const he = p.sex[who] ? 'il' : 'elle';
    chronicle.add(
      tick,
      taught
        ? `Chez leurs amis de la tribu ${taught.name}, des gens de la tribu ${t.name} ont vu des enfants arroser de jeunes arbres. ${p.names[who]} rapporte des boutures, et l'on plante à son tour.`
        : `${p.names[who]}, ${Math.floor(p.age[who])} ans, enfonce des branches de saule et de peuplier là où il ne restait que des souches ${t.city ? `autour de ${t.city}` : `autour du village de la tribu ${t.name}`}. On lui dit qu'${he} ne verra jamais ces arbres. ${he === 'il' ? 'Il' : 'Elle'} répond que ${p.sex[who] ? 'son grand-père' : 'sa grand-mère'} ne lui avait pas laissé que des souches.`,
      t.id,
    );
  }
  const before = t.planting;
  t.planting = clamp01(t.planting + (fed ? 0.04 * (need > 0.05 || t.bare > 0.15 ? 1 - t.planting : -t.planting) : -0.06));
  if (t.planting < 0.02) return void Object.assign(t, { planting: 0, grove: null, saplings: 0 });
  if (before >= 0.3 && t.bare < 0.2 && t.nearWood > 0.6 && !(t.plantTold & TOLD_BACK)) {
    t.plantTold |= TOLD_BACK;
    chronicle.add(tick, `Les arbres que les anciens de la tribu ${t.name} ont plantés donnent de l'ombre. Les enfants y grimpent, et l'on y ramasse son fagot sans marcher une demi-journée.`, t.id);
  }
  // Ce que l'on a planté ce mois-ci prend, si la terre n'est ni gelée ni brûlante.
  let left = t.saplings * YIELD * (0.6 + 0.4 * clamp01(warmth / 10));
  t.saplings = 0;
  const cx = Math.floor(t.campX), cy = Math.floor(t.campY), here = tileAt(world, t.campX, t.campY), spots: [number, number][] = [];
  for (let dy = -REACH; dy <= REACH; dy++)
    for (let dx = -REACH; dx <= REACH; dx++) {
      const y = cy + dy, i = y * W + ((((cx + dx) % W) + W) % W);
      if (y < 0 || y >= world.height || i === here || forest[i] < 40 || world.wood[i] >= forest[i] || Math.hypot(dx, dy) > REACH) continue;
      const h = p.land ? p.land.holder(i) : -1;
      if (h < 0 || h === t.id) spots.push([i, ((forest[i] - world.wood[i]) / forest[i]) / (1 + Math.hypot(dx, dy))]);
    }
  const sum = spots.reduce((s, [, w]) => s + w, 0);
  for (const [i, w] of spots) world.wood[i] = Math.min(forest[i], world.wood[i] + Math.floor((left * w) / sum + rng.next()));
  // Chaque année à peu près, on commence un autre coin.
  if (!t.grove || rng.chance(0.08) || dist(t.grove[0], t.grove[1], t.campX, t.campY, W) > 3) t.grove = nook(t, world, rng);
}

/** Quelqu'un d'âgé, qui a connu la forêt et qui sait semer. */
function elder(p: People, t: Tribe): number {
  let best = -1, most = 0;
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i] || p.age[i] < 42 || p.kSow[i] < KNOWS) continue;
    const w = p.curiosity[i] + p.generosity[i] + 0.01 * p.age[i];
    if (w > most) (most = w), (best = i);
  }
  return best;
}

/** Un coin nu, derrière les derniers champs, où des arbres ont déjà poussé. */
function nook(t: Tribe, world: World, rng: Rng): [number, number] | null {
  const water = waterways(world), forest = world.forest ?? world.wood;
  // Au milieu des derniers champs ou juste derrière (voir render/fields.ts), sans que le chemin prenne la journée.
  const edge = t.reach + 0.15 + Math.min(0.6, 0.03 * Math.sqrt(t.tilled));
  let best: [number, number] | null = null, top = 0;
  for (let k = 0; k < 24; k++) {
    const a = rng.next() * Math.PI * 2, r = edge + 0.4 * rng.next(), x = t.campX + Math.cos(a) * r, y = t.campY + Math.sin(a) * r;
    if (y < 1 || y > world.height - 1 || water.inSea(x, y) || water.isWet(x, y, 0.08)) continue;
    const i = tileAt(world, x, y), s = ((forest[i] - world.wood[i]) / 255) * (water.isWet(x, y, 0.35) ? 1.4 : 1);
    if (forest[i] >= 40 && s > top) (top = s), (best = [((x % world.width) + world.width) % world.width, y]);
  }
  return best;
}

/** De jeunes arbres à dessiner : où, et combien. */
export const groveView = (t: Tribe): { x: number; y: number; n: number } | null => (t.grove && t.planting > 0.05 ? { x: t.grove[0], y: t.grove[1], n: Math.round(8 + 46 * t.planting) } : null);
