import { describe, expect, it } from 'vitest';
import { TICKS_PER_YEAR } from '../src/core/time';
import { FOLK, type Frame } from '../src/society/reel';
import { flightPath, lengthOf, storyboard } from '../src/ui/film';

const year = (n: number) => n * TICKS_PER_YEAR;
const world = { width: 512, height: 256 }, size = { W: 400, H: 600 };
/** Une pellicule où des peuples (numéro, est, sud, habitants) ne bougent pas. */
const reel = (years: number, folk: number[][]): Frame[] =>
  Array.from({ length: years + 1 }, (_, k) => {
    const f = new Float32Array(folk.length * FOLK);
    folk.forEach(([id, x, y, n], q) => f.set([id, x, y, n, 0, 0], q * FOLK));
    return { tick: year(k), land: Uint16Array.of(0, world.width * world.height), folk: f };
  });

describe('Le film de la planète', () => {
  it('ne montre jamais deux choses à la fois, et garde les plus grandes', () => {
    const news = Array.from({ length: 400 }, (_, k) => ({ tick: year(k / 4), text: k === 200 ? 'La tribu Ora invente l\'écriture.' : `Bataille de la colline : ${k}`, tribe: 1 }));
    const scenes = storyboard(news, 0, year(100));
    expect(scenes.length).toBeGreaterThan(2);
    expect(scenes.some((s) => s.text.includes('écriture'))).toBe(true);
    const gap = (4.5 / lengthOf(100)) * year(100);
    scenes.forEach((s, k) => k && expect(s.tick - scenes[k - 1].tick).toBeGreaterThan(gap));
    // La dixième bataille compte moins que la première : le film ne tourne pas en rond.
    expect(scenes.filter((s) => s.icon === 'swords').length).toBeLessThan(5);
  });

  it('tient debout quand presque rien ne s’est passé', () => {
    expect(storyboard([], 0, year(3))).toEqual([]);
    expect(storyboard([{ tick: 5, text: 'La tribu Ora invente l\'écriture.', tribe: 0 }], 5, 5).length).toBeLessThan(2);
    const empty = reel(2, []);
    expect(flightPath(empty, [], 20, size, world).every((v) => Number.isFinite(v.x + v.y + v.z) && v.z > 0)).toBe(true);
  });

  it('la caméra va voir ceux dont on parle, par le plus court chemin', () => {
    const frames = reel(100, [[0, 500, 100, 50], [1, 20, 140, 10]]);
    const scenes = [{ tick: year(50), text: '', icon: '', tone: '', tribe: 1 }];
    const path = flightPath(frames, scenes, 42, size, world);
    // Les deux peuples sont voisins par-dessus le bord de la carte : la caméra ne fait pas le tour de la planète.
    for (const v of path) expect(Math.abs(v.x - 516)).toBeLessThan(40);
    const lonely = flightPath(reel(100, [[0, 100, 100, 50], [1, 300, 140, 10]]), scenes, 42, size, world);
    expect(Math.abs(lonely[100].x - 100)).toBeLessThan(1);
    expect(Math.abs(lonely[300].x - 300)).toBeLessThan(5);
  });
});
