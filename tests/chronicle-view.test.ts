import { describe, expect, it } from 'vitest';
import { isMajor } from '../src/ui/chronicle';

describe('chronique : grands moments', () => {
  it('met à part les petits faits de tous les jours', () => {
    expect(isMajor('Naissance de Tolshain (Wanluan), fils de Wanpual et Wanpaik.')).toBe(false);
    expect(isMajor('Biarthair (Sharyia) est mort de maladie à 0 ans.')).toBe(false);
    expect(isMajor('Une grande sécheresse frappe la région de la tribu Tridai : la pluie ne vient plus.')).toBe(true);
    expect(isMajor('Kuan (Shim) est mort de la fièvre qui frappe la tribu à 4 ans.')).toBe(true);
    expect(isMajor('Le chef Sugiash mène la tribu Ranet à la guerre contre la tribu Rachet : ils ont tué Giashrush.')).toBe(true);
  });
});
