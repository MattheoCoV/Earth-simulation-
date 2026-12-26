import type { People, Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';
import { linesOf } from '../modern/lines';
import { useOf } from '../modern/state';
import { isVillage } from './cohesion';

/**
 * Le rang d'un lieu : ce que l'on répond quand un voyageur demande « c'est grand, là-bas ? ».
 * Rien ne le décide d'avance : il se lit chaque mois dans le nombre de gens, le marché, les murs, les usines et les lignes.
 * Une ville peut donc aussi redescendre, et la chronique le dit.
 */
export interface Rank {
  id: string;
  /** « un bourg », puis « bourg de la tribu X ». */
  name: string;
  /** En dessous, on n'y pense pas ; une fois acquis, on le garde jusqu'à un cinquième de monde en moins. */
  from: number;
  /** Ce qu'il faut d'autre que du monde. */
  ok: (p: People, t: Tribe) => boolean;
  /** La toute première fois sur la planète, puis les suivantes ('' : on n'en parle plus). */
  first?: (place: string, n: number) => string;
  again?: (place: string, n: number) => string;
}

const up = (s: string) => s[0].toUpperCase() + s.slice(1);

export const RANKS: readonly Rank[] = [
  { id: 'camp', name: 'un camp', from: 0, ok: () => true },
  { id: 'hameau', name: 'un hameau', from: 0, ok: (_, t) => isVillage(t) },
  { id: 'village', name: 'un village', from: 60, ok: (_, t) => isVillage(t) },
  {
    id: 'bourg', name: 'un bourg', from: 140, ok: (_, t) => isVillage(t) && (t.market >= 0.08 || t.wall >= 0.4 || t.hall >= 0.7),
    first: (c, n) => `On ne connaît plus tout le monde ${c}. ${n} personnes, une rue où l’on vend, un endroit où l’on se réunit : ce n’est plus un village, c’est un bourg, et les enfants des hameaux y vont comme on va voir la mer.`,
  },
  { id: 'cite', name: 'une cité', from: 0, ok: (_, t) => t.city !== '' },
  {
    id: 'grandecite', name: 'une grande cité', from: 500, ok: (_, t) => t.city !== '' && t.market >= 0.08,
    first: (c, n) => `${n} personnes vivent maintenant à ${c}. On peut y marcher tout un matin sans croiser un visage connu, et cela effraie les vieux autant que cela attire les jeunes.`,
  },
  {
    id: 'industrielle', name: 'une ville industrielle', from: 160, ok: (_, t) => t.city !== '' && useOf(t, 'usine') > 0.25 && t.modern.staff > 0.08 * t.population,
    first: (c) => `Le matin, à ${c}, c’est le sifflet qui réveille la ville, et non plus le coq. On dit désormais « le quartier des usines » comme on disait « le champ du bas ». C’est la première ville industrielle.`,
    again: (c) => `${up(c)} vit maintenant au bruit de ses machines : une ville industrielle de plus.`,
  },
  {
    id: 'metropole', name: 'une métropole industrielle', from: 800, ok: (p, t) => t.city !== '' && useOf(t, 'dynamo') > 0.3 && t.modern.staff > 0.1 * t.population && linesOf(p, t).filter((l) => l.built >= 1 && !l.cut).length >= 2,
    first: (c, n) => `Les trains du matin déversent à ${c} des gens qui n’y dorment pas. ${n} habitants, des lumières jusqu’à l’horizon, un air qui gratte la gorge et du travail pour qui en veut : le monde a sa première métropole.`,
    again: (c) => `On ne sait plus dire où ${c} commence. C’est devenu une métropole.`,
  },
  {
    id: 'moderne', name: 'une ville moderne', from: 160, ok: (_, t) => t.city !== '' && useOf(t, 'television') > 0.35 && useOf(t, 'dynamo') > 0.6 && t.modern.level > 0.35,
    first: (c) => `De l’eau chaude au robinet, un écran dans la pièce, une voiture en bas : à ${c}, les enfants demandent comment on faisait avant, et ne croient pas la réponse.`,
  },
  {
    id: 'villemonde', name: 'une ville-monde', from: 900, ok: (p, t) => t.city !== '' && useOf(t, 'internet') > 0.35 && t.modern.level > 0.45 && linesOf(p, t).filter((l) => l.built >= 1 && !l.cut).length >= 3,
    first: (c) => `Il est toujours l’heure de quelque chose, à ${c} : on y dîne quand d’autres s’y lèvent, et l’on y entend toutes les langues dans le même ascenseur. Des gens qui n’y sont jamais venus en connaissent les rues.`,
    again: (c) => `${up(c)} compte maintenant parmi les villes dont toute la planète connaît le nom.`,
  },
];
export const rungOf = (id: number): Rank => RANKS[Math.max(0, Math.min(RANKS.length - 1, id))];

const BOURG = RANKS.findIndex((r) => r.id === 'bourg');

export const freshStature = () => ({
  /** Rang du lieu (dans RANKS), depuis quand, et le plus haut jamais tenu. -1 : pas encore regardé (une vieille planète n'annonce rien). */
  stature: -1,
  statureAt: 0,
  heyday: 0,
  /** Depuis quand elle ne mérite plus son rang (-1 : elle le mérite). */
  waning: -1,
});
export type StatureState = ReturnType<typeof freshStature>;

/** Le rang que ce lieu mérite aujourd'hui. */
export function statureOf(p: People, t: Tribe): number {
  for (let k = RANKS.length - 1; k > 0; k--) {
    const r = RANKS[k];
    if (t.population >= r.from * (t.stature >= k ? 0.8 : 1) && r.ok(p, t)) return k;
  }
  return 0;
}

const TWO_YEARS = 2 * 360 * 24;
/** Une fois par mois : monte-t-on, descend-on ? Il faut deux ans pour redescendre : un siège ou une grève n'efface pas une ville. */
export function dailyStature(p: People, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) if (t.population > 0 && (day + t.id * 11) % 30 === 0) monthlyStature(p, t, chronicle, tick);
}
export function monthlyStature(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const now = statureOf(p, t), was = t.stature;
  if (was < 0) return void ((t.stature = t.heyday = now), (t.statureAt = tick));
  if (now >= was) t.waning = -1;
  if (now === was) return;
  const place = t.city || `chez la tribu ${t.name}`;
  if (now > was) {
    const known = p.tribes.some((o) => o.heyday >= now), r = RANKS[now];
    t.stature = now;
    t.statureAt = tick;
    if (now <= t.heyday) return;
    t.heyday = now;
    const text = known ? r.again?.(place, t.population) : r.first?.(place, t.population);
    if (text) chronicle.add(tick, text, t.id);
    return;
  }
  if (t.waning < 0) t.waning = tick;
  if (tick - t.waning < TWO_YEARS) return;
  t.stature = now;
  t.statureAt = tick;
  t.waning = -1;
  if (was < BOURG || was - now < 2) return;
  const [article, ...what] = RANKS[was].name.split(' ');
  chronicle.add(tick, `C’était ${article} ${what.join(' ')}. ${t.city ? `À ${t.city}` : up(place)}, il reste ${t.population} personnes dans des rues faites pour bien plus. On ferme les volets des maisons vides, l’herbe pousse entre les pavés, et les voyageurs disent maintenant « ${RANKS[now].name} ».`, t.id);
}
