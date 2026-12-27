import type { TribeView } from '../agents/people';
import type { CityKind, Level } from './city-shapes';

/**
 * Les réserves d'une ville renouvelée, telles qu'on les voit dans sa cour : chaque matière a ses places, et chaque place se remplit par quarts.
 * Ce que l'on montre suit les vrais chiffres à un huitième de place près (voir tests/renewed-town.test.ts).
 */
/** Les matières de l'industrie qui s'entassent dehors ; le reste (drap, remèdes, puces…) est sous clef. */
export const HEAVY = ['charbon', 'fonte', 'acier', 'ciment', 'petrole', 'machines'] as const;
export type Heavy = (typeof HEAVY)[number];
export type Store = 'wood' | 'stone' | 'clay' | 'copper' | 'tin' | 'iron' | 'salt' | 'jars' | 'hides' | 'tools' | 'arms' | Heavy;
export interface Bay {
  store: Store;
  kind: CityKind;
  level: Level;
}
export interface Reserve {
  store: Store;
  have: number;
  /** Ce que tiennent toutes ses places. */
  room: number;
  bays: Bay[];
}

const PILES: Record<Store, string> = { wood: 'tasbois', stone: 'taspierre', clay: 'tasargile', copper: 'tascuivre', tin: 'tasetain', iron: 'tasfer', salt: 'tassel', jars: 'jarres', hides: 'peaux', tools: 'outils', arms: 'armes', charbon: 'tascharbon', fonte: 'tasfonte', acier: 'tasacier', ciment: 'tasciment', petrole: 'futs', machines: 'machines' };

/** Une matière dans `bays` places qui tiennent chacune `unit` : pleines d'abord, puis une entamée, puis des vides. */
export function fill(store: Store, have: number, bays: number, unit: number): Reserve {
  return {
    store, have, room: bays * unit,
    bays: Array.from({ length: bays }, (_, k) => {
      const level = Math.round(Math.max(0, Math.min(1, have / unit - k)) * 4) as Level;
      return { store, kind: `${PILES[store]}${level}` as CityKind, level };
    }),
  };
}
/** Ce que dit un tas : la quantité que l'œil peut lire. */
export const shown = (r: Reserve) => (r.bays.reduce((m, b) => m + b.level / 4, 0) * r.room) / Math.max(1, r.bays.length);

/** Une contenance ronde, pour que le stock tienne dans `most` places. */
function unitFor(have: number, least: number, most: number): number {
  let unit = least;
  for (const step of [2, 2.5, 2]) if (have > unit * most) unit *= step;
  while (have > unit * most) unit *= 2;
  return unit;
}
/** Places d'une réserve dont on connaît le but : une par centaine de charges, quatre au plus. */
const placesFor = (goal: number) => Math.max(1, Math.min(3, Math.ceil(goal / 120)));

/** Tout ce que la ville garde dans sa cour, dans l'ordre où on le range. */
export function reserves(t: Pick<TribeView, 'stock' | 'population' | 'modern'>): Reserve[] {
  const s = t.stock, out: Reserve[] = [];
  for (const k of ['wood', 'stone', 'clay'] as const) {
    const { have, goal } = s.materials[k], room = Math.max(goal, have, 1), n = placesFor(goal);
    if (goal > 0 || have >= 1) out.push(fill(k, have, n, room / n));
  }
  for (const k of ['iron', 'copper', 'tin', 'salt'] as const) {
    const have = s.ores[k];
    // Un coffre vide se voit aussi : c'est ce qui manque à la forge.
    if (have < 1 && s.missing !== k) continue;
    const unit = unitFor(have, 50, 2);
    out.push(fill(k, have, have > unit ? 2 : 1, unit));
  }
  const own = (k: Store, have: number, each: number) => {
    const room = Math.max(1, each * t.population);
    if (have >= 1) out.push(fill(k, have, 1, Math.max(room, have)));
  };
  // Depuis les machines, le charbon, l'acier et le pétrole passent devant ; une pénurie se voit à sa place vide.
  for (const k of HEAVY) {
    const have = t.modern.stock[k] ?? 0, short = t.modern.lack.includes(k);
    if (have < 1 && !short) continue;
    const unit = unitFor(have, k === 'machines' ? 10 : 50, 2);
    out.push(fill(k, have, have > unit ? 2 : 1, unit));
  }
  own('jars', s.jars, 5), own('hides', s.hides, 1), own('tools', s.spareTools, 0.5), own('arms', s.armsHome, 0.4);
  return out;
}

/** Le grenier, par quarts : au-delà de plein, le surplus est mal abrité, mais il reste plein. */
export const grainLevel = (t: Pick<TribeView, 'stock'>) => Math.round(Math.max(0, Math.min(1, t.stock.grainFull)) * 4) as Level;
