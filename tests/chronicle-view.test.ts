import { describe, expect, it } from 'vitest';
import { isMajor } from '../src/ui/chronicle';
import { WORTH_A_CARD, momentKind } from '../src/ui/moments';

describe('chronique : grands moments', () => {
  it('met à part les petits faits de tous les jours', () => {
    expect(isMajor('Naissance de Tolshain (Wanluan), fils de Wanpual et Wanpaik.')).toBe(false);
    expect(isMajor("Naissance d'Etvat (Trachiat), fils de Trotdial et Vee.")).toBe(false);
    expect(isMajor('Biarthair (Sharyia) est mort de maladie à 0 ans.')).toBe(false);
    expect(isMajor('Une grande sécheresse frappe la région de la tribu Tridai : la pluie ne vient plus.')).toBe(true);
    // La mort d'une seule personne n'est jamais un grand moment : la fièvre, la famine et la mort d'un chef ont leur propre ligne.
    expect(isMajor('Biarthair (Sharyia) est mort de maladie avant d’avoir un an.')).toBe(false);
    expect(isMajor('Biarthair (Sharyia) est morte de maladie à 1 an.')).toBe(false);
    expect(isMajor('Kuan (Shim) est mort de la fièvre qui frappe la tribu à 4 ans.')).toBe(false);
    expect(isMajor('Yuasyuas Trois-Doigts (Yuanuat) est morte de soif à 32 ans.')).toBe(false);
    expect(isMajor('On appelle désormais Kuan « Trois-Doigts » : deux doigts perdus dans un combat.')).toBe(false);
    expect(isMajor('La fièvre se déclare chez la tribu Shim.')).toBe(true);
    expect(isMajor('Le chef Sugiash mène la tribu Ranet à la guerre contre la tribu Rachet : ils ont tué Giashrush.')).toBe(true);
  });
  it('ne sort une carte que lorsqu’il y a quelque chose à dire', () => {
    const shown = (text: string) => isMajor(text) && momentKind(text).weight >= WORTH_A_CARD;
    for (const dull of [
      'Vatdotet (Trachiat) est morte de maladie à 0 ans.',
      'Naissance de Trachat (Trachiat), fille de Wechiat et Trottria.',
      'Menée par Shoubia, téméraire, la tribu Shoukiat part vers une forêt tempérée.',
      'La tribu Trachiat a maintenant un mot pour le troupeau : « wewe ».',
      'Chiatee, prudente, est désormais plus écoutée que Biar : elle devient cheffe de la tribu Trachiat.',
    ]) expect(shown(dull), dull).toBe(false);
    for (const great of [
      'Ranou (égoïste) frotte deux bois l\'un contre l\'autre et fait jaillir une flamme ! La tribu Khokreil sait désormais allumer un feu.',
      'Première récolte pour la tribu Wowo : ce qu\'elle avait semé a donné bien plus de grain.',
      'La tribu Bimcha a disparu.',
      'Une phrase que personne n\'a prévue.',
    ]) expect(shown(great), great).toBe(true);
    expect(momentKind('Ranou frotte deux bois et fait jaillir une flamme !').weight).toBeGreaterThan(momentKind('Une grande sécheresse frappe la région de la tribu Shim.').weight);
  });
});
