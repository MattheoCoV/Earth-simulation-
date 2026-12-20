import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/rng';
import { BASE_TICKS_PER_SECOND, TICKS_PER_YEAR, tickToDate } from '../src/core/time';
import { Clock } from '../src/worker/clock';

describe('Rng', () => {
  it('donne la même suite pour la même graine', () => {
    const a = new Rng(42), b = new Rng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('donne des suites différentes pour des graines différentes', () => {
    expect(new Rng(1).next()).not.toBe(new Rng(2).next());
  });
  it('reste dans [0, 1)', () => {
    const r = new Rng(7);
    for (let i = 0; i < 10000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('calendrier', () => {
  it('commence au printemps de l\'an 1 à minuit', () => {
    expect(tickToDate(0)).toMatchObject({ year: 1, season: 'Printemps', dayOfSeason: 1, hour: 0 });
  });
  it('passe à l\'an 2 après une année', () => {
    expect(tickToDate(TICKS_PER_YEAR)).toMatchObject({ year: 2, season: 'Printemps', dayOfSeason: 1 });
  });
  it('arrive en hiver au dernier jour', () => {
    expect(tickToDate(TICKS_PER_YEAR - 1)).toMatchObject({ season: 'Hiver', dayOfSeason: 90, hour: 23 });
  });
  it('une vie de 35 ans dure 10 minutes à ×1', () => {
    expect((35 * TICKS_PER_YEAR) / BASE_TICKS_PER_SECOND).toBeCloseTo(600);
  });
});

describe('Clock', () => {
  it('convertit le temps réel en ticks selon la vitesse', () => {
    const c = new Clock();
    expect(c.ticksFor(1000, BASE_TICKS_PER_SECOND)).toBe(Math.floor(BASE_TICKS_PER_SECOND));
    const c5 = new Clock();
    expect(c5.ticksFor(1000, BASE_TICKS_PER_SECOND * 5)).toBe(Math.floor(BASE_TICKS_PER_SECOND * 5));
  });
  it('avance d\'une heure par seconde à la vitesse très lente, sans perdre les fractions', () => {
    const c = new Clock();
    let n = 0;
    for (let k = 0; k < 64; k++) n += c.ticksFor(1000 / 32, 1);
    expect(n).toBe(2);
  });
  it('plafonne pour ne pas bloquer un appareil lent', () => {
    expect(new Clock(100).ticksFor(60000, BASE_TICKS_PER_SECOND * 20)).toBe(100);
  });
});
