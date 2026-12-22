import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { ROAD, dailyRealm, demandSubmission, submit } from '../src/society/realm';
import { Job } from '../src/society/trades';

const YEAR = 360 * 24;

/** Une cité de 120 personnes qui sait écrire, et des villages voisins de 30, qui lui obéissent si on le demande. */
function empire(n: number, bound = true) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people;
  while (p.tribes.length > n + 1) {
    const gone = p.tribes.pop()!;
    for (let i = 0; i < p.count; i++) if (p.tribe[i] === gone.id) p.alive[i] = 0;
  }
  while (p.tribes.length < n + 1) {
    const like = p.tribes[1];
    p.tribes.push({ ...structuredClone({ ...like, language: null }), language: like.language, id: p.tribes.length, name: `Nou${p.tribes.length}`, population: 0, chief: -1, ruler: -1 } as unknown as Tribe);
    p.members.push([]);
  }
  p.tribes.forEach((t, k) => {
    t.campX = p.tribes[0].campX + (k % 3) * 2;
    t.campY = p.tribes[0].campY + Math.floor(k / 3) * 2;
    while (t.population < (k ? 30 : 120)) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = 1;
    t.grain = 30 * t.population;
    t.capacity = 200;
    for (const o of p.tribes) if (o !== t) t.relations[o.id] = 0.2;
  });
  p.refreshMembers();
  for (const t of p.tribes) {
    const c = leaderOf(p, t);
    p.prestige[c] = 5;
    p.age[c] = 40;
    t.ruler = c;
  }
  const [A, ...rest] = p.tribes;
  A.city = 'Brolgat';
  A.found.push('writing');
  p.job[p.members[A.id].find((i) => i !== A.chief)!] = Job.Scribe;
  if (bound) for (const t of rest) submit(p, t, A, 'conquête', 0);
  const days = (count: number, from = 0) => {
    for (let d = from; d < from + count; d++) dailyRealm(p, sim.world, sim.rng, sim.chronicle, d * 24, d);
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, A, rest, days, told };
}

describe('les empires', () => {
  it('une cité qui écrit et tient assez de villages de plusieurs peuples devient un empire, et peut s’effondrer', () => {
    const { p, A, rest, days, told } = empire(4);
    days(30);
    expect(A.empire).toBe('Brolgat');
    expect(told("c'est l'empire de Brolgat")).toBe(true);
    for (const t of rest.slice(0, 3)) t.overlord = -1;
    days(30, 30);
    expect(A.empire).toBe('');
    expect(told('s\'est effondré')).toBe(true);
    expect(p.tribes.length).toBe(5);
  });

  it('un seul peuple, ou aucun scribe : ce n’est pas un empire', () => {
    const same = empire(4);
    for (const t of same.rest) t.words = { ...same.A.words };
    same.days(30);
    expect(same.A.empire).toBe('');
    const mute = empire(4);
    mute.p.job.fill(0);
    mute.days(30);
    expect(mute.A.empire).toBe('');
  });

  it('un village soumis depuis longtemps reçoit un gouverneur, sans perdre ni inventer personne', () => {
    const { p, A, rest: [B], days, told } = empire(1);
    p.generosity[A.chief] = 1;
    p.caution[A.chief] = 1;
    p.caution.fill(1);
    p.drive.fill(0);
    const before = A.population + B.population;
    days(360 * 12);
    expect(B.bond).toBe('province');
    expect(B.chief).toBe(B.governor);
    expect(p.tribe[B.governor]).toBe(B.id);
    expect(p.members[B.id]).toContain(B.governor);
    expect(p.members[A.id]).not.toContain(B.governor);
    expect(A.population + B.population).toBe(before);
    expect(told("c'est désormais une province")).toBe(true);
  });

  it('un gouverneur ambitieux se proclame maître quand la capitale faiblit', () => {
    const { p, A, rest: [B], days, told } = empire(1);
    B.bond = 'province';
    B.governor = B.chief;
    B.strain = 0.8;
    p.drive[B.chief] = 1;
    p.caution[B.chief] = p.generosity[B.chief] = 0;
    for (const i of p.members[A.id]) if (i !== A.chief) p.health[i] = 0.2;
    days(400);
    expect(B.overlord).toBe(-1);
    expect(told('se proclame')).toBe(true);
  });

  it('si les gens du pays écoutent quelqu’un d’autre, la province redevient une vassale', () => {
    const { p, A, rest: [B], days, told } = empire(1);
    B.bond = 'province';
    B.governor = p.members[B.id].find((i) => i !== B.chief)!;
    const g = B.governor;
    days(1);
    expect(B.bond).toBe('conquête');
    expect(p.tribe[g]).toBe(A.id);
    expect(told("n'écoute plus")).toBe(true);
  });

  it('des relais naissent sur les routes et disparaissent quand le grain manque', () => {
    const { p, A, rest, days, told } = empire(2);
    p.generosity[A.chief] = 1;
    for (const t of rest) A.roads[t.id] = ROAD + 0.2;
    days(30);
    expect(A.relays).toBe(true);
    A.grain = 0;
    for (const t of rest) t.grain = 0;
    days(30, 30);
    expect(A.relays).toBe(false);
    expect(told('relais de la tribu')).toBe(true);
  });

  it('avec l’écriture et un vassal en chemin, on peut soumettre plus loin', () => {
    for (const written of [true, false]) {
      const { sim, p, A, rest: [B, C] } = empire(2, false);
      B.campX = A.campX + 10;
      C.campX = A.campX + 20;
      B.campY = C.campY = A.campY;
      submit(p, B, A, 'serment', 0);
      if (!written) p.job.fill(0);
      p.generosity[A.chief] = p.caution[A.chief] = 0;
      p.caution[C.chief] = 1;
      for (let k = 0; k < 300 && C.overlord < 0; k++) demandSubmission(p, A, C, 256, p.tribes, sim.rng, sim.chronicle, 9 * YEAR + k * 24);
      expect(C.overlord).toBe(written ? A.id : -1);
    }
  });
});
