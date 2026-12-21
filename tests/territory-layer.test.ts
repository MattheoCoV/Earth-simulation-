import { describe, expect, it } from 'vitest';
import { territoryOutlines } from '../src/render/territoryLayer';

describe('contours des territoires', () => {
  it('un bloc de cases donne une seule boucle fermée, adoucie, qui l’entoure', () => {
    const W = 10, H = 8;
    const owner = new Int16Array(W * H).fill(-1);
    for (let y = 2; y < 5; y++) for (let x = 3; x < 7; x++) owner[y * W + x] = 2;
    const [o] = territoryOutlines(owner, W, H);
    expect(o.tribe).toBe(2);
    expect(o.loops.length).toBe(1);
    const xs = o.loops[0].filter((_, k) => k % 2 === 0), ys = o.loops[0].filter((_, k) => k % 2 === 1);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(3);
    expect(Math.max(...xs)).toBeLessThanOrEqual(7);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(2);
    expect(Math.max(...ys)).toBeLessThanOrEqual(5);
    expect(o.loops[0].length).toBeGreaterThan(8); // coins adoucis
  });

  it('deux tribus voisines et un trou : chaque tribu a ses boucles', () => {
    const W = 12, H = 10;
    const owner = new Int16Array(W * H).fill(-1);
    for (let y = 1; y < 8; y++) for (let x = 1; x < 6; x++) owner[y * W + x] = 0;
    owner[4 * W + 3] = -1; // une clairière au milieu
    for (let y = 1; y < 8; y++) for (let x = 6; x < 10; x++) owner[y * W + x] = 1;
    const out = territoryOutlines(owner, W, H);
    expect(out.find((o) => o.tribe === 0)!.loops.length).toBe(2);
    expect(out.find((o) => o.tribe === 1)!.loops.length).toBe(1);
  });
});
