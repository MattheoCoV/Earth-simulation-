import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { building } from '../src/render/buildings';
import { takeRelic } from '../src/society/cloister';
import { apartHour, dailyRoamers, isApart } from '../src/society/roamers';
import { childHeir, dailyThrone } from '../src/society/throne';
import { title } from '../src/society/polity';
import { Job } from '../src/society/trades';

/** Quatre villes reliées par la terre. */
function towns(n = 140) {
  const sim = new Simulation(7), p = sim.people, T = p.tribes.slice(0, 4), A = T[0];
  sim.world.elevation.fill(200);
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  T.forEach((t, k) => {
    t.campX = A.campX + 3 * (k % 2);
    t.campY = A.campY + 3 * (k >> 1);
    for (let j = 0; j < n; j++) p.add(t, t.campX, t.campY, 18 + (j % 25), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = t.market = 1;
    t.grain = 60 * t.population;
    t.found = ['iron', 'writing', 'seal'];
    t.city = `Ville${k}`;
    t.silver = 5 * t.population;
    t.rule = 'chef';
  });
  p.refreshMembers();
  for (const a of T) {
    a.chief = a.ruler = p.members[a.id][20];
    for (const b of T) if (a.id < b.id) (a.roads[b.id] = 0.8), (a.relations[b.id] = b.relations[a.id] = 0.3);
  }
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, T, told, W: sim.world.width };
}

describe('ceux qui passent', () => {
  it('un voyageur va à pied de ville en ville, puis rapporte ce que l’on ignorait chez lui', () => {
    const { sim, p, T, W } = towns(), t = T[0];
    for (const o of T.slice(1)) o.found.push('glasses'), (o.market = 0.3), (o.found = o.found.filter((s) => s !== 'writing'));
    let tick = 0;
    const walk = (days: number, until: () => boolean) => {
      for (let d = 0; d < days && !until(); d++) {
        for (let h = 0; h < 24; h++, tick++) for (const r of t.roamers) apartHour(p, r.who, t, W, tick, 1);
        dailyRoamers(p, sim.world, sim.rng, sim.chronicle, tick, tick / 24);
      }
    };
    walk(20000, () => t.roamers.length > 0);
    const r = t.roamers[0];
    expect(r.kind).toBe('voyageur');
    expect(isApart(t, r.who)).toBe(true);
    r.learned.push('glasses');
    walk(6000, () => !t.roamers.length);
    expect(r.seen.length).toBe(4);
    expect(t.travels).toBe(1);
    expect(p.know.glasses[r.who]).toBeGreaterThan(0.5);
    expect(Math.hypot(p.x[r.who] - t.campX, p.y[r.who] - t.campY)).toBeLessThan(0.5);
  });

  it('un lépreux vit à l’écart, et une planète gardée le garde', () => {
    const { sim, p, T } = towns(), t = T[0], i = p.members[t.id][60];
    t.lepers = [i];
    for (let h = 0; h < 48; h++) apartHour(p, i, t, sim.world.width, h, 1);
    expect(p.y[i]).toBeGreaterThan(t.campY + 0.2);
    expect(packPeople(p).tribes[t.id].roam.lepers).toBe(1);
    const back = loadSim(saveSim(sim, { chronicle: [[], []], history: { samples: [], marks: [] }, camera: null, told: {}, speed: 1, paused: true } as never), true).sim;
    expect(back.people.tribes[t.id].lepers).toEqual([i]);
  });

  it('un alchimiste ne trouve jamais d’or', () => {
    const { sim, p, T, told } = towns(), t = T[0];
    t.school = 1;
    p.job[p.members[t.id][70]] = Job.Scholar;
    for (let d = 1; d < 12000 && !t.spirits; d++) (t.silver = 5 * t.population), dailyRoamers(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
    expect(told('alchimiste')).toBe(true);
    expect(t.spirits).toBe(true);
  });
});

describe('autour du trône', () => {
  const heir = (kind: number, seed = 0) => {
    const { sim, p, T, told, W } = towns(), t = T[0], [dead, regent, kid] = [20, 21, 22].map((k) => p.members[t.id][k]);
    t.rank = 'royaume';
    for (let k = 0; k < seed; k++) sim.rng.next();
    p.alive[dead] = 0;
    p.age[kid] = 9;
    p.father[kid] = dead;
    t.chief = t.ruler = regent;
    p.generosity[regent] = p.caution[regent] = kind;
    for (const i of p.members[t.id]) if (i !== regent) p.generosity[i] = 0.2;
    expect(childHeir(p, t, dead, regent, sim.chronicle, 10)).toBe(true);
    expect(title(p, t)).toMatch(/^L[ea] régente? /);
    dailyThrone(p, W, sim.rng, sim.chronicle, 24, 1);
    expect(t.minor).toBe(kid);
    p.age[kid] = 18;
    dailyThrone(p, W, sim.rng, sim.chronicle, 48, 2);
    expect(t.minor).toBe(-1);
    return { p, t, kid, told };
  };
  it('un régent généreux rend la couronne', () => {
    const { t, kid, told } = heir(1);
    expect(t.chief).toBe(kid);
    expect(told('va s’asseoir plus bas')).toBe(true);
  });
  it('un autre ne la rend pas', () => {
    let kept = false;
    for (let k = 0; k < 12 && !kept; k++) {
      const { p, t, kid } = heir(0, 7 * k);
      kept = t.chief !== kid && p.health[kid] <= 0;
    }
    expect(kept).toBe(true);
  });

  it('un roi qui ne rend rien ruine la banque qui lui a prêté', () => {
    const { sim, p, T, W, told } = towns(), [K, B] = T;
    Object.assign(K, { rank: 'royaume', silver: 0 });
    Object.assign(B, { bank: true, rule: 'citoyens' });
    p.generosity[K.chief] = 0;
    let d = 1;
    for (; d < 9000 && !K.owed; d++) dailyThrone(p, W, sim.rng, sim.chronicle, d * 24, d);
    expect(K.owed).toBeGreaterThan(0);
    expect(K.lender).toBe(B.id);
    for (; d < 30000 && B.bank; d++) (K.silver = 0), dailyThrone(p, W, sim.rng, sim.chronicle, d * 24, d);
    expect(B.bank).toBe(false);
    expect(B.relations[K.id]).toBeLessThan(0.1);
    expect(told('on casse le banc')).toBe(true);
  });

  it('plusieurs villes partent ensemble reprendre une relique, et le sanctuaire la retrouve', () => {
    const { sim, p, T, W, told } = towns(), [A, B, C, R] = T;
    p.faiths.push({ id: 0, form: 'dieu', name: 'Oum', spirit: 'feu', from: A.id, shrine: -1, born: 0, truce: false, wide: false }, { id: 1, form: 'dieu', name: 'Rab', spirit: 'eau', from: R.id, shrine: -1, born: 0, truce: false, wide: false } as never);
    for (const t of [A, B, C]) (t.flock = { 0: 0.9 }), p.members[t.id].slice(50, 54).forEach((i) => (p.job[i] = Job.Knight));
    R.flock = { 1: 0.9 };
    A.relic = 'la main d’Oum';
    p.monuments.push({ kind: 'sanctuaire', form: 'nefs', tribe: A.id, x: A.campX + 1, y: A.campY, built: 1, began: 0, done: 1, name: 'le sanctuaire', who: -1, culture: A.culture, wonder: false, closed: false, ruin: false });
    takeRelic(p, A, R, sim.chronicle, 1);
    expect(A.stolen).toBe('la main d’Oum');
    for (let d = 1; d < 9000 && !R.atWar.length; d++) dailyThrone(p, W, sim.rng, sim.chronicle, d * 24, d);
    expect(told('une boîte vide')).toBe(true);
    expect(R.atWar.length).toBeGreaterThanOrEqual(2);
    takeRelic(p, R, B, sim.chronicle, 2);
    expect(A.relic).toBe('la main d’Oum');
  });

  it('on juge au fer rouge, puis devant douze voisins ; et un comte trouve son bouffon', () => {
    const { sim, p, T, W } = towns(), t = T[0];
    p.faiths.push({ id: 0, form: 'dieu', name: 'Oum', spirit: 'feu', from: t.id, shrine: -1, born: 0, truce: false, wide: false } as never);
    Object.assign(t, { flock: { 0: 0.9 }, rank: 'comté', university: true });
    let ordeal = false;
    for (let d = 1; d < 20000 && !(t.justice === 'jury' && t.jester >= 0); d++) {
      for (const i of p.members[t.id]) p.health[i] = 1;
      t.silver = 5 * t.population;
      dailyThrone(p, W, sim.rng, sim.chronicle, d * 24, d);
      ordeal ||= t.justice === 'ordalie';
    }
    expect(ordeal).toBe(true);
    expect(t.justice).toBe('jury');
    expect(p.alive[t.jester]).toBe(1);
    expect(packPeople(p).tribes[t.id].throne.jester).toBe(p.names[t.jester]);
  });

  it('les nouveaux bâtiments ont chacun leur forme', () => {
    const shapes = (['maladrerie', 'enclos', 'banque', 'comptoir', 'touralchimie', 'fourneaux', 'mysteres'] as const).map((k) => building('longue', k).length);
    for (const n of shapes) expect(n).toBeGreaterThan(40);
  });
});
