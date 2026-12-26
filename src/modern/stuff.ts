import type { Stuff, TechId } from './ids';

/**
 * Les matières et les objets de l'âge industriel : ce que l'on extrait, ce que l'on fabrique, ce que l'on brûle.
 * Une « charge » de charbon ou de fonte est ce qu'une personne porterait sur son dos, comme pour le bois et la pierre.
 */
export interface StuffFacts {
  /** « du charbon », « le charbon ». */
  some: string;
  the: string;
  price: number;
  /** Ce qu'une personne en use par mois quand on en trouve, la part que cela prend dans une vie confortable, et ce qu'il faut connaître pour en vouloir. */
  each?: number;
  joy?: number;
  wants?: TechId;
  /** Ce qui le remplace quand on connaît mieux : on ne se chauffe plus au charbon quand le courant arrive. */
  until?: TechId;
  /** Ce qui s'en perd chaque mois. */
  spoils?: number;
  /** Trop gros ou trop fragile pour voyager sans rail ni navire. */
  heavy?: boolean;
}

export const STUFF: Record<Stuff, StuffFacts> = {
  charbon: { some: 'du charbon', the: 'le charbon', price: 0.5, each: 0.25, joy: 0.1, wants: 'coke', until: 'fission', heavy: true },
  fibres: { some: 'de la laine et du coton', the: 'la laine et le coton', price: 0.4, spoils: 0.02 },
  drap: { some: 'du drap', the: 'le drap', price: 1.5, each: 0.12, joy: 0.12, wants: 'manufacture', spoils: 0.01 },
  fonte: { some: 'de la fonte', the: 'la fonte', price: 1.6, heavy: true },
  acier: { some: 'de l’acier', the: 'l’acier', price: 2.6, heavy: true },
  machines: { some: 'des machines', the: 'les machines', price: 12 },
  gaz: { some: 'du gaz', the: 'le gaz', price: 0.5, each: 0.2, joy: 0.06, wants: 'gaz', until: 'gratteciel', spoils: 0.6 },
  ciment: { some: 'du ciment', the: 'le ciment', price: 0.7, heavy: true },
  conserves: { some: 'des conserves', the: 'les conserves', price: 1, each: 0.15, joy: 0.06, wants: 'conserves', spoils: 0.005 },
  engrais: { some: 'de l’engrais', the: 'l’engrais', price: 0.8, heavy: true, spoils: 0.01 },
  remedes: { some: 'des remèdes', the: 'les remèdes', price: 4, each: 0.03, joy: 0.08, wants: 'anesthesie', spoils: 0.02 },
  armes: { some: 'des armes et des obus', the: 'les armes et les obus', price: 5 },
  petrole: { some: 'du pétrole', the: 'le pétrole', price: 1, heavy: true },
  carburant: { some: 'de l’essence', the: 'l’essence', price: 1.6 },
  plastique: { some: 'du plastique', the: 'le plastique', price: 1.5 },
  automobiles: { some: 'des automobiles', the: 'les automobiles', price: 25, each: 0.002, joy: 0.14, wants: 'automobile' },
  appareils: { some: 'des appareils électriques', the: 'les appareils électriques', price: 6, each: 0.01, joy: 0.14, wants: 'menager' },
  avions: { some: 'des avions', the: 'les avions', price: 120 },
  uranium: { some: 'de l’uranium', the: 'l’uranium', price: 15 },
  puces: { some: 'des puces', the: 'les puces', price: 4 },
  ordinateurs: { some: 'des ordinateurs et des téléphones', the: 'les ordinateurs et les téléphones', price: 9, each: 0.008, joy: 0.16, wants: 'puce' },
};

/** Ce qui se trouve sous terre, et ce que l'on en dit la première fois. */
export type Seam = 'charbon' | 'petrole' | 'uranium';
export const SEAMS: Seam[] = ['charbon', 'petrole', 'uranium'];
