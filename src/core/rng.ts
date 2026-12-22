/**
 * Générateur pseudo-aléatoire à graine (sfc32).
 * Même graine => même suite de nombres => même monde et même histoire.
 * Tout le hasard de la simulation doit passer par ici, jamais par Math.random().
 */
export class Rng {
  /** Les 4 états, en entiers 32 bits (un tableau typé évite au moteur de créer des nombres à virgule). */
  private readonly s = new Int32Array(4);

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
    for (let k = 0; k < 4; k++) this.s[k] = next();
    for (let i = 0; i < 12; i++) this.nextUint32();
  }

  /** Entier non signé sur 32 bits. */
  nextUint32(): number {
    const s = this.s;
    const b = s[1], c = s[2], d = s[3];
    const t = (((s[0] + b) | 0) + d) | 0;
    s[3] = d + 1;
    s[0] = b ^ (b >>> 9);
    s[1] = c + (c << 3);
    s[2] = ((c << 21) | (c >>> 11)) + t;
    return t >>> 0;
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
