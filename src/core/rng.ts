/**
 * Générateur pseudo-aléatoire à graine (sfc32).
 * Même graine => même suite de nombres => même monde et même histoire.
 * Tout le hasard de la simulation doit passer par ici, jamais par Math.random().
 */
export class Rng {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(seed: number) {
    // On dérive 4 états de 32 bits à partir de la graine (splitmix32).
    let s = seed >>> 0;
    const next = () => {
      s = (s + 0x9e3779b9) >>> 0;
      let z = s;
      z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
      z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
      return (z ^ (z >>> 16)) >>> 0;
    };
    this.a = next();
    this.b = next();
    this.c = next();
    this.d = next();
    for (let i = 0; i < 12; i++) this.nextUint32();
  }

  /** Entier non signé sur 32 bits. */
  nextUint32(): number {
    const t = (((this.a + this.b) >>> 0) + this.d) >>> 0;
    this.d = (this.d + 1) >>> 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) >>> 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) >>> 0;
    return t;
  }

  /** Réel dans [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Réel dans [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Entier dans [0, n). */
  int(n: number): number {
    return Math.floor(this.next() * n);
  }

  /** Vrai avec la probabilité p. */
  chance(p: number): boolean {
    return this.next() < p;
  }
}

/** Graine aléatoire pour une nouvelle planète (le seul endroit où le hasard du navigateur est permis). */
export function randomSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}
