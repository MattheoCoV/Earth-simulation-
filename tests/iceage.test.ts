import { describe, expect, it } from 'vitest';
import { chillAt, coldWeight, comesAlone, hastenThaw, iceShade, startIce } from '../src/climate/iceage';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { DAYS_PER_YEAR, TICKS_PER_DAY } from '../src/core/time';
import { usePower } from '../src/society/powers';

const small = () => new Simulation(5, 128, 64);
const weeks = (s: Simulation, n: number) => {
  for (let k = 0; k < n * 7 * TICKS_PER_DAY; k++) s.step();
};
const mean = (a: Float32Array) => a.reduce((x, y) => x + y, 0) / a.length;

describe('L’âge de glace', () => {
  it('ne vient jamais seul avant l’an 140, puis une fois au plus par cycle', () => {
    let came = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const days: number[] = [];
      for (let day = 0; day < 420 * DAYS_PER_YEAR; day += 7) if (comesAlone(seed, day)) days.push(day);
      expect(days.every((d) => d >= 140 * DAYS_PER_YEAR)).toBe(true);
      expect(days.length).toBeLessThanOrEqual(2);
      came += days.length;
    }
    // À peu près une fois sur trois.
    expect(came).toBeGreaterThan(20);
    expect(came).toBeLessThan(65);
  });

  it('s’installe, dure, puis s’en va', () => {
    const s = small();
    startIce(s, 0);
    const at = (y: number) => chillAt(s.ice, y * DAYS_PER_YEAR);
    expect(at(0)).toBe(0);
    expect(at(5)).toBeCloseTo(4);
    expect(at(15)).toBeCloseTo(8);
    expect(at(33)).toBeCloseTo(4);
    expect(at(39)).toBe(0);
    // Les pôles perdent bien plus que l'équateur.
    expect(coldWeight(80)).toBeGreaterThan(2 * coldWeight(0));
  });

  it('le dégel peut venir plus tôt, une seule fois', () => {
    for (const y of [4, 14]) {
      const s = small();
      startIce(s, 0);
      const day = y * DAYS_PER_YEAR, before = chillAt(s.ice, day);
      expect(hastenThaw(s.ice!, day)).toBe(true);
      expect(chillAt(s.ice, day)).toBeCloseTo(before);
      expect(chillAt(s.ice, day + 5 * DAYS_PER_YEAR)).toBeLessThan(before * 0.6);
      expect(hastenThaw(s.ice!, day + 30)).toBe(false);
    }
  });

  it('refroidit toute la planète, fait descendre la glace, et se garde avec elle', () => {
    const warm = small(), cold = small();
    startIce(cold, 0);
    cold.ice!.start = -12 * DAYS_PER_YEAR;
    weeks(warm, 6);
    weeks(cold, 6);
    expect(warm.climate.chill).toBe(0);
    expect(mean(cold.climate.temperature)).toBeLessThan(mean(warm.climate.temperature) - 5);
    expect(mean(cold.climate.seaIce)).toBeGreaterThan(mean(warm.climate.seaIce));
    expect(cold.chronicle.since(-1).some((e) => e.text.includes('âge de glace'))).toBe(true);
    let far = 0, near = 0;
    for (let i = 0; i < cold.world.elevation.length; i++) (far += iceShade(cold.world, i, 8)), (near += iceShade(cold.world, i, 0));
    expect(far).toBeGreaterThan(near * 1.2);
    const back = loadSim(saveSim(cold)).sim;
    weeks(cold, 2);
    weeks(back, 2);
    expect(back.climate.temperature).toEqual(cold.climate.temperature);
    expect(back.ice).toEqual(cold.ice);
  });

  it('peut être appelé par la personne qui joue, puis renvoyé', () => {
    const s = small();
    weeks(s, 1);
    s.breath = 8;
    expect(usePower(s, 'glace', 3, 3).ok).toBe(true);
    expect(s.breath).toBe(0);
    expect(usePower(s, 'glace', 3, 3).ok).toBe(false);
    s.breath = 12;
    expect(usePower(s, 'glace', 3, 3).text).toContain('dégel');
    expect(usePower(s, 'glace', 3, 3).ok).toBe(false);
    expect(s.breath).toBe(4);
  });
});
