import type { VeinKind } from '../veins/kinds';
import type { Craft, EdificeId, Stuff, TechId } from './ids';

/**
 * Les chaînes de production. Chaque ligne dit : ici, tel métier, avec ceci, fait cela.
 * Le moteur (industry.ts) ne sait rien d'autre. Une matière manque : la ligne s'arrête, et tout ce qui en dépend derrière elle.
 *
 *   minerai de fer + charbon → haut fourneau → fonte → aciérie → acier → usine mécanique → machines → chemins de fer, tracteurs, usines
 *   moutons et champs → fibres → filature → drap → marchés
 *   puits → pétrole → raffinerie → essence → automobiles, tracteurs, chars
 */
/** Ce qui entre ou sort : une matière des temps modernes, ou ce que le village gardait déjà. */
export type Load = Stuff | 'fer' | 'bois' | 'pierre' | 'grain' | 'outils';
export const OLD_LOADS = ['fer', 'bois', 'pierre', 'grain', 'outils'] as const;
export const LOAD_NAMES: Record<(typeof OLD_LOADS)[number], [some: string, the: string]> = {
  fer: ['du minerai de fer', 'le minerai de fer'],
  bois: ['du bois', 'le bois'],
  pierre: ['de la pierre', 'la pierre'],
  grain: ['du grain', 'le grain'],
  outils: ['des outils', 'les outils'],
};

export interface Recipe {
  at: EdificeId;
  craft: Craft;
  takes: Partial<Record<Load, number>>;
  gives: Partial<Record<Load, number>>;
  /** Combien de fois par mois une personne la fait. */
  pace: number;
  needs?: TechId;
  /** Il faut que le gisement soit sous les pieds. */
  seam?: 'charbon' | 'petrole' | 'uranium' | 'fer';
  /** Le grand gisement dont dépend cette chaîne (voir veins/kinds.ts) : sans lui, elle tourne au ralenti. */
  vein?: VeinKind;
  /** Le courant qu'elle consomme à chaque fois. */
  power?: number;
  /** Fait du courant au lieu d'une matière : tant par fois. */
  current?: number;
  /** Ce qui sort par la cheminée. */
  smoke?: number;
  /** Plafond gardé d'avance, en mois de besoins ou en quantité par habitant : au-delà, on ralentit. */
  keep: number;
}

export const RECIPES: Record<string, Recipe> = {
  charbon: { at: 'mine', craft: 'mineur', takes: {}, gives: { charbon: 1 }, pace: 30, seam: 'charbon', keep: 3, smoke: 0.1 },
  minerai: { at: 'mine', craft: 'mineur', takes: {}, gives: { fer: 1 }, pace: 14, seam: 'fer', keep: 1 },
  uranium: { at: 'mine', craft: 'mineur', takes: {}, gives: { uranium: 1 }, pace: 0.5, seam: 'uranium', needs: 'atome', keep: 0.05 },
  tissage: { at: 'manufacture', craft: 'ouvrier', takes: { fibres: 1 }, gives: { drap: 1 }, pace: 4, keep: 0.8 },
  synthetique: { at: 'filature', craft: 'fileur', takes: { plastique: 0.45 }, gives: { drap: 1.1 }, pace: 9, needs: 'plastique', keep: 1, power: 0.3 },
  filature: { at: 'filature', craft: 'fileur', takes: { fibres: 1 }, gives: { drap: 1.1 }, pace: 10, keep: 1, smoke: 0.2 },
  forge: { at: 'arsenal', craft: 'armurier', takes: { fer: 0.6, bois: 0.1 }, gives: { armes: 0.3 }, pace: 3, keep: 0.2, smoke: 0.4 },
  obus: { at: 'arsenal', craft: 'armurier', takes: { acier: 0.5 }, gives: { armes: 0.6 }, pace: 4, needs: 'fusilraye', keep: 0.3, smoke: 0.4 },
  fonte: { at: 'hautfourneau', craft: 'fondeur', takes: { fer: 1, charbon: 1.2 }, gives: { fonte: 1 }, pace: 12, keep: 0.4, smoke: 1.2 },
  acier: { at: 'acierie', craft: 'fondeur', takes: { fer: 1, charbon: 1.4 }, gives: { acier: 1, fonte: 0.2 }, pace: 18, keep: 0.5, smoke: 1.2 },
  fonteacierie: { at: 'acierie', craft: 'fondeur', takes: { fer: 1, charbon: 1.2 }, gives: { fonte: 1 }, pace: 16, keep: 0.3, smoke: 1 },
  outils: { at: 'usine', craft: 'ouvrier', takes: { fonte: 0.3 }, gives: { outils: 1 }, pace: 6, keep: 0.4, smoke: 0.2 },
  machines: { at: 'usine', craft: 'mecanicien', takes: { fonte: 1.6, charbon: 0.5 }, gives: { machines: 1 }, pace: 0.8, needs: 'machinesoutils', keep: 0.06, smoke: 0.5 },
  machinesacier: { at: 'usine', craft: 'mecanicien', takes: { acier: 1.2 }, gives: { machines: 1 }, pace: 1.6, needs: 'dynamo', keep: 0.1, power: 3 },
  gaz: { at: 'gazometre', craft: 'chimiste', takes: { charbon: 1 }, gives: { gaz: 4 }, pace: 14, keep: 0.4, smoke: 0.6 },
  courant: { at: 'centrale', craft: 'electricien', takes: { charbon: 1 }, gives: {}, pace: 25, current: 9, keep: 1, smoke: 1.4 },
  barrage: { at: 'barrage', craft: 'electricien', takes: {}, gives: {}, pace: 25, current: 8, keep: 1 },
  atome: { at: 'nucleaire', craft: 'physicien', takes: { uranium: 0.02 }, gives: {}, pace: 25, vein: 'uranium', current: 22, keep: 1 },
  soleil: { at: 'solaire', craft: 'technicien', takes: {}, gives: {}, pace: 25, current: 14, keep: 1 },
  vent: { at: 'eoliennes', craft: 'technicien', takes: {}, gives: {}, pace: 25, current: 15, keep: 1 },
  etoile: { at: 'reacteur', craft: 'physicien', takes: {}, gives: {}, pace: 25, current: 60, keep: 1 },
  ciment: { at: 'cimenterie', craft: 'ouvrier', takes: { pierre: 0.3, charbon: 0.25 }, gives: { ciment: 1 }, pace: 20, keep: 0.6, smoke: 0.8 },
  conserves: { at: 'conserverie', craft: 'conserveur', takes: { grain: 0.8, fonte: 0.02 }, gives: { conserves: 1 }, pace: 18, keep: 1.2, smoke: 0.1 },
  engrais: { at: 'usinechimique', craft: 'chimiste', takes: { charbon: 0.4 }, gives: { engrais: 1.5 }, pace: 24, needs: 'engrais', keep: 0.6, smoke: 0.8 },
  remedes: { at: 'usinechimique', craft: 'chimiste', takes: { charbon: 0.2 }, gives: { remedes: 1 }, pace: 2.5, needs: 'anesthesie', keep: 0.2, smoke: 0.1 },
  plastique: { at: 'usinechimique', craft: 'chimiste', takes: { petrole: 0.6 }, gives: { plastique: 1 }, pace: 14, needs: 'plastique', keep: 0.2, smoke: 0.4, power: 1 },
  // Le premier plastique venait du goudron de houille ; et sans puits, on peut tirer de l'essence du charbon. Mal, et cher.
  bakelite: { at: 'usinechimique', craft: 'chimiste', takes: { charbon: 1 }, gives: { plastique: 1 }, pace: 5, needs: 'plastique', keep: 0.15, smoke: 0.6, power: 1 },
  houille: { at: 'raffinerie', craft: 'raffineur', takes: { charbon: 3 }, gives: { carburant: 1 }, pace: 12, needs: 'azote', keep: 0.3, smoke: 1.4, power: 1 },
  petrole: { at: 'derrick', craft: 'foreur', takes: {}, gives: { petrole: 1 }, pace: 45, seam: 'petrole', keep: 0.8, smoke: 0.2 },
  essence: { at: 'raffinerie', craft: 'raffineur', takes: { petrole: 1 }, gives: { carburant: 0.9 }, pace: 30, keep: 0.6, smoke: 0.7 },
  autos: { at: 'usineauto', craft: 'monteur', takes: { acier: 1.5, machines: 0.05 }, gives: { automobiles: 1 }, pace: 0.7, keep: 0.02, smoke: 0.4, power: 6 },
  autos2: { at: 'usineauto2', craft: 'technicien', takes: { acier: 1.2, plastique: 0.6, puces: 0.5 }, gives: { automobiles: 1 }, pace: 2.6, keep: 0.02, power: 10 },
  avions: { at: 'usineauto', craft: 'mecanicien', takes: { acier: 4, machines: 0.6 }, gives: { avions: 1 }, pace: 0.05, vein: 'bauxite', needs: 'avion', keep: 0.01, power: 20 },
  appareils: { at: 'electromenager', craft: 'monteur', takes: { acier: 0.2 }, gives: { appareils: 1 }, pace: 2.5, keep: 0.04, power: 3 },
  appareils2: { at: 'electromenager', craft: 'monteur', takes: { acier: 0.1, plastique: 0.3 }, gives: { appareils: 1 }, pace: 4, needs: 'plastique', keep: 0.05, power: 3 },
  puces: { at: 'fabpuces', craft: 'technicien', takes: { plastique: 0.05, machines: 0.01 }, gives: { puces: 1 }, pace: 14, vein: 'terresrares', keep: 0.12, power: 4 },
  // Ce qui sort des poubelles : jamais autant qu'il en faudrait, mais sans charbon, sans pétrole et sans personne au fond.
  ferraille: { at: 'tri', craft: 'technicien', takes: {}, gives: { acier: 1 }, pace: 14, keep: 0.4, power: 1.5 },
  bouteilles: { at: 'tri', craft: 'technicien', takes: {}, gives: { plastique: 1 }, pace: 12, keep: 0.2, power: 1 },
  vieuxtelephones: { at: 'tri', craft: 'technicien', takes: {}, gives: { puces: 1 }, pace: 5, keep: 0.1, power: 1 },
  ordinateurs: { at: 'electromenager', craft: 'technicien', takes: { puces: 2, plastique: 0.4 }, gives: { ordinateurs: 1 }, pace: 3, needs: 'puce', keep: 0.05, power: 2 },
};
export const RECIPE_IDS = Object.keys(RECIPES);
