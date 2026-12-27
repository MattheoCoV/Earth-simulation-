import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { RATION } from '../society/ration';
import { useOf } from './state';

/**
 * Les bêtes des fermes, depuis que l'on sait les nourrir.
 *
 * Lois du monde :
 * - tant qu'une bête vit de l'herbe autour du camp, un village n'en garde que quelques dizaines (voir mind/herd.ts). Le trèfle, le navet
 *   puis le grain que l'on apporte dans l'étable changent tout : aujourd'hui, plus du tiers des céréales du monde nourrit des animaux ;
 * - une bête mange bien plus qu'elle ne rend. On n'en élève donc que si les greniers débordent, et une ville qui a faim les abat ;
 * - du lait et de la viande sur chaque table : les enfants grandissent mieux, et l'on vit mieux ;
 * - tant de bêtes serrées ensemble : une épizootie en emporte la moitié en un hiver (la peste bovine de 1865). Vaccins et remèdes la rendent rare ;
 * - quand la viande pousse dans une cuve, il reste moitié moins de bêtes ; la cuve, elle aussi, boit du sucre de grain ;
 * - avec des années de grain d'avance, on en sème moins : ces terres-là deviennent des prés.
 */

/** Ce que mange une bête par jour, en rations d'une personne, et ce qu'elle en rend en lait et en viande. */
const EATS = 10 * RATION, GIVES = 1.5 * RATION;
/** Au plus, tant de bêtes par habitant. */
export const EACH = 0.35;
/** Ce que la cuve prend de grain par habitant et par jour, et ce qu'elle rend. */
const VAT = 0.5 * RATION, STEAK = 0.2 * RATION;
/** Un pré pour une bête, en terre défrichée (voir fieldMax). */
const MEADOW = 2.2;
/** On sème moins à partir de tant de jours d'avance, et au plus bas après tant d'autres. */
const PLENTY = 600, HOARD = 900;
/** On garde toujours de quoi nourrir les gens ce nombre de jours, et l'on n'élève que les bêtes que l'on nourrira pendant celui-là. */
const KEPT = 250, AHEAD = 180;
/** En dessous, ce n'est pas un élevage : quelques vaches derrière la maison. */
const FEW = 8;

/** Combien de bêtes les fermes savent tenir, avec ce que l'on a appris. */
export function stalls(t: Tribe): number {
  const known = 0.3 * useOf(t, 'selection') + 0.3 * useOf(t, 'engrais') + 0.4 * useOf(t, 'tracteur');
  return EACH * t.population * Math.min(1, known) * (1 - 0.5 * useOf(t, 'cuve'));
}
/** Celles que ses greniers peuvent nourrir. */
const fodder = (t: Tribe) => Math.max(0, t.grain - KEPT * RATION * t.population) / (EATS * AHEAD);

/** À quel point il y a du lait et de la viande sur la table (0..1). La viande de cuve compte aussi. */
export const richTable = (t: Tribe) => (t.modern.open ? Math.min(1, t.modern.cattle / Math.max(1, 0.8 * EACH * t.population) + 0.5 * useOf(t, 'cuve')) : 0);

/** Quelle part de ses champs on sème, quand les greniers débordent. */
export function thrift(t: Tribe): number {
  if (!t.modern.open) return 1;
  return 1 - 0.45 * Math.max(0, Math.min(1, (t.grain / Math.max(1, t.population) / RATION - PLENTY) / HOARD));
}
/** La terre que l'on ne laisse pas retourner en friche : les champs, et les prés des bêtes. */
export const heldLand = (t: Tribe) => t.field + MEADOW * t.modern.cattle;

/** Chaque jour : elles mangent, et elles donnent. */
export function feedCattle(t: Tribe): void {
  const m = t.modern, vats = useOf(t, 'cuve');
  if (vats > 0 && t.grain > KEPT * RATION * t.population) (t.grain -= VAT * vats * t.population), (t.store += STEAK * vats * t.population);
  if (m.cattle <= 0) return;
  // Une ville assiégée ne va plus aux prés : elle mange ses bêtes une par une.
  if (t.besieged >= 0) return butcher(t, 0.03 * m.cattle + 0.2);
  const meal = Math.min(t.grain, EATS * m.cattle);
  t.grain -= meal;
  t.reserved = Math.min(t.reserved, t.grain);
  t.store += GIVES * (meal / EATS);
  if (meal < EATS * m.cattle * 0.99) butcher(t, 0.03 * m.cattle + 0.2);
}
/** Abattues d'un coup, elles donnent trente jours de rations chacune ; tout ne se mange pas à temps. */
function butcher(t: Tribe, n: number): void {
  n = Math.min(n, t.modern.cattle);
  t.modern.cattle -= n;
  t.store += 30 * RATION * n;
  if (t.modern.cattle < 1) t.modern.cattle = 0;
}

/** Chaque mois : on en élève davantage, ou l'on en vend ; et parfois le malheur entre dans l'étable. */
export function raiseCattle(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, goal = t.besieged >= 0 ? 0 : Math.min(stalls(t), fodder(t)), place = t.city || `la tribu ${t.name}`, Place = place[0].toUpperCase() + place.slice(1);
  if (m.cattle < goal) m.cattle = Math.min(goal, 1.06 * m.cattle + 0.04 * goal + 0.5);
  else if (m.cattle > goal) butcher(t, Math.min(m.cattle - goal, 0.12 * m.cattle + 1));
  if (goal <= 0 && m.cattle < FEW) return void (m.cattle = 0);
  if (m.cattle < 4 * FEW) return;
  if (!m.told.includes('etables')) {
    m.told.push('etables');
    chronicle.add(tick, p.tribes.some((o) => o !== t && o.modern.told.includes('etables'))
      ? `${Place} nourrit à son tour ses bêtes à l’étable, et le lait arrive en ville avant le jour.`
      : `Les greniers de ${place} débordent, et il faudrait jeter le grain. On le porte aux bêtes, avec des navets et du foin, dans de longues étables près des fermes. Elles passent l’hiver sans maigrir. Ce matin, pour la première fois, il y a eu du lait pour tous les enfants de la ville.`, t.id);
    return;
  }
  // La maladie des bêtes : rare, et plus rare encore depuis que l'on sait les soigner.
  const cured = 1 - 0.55 * useOf(t, 'microbes') - 0.35 * useOf(t, 'antibiotiques');
  if (!rng.chance(0.0035 * cured * Math.min(1, m.cattle / 150))) return;
  const lost = m.cattle * (0.35 + 0.3 * rng.next());
  m.cattle -= lost;
  chronicle.add(tick, `Une vache tousse, puis dix, puis toute l’étable. Le mal passe de ferme en ferme autour de ${place}, et l’on brûle ${Math.round(lost)} bêtes dans les champs. Le soir, un fermier garde la clé de son étable vide dans la main, et ne sait pas où la poser.`, t.id);
}
