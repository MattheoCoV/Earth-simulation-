import type { TechId } from './ids';

/**
 * Les âges d'après la Renaissance. On n'y entre ni par une date ni par une seule trouvaille : il faut les technologies
 * qui changent vraiment la vie, et quelques autres, dans l'ordre où cette ville-ci les a trouvées.
 */
export interface Era {
  name: string;
  century: string;
  /** Sans celles-ci, on n'y est pas ; et il en faut tant parmi les autres. */
  keys: TechId[];
  any: [number, TechId[]];
  /** Ce que la fiche de tribu dit qu'il manque. */
  wants: [string, string];
  text: (t: string) => string;
}

/** Rang du premier dans AGE_STEPS (voir mind/inventions.ts). */
export const FIRST_ERA = 10;
/** Il faut que cela se fasse vraiment en ville, et pas seulement dans un livre. */
export const IN_USE = 0.3;

export const ERAS: Era[] = [
  {
    name: 'Siècle des sciences', century: 'XVIIe siècle',
    keys: ['methode'], any: [3, ['gravitation', 'microscope', 'vide', 'pendule', 'calcul', 'gazette', 'actions', 'manufacture', 'regiments', 'prairies']],
    wants: ['la méthode expérimentale', 'trois nouveautés parmi les manufactures, la gazette, les compagnies, les régiments, le microscope, le pendule…'],
    text: (t) => `On ne demande plus ce que disaient les anciens : on mesure, on pèse, on recommence. La tribu ${t} entre dans le siècle des sciences, avec ses manufactures, ses gazettes et ses régiments en uniforme.`,
  },
  {
    name: 'Siècle des Lumières', century: 'XVIIIe siècle',
    keys: ['encyclopedie'], any: [4, ['pompe', 'coke', 'vapeur', 'filature', 'chimie', 'vaccin', 'selection', 'diligences', 'marche', 'droits', 'artillerie', 'chronometre']],
    wants: ['l’Encyclopédie', 'quatre nouveautés parmi la pompe à feu, le coke, les métiers mécaniques, la chimie, la vaccine, le semoir, les routes empierrées…'],
    text: (t) => `Un livre pour tout savoir, des cafés pour en parler, et des machines qui boivent du feu : la tribu ${t} entre dans le siècle des Lumières. Les rois sourient encore.`,
  },
  {
    name: 'Révolution industrielle', century: 'XIXe siècle',
    keys: ['vapeur', 'usine'], any: [2, ['locomotive', 'machinesoutils', 'bateauvapeur', 'telegraphe', 'gaz', 'moissonneuse', 'acier']],
    wants: ['la machine à vapeur et l’usine', 'deux nouveautés parmi le chemin de fer, les machines-outils, le bateau à vapeur, le télégraphe, le gaz, l’acier…'],
    text: (t) => `Les champs se vident, les cheminées poussent, le sifflet remplace la cloche : la tribu ${t} entre dans la révolution industrielle. Rien n’avait changé aussi vite depuis les premières graines.`,
  },
  {
    name: 'Âge du moteur', century: 'début du XXe siècle',
    keys: ['dynamo', 'moteur'], any: [2, ['automobile', 'avion', 'radio', 'chaine', 'tracteur', 'azote', 'cinema', 'gratteciel']],
    wants: ['la dynamo et le moteur à explosion', 'deux nouveautés parmi l’automobile, l’avion, la radio, la chaîne, le tracteur, le cinéma…'],
    text: (t) => `Une lampe s’allume d’un doigt, une voiture passe sans cheval, une voix sort d’une boîte : la tribu ${t} entre dans l’âge du moteur.`,
  },
  {
    name: 'Âge atomique', century: 'milieu du XXe siècle',
    keys: ['antibiotiques'], any: [3, ['ordinateur', 'fission', 'reaction', 'transistor', 'television', 'radar', 'grainsnains', 'conteneurs']],
    wants: ['les antibiotiques', 'trois nouveautés parmi l’ordinateur, le nucléaire, l’avion à réaction, le transistor, la télévision, la révolution verte…'],
    text: (t) => `Plus personne ne meurt d’une écorchure, une machine calcule pour cent personnes, et un gramme de métal éclaire une ville, ou l’efface : la tribu ${t} entre dans l’âge atomique.`,
  },
  {
    name: 'Âge numérique', century: 'aujourd’hui',
    keys: ['puce', 'internet'], any: [2, ['robots', 'mobile', 'solaire', 'eolien', 'genome', 'ia', 'batteries', 'tgv']],
    wants: ['le microprocesseur et Internet', 'deux nouveautés parmi les robots, le téléphone de poche, le solaire, l’éolien, la lecture des gènes…'],
    text: (t) => `Tout ce qui s’est jamais écrit tient dans une poche : la tribu ${t} entre dans l’âge numérique. On n’a jamais su autant de choses, ni passé autant de temps à regarder des chats.`,
  },
  {
    name: 'Âge des étoiles', century: 'demain',
    keys: ['fusion', 'ia'], any: [2, ['station', 'renaturation', 'batteries', 'genome', 'robots', 'captage', 'therapie', 'quantique', 'recyclage']],
    wants: ['la fusion et l’intelligence artificielle', 'deux nouveautés parmi la station spatiale, le retour des forêts, la lecture des gènes…'],
    text: (t) => `Une étoile dans un anneau, une machine qui pose des questions, des forêts qui reviennent : la tribu ${t} entre dans un âge que personne n’a encore raconté.`,
  },
];

export type Knowing = { modern: { known: Partial<Record<TechId, number>> } };
export const inUse = (t: Knowing, id: TechId) => (t.modern.known[id] ?? 0) >= IN_USE;
export const keysMet = (t: Knowing, e: Era) => e.keys.every((k) => inUse(t, k));
export const anyMet = (t: Knowing, e: Era) => e.any[1].filter((k) => inUse(t, k)).length >= e.any[0];
