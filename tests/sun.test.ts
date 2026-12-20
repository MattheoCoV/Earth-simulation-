import { describe, expect, it } from 'vitest';
import { Sun, localHour, localTick } from '../src/climate/sun';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';

const W = 512, H = 256;
/** Ligne de la carte à une latitude donnée. */
const rowAt = (lat: number) => ((90 - lat) / 180) * H;

/** Nombre d'heures de nuit sur une journée, à un endroit, à partir d'un instant. */
function nightHours(sun: Sun, startTick: number, x: number, y: number): number {
  let n = 0;
  for (let k = 0; k < 24 * 4; k++) if (sun.at(startTick + k / 4).night(x, y)) n += 0.25;
  return n;
}

describe('soleil', () => {
  it("l'heure dépend de la longitude : midi à l'ouest quand il est minuit au milieu de la carte", () => {
    expect(localHour(12, 0, W)).toBeCloseTo(12);
    expect(localHour(12, W / 2, W)).toBeCloseTo(0);
    expect(localHour(0, W / 4, W)).toBeCloseTo(6);
    expect(localTick(100, W / 2, W)).toBeCloseTo(112);
  });

  it('fait nuit chez les uns pendant que les autres sont en plein jour', () => {
    const sun = new Sun(W, H).at(0);
    const eq = rowAt(0);
    expect(sun.night(0, eq)).toBe(true); // minuit
    expect(sun.night(W / 2, eq)).toBe(false); // midi
  });

  it("à l'équateur, la nuit dure environ 11 h toute l'année", () => {
    const sun = new Sun(W, H);
    for (const day of [0, 90, 135, 270]) {
      const n = nightHours(sun, day * TICKS_PER_DAY, 0, rowAt(0));
      expect(n).toBeGreaterThan(10);
      expect(n).toBeLessThan(12.5);
    }
  });

  it("les nuits sont courtes en été et longues en hiver, et l'été du nord est l'hiver du sud", () => {
    const sun = new Sun(W, H);
    const summerNorth = 135 * TICKS_PER_DAY, winterNorth = 315 * TICKS_PER_DAY;
    const north = rowAt(45), south = rowAt(-45);
    expect(nightHours(sun, summerNorth, 0, north)).toBeLessThan(9);
    expect(nightHours(sun, winterNorth, 0, north)).toBeGreaterThan(14);
    expect(nightHours(sun, summerNorth, 0, south)).toBeGreaterThan(14);
  });

  it("près des pôles, il y a des jours sans nuit et des nuits sans jour", () => {
    const sun = new Sun(W, H);
    const arctic = rowAt(80);
    expect(nightHours(sun, 135 * TICKS_PER_DAY, 0, arctic)).toBe(0);
    expect(nightHours(sun, 315 * TICKS_PER_DAY, 0, arctic)).toBe(24);
    // Et cela recommence d'une année sur l'autre.
    expect(nightHours(sun, TICKS_PER_YEAR + 135 * TICKS_PER_DAY, 0, arctic)).toBe(0);
  });
});
