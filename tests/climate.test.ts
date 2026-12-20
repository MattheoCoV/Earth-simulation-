import { describe, expect, it } from 'vitest';
import { Climate, ECOLOGY_DAYS } from '../src/climate/climate';
import { generateWorld } from '../src/world/generate';

const W = 128, H = 64;
const world = generateWorld(7, W, H);

/** Fait tourner le climat jusqu'au jour donné (en partant du jour 0). */
function runTo(day: number): Climate {
  const c = new Climate(world, 7);
  for (let d = 0; d <= day; d += ECOLOGY_DAYS) c.update(d);
  return c;
}

const rowMean = (a: Float32Array, y: number) => a.slice(y * W, (y + 1) * W).reduce((s, v) => s + v, 0) / W;
const NORTH = Math.round(H * 0.2); // ~54° N
const SOUTH = Math.round(H * 0.8); // ~54° S
const NORTH_SUMMER = 360 + 135, NORTH_WINTER = 360 + 315;

describe('saisons', () => {
  it('l\'été du nord est l\'hiver du sud', () => {
    const summer = runTo(NORTH_SUMMER), winter = runTo(NORTH_WINTER);
    expect(rowMean(summer.temperature, NORTH)).toBeGreaterThan(rowMean(winter.temperature, NORTH) + 10);
    expect(rowMean(summer.temperature, SOUTH)).toBeLessThan(rowMean(winter.temperature, SOUTH) - 10);
  });

  it('l\'équateur change peu', () => {
    const summer = runTo(NORTH_SUMMER), winter = runTo(NORTH_WINTER);
    expect(Math.abs(rowMean(summer.temperature, H / 2) - rowMean(winter.temperature, H / 2))).toBeLessThan(4);
  });

  it('il neige plus en hiver qu\'en été dans le nord', () => {
    const summer = runTo(NORTH_SUMMER), winter = runTo(NORTH_WINTER);
    expect(rowMean(winter.snow, NORTH)).toBeGreaterThan(rowMean(summer.snow, NORTH));
  });

  it('la végétation est plus haute en été qu\'en hiver dans le nord', () => {
    const summer = runTo(NORTH_SUMMER), winter = runTo(NORTH_WINTER);
    expect(rowMean(summer.plants, NORTH)).toBeGreaterThan(rowMean(winter.plants, NORTH));
  });

  it('le gibier reste sur terre et dans [0, 1]', () => {
    const c = runTo(720);
    for (let i = 0; i < c.game.length; i++) {
      if (world.elevation[i] < 0) expect(c.game[i]).toBe(0);
      expect(c.game[i]).toBeGreaterThanOrEqual(0);
      expect(c.game[i]).toBeLessThanOrEqual(1);
    }
  });
});
