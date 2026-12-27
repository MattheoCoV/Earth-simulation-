import { VEINS } from '../veins/kinds';
import { shortName } from '../events/nations';
import { SEAMS, STUFF } from '../modern/stuff';
import type { TribeView } from '../agents/people';
import { elide } from '../core/french';
import type { TieView } from '../society/diplomacy';
import { rankTitle } from '../society/crown';
import type { FaithView } from '../society/faith';
import { MARKS } from '../society/money';
import { ORE_NAMES } from '../society/ores';
import { specialty } from './trade';

/**
 * Les cartes à thème : la même planète, mais le paysage s'efface pour ne montrer qu'une chose.
 * - territoires : qui tient quelles terres, chaque tribu à sa couleur ;
 * - diplomatie : qui est allié, en guerre, ami ou méfiant (tout le monde, ou vu par une seule tribu) ;
 * - royaumes : chaque royaume a sa couleur, chacun de ses duchés une nuance ;
 * - ages : où en est chaque tribu, de la pierre taillée à la Renaissance.
 * - monnaies : avec quoi l'on paie, et jusqu'où circulent les pièces d'une cité.
 * - religions : le dieu ou la parole que suit chaque village ;
 * - produits : ce que chaque pays fait de mieux, et le chemin que cela parcourt ;
 * - connu : ce que les marins ont vu du monde, et le parchemin vide autour (voir chart.ts) ;
 * - ressources : où dorment le cuivre, l'étain, le fer et le sel, et qui en tire quelque chose.
 */
export type MapMode = 'normal' | 'territoires' | 'diplomatie' | 'royaumes' | 'ages' | 'monnaies' | 'religions' | 'produits' | 'ressources' | 'connu';
export type Status = TieView['status'];
export type Rgb = [number, number, number];

export const MAP_MODES: { id: MapMode; label: string; icon: string }[] = [
  { id: 'normal', label: 'Paysage', icon: 'mountain' },
  { id: 'territoires', label: 'Territoires', icon: 'flag' },
  { id: 'diplomatie', label: 'Diplomatie', icon: 'handshake' },
  { id: 'royaumes', label: 'Royaumes', icon: 'crown' },
  { id: 'ages', label: 'Âges', icon: 'milestone' },
  { id: 'monnaies', label: 'Monnaies', icon: 'coins' },
  { id: 'religions', label: 'Religions', icon: 'landmark' },
  { id: 'produits', label: 'Produits', icon: 'amphora' },
  { id: 'ressources', label: 'Ressources', icon: 'pickaxe' },
  { id: 'connu', label: 'Monde connu', icon: 'compass' },
];

export const STATUS_COLOR: Record<Status, Rgb> = {
  'en guerre': [226, 92, 66],
  rivale: [214, 122, 58],
  suzeraine: [222, 178, 92],
  vassale: [198, 140, 60],
  liguée: [104, 172, 214],
  alliée: [120, 196, 104],
  amicale: [176, 208, 190],
  méfiante: [230, 170, 70],
  neutre: [150, 142, 128],
};
export const STATUS_ORDER: Status[] = ['en guerre', 'rivale', 'suzeraine', 'vassale', 'liguée', 'alliée', 'amicale', 'méfiante', 'neutre'];
/** La tribu qui regarde, et celles qu'elle n'a jamais rencontrées. */
export const SELF_COLOR: Rgb = [241, 232, 216];
export const UNKNOWN_COLOR: Rgb = [92, 86, 78];
/** Sans tribu choisie, les terres d'une tribu libre restent neutres : ce sont les liens qu'on regarde. */
const PLAIN_COLOR: Rgb = [170, 158, 138];

/** Un seul ton, du sombre au clair : plus c'est clair, plus la tribu est avancée. */
export const AGE_COLORS: Rgb[] = [
  [118, 72, 52],
  [142, 86, 56],
  [164, 102, 58],
  [186, 118, 60],
  [206, 138, 64],
  [223, 160, 78],
  [236, 184, 106],
  [246, 210, 148],
  [251, 228, 182],
  [255, 250, 236],
  // Après la Renaissance : du crème vers le bleu.
  [226, 236, 230],
  [188, 218, 220],
  [148, 197, 208],
  [110, 171, 197],
  [82, 141, 185],
  [78, 110, 176],
  [104, 86, 172],
];

/** Avec quoi l'on paie, tant qu'on n'utilise pas de pièces : l'argent pesé, ou le troc. */
export const SILVER_COLOR: Rgb = [206, 212, 216];
export const BARTER_COLOR: Rgb = [128, 112, 92];

/** À partir de cette part de ses gens, une religion est celle du village (voir society/faith.ts). */
const FAITHFUL = 0.35;
const faithWords = (f: FaithView) => (f.form === 'dieu' ? f.name : `parole de ${f.name}`);

/** Les religions suivies, la plus répandue d'abord. */
export function faithZones(tribes: TribeView[]): { name: string; from: TribeView; users: number }[] {
  const out = new Map<number, { name: string; from: TribeView; users: number }>();
  for (const t of tribes) {
    const f = t.population > 0 ? t.faiths[0] : undefined;
    if (!f || f.share < FAITHFUL) continue;
    const z = out.get(f.id) ?? { name: faithWords(f), from: tribes[f.from], users: 0 };
    z.users++;
    out.set(f.id, z);
  }
  return [...out.values()].sort((a, b) => b.users - a.users);
}

/** Les monnaies qui circulent, la plus répandue d'abord : la cité qui les frappe, et les villages qui s'en servent. */
export function coinZones(tribes: TribeView[]): { from: TribeView; users: TribeView[] }[] {
  const out = new Map<number, TribeView[]>();
  for (const t of tribes) if (t.population > 0 && t.money.coin >= 0) out.set(t.money.coin, [...(out.get(t.money.coin) ?? []), t]);
  return [...out].map(([id, users]) => ({ from: tribes[id], users })).sort((a, b) => b.users.length - a.users.length);
}

/** Sans tribu choisie : un domaine prend la couleur de celle qui le commande, les tribus libres restent neutres. */
function realmColor(tribes: TribeView[], t: TribeView): Rgb {
  let top = t;
  for (let k = 0; k < tribes.length && top.realm?.overlord >= 0; k++) top = tribes[top.realm.overlord];
  return top !== t || t.realm?.vassals.length ? top.color : PLAIN_COLOR;
}

const mix = (c: Rgb, to: Rgb, k: number): Rgb => c.map((v, i) => Math.round(v + (to[i] - v) * k)) as Rgb;
/** Le domaine du roi garde sa couleur ; chaque grand vassal, avec les siens, en prend une nuance. */
export function crownColorOf(tribes: TribeView[], t: TribeView): Rgb {
  let top = t, branch = t;
  for (let k = 0; k < tribes.length && top.realm.overlord >= 0; k++) (branch = top), (top = tribes[top.realm.overlord]);
  if (top === t) return t.realm.vassals.length ? t.color : PLAIN_COLOR;
  const k = top.realm.vassals.indexOf(branch.id);
  return mix(top.color, k % 2 ? [255, 250, 240] : [40, 32, 26], 0.22 + 0.14 * (Math.floor(k / 2) % 3));
}

/** Les royaumes et les empires, le plus grand d'abord, avec leurs grands vassaux. */
export function crowns(tribes: TribeView[]): { top: TribeView; size: number; great: TribeView[] }[] {
  const count = (t: TribeView): number => t.realm.vassals.reduce((s, id) => s + count(tribes[id]), 1);
  return tribes
    .filter((t) => t.population > 0 && t.realm.overlord < 0 && t.realm.vassals.length)
    .map((top) => ({ top, size: count(top), great: top.realm.vassals.map((id) => tribes[id]).sort((a, b) => count(b) - count(a)) }))
    .sort((a, b) => b.size - a.size);
}

/** « Empire de Brolgat », « Royaume de Nou », ou simplement le nom de la tribu. */
export const realmTitle = (t: TribeView) =>
  elide(t.realm?.empire ? `Empire de ${t.realm.empire}` : t.realm?.kingdom ? (t.polity.rule === 'chef' ? `Royaume de ${shortName(t)}` : `République de ${t.city || t.name}`) : rankTitle(t.realm?.rank ?? '', shortName(t)));

/** Plus on trouve de belles choses à son marché, plus une tribu est claire. */
export const comfortColor = (comfort: number): Rgb => {
  const k = Math.min(1, comfort / 0.6);
  return [BARTER_COLOR[0] + 118 * k, BARTER_COLOR[1] + 96 * k, BARTER_COLOR[2] + 24 * k].map(Math.round) as Rgb;
};

/** La couleur des terres de chaque tribu vivante, selon la carte. */
export function landColors(mode: MapMode, tribes: TribeView[], focus: number, ages: string[]): Map<number, Rgb> {
  const out = new Map<number, Rgb>();
  const seen = new Map(focus >= 0 ? (tribes[focus]?.ties ?? []).map((t) => [t.id, t.status] as const) : []);
  for (const t of tribes) {
    if (t.population <= 0) continue;
    let c = t.color;
    if (mode === 'ages') c = AGE_COLORS[Math.min(AGE_COLORS.length - 1, Math.max(0, ages.indexOf(t.age)))];
    else if (mode === 'monnaies') c = t.money.coin >= 0 ? tribes[t.money.coin].color : t.money.weighed ? SILVER_COLOR : BARTER_COLOR;
    else if (mode === 'religions') c = t.faiths[0]?.share >= FAITHFUL ? tribes[t.faiths[0].from].color : BARTER_COLOR;
    else if (mode === 'royaumes') c = crownColorOf(tribes, t);
    else if (mode === 'produits') c = t.id === focus ? SELF_COLOR : comfortColor(t.goods.comfort);
    else if (mode === 'ressources') c = t.id === focus ? SELF_COLOR : PLAIN_COLOR;
    else if (mode === 'diplomatie') {
      const s = seen.get(t.id);
      c = focus < 0 ? realmColor(tribes, t) : t.id === focus ? SELF_COLOR : s ? STATUS_COLOR[s] : UNKNOWN_COLOR;
    }
    out.set(t.id, c);
  }
  return out;
}

/** Ce qu'on écrit à côté d'une tribu, selon la carte. */
export function tribeTag(mode: MapMode, tribes: TribeView[], focus: number): (t: TribeView) => string {
  if (mode === 'territoires') return (t) => `${shortName(t)} · ${t.land} case${t.land > 1 ? 's' : ''}`;
  if (mode === 'ages') return (t) => `${shortName(t)} · ${t.age}`;
  if (mode === 'religions') return (t) => `${shortName(t)} · ${t.faiths[0]?.share >= FAITHFUL ? elide(faithWords(t.faiths[0])) : 'ses esprits'}`;
  if (mode === 'monnaies') return (t) => `${shortName(t)} · ${t.money.coin >= 0 ? MARKS[t.money.mark].name.replace('la pièce ', '') : t.money.weighed ? 'argent pesé' : 'troc'}`;
  if (mode === 'produits')
    return (t) => {
      const own = specialty(t, tribes);
      return own ? `${shortName(t)} · ${own}` : shortName(t);
    };
  if (mode === 'ressources')
    return (t) => {
      const rich = tribes.length && t.veins.rows.filter((r) => r.dug > 0).map((r) => VEINS[r.kind].name);
      if (rich && rich.length) return `${shortName(t)} · ${rich.slice(0, 3).join(', ')}`;
      const short = t.veins.rows.filter((r) => r.supply < 0.4).map((r) => VEINS[r.kind].name);
      if (short.length) return `${shortName(t)} · sans ${short.slice(0, 2).join(' ni ')}`;
      const has = [...t.stock.lodes.map((o) => ORE_NAMES[o]), ...SEAMS.filter((s) => (t.modern.made[s] ?? 0) > 0).map((s) => STUFF[s].the.replace(/^(le |la |l’)/, ''))];
      return has.length ? `${shortName(t)} · ${has.join(', ')}` : shortName(t);
    };
  if (mode === 'royaumes') return realmTitle;
  if (mode === 'diplomatie') {
    if (focus < 0) return realmTitle;
    const seen = new Map((tribes[focus]?.ties ?? []).map((t) => [t.id, t.status] as const));
    return (t) => (t.id === focus || !seen.has(t.id) ? shortName(t) : `${shortName(t)} · ${seen.get(t.id)}`);
  }
  return (t) => `${shortName(t)} · ${t.population}`;
}

export interface TiePair {
  a: TribeView;
  b: TribeView;
  status: Status;
}

/** Les liens de pouvoir d'abord, puis du plus froid au plus chaud : quand deux tribus ne se voient pas du même œil, on garde l'avis le plus froid. */
const COLDEST: Status[] = ['en guerre', 'rivale', 'suzeraine', 'vassale', 'liguée', 'méfiante', 'neutre', 'amicale', 'alliée'];

/**
 * Les liens à dessiner, une fois par paire de tribus vivantes : guerres et alliances, et si on le
 * demande (weak) les amitiés et les méfiances. Avec une tribu choisie, seulement les siens, vus par elle.
 */
export function tiePairs(tribes: TribeView[], weak: boolean, focus = -1): TiePair[] {
  const out = new Map<string, TiePair>();
  for (const a of tribes) {
    if (!a.population || (focus >= 0 && a.id !== focus)) continue;
    for (const { id, status } of a.ties) {
      const b = tribes[id];
      if (!b?.population) continue;
      const key = a.id < id ? `${a.id}-${id}` : `${id}-${a.id}`;
      const had = out.get(key);
      if (!had || COLDEST.indexOf(status) < COLDEST.indexOf(had.status)) out.set(key, { a, b, status });
    }
  }
  // Quand deux empires se battent, leurs vassaux se battent aussi : un seul trait, entre celles qui commandent, au lieu de cent.
  const topOf = (t: TribeView) => {
    for (let k = 0; k < tribes.length && t.realm?.overlord >= 0 && tribes[t.realm.overlord]; k++) t = tribes[t.realm.overlord];
    return t;
  };
  const followers = ({ a, b, status }: TiePair) => {
    if (focus >= 0 || status !== 'en guerre') return false;
    const A = topOf(a), B = topOf(b);
    return (A !== a || B !== b) && A.ties.some((t) => t.id === B.id && t.status === 'en guerre');
  };
  return [...out.values()].filter((p) => p.status !== 'neutre' && !followers(p) && (weak || (p.status !== 'amicale' && p.status !== 'méfiante')));
}

/** Au-delà, la carte devient une pelote : on ne trace plus que l'essentiel. */
const CROWDED = 24;
/**
 * Ce que l'on trace quand aucune tribu n'est choisie. Tant que le monde est petit, tout. Quand soixante villages ont chacun dix amis,
 * seulement les guerres, les rivalités, et ce qui lie entre elles les plus grandes tribus libres (avec leurs vassales).
 */
export function mainTies(pairs: TiePair[], tribes: TribeView[], most = 8): TiePair[] {
  if (pairs.length <= CROWDED) return pairs;
  const folk = (t: TribeView, deep = 0): number => t.population + (deep > 6 ? 0 : t.realm.vassals.reduce((s, id) => s + (tribes[id] ? folk(tribes[id], deep + 1) : 0), 0));
  const great = new Set(tribes.filter((t) => t.population > 0 && t.realm.overlord < 0).map((t) => [folk(t), t] as const).sort((a, b) => b[0] - a[0]).slice(0, most).map(([, t]) => t.id));
  return pairs.filter((p) => p.status === 'en guerre' || p.status === 'rivale' || (great.has(p.a.id) && great.has(p.b.id)));
}

/** Les tribus qui vivent dans la même région, de proche en proche (la planète fait le tour), les plus grands groupes d'abord. */
export function regions(tribes: TribeView[], W: number, reach = 12): TribeView[][] {
  const left = tribes.filter((t) => t.population > 0);
  const out: TribeView[][] = [];
  while (left.length) {
    const group = [left.shift()!];
    for (let k = 0; k < group.length; k++)
      for (let j = left.length - 1; j >= 0; j--) {
        const dx = Math.abs(group[k].campX - left[j].campX);
        if (Math.hypot(Math.min(dx, W - dx), group[k].campY - left[j].campY) <= reach) group.push(...left.splice(j, 1));
      }
    out.push(group.sort((a, b) => b.population - a.population));
  }
  return out.sort((a, b) => b.length - a.length || b[0].population - a[0].population);
}
