import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Camera } from '../src/render/camera';
import { Still, type StillPaint, type StillView } from '../src/render/still';

const blits: { x: number; y: number; w?: number }[] = [];
const fakeContext = () => ({ setTransform() {}, clearRect() {}, save() {}, restore() {}, drawImage: (_: unknown, x: number, y: number, w?: number) => void blits.push({ x, y, w }) });
const before = globalThis.document;
beforeAll(() => void (globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: fakeContext }) } as never));
afterAll(() => void (globalThis.document = before));

/** Une carte de téléphone, et le compte de ce que l'on repeint. */
function setup() {
  const cam = new Camera(256, 128), still = new Still(), done = { under: 0, ground: 0 }, late = { under: false, ground: false }, seen: Camera[] = [];
  cam.zoom = 100;
  cam.setViewport(400, 800);
  (cam.cx = 100), (cam.cy = 60);
  const paint: StillPaint = { under: (_, c) => (done.under++, seen.push(c), late.under), ground: () => (done.ground++, late.ground) };
  let now = 0, soft: unknown[] = [0], firm: unknown[] = [0];
  const frame = (ms = 16, dpr = 2) => ((now += ms), still.ready({ cam, worldW: 256, dpr, now, firm, soft } as StillView, paint));
  return { cam, still, done, late, seen, frame, news: () => void (soft = [{}]), pick: () => void (firm = [{}]) };
}

describe('le sol gardé d’une image à l’autre', () => {
  it('se peint une fois, puis sert à toutes les images où rien ne change', () => {
    const { done, frame, still } = setup();
    for (let k = 0; k < 50; k++) expect(frame()).toEqual({ cx: 100, cy: 60 });
    expect(done).toEqual({ under: 1, ground: 1 });
    expect(still.waiting).toBe(false);
  });

  it('glisse sans être repeint, toujours calé sur un pixel entier', () => {
    const { cam, done, frame, still } = setup();
    frame();
    for (let k = 0; k < 12; k++) {
      cam.cx += 0.0123;
      const at = frame();
      blits.length = 0;
      still.draw(fakeContext() as never, 'under');
      expect(Number.isInteger(blits[0].x) && Number.isInteger(blits[0].y)).toBe(true);
      // Ce qui va dessus suit le sol, à un demi-pixel près de l'endroit demandé.
      expect(Math.abs(at.cx - cam.cx) * 200).toBeLessThanOrEqual(0.5001);
    }
    expect(done.under).toBe(1);
  });

  it('se repeint avant de laisser voir un bord, avec de l’avance du côté où l’on va', () => {
    const { cam, done, seen, frame } = setup();
    frame();
    for (let k = 0; k < 60; k++) (cam.cx += 0.1), frame();
    expect(done.under).toBeGreaterThan(1);
    expect(done.under).toBeLessThan(20);
    const last = seen.at(-1)!;
    expect(last.viewW).toBeGreaterThan(cam.viewW);
    expect(Math.abs(last.cx - cam.cx) * cam.zoom).toBeLessThanOrEqual((last.viewW - cam.viewW) / 2 + 0.01);
  });

  it('s’étire pendant un zoom, et se repeint au net dès qu’il s’arrête', () => {
    const { cam, done, frame, still } = setup();
    frame();
    for (let k = 0; k < 8; k++) (cam.zoom *= 1.02), frame();
    expect(done.under).toBe(1);
    expect(still.waiting).toBe(true);
    frame();
    expect(done.under).toBe(2);
    expect(still.waiting).toBe(false);
    // Un zoom très lent (le mode cinéma) se repeint à chaque image : sa netteté ne clignote pas.
    for (let k = 0; k < 5; k++) (cam.zoom *= 1.001), frame();
    expect(done.under).toBe(7);
  });

  it('attend un peu pour montrer ce qui a poussé, mais montre tout de suite la tribu choisie', () => {
    const { done, frame, still, news, pick } = setup();
    frame();
    news();
    frame();
    expect(done.under).toBe(1);
    expect(still.waiting).toBe(true);
    frame(2000);
    expect(done).toEqual({ under: 2, ground: 1 });
    frame();
    expect(done).toEqual({ under: 2, ground: 2 });
    expect(still.waiting).toBe(false);
    pick();
    frame();
    expect(done).toEqual({ under: 3, ground: 3 });
  });

  it('continue tant que le paysage n’est pas prêt, puis se repose', () => {
    const { done, late, frame, still } = setup();
    late.under = true;
    for (let k = 0; k < 4; k++) frame();
    expect(done).toEqual({ under: 4, ground: 1 });
    late.under = false;
    frame(), frame(), frame();
    expect(done.under).toBe(5);
    expect(still.waiting).toBe(false);
  });

  it('ne peint pas deux fois le même endroit quand on voit toute la planète', () => {
    const { cam, seen, frame } = setup();
    cam.setViewport(1800, 940);
    cam.fit();
    frame();
    expect(seen[0].viewW).toBeLessThanOrEqual(256 * cam.zoom + 0.01);
  });

  it('rend la mémoire quand on ferme la carte à plat, et repart ensuite', () => {
    const { done, frame, still } = setup();
    frame();
    still.drop();
    expect(still.waiting).toBe(false);
    blits.length = 0;
    still.draw(fakeContext() as never, 'under');
    expect(blits).toHaveLength(0);
    frame();
    expect(done.under).toBe(2);
  });
});
