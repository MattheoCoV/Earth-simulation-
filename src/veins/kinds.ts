import { FireFirst, type Tribe } from '../agents/people';
import type { Invention } from '../mind/invention-ids';
import { isVillage } from '../society/cohesion';
import type { TechId } from '../modern/ids';
import { useOf } from '../modern/state';
import type { World } from '../world/world';

/**
 * Les grands gisements : ce que chaque époque cherche sous terre.
 *
 * Lois du monde :
 * - les petites mines de tous les jours (voir society/ores.ts et modern/seams.ts) font vivre un village. Un grand gisement, lui, fait un pays :
 *   il y en a peu, ils ont un nom, et ils ne sont pas partagés également ;
 * - une pierre ne vaut rien tant que personne ne sait quoi en faire. On a marché quatre mille ans sur le pétrole sans se baisser ;
 * - ce que l'on cherche change : l'étain a fait des rois, puis des boîtes de conserve. Le salpêtre a fait des guerres, jusqu'au jour où l'on a su le
 *   tirer de l'air (Haber, 1909), et des villes entières du désert se sont vidées en dix ans.
 *
 * Pour en ajouter un : une ligne ici, son nom dans VEIN_KINDS, neuf noms de lieux dans PLACES, et l'effet là où il sert (supplyOf).
 */
export const VEIN_KINDS = ['obsidienne', 'sel', 'cuivre', 'etain', 'or', 'fer', 'gemmes', 'salpetre', 'charbon', 'petrole', 'bauxite', 'uranium', 'terresrares'] as const;
export type VeinKind = (typeof VEIN_KINDS)[number];

export interface VeinFacts {
  /** « étain », « de l’étain », « l’étain », « d’étain ». */
  name: string;
  some: string;
  the: string;
  of: string;
  /** Dans quoi on le descend de la mine : des paniers, des sacs, des barils… */
  load: string;
  color: [number, number, number];
  /** Qui sait à quoi cela sert, et de combien cent personnes en ont besoin par mois (0 : plus du tout). */
  use: (t: Tribe) => number;
  /** La part que l'on trouve sans grand gisement : petites mines, caves grattées, vieux métal refondu (0..1). */
  crumbs: (t: Tribe) => number;
  /** À quel point ce terrain peut en cacher (0..1). */
  ground: (w: World, i: number) => number;
  /** Combien il y en a au hasard sur la planète, en plus de ceux des pays habités. */
  wild: number;
  /** Ce que vaut une charge, en argent, quand tout le monde en a. */
  price: number;
  /** Ce que l'on fait avec, et ce qui arrive sans. */
  makes: string;
  without: string;
  /** La même chose au temps des usines, quand ce n'est plus pour les mêmes raisons qu'on le cherche. */
  late?: { makes: string; without: string };
}
/** Ce que l'on en fait et ce qui arrive sans, avec les mots de l'âge (`era` : modern.era dans une vue, eraSeen(t) ailleurs). */
export const wordsAt = (kind: VeinKind, era: number): { makes: string; without: string } => (era >= 12 ? VEINS[kind].late : undefined) ?? VEINS[kind];

const has = (t: Tribe, ...ids: Invention[]) => ids.some((i) => t.found.includes(i));
const u = (t: Tribe, id: TechId) => useOf(t, id);
const knows = (t: Tribe, id: TechId) => (t.modern.known[id] === undefined ? 0 : 1);
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const high = (w: World, i: number, from: number, to: number) => clamp((w.elevation[i] - from) / (to - from));
const rock = (w: World, i: number) => clamp((w.stone[i] - 50) / 110);
const dry = (w: World, i: number) => clamp(1.2 - 1.6 * w.moisture[i]);
const low = (w: World, i: number) => clamp((700 - w.elevation[i]) / 500);
const made = (t: Tribe, s: 'charbon' | 'petrole' | 'uranium') => (t.modern.made[s] ?? 0) > 0;

export const VEINS: Record<VeinKind, VeinFacts> = {
  obsidienne: {
    name: 'obsidienne', some: 'de l’obsidienne', the: 'l’obsidienne', of: 'd’obsidienne', load: 'premiers paniers', color: [92, 86, 120],
    use: (t) => (!(t.fireFirsts & FireFirst.Tool) ? 0 : has(t, 'iron') ? 0 : has(t, 'bronze') ? 0.1 : has(t, 'copper') ? 0.4 : 0.9), crumbs: () => 0.35,
    ground: (w, i) => 0.7 * rock(w, i) + 0.3 * high(w, i, 200, 1200), wild: 4, price: 0.5,
    makes: 'des lames qui coupent mieux que tout le reste', without: 'ses lames s’émoussent',
  },
  sel: {
    name: 'sel', some: 'du sel', the: 'le sel', of: 'de sel', load: 'premiers sacs', color: [248, 243, 230],
    use: (t) => (!isVillage(t) ? 0 : 0.5 * (1 - 0.7 * u(t, 'conserves'))), crumbs: (t) => (t.lodes.includes('salt') ? 0.55 : 0.2),
    ground: (w, i) => 0.5 * dry(w, i) + 0.5 * (w.coastDistance[i] <= 2 ? 0.8 : high(w, i, 200, 900)), wild: 4, price: 0.6,
    makes: 'de quoi garder la viande tout l’hiver', without: 'sa viande tourne avant le printemps',
    late: { makes: 'des conserves, du savon et des routes sans verglas', without: 'ses saloirs sont vides et ses savonneries attendent' },
  },
  cuivre: {
    name: 'cuivre', some: 'du cuivre', the: 'le cuivre', of: 'de cuivre', load: 'premières charrettes', color: [232, 132, 66],
    use: (t) => (u(t, 'dynamo') > 0.15 ? 0.6 + 0.4 * u(t, 'dynamo') : has(t, 'iron') ? 0.25 : has(t, 'copper', 'bronze') ? 0.9 : 0), crumbs: (t) => (t.lodes.includes('copper') ? 0.5 : 0.2),
    ground: (w, i) => 0.6 * rock(w, i) + 0.4 * high(w, i, 150, 900), wild: 4, price: 0.8,
    makes: 'des outils et des armes, et un jour des fils électriques', without: 'ses forges tournent à vide',
    late: { makes: 'des chaudières, des fils et des moteurs', without: 'ses chaudronniers et ses électriciens se croisent les bras' },
  },
  etain: {
    name: 'étain', some: 'de l’étain', the: 'l’étain', of: 'd’étain', load: 'premiers paniers', color: [112, 204, 222],
    use: (t) => (has(t, 'iron') ? (u(t, 'conserves') > 0.2 ? 0.4 : 0.12) : has(t, 'bronze') ? 1 : 0), crumbs: (t) => (t.lodes.includes('tin') ? 0.5 : 0.15),
    ground: (w, i) => 0.5 * rock(w, i) + 0.5 * high(w, i, 400, 1500), wild: 3, price: 1.6,
    makes: 'du bronze, donc des épées', without: 'son bronze est mou et ses épées plient',
    late: { makes: 'des boîtes de conserve et des soudures', without: 'ses conserveries ferment un jour sur deux' },
  },
  or: {
    name: 'or', some: 'de l’or', the: 'l’or', of: 'd’or', load: 'premiers sacs', color: [246, 200, 72],
    use: (t) => (t.city || t.kingdom ? 0.5 : 0), crumbs: () => 0.25,
    ground: (w, i) => 0.6 * rock(w, i) + 0.4 * high(w, i, 300, 1600), wild: 4, price: 4,
    makes: 'des pièces, des soldats payés et des couronnes', without: 'son trésor sonne creux',
    late: { makes: 'des lingots, donc la confiance des banques', without: 'ses banques prêtent du bout des doigts' },
  },
  fer: {
    name: 'fer', some: 'du fer', the: 'le fer', of: 'de fer', load: 'premières charrettes', color: [196, 92, 88],
    use: (t) => (has(t, 'iron') ? 0.8 + 0.4 * u(t, 'usine') : 0), crumbs: (t) => (t.lodes.includes('iron') ? 0.5 : 0.25),
    ground: (w, i) => 0.7 * rock(w, i) + 0.3 * high(w, i, 50, 700), wild: 5, price: 0.7,
    makes: 'des épées, des socs et des clous', without: 'ses armes et ses outils se font rares',
    late: { makes: 'de l’acier, des rails et des charpentes', without: 'ses aciéries tournent au ralenti et ses chantiers attendent' },
  },
  gemmes: {
    name: 'pierres précieuses', some: 'des pierres précieuses', the: 'les pierres précieuses', of: 'de pierres précieuses', load: 'premières bourses', color: [214, 74, 148],
    use: (t) => (t.kingdom || t.rank === 'royaume' ? 0.35 : t.city && t.population > 180 ? 0.2 : 0), crumbs: () => 0.2,
    ground: (w, i) => 0.5 * rock(w, i) + 0.3 * high(w, i, 300, 1500) + 0.2 * clamp((w.temperature[i] - 10) / 15), wild: 3, price: 6,
    makes: 'de quoi éblouir ses rivaux', without: 'sa cour brille moins que les autres',
    late: { makes: 'des bagues, des montres et des scies qui coupent la pierre', without: 'ses joailliers taillent du verre et n’en parlent pas' },
  },
  salpetre: {
    name: 'salpêtre', some: 'du salpêtre', the: 'le salpêtre', of: 'de salpêtre', load: 'premiers tonneaux', color: [238, 236, 222],
    use: (t) => (!has(t, 'powder') ? 0 : (0.6 + 0.3 * (has(t, 'matchlock') ? 1 : 0)) * (1 - 0.95 * u(t, 'azote'))), crumbs: () => 0.2,
    ground: (w, i) => 0.7 * dry(w, i) + 0.3 * low(w, i), wild: 4, price: 2,
    makes: 'de la poudre', without: 'ses canons se taisent',
  },
  charbon: {
    name: 'charbon', some: 'du charbon', the: 'le charbon', of: 'de charbon', load: 'premières charrettes', color: [66, 62, 68],
    use: (t) => (!knows(t, 'manufacture') && !knows(t, 'coke') ? 0 : (0.3 + 0.7 * Math.max(u(t, 'coke'), u(t, 'vapeur'))) * (1 - 0.6 * Math.max(u(t, 'fission'), u(t, 'solaire')))), crumbs: (t) => (made(t, 'charbon') ? 0.6 : 0.2),
    ground: (w, i) => 0.6 * clamp(w.moisture[i] * 1.6) + 0.4 * low(w, i), wild: 4, price: 0.8,
    makes: 'de la vapeur, de la fonte et de l’acier', without: 'ses machines attendent, froides',
  },
  petrole: {
    name: 'pétrole', some: 'du pétrole', the: 'le pétrole', of: 'de pétrole', load: 'premiers barils', color: [150, 96, 172],
    use: (t) => (!knows(t, 'petrole') && !knows(t, 'moteur') ? 0 : (0.2 + 0.9 * Math.max(u(t, 'moteur'), u(t, 'automobile'))) * (1 - 0.5 * u(t, 'batteries'))), crumbs: (t) => (made(t, 'petrole') ? 0.55 : 0.08),
    ground: (w, i) => 0.55 * low(w, i) + 0.45 * Math.max(dry(w, i), w.coastDistance[i] <= 3 ? 0.9 : 0), wild: 5, price: 2,
    makes: 'de l’essence', without: 'ses chars et ses avions restent au garage',
  },
  bauxite: {
    name: 'bauxite', some: 'de la bauxite', the: 'la bauxite', of: 'de bauxite', load: 'premiers camions', color: [216, 104, 56],
    use: (t) => (!knows(t, 'avion') ? 0 : 0.2 + 0.4 * u(t, 'avion') + 0.2 * u(t, 'fusee')), crumbs: () => 0.2,
    ground: (w, i) => 0.6 * clamp((w.temperature[i] - 12) / 12) + 0.4 * clamp(w.moisture[i] * 1.5), wild: 4, price: 2.2,
    makes: 'des avions et des fusées', without: 'ses avions ne sortent pas de l’usine',
  },
  uranium: {
    name: 'uranium', some: 'de l’uranium', the: 'l’uranium', of: 'd’uranium', load: 'premières caisses', color: [172, 214, 74],
    use: (t) => (!knows(t, 'atome') ? 0 : 0.1 + 0.5 * u(t, 'fission') + 0.2 * u(t, 'bombe')), crumbs: (t) => (made(t, 'uranium') ? 0.55 : 0.05),
    ground: (w, i) => 0.7 * rock(w, i) + 0.3 * high(w, i, 300, 1400), wild: 4, price: 7,
    makes: 'des centrales, et ce dont on ne parle qu’à voix basse', without: 'ses réacteurs s’éteignent l’un après l’autre',
  },
  terresrares: {
    name: 'terres rares', some: 'des terres rares', the: 'les terres rares', of: 'de terres rares', load: 'premières caisses', color: [96, 214, 176],
    use: (t) => (!knows(t, 'transistor') && !knows(t, 'puce') ? 0 : 0.15 + 0.6 * u(t, 'puce') + 0.3 * u(t, 'batteries')), crumbs: () => 0.2,
    ground: (w, i) => 0.4 * rock(w, i) + 0.6 * dry(w, i), wild: 4, price: 6,
    makes: 'des puces, des téléphones et des drones', without: 'ses usines de puces tournent au ralenti',
  },
};

export type VeinSize = 1 | 2 | 3;
export const SIZE_WORDS: Record<VeinSize, string> = { 1: 'modeste', 2: 'riche', 3: 'immense' };
/** Ce qu'il y a dessous, et ce que l'on en sort par mois quand tout le monde est au travail, en charges (une charge : ce qu'usent cent personnes en un mois). */
export const RESERVE: Record<VeinSize, number> = { 1: 900, 2: 2600, 3: 7000 };
export const PACE: Record<VeinSize, number> = { 1: 3, 2: 6, 3: 10 };

/** Les gens nomment ce qu'ils voient : une couleur, une bête, quelqu'un à qui il est arrivé quelque chose. */
export const PLACES: Record<VeinKind, string[]> = {
  obsidienne: ['la Pierre-Miroir', 'le Mont-qui-Coupe', 'les Dents noires', 'la Colline de verre', 'la Coulée noire', 'le Genou du géant', 'la Nuit cassée', 'les Éclats', 'la Pente luisante'],
  sel: ['la Montagne blanche', 'les Larmes de la mer', 'le Rocher qu’on lèche', 'la Source amère', 'le Miroir', 'la Grotte aux chèvres', 'les Marches blanches', 'le Bouillon', 'la Langue de sel'],
  cuivre: ['la Colline verte', 'le Ravin rouge', 'les Roches-Paon', 'la Combe rousse', 'le Ruisseau bleu', 'la Montagne qui rouille', 'les Trois Fours', 'le Creux du renard', 'la Mère-Cuivre'],
  etain: ['les Sables lourds', 'la Montagne pâle', 'le Gué gris', 'les Aiguilles', 'le Val-Sonnant', 'la Crête du corbeau', 'les Cailloux qui crient', 'la Haute-Neige', 'le Trou du blaireau'],
  or: ['la Rivière jaune', 'le Champ du fou', 'la Poche du roi', 'les Paillettes', 'la Combe d’Or', 'le Sommeil du dragon', 'la Dernière Chance', 'le Fossé brillant', 'la Dent en or'],
  fer: ['la Terre rouge', 'le Mont-Enclume', 'la Côte aux forgerons', 'les Rousses', 'le Marais de fer', 'la Butte au marteau', 'le Sang de la terre', 'les Grandes Fosses', 'la Lande brune'],
  gemmes: ['le Jardin de pierres', 'la Main ouverte', 'le Puits aux étoiles', 'la Grotte du prétendant', 'les Larmes', 'le Collier', 'la Faille bleue', 'le Nid de la pie', 'la Rosée dure'],
  salpetre: ['la Plaine blanche', 'le Désert qui mousse', 'la Croûte amère', 'les Murs salés', 'le Plat pays blanc', 'la Neige d’été', 'la Cuvette', 'le Lac sans eau', 'les Terres amères'],
  charbon: ['la Forêt dessous', 'le Grand Noir', 'la Fosse aux grillons', 'le Trou qui fume', 'la Plaine aux terrils', 'le Bon Feu', 'la Veine du vicaire', 'les Mille Marches', 'le Puits Sans-Dimanche'],
  petrole: ['la Mare qui brûle', 'le Champ gras', 'la Mer morte d’en bas', 'le Puits du sourd', 'la Terre qui sue', 'les Sables noirs', 'la Bosse du chameau', 'le Grand Jaillissement', 'le Lac d’encre'],
  bauxite: ['la Terre orange', 'le Plateau rouillé', 'la Boue précieuse', 'les Billes rouges', 'la Clairière rouge', 'le Morne tiède', 'les Collines cuites', 'la Pente aux perroquets', 'le Sol de brique'],
  uranium: ['la Roche qui ne dort pas', 'la Colline jaune', 'le Val muet', 'le Caillou tiède', 'la Mine sans oiseaux', 'le Plateau du compteur', 'la Pierre patiente', 'le Fond du puits', 'la Lueur'],
  terresrares: ['la Poussière chère', 'le Cratère', 'les Dix-Sept Sœurs', 'la Butte grise', 'le Désert utile', 'la Montagne en poudre', 'le Bac à sable', 'les Terres du bout', 'la Carrière du silence'],
};

/** « de la Colline verte », « du Ravin rouge », « des Dents noires » ; et « à la… », « au… », « aux… ». */
export const ofPlace = (name: string) => name.replace(/^le /, 'du ').replace(/^les /, 'des ').replace(/^(la |l’)/, 'de $1');
export const atPlace = (name: string) => name.replace(/^le /, 'au ').replace(/^les /, 'aux ').replace(/^(la |l’)/, 'à $1');
/** « est » ou « sont », selon le nom du lieu. */
export const many = (name: string) => name.startsWith('les ');
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
