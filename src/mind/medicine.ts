import { CAMP_RADIUS, FireFirst, dist, type People, type Tribe } from '../agents/people';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { KNOWS, learn } from './learning';
import { describeTraits } from './personality';
import { honor } from '../society/prestige';
import { gift } from '../society/figures';

/**
 * Les plantes qui soignent (lois du monde) :
 * - certaines feuilles amères, surtout dans les forêts riches, calment la fièvre et aident les plaies ;
 * - qui en mâche en étant malade ou blessé se sent mieux et peut s'en souvenir ;
 * - qui sait les reconnaître en cueille pour les autres et les soigne au camp ;
 * - ce savoir se montre, se raconte et se perd comme les autres.
 * Rien n'oblige à le découvrir : il faut être malade, cueillir, et le remarquer.
 */

/** Richesse en plantes qui soignent d'une case, 0..1. */
export function herbsAt(world: World, climate: Climate, tile: number): number {
  return (world.plants[tile] / 255) * climate.plants[tile] * (world.wood[tile] > 80 ? 1 : 0.5);
}

/** Quelqu'un qui cueille alors qu'il souffre mâche parfois des feuilles amères : ça fait du bien. */
export function chewHerbs(p: People, i: number, tribe: Tribe, world: World, climate: Climate, tile: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const suffering = p.health[i] > 0 && (p.sick[i] > 0 || p.health[i] < 0.7);
  if (!suffering) return;
  const herbs = herbsAt(world, climate, tile);
  if (!rng.chance(herbs * 0.25)) return;
  p.health[i] = Math.min(1, p.health[i] + 0.05);
  if (p.sick[i] > 0) p.sick[i] = Math.max(0.01, p.sick[i] - 0.15);
  const before = p.kHeal[i];
  // Les curieux remarquent mieux ce qui leur a fait du bien.
  learn(p, i, 'heal', 0.03 + 0.07 * p.curiosity[i]);
  if (before < KNOWS && p.kHeal[i] >= KNOWS && !(tribe.fireFirsts & FireFirst.Heal)) {
    tribe.fireFirsts |= FireFirst.Heal;
    const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
    chronicle.add(tick, `${p.names[i]} (${trait}) remarque que des feuilles amères calment la fièvre et les plaies : la tribu ${tribe.name} a ${p.sex[i] ? 'son premier guérisseur' : 'sa première guérisseuse'}.`, tribe.id);
    honor(p, i, 0.5, p.sex[i] ? 'guérisseur' : 'guérisseuse');
  }
}

/** Une fois par jour : les guérisseurs soignent les malades et les blessés du camp. */
export function dailyMedicine(p: People, chronicle: Chronicle, tick: number, W: number): void {
  for (const t of p.tribes) {
    t.healers = 0;
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    const healers = members.filter((i) => p.kHeal[i] >= KNOWS && p.age[i] >= 14 && p.sick[i] <= 0);
    t.healers = healers.length;
    if (!healers.length) {
      if (t.fireFirsts & FireFirst.Heal && !members.some((i) => p.kHeal[i] >= KNOWS)) {
        t.fireFirsts &= ~FireFirst.Heal;
        chronicle.add(tick, `Plus personne dans la tribu ${t.name} ne connaît les plantes qui soignent.`, t.id);
      }
      continue;
    }
    const patients = members.filter((i) => p.health[i] > 0 && (p.sick[i] > 0 || p.health[i] < 0.6) && dist(p.x[i], p.y[i], t.campX, t.campY, W) < CAMP_RADIUS * 2);
    const care = gift(p, t, 'guerisseur', 0.6);
    let k = 0;
    for (const h of healers) {
      for (let n = 0; n < 3 && k < patients.length; n++, k++) {
        const j = patients[k];
        if (j === h) continue;
        const skill = p.kHeal[h] * care;
        p.health[j] = Math.min(1, p.health[j] + 0.06 * skill + 0.02);
        if (p.sick[j] > 0) p.sick[j] = Math.max(0.01, p.sick[j] - 0.1 * skill);
        learn(p, h, 'heal', 0.004);
        honor(p, h, 0.02);
        if (!(t.fireFirsts & FireFirst.Healed)) {
          t.fireFirsts |= FireFirst.Healed;
          chronicle.add(tick, `Pour la première fois, ${p.names[h]} soigne ${p.names[j]} avec des plantes : la tribu ${t.name} prend soin de ses malades.`, t.id);
        }
      }
    }
  }
}
