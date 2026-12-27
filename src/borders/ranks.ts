import type { Tribe } from '../agents/people';
import { bygone, useOf } from '../modern/state';
import type { Stuff } from '../modern/ids';
import type { Cost } from '../society/materials';
import type { Country } from '../society/monuments';

/**
 * Ce que l'on bâtit au bout du pays, d'un âge à l'autre : une plate-forme de bois et un feu, puis de la pierre, de la terre et des canons,
 * du béton, un écran rond.
 *
 * Pour en ajouter un : une ligne ici, son dessin dans render/post-shapes.ts, et de quoi remplir ses journées dans HOURS (daily.ts).
 */
export const RANK_IDS = ['guet', 'tour', 'redoute', 'fort', 'radar'] as const;
export type RankId = (typeof RANK_IDS)[number];

export interface RankFacts {
  /** « la tour », « de la tour », « à la tour » : le nom du lieu vient après. */
  the: string;
  of: string;
  at: string;
  /** Ce que c'est, pour qui ne l'a jamais vu. */
  what: string;
  /** Qui sait le bâtir, et de quoi il a besoin. */
  can: (t: Tribe) => boolean;
  cost: Cost;
  stuff: Partial<Record<Stuff, number>>;
  /** Combien y vivent, jusqu'où ils voient (en cases), et combien de jours une armée ordinaire y perd. */
  men: number;
  sight: number;
  holds: number;
  /** Jours de travail pour l'équipe au complet. */
  days: number;
}

export const RANKS: RankFacts[] = [
  {
    the: 'le guet', of: 'du guet', at: 'au guet', what: 'une plate-forme sur quatre troncs, et du bois sec pour le feu',
    can: (t) => t.age >= 4, cost: { wood: 6 }, stuff: {}, men: 3, sight: 1.3, holds: 0, days: 25,
  },
  {
    the: 'la tour', of: 'de la tour', at: 'à la tour', what: 'une tour dont la porte est au premier étage, et que l’on ferme en tirant l’échelle',
    can: (t) => t.age >= 7 && t.found.includes('iron'), cost: { stone: 22, wood: 5 }, stuff: {}, men: 5, sight: 1.6, holds: 4, days: 150,
  },
  {
    the: 'la redoute', of: 'de la redoute', at: 'à la redoute', what: 'des murs bas, de la terre par-dessus, et des canons qui regardent la route',
    can: (t) => t.age >= 9 && t.found.includes('powder'), cost: { stone: 26, wood: 8 }, stuff: {}, men: 8, sight: 1.7, holds: 7, days: 180,
  },
  {
    the: 'le fort', of: 'du fort', at: 'au fort', what: 'trois étages de béton sous la terre, une coupole d’acier, et un téléphone qui sonne occupé',
    can: (t) => bygone(t) && t.age >= 12 && useOf(t, 'ciment') > 0.3 && useOf(t, 'telegraphe') > 0.2, cost: { wood: 6 }, stuff: { ciment: 5, acier: 3 }, men: 12, sight: 2, holds: 9, days: 220,
  },
  {
    the: 'la station', of: 'de la station', at: 'à la station', what: 'une antenne qui tourne, un écran rond, et une cafetière qui ne s’arrête jamais',
    can: (t) => bygone(t) && t.age >= 14 && useOf(t, 'radar') > 0.3, cost: {}, stuff: { acier: 4, appareils: 1 }, men: 7, sight: 5, holds: 3, days: 160,
  },
];
/** Le mieux que cette tribu sache bâtir (-1 : rien). */
export function bestRank(t: Tribe): number {
  for (let k = RANKS.length - 1; k >= 0; k--) if (RANKS[k].can(t)) return k;
  return -1;
}
/** « la tour du Corbeau », « de la tour du Corbeau », « à la tour du Corbeau ». */
export const nameOf = (o: { rank: number; spot: string }) => `${RANKS[o.rank].the} ${o.spot}`;
export const ofPost = (o: { rank: number; spot: string }) => `${RANKS[o.rank].of} ${o.spot}`;
export const atPost = (o: { rank: number; spot: string }) => `${RANKS[o.rank].at} ${o.spot}`;

/** Le nom du lieu, qui reste quand le bâtiment change : selon le pays, ou le bord de mer. */
export const SPOTS: Record<Country | 'cote', string[]> = {
  foret: ['du Corbeau', 'des Trois-Chênes', 'du Loup borgne', 'de la Vieille Souche', 'du Geai', 'du Sanglier', 'de la Clairière', 'du Coucou'],
  froid: ['du Long Hiver', 'de la Congère', 'du Renard blanc', 'des Glaçons', 'du Dernier Feu', 'de la Lune basse', 'du Nez gelé', 'de l’Élan'],
  maquis: ['du Caroubier', 'de la Chèvre', 'des Cigales', 'du Figuier', 'du Lézard', 'de la Pierre chaude', 'du Vieux Pin', 'des Ronces'],
  steppe: ['du Grand Vent', 'de l’Aigle', 'des Herbes hautes', 'du Cavalier', 'de la Bosse', 'de l’Horizon', 'de la Marmotte', 'du Chardon'],
  jungle: ['du Perroquet', 'des Lianes', 'du Singe gris', 'de la Brume', 'du Fromager', 'de la Grenouille', 'de la Moiteur', 'du Tapir'],
  desert: ['du Scorpion', 'de la Dune', 'du Puits sec', 'de la Soif', 'du Mirage', 'des Deux Palmiers', 'du Fennec', 'du Vent rouge'],
  savane: ['du Baobab', 'de l’Autruche', 'du Lion couché', 'des Termites', 'de l’Acacia', 'du Phacochère', 'de l’Orage', 'de la Pintade'],
  roche: ['de la Dent', 'du Vertige', 'du Bouquetin', 'de la Cheminée', 'des Éboulis', 'du Nid d’aigle', 'de l’Écho', 'du Col'],
  cote: ['de la Mouette', 'du Naufragé', 'de la Pointe', 'des Embruns', 'du Phoque', 'de la Dernière Vague', 'du Crabe', 'du Cormoran'],
};
