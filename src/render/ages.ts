import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { TechId } from '../modern/ids';
import { network, type Network } from '../world/network';
import type { Kind } from './buildings';
import type { LaterTrade } from './later-shapes';
import type { ModernHeart, ModernHome } from './modern-shapes';

/**
 * Les fermes, les ateliers et les maisons isolées suivent leur âge.
 *
 * Personne ne les compte ni ne les commande : chacun refait sa maison quand le voisin a refait la sienne. Ici, on choisit seulement l'allure
 * d'un bâtiment que d'autres règles ont placé (voir fields.ts et hamlets.ts). Une fois changé, il ne redevient jamais ce qu'il était.
 */
type Step = [era: number, tech: TechId, look: LaterTrade | ModernHome | ModernHeart];
const TODAY: Partial<Record<Kind, Step[]>> = {
  ferme: [[12, 'moissonneuse', 'fermebrique'], [13, 'tracteur', 'fermetole']],
  chasse: [[11, 'manufacture', 'cottage'], [14, 'automobile', 'pavillon']],
  forge: [[12, 'machinesoutils', 'mecanique'], [13, 'automobile', 'garage']],
  armurerie: [[12, 'acier', 'mecanique'], [14, 'beton', 'ateliertole']],
  potier: [[11, 'coke', 'faiencerie'], [14, 'plastique', 'ateliertole']],
  tannerie: [[12, 'chimie', 'megisserie'], [14, 'beton', 'ateliertole']],
  tissage: [[12, 'filature', 'confection'], [14, 'conteneurs', 'ateliertole']],
  brasserie: [[12, 'vapeur', 'brasseriecuivre']],
  fonderie: [[11, 'coke', 'fonderiebrique'], [14, 'beton', 'ateliertole']],
  moulin: [[12, 'usine', 'turbine']],
  marteaux: [[12, 'usine', 'turbine']],
  // Les petits villages d'un royaume (voir farmPlan dans hamlets.ts).
  village: [[11, 'manufacture', 'cottage'], [14, 'automobile', 'pavillon']],
  cite: [[11, 'manufacture', 'facade']],
  etage: [[11, 'manufacture', 'facade'], [12, 'filature', 'rangee'], [14, 'ciment', 'immeuble']],
  palais: [[12, 'ecole', 'mairie']],
  temple: [[12, 'ecole', 'mairie']],
};

const HOMES: ReadonlySet<Kind> = new Set(['village', 'cite', 'etage']);

/** Combien ont déjà changé (0..1) : quelques-uns dès que l'on sait faire, presque tous une génération plus tard. */
const moved = (t: TribeView, era: number, tech: TechId) => {
  // Un village à qui l'on a tout apporté n'a pas appris la technique : il a acheté la machine.
  const { era: now } = t.modern, use = t.modern.known[tech] ?? (t.modern.open && t.ageRank >= now ? undefined : 0.5);
  return use === undefined || now < era ? 0 : 0.15 + 0.85 * use + 0.35 * (now - era);
};

/** Quelle allure a ce bâtiment aujourd'hui ? `seed` : toujours le même pour le même bâtiment. */
export function lookNow(t: TribeView, kind: Kind, seed: number): Kind {
  const steps = t.modern.era ? TODAY[kind] : undefined;
  if (!steps) return kind;
  // Une maison sur cinq reste comme la grand-mère l'a laissée.
  if (HOMES.has(kind) && hash(seed, 72) > 0.8) return kind;
  const turn = hash(seed, 71);
  for (let k = steps.length - 1; k >= 0; k--) if (turn < moved(t, steps[k][0], steps[k][1])) return steps[k][2];
  return kind;
}

/** Le moulin a-t-il encore sa roue ? Depuis la turbine, l'eau passe par-dessous. */
export const hasWheel = (t: TribeView) => lookNow(t, 'moulin', millSeed(t)) === 'moulin';
export const millSeed = (t: { id: number }) => t.id * 131 + 7;

/** Où sort la fumée des ateliers refaits : [x, hauteur, z]. */
export const FLUES: Partial<Record<Kind, [number, number, number]>> = { mecanique: [0.5, 0.97, -0.34], megisserie: [0.48, 0.87, -0.36], brasseriecuivre: [-0.58, 0.97, -0.44], fonderiebrique: [-0.58, 1.07, -0.4], faiencerie: [0.26, 0.96, -0.2] };

/** À quel point le bourg est une ville où l'on marche sur des pavés : 0 au village, 1 dans une grande ville. */
export const urban = (t: TribeView) => (!t.village || t.modern.era < 11 ? 0 : Math.round(10 * Math.max(0, Math.min(1, (t.population - 140) / 460))) / 10);
/** Pavés de grès, suie des usines, dalles claires : le sol du centre à chaque âge. */
const SLABS = [[148, 136, 112], [134, 127, 114], [140, 136, 126], [143, 141, 134], [149, 148, 140], [155, 155, 145]];
export const slabOf = (t: TribeView) => SLABS[Math.max(0, Math.min(SLABS.length - 1, t.modern.era - 11))] as [number, number, number];
/** La terre battue du bourg, puis l'herbe entre les maisons (les pavés viennent par-dessus, voir pavement.ts). */
export const groundOf = (t: TribeView): [number, number, number] => {
  if (t.modern.era < 11) return [124, 106, 76];
  const at = t.modern.open ? GROUNDS[Math.min(GROUNDS.length - 1, t.modern.era - 11)] : GREEN;
  return [at[0], at[1], at[2]];
};
const GROUNDS = [[126, 114, 88], [122, 114, 98], [118, 115, 102], [112, 116, 94], [100, 118, 84], [90, 120, 74]];
/** Au village, on a gardé de l'herbe entre les maisons. */
const GREEN: [number, number, number] = [112, 118, 72];
export const greenOf = (t: TribeView): [number, number, number] => (t.modern.era < 11 ? [124, 106, 76] : GREEN);

/** La couleur d'une route entre deux villes : de la terre, du gravier, puis du goudron quand on y roule en voiture. */
export function roadLook(a: TribeView, b: TribeView): 'terre' | 'gravier' | 'goudron' {
  // Une grande ville fait la route jusque chez son petit voisin, mais elle commence par là où quelqu'un l'attend en voiture.
  const both = (f: (t: TribeView) => number) => (f(a) + f(b)) / 2;
  if (both((t) => t.modern.cars) > 0.3) return 'goudron';
  return both((t) => t.modern.known.diligences ?? (t.modern.era >= 12 ? 0.6 : 0)) > 0.3 ? 'gravier' : 'terre';
}
/** L'avant-port d'une ville de l'intérieur, comme un bourg au bout d'une route (voir modern/outport.ts). */
export function quarterOf(t: TribeView): TribeView {
  const o = t.sea.out!, f = t.farms.find((v) => v.x === o.x && v.y === o.y);
  return { ...t, id: QUARTER + t.id, campX: o.x, campY: o.y, reach: o.r, population: Math.max(20, f?.people ?? 0) };
}
const QUARTER = 100_000;
const nets = new WeakMap<TribeView[], Network>();
/** Le réseau des chemins, tel que l'affichage le voit. */
export function netView(tribes: TribeView[], W: number): Network {
  let net = nets.get(tribes);
  if (!net) nets.set(tribes, (net = network(tribes, (id) => tribes[id].realm.roads, W)));
  return net;
}
/** Où mènent ses routes, et à quel point elles servent : chez ses voisins, et jusqu'à ses quais. */
export function roadsFrom(t: TribeView, tribes: TribeView[], W: number): [TribeView, number][] {
  const out = netView(tribes, W).links.filter(([a]) => a === t.id).map(([, b, use]): [TribeView, number] => [tribes[b], use]);
  if (t.sea.out && t.sea.out.built > 0.2) out.push([quarterOf(t), 0.4 + 0.6 * t.sea.out.built]);
  return out;
}
export const ROAD_COLORS = { terre: [176, 146, 106], gravier: [158, 149, 130], goudron: [84, 84, 88] } as const;

/** Toujours le même tirage pour le même endroit. */
export const spotSeed = (x: number, y: number) => Math.round(x * 1000) * 31 + Math.round(y * 1000);
/** Les tuiles et l'ardoise ont gagné la campagne : plus de chaume depuis les Lumières. */
export const tiledLand = (t: TribeView) => t.modern.era >= 11;
/** L'âne qui tournait autour de sa meule est au pré depuis que l'on a des machines. */
export const beastTurns = (t: TribeView) => t.mill.beast && t.modern.era < 12;
/** Du goudron dans les rues. */
export const asphalt = (t: TribeView) => t.modern.cars > 0.2 || t.modern.era >= 14;
