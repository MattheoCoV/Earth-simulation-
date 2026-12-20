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
    const n = min + rng.int(max - min + 1);
    let w = '';
    for (let i = 0; i < n; i++) w += this.syllables[rng.int(this.syllables.length)];
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
}

function pick<T>(rng: Rng, from: readonly T[], n: number): T[] {
  const copy = [...from];
  const out: T[] = [];
  for (let i = 0; i < n && copy.length; i++) out.push(copy.splice(rng.int(copy.length), 1)[0]);
  return out;
}
