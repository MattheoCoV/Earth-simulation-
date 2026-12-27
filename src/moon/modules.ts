import type { Stuff } from '../modern/ids';
import type { GroundId } from './ground';

/**
 * Ce que l'on bâtit là-haut. Une ligne par module : ce qu'il coûte à la ville d'en bas, ce qu'il demande et ce qu'il rend chaque mois.
 * Rien n'est là pour faire joli : sans courant, plus d'eau ; sans eau, plus de serre ; sans serre, on attend la fusée.
 */
export const MODULE_IDS = ['sas', 'panneaux', 'glace', 'serre', 'chambres', 'labo', 'mine', 'moisson', 'atelier', 'pile', 'catapulte', 'oreille', 'coupole', 'ecole'] as const;
export type ModuleId = (typeof MODULE_IDS)[number];

export const ROLE_IDS = ['chef', 'pilote', 'ingenieur', 'jardinier', 'geologue', 'medecin', 'savant', 'maitre', 'ancien', 'enfant'] as const;
export type RoleId = (typeof ROLE_IDS)[number];

export interface Module {
  /** « la serre », et « une serre ». */
  names: [string, string];
  cost: Partial<Record<Stuff, number>>;
  /** Journées de travail d'une personne pour le monter. */
  days: number;
  /** Courant demandé (moins que zéro : il en donne). */
  power: number;
  most: number;
  needs?: ModuleId[];
  /** Qui s'en occupe. */
  staff: RoleId[];
  /** Le sol où il rend le mieux. */
  best?: GroundId;
  does: string;
}
export const MODULES: Record<ModuleId, Module> = {
  sas: {
    names: ['le premier abri', 'un premier abri'], cost: {}, days: 1, power: -6, most: 1, staff: ['chef', 'pilote'],
    does: 'Quatre lits, une table, une bouilloire, et deux portes que l’on n’ouvre jamais ensemble.',
  },
  panneaux: {
    names: ['le champ de panneaux', 'un champ de panneaux'], cost: { acier: 12, puces: 6 }, days: 60, power: -14, most: 4, staff: [], best: 'crete',
    does: 'Du courant tant qu’il fait jour. Et le jour, ici, dure quatorze jours.',
  },
  glace: {
    names: ['le puits de glace', 'un puits de glace'], cost: { acier: 16, machines: 3 }, days: 90, power: 3, most: 2, staff: ['ingenieur'], best: 'glace',
    does: 'On fait fondre la glace, on boit l’eau, on respire ce qui reste.',
  },
  serre: {
    names: ['la serre', 'une serre'], cost: { plastique: 14, acier: 8 }, days: 80, power: 4, most: 3, needs: ['glace'], staff: ['jardinier'],
    does: 'Des tomates, des haricots, du blé nain. Chaque salade est une fusée de moins.',
  },
  chambres: {
    names: ['les chambres', 'des chambres'], cost: { acier: 14, plastique: 10 }, days: 70, power: 2, most: 3, staff: ['medecin'], best: 'tunnel',
    does: 'Huit lits de plus, sous trois mètres de poussière.',
  },
  labo: {
    names: ['le laboratoire', 'un laboratoire'], cost: { ordinateurs: 4, acier: 10 }, days: 90, power: 4, most: 1, staff: ['savant', 'geologue'],
    does: 'On y pèse des pierres qui ont vu naître la planète. La ville d’en bas cherche plus vite.',
  },
  mine: {
    names: ['la mine', 'une mine'], cost: { machines: 6, acier: 16 }, days: 120, power: 6, most: 2, staff: ['geologue', 'ingenieur'], best: 'plateau',
    does: 'Du fer et du titane, au ras du sol. On le fond sur place, ou on le renvoie en bas.',
  },
  moisson: {
    names: ['la moissonneuse', 'une moissonneuse'], cost: { machines: 8, acier: 20, puces: 6 }, days: 130, power: 5, most: 2, staff: ['ingenieur'], best: 'mer',
    does: 'Elle passe la poussière au tamis pour en tirer un gaz venu du soleil. En bas, il fait tourner les usines sans fumée.',
  },
  atelier: {
    names: ['l’atelier', 'un atelier'], cost: { machines: 8, acier: 20, ordinateurs: 2 }, days: 140, power: 5, most: 1, needs: ['mine'], staff: ['ingenieur', 'ingenieur'],
    does: 'On cuit la poussière en briques : les murs suivants coûtent moitié moins de fusées.',
  },
  pile: {
    names: ['le petit réacteur', 'un petit réacteur'], cost: { acier: 26, uranium: 2, machines: 5 }, days: 150, power: -45, most: 1, needs: ['moisson'], staff: ['ingenieur'],
    does: 'Du courant même pendant les quatorze jours de nuit.',
  },
  catapulte: {
    names: ['la catapulte', 'une catapulte'], cost: { acier: 60, puces: 12, machines: 6 }, days: 260, power: 9, most: 1, needs: ['atelier'], staff: ['pilote', 'ingenieur'],
    does: 'Des rails qui lancent les caisses vers la Terre, sans une goutte de carburant.',
  },
  oreille: {
    names: ['la grande oreille', 'une grande oreille'], cost: { acier: 30, puces: 12, ordinateurs: 5 }, days: 200, power: 6, most: 1, needs: ['labo'], staff: ['savant'],
    does: 'Loin des radios de la Terre, on entend mieux le reste du ciel.',
  },
  coupole: {
    names: ['la coupole', 'une coupole'], cost: { acier: 40, plastique: 34, puces: 8 }, days: 320, power: 7, most: 1, needs: ['serre', 'atelier'], staff: ['jardinier', 'medecin'],
    does: 'Un banc, de la vraie terre, un pommier. On peut y élever des enfants, et l’on ne demande plus quand on rentre.',
  },
  ecole: {
    names: ['l’école', 'une école'], cost: { ordinateurs: 3, plastique: 8 }, days: 60, power: 2, most: 1, needs: ['coupole'], staff: ['maitre'],
    does: 'On y apprend ce que c’est que la pluie.',
  },
};

/** Ce que coûte un départ : de quoi quitter la Terre, et des gens pour y croire. */
export const LAUNCH: Partial<Record<Stuff, number>> = { carburant: 60, acier: 14, ordinateurs: 1 };

export const ROLES: Record<RoleId, { names: [string, string]; doing: string[] }> = {
  chef: { names: ['commandant', 'commandante'], doing: ['relit la liste des réserves d’air, et la range par ordre d’inquiétude', 'répond à la Terre, avec une seconde de retard', 'fait le tour des portes, et les compte'] },
  pilote: { names: ['pilote', 'pilote'], doing: ['vérifie la fusée boulon par boulon, pour le plaisir', 'conduit le rover dans ses propres traces d’hier', 'regonfle une roue qui n’a pas de pneu'] },
  ingenieur: { names: ['ingénieur', 'ingénieure'], doing: ['dépoussière un panneau au pinceau', 'resserre un joint qui siffle un peu', 'cherche la vis qui flotte encore dans l’atelier'] },
  jardinier: { names: ['jardinier', 'jardinière'], doing: ['parle aux tomates, qui poussent de travers', 'compte les feuilles des haricots', 'arrose à l’éponge, parce que l’eau tombe trop lentement'] },
  geologue: { names: ['géologue', 'géologue'], doing: ['casse une pierre plus vieille que la mer', 'range des cailloux gris par nuances de gris', 'longe un cratère, et lui cherche un nom'] },
  medecin: { names: ['médecin', 'médecin'], doing: ['fait courir tout le monde sur un tapis, deux heures par jour', 'mesure un os, et fronce les sourcils', 'soigne un rhume qui a fait quatre cent mille kilomètres'] },
  savant: { names: ['astronome', 'astronome'], doing: ['écoute le ciel, un casque sur les oreilles', 'note une lumière qui n’était pas là hier', 'attend une réponse, et prend un café'] },
  maitre: { names: ['maître d’école', 'maîtresse d’école'], doing: ['explique la pluie avec un arrosoir', 'fait descendre un élève du plafond', 'corrige des dictées où « vent » est toujours mal écrit'] },
  ancien: { names: ['ancien de la base', 'ancienne de la base'], doing: ['raconte les premières semaines, quand on dormait dans les bottes', 'joue aux dames sous le pommier', 'taille le pommier d’un demi-centimètre'] },
  enfant: { names: ['enfant de la Lune', 'enfant de la Lune'], doing: ['saute par-dessus trois camarades', 'demande ce que c’est, le vent', 'dessine la Terre, sans avoir besoin de modèle'] },
};
export const SPARE = ['regarde la Terre, qui ne bouge jamais de sa place, et cherche sa ville', 'joue aux cartes, et les regarde retomber', 'écrit à quelqu’un d’en bas', 'boit une soupe à la paille, près du hublot', 'fait une partie d’échecs par radio, un coup par jour', 'raccommode une chaussette pour la troisième fois', 'cherche le chat', 'regarde un film où il pleut', 'compte les jours sur le mur, et se trompe exprès'];
export const ABED = ['dort, sanglé dans sa couchette', 'dort, sanglée dans sa couchette'];
export const FLYING = ['voyage entre la Terre et la Lune, et ne sait plus où est le haut', 'regarde la Terre rapetisser dans le hublot, puis la Lune grandir', 'essaie de rattraper son crayon'];
