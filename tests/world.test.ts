import { describe, expect, it } from 'vitest';
import { Camera } from '../src/render/camera';
import { generateWorld } from '../src/world/generate';
import { tileIndex } from '../src/world/world';

const W = 128, H = 64;

describe('génération du monde', () => {
  const a = generateWorld(123, W, H);

  it('est identique pour la même graine', () => {
    const b = generateWorld(123, W, H);
    expect(b.elevation).toEqual(a.elevation);
    expect(b.biome).toEqual(a.biome);
  });

  it('change avec la graine', () => {
    expect(generateWorld(124, W, H).elevation).not.toEqual(a.elevation);
  });

  it('a environ deux tiers d\'océans', () => {
    const water = a.elevation.filter((e) => e < 0).length / a.elevation.length;
    expect(water).toBeGreaterThan(0.6);
    expect(water).toBeLessThan(0.68);
  });

  it('est plus chaud à l\'équateur qu\'aux pôles', () => {
    const rowMean = (y: number) => a.temperature.slice(y * W, (y + 1) * W).reduce((s, v) => s + v, 0) / W;
    expect(rowMean(H / 2)).toBeGreaterThan(rowMean(0) + 30);
    expect(rowMean(H / 2)).toBeGreaterThan(rowMean(H - 1) + 30);
  });

  it('donne des ressources nulles en mer', () => {
    for (let i = 0; i < a.elevation.length; i++) if (a.elevation[i] < -200) expect(a.wood[i]).toBe(0);
  });
});

describe('carte', () => {
  it('se raccorde à l\'est et à l\'ouest', () => {
    const w = generateWorld(1, W, H);
    expect(tileIndex(w, -1, 10)).toBe(tileIndex(w, W - 1, 10));
    expect(tileIndex(w, W, 10)).toBe(tileIndex(w, 0, 10));
  });

  it('la caméra garde le point sous le doigt quand on zoome', () => {
    const cam = new Camera(512, 256);
    cam.setViewport(400, 800);
    cam.fit();
    cam.zoomAt(1, 0, 0);
    const before = cam.screenToWorld(120, 300);
    cam.zoomAt(2, 120, 300);
    const after = cam.screenToWorld(120, 300);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
  });
});
