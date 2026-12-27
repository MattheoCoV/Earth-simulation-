import { readFileSync } from 'node:fs';
import { setFlagsFromString } from 'node:v8';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { LARGE, ROOM, blankWith, roomy } from '../src/core/roomy';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';

// On demande au moteur lui-même comment il range un objet : vite à lire, ou comme un dictionnaire.
setFlagsFromString('--allow-natives-syntax');
const quick = new Function('o', 'return %HasFastProperties(o)') as (o: object) => boolean;
const alike = new Function('a', 'b', 'return %HaveSameMap(a, b)') as (a: object, b: object) => boolean;

describe('de grands objets qui se lisent vite', () => {
  it('un objet de quatre cents propriétés garde ses valeurs, leur ordre, et se lit vite', () => {
    const big = Object.fromEntries(Array.from({ length: 420 }, (_, n) => [`champ${n}`, n % 3 ? n : `texte ${n}`]));
    const same = roomy(big);
    expect(same).toEqual(big);
    expect(Object.keys(same)).toEqual(Object.keys(big));
    expect(Object.getPrototypeOf(same)).toBe(Object.prototype);
    expect(quick(same)).toBe(true);
  });

  it('deux objets faits dans un autre ordre finissent rangés pareil', () => {
    const keys = Array.from({ length: 200 }, (_, n) => `k${n}`), one = blankWith(keys);
    const two = roomy(Object.fromEntries([...keys].reverse().map((k, n) => [k, n])), one);
    expect(Object.keys(two)).toEqual(keys);
    expect(two.k0).toBe(199);
    // Une propriété que le modèle n'a pas vient à la fin ; celle qui manque n'est pas inventée.
    expect(Object.keys(roomy({ c: 1, a: 2 }, { a: 0, b: 0 }))).toEqual(['a', 'c']);
  });

  it('les tribus et les habitants d’une planète neuve, puis reprise, se lisent vite', () => {
    const sim = new Simulation(5), again = loadSim(saveSim(sim)).sim;
    for (const s of [sim, again]) {
      for (let h = 0; h < 48; h++) s.step();
      expect(quick(s.people)).toBe(true);
      for (const t of s.people.tribes) expect(quick(t) && alike(t, s.people.tribes[0])).toBe(true);
    }
    expect(Object.keys(sim.people).length).toBeGreaterThan(LARGE);
  });

  it('une vieille planète aussi, et il reste de la place pour d’autres propriétés', () => {
    const { sim } = loadSim(new Uint8Array(gunzipSync(readFileSync('public/planetes/monde-moderne.planete'))));
    for (let h = 0; h < 6; h++) sim.step();
    expect(quick(sim.people)).toBe(true);
    for (const t of sim.people.tribes) expect(quick(t) && alike(t, sim.people.tribes[0])).toBe(true);
    // Au-delà de ROOM, tout redeviendrait lent d'un coup : il faudrait alors ranger une partie des champs dans un sous-objet, comme `modern`.
    expect(Object.keys(sim.people.tribes[0]).length).toBeLessThan(ROOM - 20);
  });
});
