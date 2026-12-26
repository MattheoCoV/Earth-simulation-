import { hash } from '../core/hash';

/**
 * Ce que tout le monde voit d'une personne, de près comme dans son portrait, et qui peut lui valoir un surnom.
 */

/** Quelques personnes sur cent naissent rousses. Le même hasard partout : la carte, le relief, le portrait et le surnom disent la même chose. */
export const redHaired = (id: number) => hash(id, 1907) < 0.03;
export const RED_HAIR: [number, number, number] = [164, 74, 30];
