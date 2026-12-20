import type { Rng } from '../core/rng';

/**
 * Traits de caractère, chacun entre 0 et 1, tirés à la naissance.
 * Ils pèsent sur toutes les décisions (voir decide.ts) :
 * - curiosité : explorer loin, s'approcher de l'inconnu (le feu, plus tard) ;
 * - prudence : réagir tôt aux besoins, rester près du camp, éviter les risques ;
 * - sociabilité : rester avec les autres, partager ce qu'on sait ;
 * - générosité : donner sa nourriture à ceux qui ont faim ;
 * - ardeur : travailler (cueillir, chasser) même sans faim, se reposer moins.
 */
export const TRAITS = ['curiosity', 'caution', 'sociability', 'generosity', 'drive'] as const;
export type Trait = (typeof TRAITS)[number];

/** Tire un trait : la plupart des gens sont moyens, quelques-uns extrêmes. */
export function rollTrait(rng: Rng): number {
  // Moyenne de 2 tirages : courbe en cloche douce, centrée sur 0,5.
  return (rng.next() + rng.next()) / 2;
}

const WORDS: Record<Trait, [low: string, high: string, lowF: string, highF: string]> = {
  curiosity: ['casanier', 'curieux', 'casanière', 'curieuse'],
  caution: ['téméraire', 'prudent', 'téméraire', 'prudente'],
  sociability: ['solitaire', 'sociable', 'solitaire', 'sociable'],
  generosity: ['égoïste', 'généreux', 'égoïste', 'généreuse'],
  drive: ['nonchalant', 'travailleur', 'nonchalante', 'travailleuse'],
};

/** Les traits marquants d'une personne, en mots (ex. « très curieuse, solitaire »). */
export function describeTraits(values: Record<Trait, number>, male: boolean): string[] {
  const out: { w: string; strength: number }[] = [];
  for (const t of TRAITS) {
    const v = values[t];
    const [lo, hi, loF, hiF] = WORDS[t];
    const strength = Math.abs(v - 0.5);
    if (strength < 0.15) continue;
    const word = v > 0.5 ? (male ? hi : hiF) : male ? lo : loF;
    out.push({ w: (strength > 0.3 ? 'très ' : '') + word, strength });
  }
  out.sort((a, b) => b.strength - a.strength);
  return out.length ? out.map((o) => o.w) : ['équilibré' + (male ? '' : 'e')];
}
