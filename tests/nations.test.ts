import { describe, expect, it } from 'vitest';
import { nationWords } from '../src/events/nations';

/** Au temps des usines, on dit la ville, plus la tribu. */
describe('Des tribus aux pays', () => {
  const nations = new Map([['Bialial', 'Tartur'], ['Yalkhiar', 'Khiakhia'], ['Vechiat', 'Chiate']]);
  const say = (s: string) => nationWords(s, nations);

  it('remplace la tribu par sa ville, sans toucher aux autres', () => {
    expect(say('La tribu Bialial entre dans l’âge atomique.')).toBe('Tartur entre dans l’âge atomique.');
    expect(say('Le maréchal Dol de la tribu Vechiat invite la tribu Eve.')).toBe('Le maréchal Dol de Chiate invite la tribu Eve.');
    expect(say('La tribu Bialialet n’est pas la tribu Bialial.')).toBe('La tribu Bialialet n’est pas Tartur.');
    expect(say('Bialbial (Yalkhiar) et Pian (Tairviar), (prudente)')).toBe('Bialbial (Khiakhia) et Pian (Tairviar), (prudente)');
  });

  it('sait dire un village, un camp et une liste', () => {
    expect(say('La foudre met le feu non loin du camp de la tribu Vechiat.')).toBe('La foudre met le feu non loin de Chiate.');
    expect(say('Le village de la tribu Yalkhiar tombe. Le village de la tribu Eve aussi.')).toBe('Khiakhia tombe. Le village de la tribu Eve aussi.');
    expect(say('Les tribus Bialial et Yalkhiar deviennent alliées.')).toBe('Tartur et Khiakhia deviennent alliées.');
    expect(say('Les tribus Eve, Vechiat et Ete refusent.')).toBe('La tribu Eve, Chiate et la tribu Ete refusent.');
    expect(say('Une route relie les villages des tribus Eve et Vechiat.')).toBe('Une route relie les villages de la tribu Eve et de Chiate.');
    expect(say('La pluie revient enfin chez la tribu Vechiat : c’est fini.')).toBe('La pluie revient enfin à Chiate : c’est fini.');
    expect(say('Il gèle chez la tribu Eve, la tribu Vechiat et la tribu Ete.')).toBe('Il gèle chez la tribu Eve, à Chiate et chez la tribu Ete.');
    expect(say('Chez la tribu Eve, on chante. Chez la tribu Bialial aussi.')).toBe('Chez la tribu Eve, on chante. À Tartur aussi.');
    expect(say('Le froid lâche les tribus Bialial, Eve et 14 autres.')).toBe('Le froid lâche Tartur, la tribu Eve et 14 autres peuples.');
    expect(say('Il fait sec chez les tribus Eve, Bialial et 5 autres.')).toBe('Il fait sec chez la tribu Eve, à Tartur et chez 5 autres peuples.');
    expect(say('Les tribus Eve et Ete se parlent.')).toBe('Les tribus Eve et Ete se parlent.');
  });

  it('dit d’où l’on part, et n’écrit pas « de Eiei »', () => {
    expect(say('Bial part de chez la tribu Vechiat avec 81 volontaires.')).toBe('Bial part de Chiate avec 81 volontaires.');
    expect(say('La peste vient de chez la tribu Eve.')).toBe('La peste vient de chez la tribu Eve.');
    const eiei = new Map([['Ei', 'Eiei']]);
    expect(nationWords('Les greniers de la tribu Ei sont pleins.', eiei)).toBe('Les greniers d’Eiei sont pleins.');
    expect(nationWords('Le port de Eiei, et celui de Eieir.', eiei)).toBe('Le port d’Eiei, et celui de Eieir.');
  });
});
