import { describe, expect, it } from 'vitest';
import { leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { allied, atWar, dailyDiplomacy, declareWar, endWar, remember, startWar } from '../src/society/diplomacy';
import { adopt, aimOf, blendDay, breakWord, dailyPacts, gain, giants, sendHelp, terms } from '../src/society/pacts';
import { submit } from '../src/society/realm';
import { Territory } from '../src/society/territory';
import { front } from './front';

const YEAR = 8640;

function country(a = 100, b = 60) {
  const f = front(a, b), { p, world, A, B, C } = f;
  endWar(A, B, 0);
  p.land = new Territory(world.width * world.height);
  for (const X of [A, B, C]) {
    (X.memory = {}), (X.truce = {}), (X.capacity = 300);
    for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] = 0.1;
    for (const i of p.members[X.id]) (p.hunger[i] = 0.1), (p.prestige[i] = 0);
    p.prestige[leaderOf(p, X)] = 5;
  }
  /** B tient un pays de n cases autour d'elle. */
  const hold = (t: Tribe, r: number) => {
    let n = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const i = (Math.floor(t.campY) + dy) * world.width + Math.floor(t.campX) + dx;
        (p.land!.owner[i] = t.id), (p.land!.claim[i] = 0.9), n++;
      }
    return n;
  };
  const held = (t: Tribe) => p.land!.owner.reduce((s, o) => s + (o === t.id ? 1 : 0), 0);
  return { ...f, hold, held };
}

describe('ce que l’on veut d’une guerre', () => {
  it('le but vient de ce qui manque, puis du souvenir le plus lourd', () => {
    const { A, B } = country();
    A.answers.métal = { way: 'conquérir', target: B.id, since: 0, from: 0.5 };
    expect(aimOf(A, B)).toBe('gisement');
    A.answers = {};
    remember(A, B, 'champs', -0.5, 'ils labourent nos terres', 0);
    expect(aimOf(A, B)).toBe('terres');
    remember(A, B, 'tue', -0.9, 'ils ont tué Nou', 0);
    expect(aimOf(A, B)).toBe('vengeance');
  });

  it('le vaincu cède des terres, et davantage quand il a tout perdu', () => {
    const lost = (score: number) => {
      const { p, W, A, B, hold, held } = country();
      hold(B, 3);
      const before = held(B);
      const text = terms(p, A, B, 'terres', score, W, 0);
      return { n: before - held(B), text, gained: held(A) };
    };
    const small = lost(1), big = lost(3), none = lost(0.5);
    expect(none).toEqual({ n: 0, text: '', gained: 0 });
    expect(small.n).toBeGreaterThan(0);
    expect(big.n).toBeGreaterThan(small.n);
    expect(big.gained).toBe(big.n);
    expect(big.text).toContain('cases de son pays');
  });

  it('une guerre pour un tribut finit par un tribut ; une vengeance, par une amende', () => {
    const { p, W, A, B } = country();
    expect(terms(p, A, B, 'tribut', 2, W, 0)).toContain('de ses récoltes');
    expect(B.overlord).toBe(A.id);
    const f = country();
    f.B.grain = 1000;
    f.B.arms = 10;
    const all = f.A.grain + f.B.grain;
    expect(terms(f.p, f.A, f.B, 'vengeance', 3, f.W, 0)).toMatch(/paie du grain.* et 4 armes de métal/);
    expect(f.A.grain + f.B.grain).toBeCloseTo(all, 5);
    expect(f.B.overlord).toBe(-1);
  });

  it('au conseil, la paix proposée après des défaites a un prix', () => {
    const { sim, p, W, A, B, hold, told } = country();
    hold(B, 3);
    startWar(A, B, 0);
    A.aims[B.id] = 'terres';
    gain(p, A, B, 2.5);
    expect(B.tally[A.id]).toBe(-2.5);
    for (let d = 200; d < 1500 && atWar(A, B); d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, W);
    expect(atWar(A, B)).toBe(false);
    expect(told(/cède \d+ cases de son pays/)).toBe(true);
    expect(A.aims[B.id]).toBeUndefined();
  });

  it('trop peu de survivants : ils entrent chez le vainqueur', () => {
    const { p, A, B } = country(100, 8);
    const grain = A.grain + B.grain;
    expect(adopt(p, A, B, 5, 0)).toBe(0);
    expect(adopt(p, A, B, 14, 0)).toBe(8);
    expect([A.population, B.population]).toEqual([108, 0]);
    expect(p.members[A.id].length).toBe(108);
    expect(A.grain).toBeCloseTo(grain, 5);
  });
});

describe('otages', () => {
  const pledge = () => {
    const f = country(), { p, sim, W, A, B } = f;
    const chief = leaderOf(p, B);
    const child = p.add(B, B.campX, B.campY, 10, 1, 'Tolwan', sim.rng);
    p.father[child] = chief;
    p.refreshMembers();
    const text = terms(p, A, B, 'vengeance', 2, W, 0);
    return { ...f, child, text };
  };
  it('l’enfant du chef part vivre chez le vainqueur, et rentre six ans plus tard avec un savoir', () => {
    const { p, sim, W, A, B, child, text, told } = pledge();
    expect(text).toContain('part vivre en otage chez le vainqueur');
    expect(p.tribe[child]).toBe(A.id);
    const view = packPeople(p, child).tribes;
    expect(view[A.id].pacts.held[0].name).toBe('Tolwan');
    expect(view[B.id].pacts.given[0].at).toBe(A.id);
    A.found.push('ram');
    dailyPacts(p, [A, B], sim.rng, sim.chronicle, 5 * YEAR, W);
    expect(p.tribe[child]).toBe(A.id);
    dailyPacts(p, [A, B], sim.rng, sim.chronicle, 6 * YEAR + 24, W);
    expect(p.tribe[child]).toBe(B.id);
    expect(p.know.ram[child]).toBeGreaterThan(0.3);
    expect(A.hostages).toEqual([]);
    expect(told('rapporte un savoir')).toBe(true);
  });
  it('s’il meurt là-bas, les siens ne l’oublient pas', () => {
    const { p, sim, W, A, B, child } = pledge();
    p.alive[child] = 0;
    dailyPacts(p, [A, B], sim.rng, sim.chronicle, YEAR, W);
    expect(B.memory[A.id].some((m) => m.key === 'otage' && m.w < 0)).toBe(true);
  });
});

describe('alliances', () => {
  const ally = (A: Tribe, B: Tribe) => (A.allies.push(B.id), B.allies.push(A.id));

  it('un allié en paix envoie des armes et du grain à celui qui se bat', () => {
    const { p, sim, A, B, C, told } = country();
    ally(A, B);
    startWar(C, B, 0);
    A.kit.shields = 100;
    A.grain = 30 * A.population;
    B.grain = 2 * B.population;
    const shields = A.kit.shields + B.kit.shields;
    for (let k = 0; k < 40; k++) sendHelp(p, A, B, sim.rng, sim.chronicle, k * 240);
    expect(B.kit.shields).toBeGreaterThan(5);
    expect(A.kit.shields + B.kit.shields).toBe(shields);
    expect(B.grain).toBeGreaterThan(2 * B.population);
    expect(told('à son alliée')).toBe(true);
  });

  it('trois paix le même matin ne font qu’une phrase, et dix alliées charitables aussi', () => {
    const { p, sim, W, A, B, C } = country(100, 90);
    const D = Object.assign(Object.create(Object.getPrototypeOf(C)), structuredClone({ ...C }), { id: 3, name: 'Dolbar' }) as Tribe;
    p.tribes.push(D);
    p.members[D.id] = [];
    const foes = [B, C, D];
    for (const X of foes) (A.relations[X.id] = X.relations[A.id] = 0), startWar(A, X, 0);
    // Des morts des deux côtés, et personne d'assez téméraire pour continuer.
    for (const X of foes) remember(A, X, 'tue', -1.5, 'ils ont tué', 0), remember(X, A, 'paix-voulue', 0.1, 'assez', 0);
    for (const X of [A, B, C]) for (const i of p.members[X.id]) (p.caution[i] = 1), (p.generosity[i] = 1);
    for (let d = 200; d < 900 && A.atWar.length === 3; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, W);
    const lines = sim.chronicle.events.filter((e) => /fois la même lettre/.test(e.text));
    expect(A.atWar).toEqual([]);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toContain('acceptent la paix');
    // Le grain des alliées : la première suffit à la chronique.
    startWar(B, C, 0);
    ally(A, B);
    sim.chronicle.events.length = 0;
    A.grain = 60 * A.population;
    B.grain = 0;
    for (let k = 0; k < 12; k++) (A.sentAt = -1e9), sendHelp(p, A, B, sim.rng, sim.chronicle, 1e6 + k * 24);
    expect(sim.chronicle.events.filter((e) => /à son alliée/.test(e.text))).toHaveLength(1);
  });

  it('qui attaque une tribu trouve ses alliés devant lui ; celui qui ne vient pas perd sa réputation', () => {
    for (const brave of [true, false]) {
      const { p, sim, A, B, C } = country(80, 60);
      ally(B, C);
      remember(C, B, 'aide', 0.8, 'ils nous ont nourris', 0);
      for (const i of p.members[C.id]) p.caution[i] = brave ? 0.1 : 1;
      declareWar(p, A, B, leaderOf(p, A), [], p.tribes, sim.chronicle, 0);
      expect(atWar(C, A)).toBe(brave);
      expect(C.broken > 0).toBe(!brave);
    }
  });

  it('deux villages qui craignent le même géant s’allient sans attendre d’être amis', () => {
    const pact = (scary: boolean) => {
      const { p, sim, W, A, B, C } = country(220, 60);
      if (scary) for (const X of [B, C]) remember(X, A, 'attaque', -0.5, 'ils nous ont attaqués', 0);
      A.kit.spears = 200;
      expect(giants(p, B, p.tribes, W).includes(A)).toBe(scary);
      for (const i of p.members[A.id]) (p.caution[i] = 1), (p.generosity[i] = 1), (p.sociability[i] = 0);
      for (const X of [B, C]) for (const i of p.members[X.id]) (p.sociability[i] = 0.8), (p.caution[i] = 1);
      remember(B, C, 'troc', 0.4, 'nous faisons du troc', 0);
      remember(C, B, 'troc', 0.4, 'nous faisons du troc', 0);
      for (let d = 0; d < 60; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, W);
      return allied(B, C);
    };
    expect(pact(true)).toBe(true);
    expect(pact(false)).toBe(false);
  });

  it('on ne s’allie plus avec qui trahit, puis cela s’oublie', () => {
    const { p, sim, W, A } = country();
    breakWord(A, 0.4);
    expect(A.broken).toBe(0.4);
    for (let d = 0; d < 360 * 12; d++) dailyPacts(p, [A], sim.rng, sim.chronicle, d * 24 + 24, W);
    expect(A.broken).toBeLessThan(0.15);
  });

  it('deux ennemis demandent à leur ami commun de tracer la frontière', () => {
    const { p, sim, W, A, B, C, told } = country(70, 60);
    startWar(A, B, 0);
    A.aims[B.id] = 'terres';
    remember(A, B, 'champs', -0.8, 'ils labourent nos terres', 0);
    for (const X of [A, B]) (X.relations[C.id] = 0.6), (C.relations[X.id] = 0.6);
    for (const X of [A, B, C]) for (const i of p.members[X.id]) p.sociability[i] = p.caution[i] = 1;
    for (let d = 0; d < 360 * 10 && atWar(A, B); d++) dailyPacts(p, [A, B, C], sim.rng, sim.chronicle, d * 24, W);
    expect(atWar(A, B)).toBe(false);
    expect(told('plante une borne')).toBe(true);
    expect(A.memory[B.id].some((m) => m.key === 'champs')).toBe(false);
    expect(A.memory[C.id].some((m) => m.key === 'arbitre')).toBe(true);
  });
});

it('des dizaines d’années de paix sous la même autorité font un seul peuple ; la colère l’empêche', () => {
  for (const calm of [true, false]) {
    const { p, sim, A, B, told } = country();
    submit(p, B, A, 'conquête', 0);
    for (let d = 0; d < 360 * 45; d++) (B.strain = calm ? 0.05 : 0.7), blendDay(p, B, A, sim.rng, sim.chronicle, d * 24);
    expect(B.blend >= 1).toBe(calm);
    expect(told('un seul peuple')).toBe(calm);
  }
});
