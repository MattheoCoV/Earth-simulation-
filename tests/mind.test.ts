import { describe, expect, it } from 'vitest';
import { Action } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { describeTraits } from '../src/mind/personality';

function corr(xs: number[], ys: number[]): number {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sx += (xs[i] - mx) ** 2;
    sy += (ys[i] - my) ** 2;
  }
  return sxy / Math.sqrt(sx * sy);
}

describe('personnalité', () => {
  // Une demi-année sur deux planètes, en notant ce que fait chaque adulte.
  const rows: { cu: number; dr: number; explore: number; work: number; reasons: number }[] = [];
  for (const seed of [1, 3]) {
    const sim = new Simulation(seed, 256, 128);
    const p = sim.people;
    const stats = new Map<number, { explore: number; work: number; n: number; reasons: number }>();
    for (let k = 0; k < 24 * 180; k++) {
      sim.step();
      if (k % 5) continue;
      for (let i = 0; i < p.count; i++) {
        if (!p.alive[i] || p.age[i] < 14) continue;
        const s = stats.get(i) ?? { explore: 0, work: 0, n: 0, reasons: 0 };
        s.explore += p.action[i] === Action.Explore ? 1 : 0;
        s.work += p.action[i] === Action.Gather || p.action[i] === Action.Hunt ? 1 : 0;
        s.reasons += p.reason[i] ? 1 : 0;
        s.n++;
        stats.set(i, s);
      }
    }
    for (const [i, s] of stats) rows.push({ cu: p.curiosity[i], dr: p.drive[i], explore: s.explore / s.n, work: s.work / s.n, reasons: s.reasons / s.n });
  }

  it('les curieux explorent nettement plus', () => {
    expect(corr(rows.map((r) => r.cu), rows.map((r) => r.explore))).toBeGreaterThan(0.5);
  });

  it('les travailleurs cueillent et chassent nettement plus', () => {
    expect(corr(rows.map((r) => r.dr), rows.map((r) => r.work))).toBeGreaterThan(0.4);
  });

  it('chaque choix a presque toujours une raison lisible', () => {
    const mean = rows.reduce((a, r) => a + r.reasons, 0) / rows.length;
    expect(mean).toBeGreaterThan(0.6);
  });

  it('décrit le caractère en mots, accordés', () => {
    expect(describeTraits({ curiosity: 0.95, caution: 0.5, sociability: 0.5, generosity: 0.2, drive: 0.5 }, false)).toEqual(['très curieuse', 'égoïste']);
    expect(describeTraits({ curiosity: 0.5, caution: 0.5, sociability: 0.5, generosity: 0.5, drive: 0.5 }, true)).toEqual(['équilibré']);
  });
});
