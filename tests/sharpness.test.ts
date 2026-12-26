import { describe, expect, it } from 'vitest';
import { Sharpness } from '../src/render/sharpness';

/** Une ville trop grande pour l'appareil se dessine moins finement, sans que l'écran change d'avis sans arrêt. */
describe('Finesse du dessin', () => {
  const run = (s: Sharpness, n: number, dt: number) => Array.from({ length: n }, () => s.frame(dt)).filter(Boolean).length;

  it('baisse par paliers quand les images traînent, puis remonte après un long calme', () => {
    const s = new Sharpness();
    expect(run(s, 23, 100)).toBe(0);
    expect(s.scale).toBe(1);
    run(s, 1, 100);
    expect(s.scale).toBe(0.75);
    run(s, 200, 100);
    expect(s.scale).toBe(0.55);
    run(s, 100, 16);
    expect(s.scale).toBe(0.55);
    run(s, 6000, 16);
    expect(s.scale).toBe(1);
  });

  it('ne bouge pas pour une image en retard, un onglet qui revient ou un rythme moyen', () => {
    const s = new Sharpness();
    for (let k = 0; k < 300; k++) s.frame(k % 5 ? 20 : 120);
    s.frame(60_000);
    run(s, 500, 45);
    expect(s.scale).toBe(1);
  });
});
