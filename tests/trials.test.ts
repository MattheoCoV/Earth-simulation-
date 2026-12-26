import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';
import { follow } from '../src/society/house';
import { usePower } from '../src/society/powers';
import { TRIAL, TRIALS, medalFor, startTrial, trialLine, viewTrial, watchTrial } from '../src/society/trials';
import { icon } from '../src/ui/icons';
import { STARTS } from '../src/ui/starts';

const small = () => new Simulation(5, 128, 64);
/** Saute à cette année, sans la vivre. */
const jump = (s: Simulation, year: number) => {
  s.tick = (year - 1) * TICKS_PER_YEAR + 5 * TICKS_PER_DAY;
  watchTrial(s);
};

describe('Les défis', () => {
  it('ont tous une planète, une icône et des médailles dans l’ordre', () => {
    for (const d of TRIALS) {
      expect(typeof d.place === 'number' || STARTS.some((s) => s.id === d.place)).toBe(true);
      expect(icon(d.icon)).toContain('<path');
      const [bronze, silver, gold] = d.medals;
      if (d.kind === 'vite') expect(bronze > silver && silver > gold).toBe(true);
      else expect(bronze < silver && silver < gold).toBe(true);
      expect([medalFor(d, bronze), medalFor(d, silver), medalFor(d, gold)]).toEqual([1, 2, 3]);
      expect(medalFor(d, d.kind === 'vite' ? bronze + 1 : bronze - 1)).toBe(0);
      // Sur une planète déjà vécue, il reste du temps pour chaque médaille.
      const start = STARTS.find((s) => s.id === d.place);
      if (start && d.kind === 'vite') expect(gold).toBeGreaterThan(start.year);
    }
  });

  it('une course : la médaille suit l’année, et trop tard c’est manqué', () => {
    const d = TRIAL.get('semer')!, s = small();
    startTrial(s, d.id);
    s.people.tribes.forEach((t) => (t.fireFirsts = 0));
    jump(s, 3);
    expect(s.trial!.state).toBe('cours');
    expect(trialLine(s, s.trial!)).toContain(`l’an ${d.medals[2]}`);
    s.people.tribes[1].fireFirsts |= FireFirst.Village;
    jump(s, d.medals[1]);
    expect(s.trial).toMatchObject({ state: 'fini', medal: 2, score: d.medals[1] });
    // Fini, c'est fini : la suite n'y change rien.
    jump(s, d.medals[0] + 20);
    expect(s.trial!.medal).toBe(2);

    const late = small();
    startTrial(late, d.id);
    late.people.tribes.forEach((t) => (t.fireFirsts = 0));
    jump(late, d.medals[0] + 1);
    expect(late.trial).toMatchObject({ state: 'fini', medal: 0 });
  });

  it('tenir : une guerre arrêtée à temps ne compte pas, une guerre qui dure arrête tout', () => {
    const s = small(), d = TRIAL.get('paix')!, [a, b] = s.people.tribes;
    const days = (n: number) => ((s.tick += n * TICKS_PER_DAY), watchTrial(s));
    startTrial(s, d.id);
    jump(s, 1 + d.medals[0] + 1);
    a.atWar = [b.id];
    days(5);
    expect(viewTrial(s)).toMatchObject({ state: 'cours', danger: a.id, against: b.name });
    expect(trialLine(s, s.trial!)).toContain('encore 90 jours');
    days(60);
    a.atWar = [];
    days(5);
    expect(viewTrial(s)).toMatchObject({ state: 'cours', danger: -1 });
    b.atWar = [a.id];
    days(5);
    days(90);
    expect(s.trial!.state).toBe('cours');
    days(5);
    expect(s.trial).toMatchObject({ state: 'fini', medal: 1 });
    expect(s.trial!.why).toContain(a.name);
  });

  it('une seule famille : on compte combien de fois elle a grandi, et en changer remet à zéro', () => {
    const s = small(), p = s.people;
    startTrial(s, 'lignee');
    watchTrial(s);
    expect(trialLine(s, s.trial!)).toContain('Choisissez une famille');
    follow(s, 0);
    watchTrial(s);
    const first = s.house!.alive.length;
    expect(s.trial).toMatchObject({ root: s.house!.root, first });
    s.house!.alive = Array.from({ length: first * 4 }, () => s.house!.alive[0]);
    expect(TRIAL.get('lignee')).toMatchObject({ kind: 'compter' });
    s.tick = 26 * TICKS_PER_YEAR;
    watchTrial(s);
    expect(s.trial).toMatchObject({ state: 'fini', score: 4 });
    startTrial(s, 'lignee');
    expect(s.house).toBeNull();
    expect(p.count).toBeGreaterThan(0);
  });

  it('le grand hiver commence par un âge de glace, compte les gestes, et se garde avec la planète', () => {
    const s = small();
    startTrial(s, 'hiver');
    expect(s.ice).not.toBeNull();
    s.breath = 12;
    const t = s.people.tribes[0];
    s.step();
    expect(usePower(s, 'gibier', t.campX, t.campY).ok).toBe(true);
    expect(usePower(s, 'glace', t.campX, t.campY).ok).toBe(false); // le froid ira jusqu'au bout
    expect(viewTrial(s)).toMatchObject({ gestures: 1, state: 'cours' });
    expect(viewTrial(loadSim(saveSim(s)).sim)).toEqual(viewTrial(s));
  });

  it('suivre un défi ne change rien à la vie de la planète', () => {
    const a = small(), b = small();
    startTrial(b, 'semer');
    for (let k = 0; k < 20 * TICKS_PER_DAY; k++) (a.step(), b.step());
    expect(b.people.x.slice(0, b.people.count)).toEqual(a.people.x.slice(0, a.people.count));
    expect(b.rng).toEqual(a.rng);
  });
});
