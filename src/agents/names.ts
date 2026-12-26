import type { Rng } from '../core/rng';

/**
 * Chaque tribu a sa propre « langue » : un petit jeu de syllabes tiré au hasard.
 * Les noms d'une même tribu se ressemblent, ceux de deux tribus différentes non.
 */
const ONSETS = ['', 'b', 'd', 'g', 'k', 'l', 'm', 'n', 'p', 'r', 's', 't', 'v', 'z', 'h', 'ch', 'th', 'kh', 'sh', 'y', 'w', 'br', 'tr', 'kr', 'dr'];
const VOWELS = ['a', 'e', 'i', 'o', 'u', 'a', 'e', 'o', 'ai', 'ou', 'ei', 'ia', 'ua'];
const CODAS = ['', '', '', 'n', 'm', 'r', 'l', 's', 'k', 't', 'sh'];

export class Language {
  private readonly syllables: string[];

  constructor(rng: Rng) {
    const onsets = pick(rng, ONSETS, 7);
    const vowels = pick(rng, VOWELS, 4);
    const codas = pick(rng, CODAS, 3);
    const set = new Set<string>();
    while (set.size < 14) {
      set.add(onsets[rng.int(onsets.length)] + vowels[rng.int(vowels.length)] + codas[rng.int(codas.length)]);
    }
    this.syllables = [...set];
  }

  word(rng: Rng, min = 2, max = 3): string {
    const parts: string[] = [];
    for (let n = min + rng.int(max - min + 1); n > 0; n--) parts.push(this.syllables[rng.int(this.syllables.length)]);
    const w = shorten(parts);
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
}

/** Au-delà, un nom ne se lit plus d'un coup d'œil et ne tient plus sous un personnage. */
export const NAME_LENGTH = 8;

/**
 * Un nom trop long s'use à force d'être dit : il perd sa dernière syllabe, puis ce qui ferme les autres.
 * « Trachiattrial » devient « Trachiat », « Khaisshoush » devient « Khaishoush » puis « Khaishou ».
 */
export function shorten(parts: string[]): string {
  const kept = [...parts];
  while (kept.length > 2 && kept.join('').length > NAME_LENGTH) kept.pop();
  for (let k = 0; k < kept.length && kept.join('').length > NAME_LENGTH; k++) kept[k] = kept[k].replace(/[^aeiou]+$/, '');
  return kept.join('');
}

function pick<T>(rng: Rng, from: readonly T[], n: number): T[] {
  const copy = [...from];
  const out: T[] = [];
  for (let i = 0; i < n && copy.length; i++) out.push(copy.splice(rng.int(copy.length), 1)[0]);
  return out;
}
