import { describe, expect, it } from 'vitest';
import { Action, FireFirst, packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { dailyCharter } from '../src/society/charter';
import { dailyFriars } from '../src/society/friars';
import { dailyHansa, hansaTowns, punish, selfRuled } from '../src/society/hansa';
import { dailyOutlaws, isOutlaw, outlawHour } from '../src/society/outlaws';
import { Job } from '../src/society/trades';
import { Gear, gearOf } from '../src/society/war';
import { INVENTIONS } from '../src/mind/inventions';

/** Quatre villes riches qui se connaissent, sans seigneur. */
function towns(n = 120) {
  const sim = new Simulation(7), p = sim.people, T = p.tribes.slice(0, 4), A = T[0];
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  T.forEach((t, k) => {
    t.campX = A.campX + 4 * (k % 2);
    t.campY = A.campY + 4 * (k >> 1);
    for (let j = 0; j < n; j++) p.add(t, t.campX, t.campY, 18 + (j % 25), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = t.market = 1;
    t.grain = 60 * t.population;
    t.found = ['iron', 'writing', 'seal'];
    t.city = `Ville${k}`;
    t.rule = 'citoyens';
    t.silver = 5 * t.population;
  });
  p.refreshMembers();
  for (const a of T) {
    a.chief = a.ruler = p.members[a.id][20];
    p.members[a.id].slice(40, 44).forEach((i) => (p.job[i] = Job.Merchant));
    for (const b of T) if (a.id < b.id) (a.roads[b.id] = 0.8), (a.relations[b.id] = b.relations[a.id] = 0.3);
  }
  return { sim, p, T };
}
const months = (n: number, f: (tick: number, day: number) => void) => {
  for (let d = 1; d <= n * 30; d++) f(d * 24, d);
};
/** Un seigneur pauvre et dur, dans son château. */
function baron(p: Simulation['people'], R: Tribe) {
  Object.assign(R, { rule: 'chef', rank: 'seigneurie', keep: 2, silver: 0 });
  p.generosity[R.chief] = 0;
  p.caution[R.chief] = 0.1;
  p.members[R.id].slice(50, 54).forEach((i) => (p.job[i] = Job.Knight));
}

describe('les hors-la-loi', () => {
  function band() {
    const { sim, p, T } = towns(), t = T[0];
    sim.world.wood.fill(200);
    t.grudge = 1;
    for (let d = 1; d < 3000 && !t.outlaws.length; d++) dailyOutlaws(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    expect(t.outlaws.length).toBeGreaterThan(3);
    return { sim, p, T, t, W: sim.world.width };
  }

  it('partent dans les bois, y bâtissent une cachette, et y vivent', () => {
    const { sim, p, t, W } = band(), i = t.outlaws[1];
    expect(p.monuments[t.denWork]).toMatchObject({ kind: 'repaire', built: 1, ruin: false });
    for (let h = 0; h < 48; h++) outlawHour(p, i, t, W, h, 1);
    const dx = Math.abs(p.x[i] - ((t.den % W) + 0.5)), dy = Math.abs(p.y[i] - (Math.floor(t.den / W) + 0.5));
    expect(Math.hypot(Math.min(dx, W - dx), dy)).toBeLessThan(0.8);
    expect(gearOf(p, 0).get(i)! & Gear.Bow).toBeTruthy();
    expect(packPeople(p, sim.world.width, 0).tribes[t.id].bandits.band).toBe(t.outlaws.length);
    // Une planète gardée les retrouve.
    expect(loadSim(saveSim(sim), true).sim.people.tribes[t.id].outlaws).toEqual(t.outlaws);
  });

  it('prennent aux marchands, puis cela finit un jour, et la cachette disparaît', () => {
    const { sim, p, T, t } = band(), rich = T.reduce((s, o) => s + o.silver, 0);
    p.members[t.id].slice(50, 60).forEach((i) => (p.job[i] = Job.Guard));
    let seen = 0;
    months(120, (tick, day) => {
      if (!t.outlaws.length) return;
      seen = Math.max(seen, t.robbed);
      dailyOutlaws(p, sim.world, sim.rng, sim.chronicle, t.outlawAt + tick, day);
      t.outlaws.slice(1).forEach((i) => p.alive[i] && p.health[i] <= 0 && (p.alive[i] = 0));
    });
    expect(seen).toBeGreaterThan(0);
    expect(T.reduce((s, o) => s + o.silver, 0)).toBeLessThan(rich);
    expect(t.outlaws.length).toBe(0);
    expect(p.monuments[t.denWork].built).toBe(0);
  });

  it('un hors-la-loi vit sa vie dans la vraie partie sans mourir de faim', () => {
    const { sim, p, t } = band(), all = [...t.outlaws];
    for (let h = 0; h < 24 * 12; h++) sim.step();
    const still = all.filter((i) => p.alive[i] && isOutlaw(t, i));
    if (t.outlaws.length) for (const i of still) expect([Action.Hunt, Action.Idle, Action.Sleep]).toContain(p.action[i]);
    expect(all.filter((i) => p.alive[i]).length).toBeGreaterThan(all.length - 3);
  });
});

describe('seigneurs brigands et ligues de villes', () => {
  it('un seigneur pauvre et dur tend une chaîne, et ses voisins lui en veulent', () => {
    const { sim, p, T } = towns(), [A, , , R] = T, W = sim.world.width;
    baron(p, R);
    months(400, (tick, day) => !R.robber && dailyHansa(p, W, sim.rng, sim.chronicle, tick, day));
    expect(R.robber).toBe(true);
    const had = A.silver;
    months(12, (tick, day) => dailyHansa(p, W, sim.rng, sim.chronicle, R.robberAt + tick, day));
    expect(R.silver).toBeGreaterThan(5);
    expect(A.silver).toBeLessThan(had + 0.012 * 12 * A.population * 3);
    expect((R.id in A.memory && A.memory[R.id].some((m) => m.key === 'péage' && m.w < -0.2))).toBe(true);
  });

  it('des villes libres se jurent aide, et vont prendre le château ; un seul seigneur ne fait pas une ligue', () => {
    const { sim, p, T } = towns(), [A, B, C, R] = T, W = sim.world.width;
    baron(p, R);
    R.robber = true;
    R.robberAt = -1e6;
    months(60, (tick, day) => A.hansa < 0 && B.hansa < 0 && C.hansa < 0 && dailyHansa(p, W, sim.rng, sim.chronicle, tick, day));
    const id = Math.max(A.hansa, B.hansa, C.hansa), league = hansaTowns(p, id);
    expect(league.length).toBeGreaterThan(1);
    expect(league).not.toContain(R);
    expect(punish(p, league, W, sim.chronicle, 9000)).toBe(true);
    expect(league.filter((o) => o.atWar.includes(R.id)).length).toBeGreaterThan(1);
  });

  it('une cité sans maître a ses guildes et ses foires sans charte ; la ville d’un seigneur attend la sienne', () => {
    const { sim, p, T } = towns(), [A, , , R] = T;
    baron(p, R);
    R.silver = 0;
    for (const t of [A, R]) p.members[t.id].slice(60, 66).forEach((i) => (p.job[i] = Job.Potter));
    expect(selfRuled(A)).toBe(true);
    expect(selfRuled(R)).toBe(false);
    for (let d = 1; d < 3000; d++) {
      R.chartered = false;
      R.charterAt = d * 24;
      dailyCharter(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    }
    expect(A.guilds).toContain(Job.Potter);
    expect(R.guilds).toEqual([]);
  });
});

describe('ceux qui prêchent pieds nus', () => {
  const preach = (kind: number) => {
    const { sim, p, T } = towns(), t = T[0];
    t.chartered = true;
    p.faiths.push({ id: 0, form: 'dieu', name: 'Oum', spirit: 'feu', from: t.id, shrine: -1, born: 0, truce: false, wide: false });
    t.flock = { 0: 0.8 };
    t.rule = 'chef';
    for (const i of p.members[t.id]) p.generosity[i] = kind;
    p.monuments.push({ kind: 'monastere', form: 'cloitre', tribe: t.id, x: t.campX + 1, y: t.campY, built: 1, began: 0, done: 1, name: 'le monastère', who: -1, culture: t.culture, wonder: false, closed: false, ruin: false });
    t.grudge = 1;
    for (let d = 1; d < 9000 && t.preachedAt < 0; d++) dailyFriars(p, sim.rng, sim.chronicle, d * 24, d);
    expect(t.preachedAt).toBeGreaterThan(0);
    return { p, t };
  };
  it('reçus par un seigneur généreux, ce sont des frères mendiants', () => {
    const { p, t } = preach(1);
    expect(t.friars).toBe(true);
    expect(p.faiths.length).toBe(1);
  });
  it('chassés par un seigneur dur, c’est une hérésie', () => {
    const { p, t } = preach(0);
    expect(t.friars).toBe(false);
    expect(p.faiths[1].form).toBe('parole');
    expect(t.flock[1]).toBeGreaterThan(0.1);
  });
});

describe('les inventions de la fin du Moyen Âge', () => {
  it('chacune vient du bon métier', () => {
    const { sim, p, T } = towns(200), t = T[0], i = p.members[t.id][30];
    Object.assign(t, { age: 9, school: 1, university: true, port: 1, ships: 3 });
    p.age[i] = 45;
    const at = (id: string, job: Job) => {
      p.job[i] = job;
      return INVENTIONS.find((d) => d.id === id)!.where({ p, i, tribe: t, world: sim.world, climate: sim.climate, tile: 0, tick: 0, W: sim.world.width });
    };
    for (const [id, yes, no] of [['glasses', Job.Scribe, Job.Priest], ['clock', Job.Smith, Job.Potter], ['press', Job.Scribe, Job.Guard], ['powder', Job.Scribe, Job.Priest]] as const) {
      expect(at(id, yes), id).toBeGreaterThan(0);
      expect(at(id, no), id).toBe(0);
    }
  });
});
