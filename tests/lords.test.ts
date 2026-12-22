import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { allied, atWar, balance, startWar } from '../src/society/diplomacy';
import { dailyLords, isKin } from '../src/society/lords';
import { dailyPrestige } from '../src/society/prestige';
import { callRealm, dailyRealm, submit, vassalHelp } from '../src/society/realm';

/** Un royaume : A et son palais, puis des villages voisins ; chaque chef a huit enfants adultes. */
function court(n = 4) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people;
  while (p.tribes.length > n) p.tribes.pop();
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= n) p.alive[i] = 0;
  p.tribes.forEach((t, k) => {
    t.campX = p.tribes[0].campX + k * 2;
    t.campY = p.tribes[0].campY;
    while (t.population < (k ? 40 : 100)) p.add(t, t.campX, t.campY, 25, t.population % 2, `Nou${t.population}`, sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = 1;
    t.hallKind = 'palais';
    t.grain = 30 * t.population;
    t.capacity = 150;
    for (const o of p.tribes) if (o !== t) t.relations[o.id] = 0.2;
  });
  p.refreshMembers();
  for (const t of p.tribes) {
    const c = leaderOf(p, t);
    p.prestige[c] = 5;
    p.age[c] = 50;
    p.members[t.id].filter((i) => i !== c).slice(0, 8).forEach((i) => ((p.father[i] = c), (p.age[i] = 22)));
  }
  let day = 0;
  const pass = (days: number, until?: () => boolean, realm = false) => {
    for (const end = day + days; day < end; day++) {
      if (realm) dailyRealm(p, sim.world, sim.rng, sim.chronicle, day * 24, day);
      dailyLords(p, sim.rng, sim.chronicle, day * 24, day);
      p.refreshMembers();
      if (until?.()) return true;
    }
    return false;
  };
  const die = (i: number) => {
    p.alive[i] = 0;
    p.tribes[p.tribe[i]].population--;
    p.refreshMembers();
    dailyPrestige(p, sim.chronicle, day * 24);
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, pass, die, told, tribes: p.tribes as Tribe[] };
}

describe('seigneurs', () => {
  it('un roi sans scribes confie les villages vaincus aux siens : un royaume de seigneurs', () => {
    const { p, pass, told, tribes: [A, B, C, D] } = court();
    const king = leaderOf(p, A);
    for (const v of [B, C, D]) submit(p, v, A, 'conquête', 0);
    expect(pass(360 * 25, () => A.lords)).toBe(true);
    for (const v of [B, C, D]) {
      expect(v.bond).toBe('fief');
      expect(v.tribute).toBeLessThan(0.05);
      expect(isKin(p, leaderOf(p, v), king)).toBe(true);
    }
    expect(told('un royaume de seigneurs')).toBe(true);
    const view = packPeople(p).tribes;
    expect(view[A.id].realm.lords).toBe(true);
    expect(view[B.id].realm.lord).toBe(p.names[leaderOf(p, B)]);
  });

  it('la parenté s’use à chaque génération, et les guerriers viennent de moins en moins', () => {
    const { p, pass, die, told, tribes: [A, B] } = court(2);
    submit(p, B, A, 'conquête', 0);
    expect(pass(360 * 25, () => B.bond === 'fief')).toBe(true);
    const first = vassalHelp(p, A), kins = [B.kin];
    for (let g = 0; g < 4; g++) {
      const lord = leaderOf(p, B), heir = p.members[B.id].find((i) => i !== lord && p.sex[i] === 1 && p.age[i] < 30)!;
      p.father[heir] = lord;
      p.prestige[heir] = 6;
      p.age[lord] = 60;
      die(lord);
      pass(1);
      expect(leaderOf(p, B)).toBe(heir);
      kins.push(B.kin);
    }
    expect(B.lineage).toBe(5);
    for (let k = 1; k < kins.length; k++) expect(kins[k]).toBeLessThan(kins[k - 1]);
    expect(vassalHelp(p, A)).toBeLessThan(first);
    expect(told('un cousin éloigné')).toBe(true);
    // Un seigneur ambitieux, devenu un étranger, finit par ne plus aller à la cour.
    const lord = leaderOf(p, B);
    p.drive[lord] = 1;
    p.caution[lord] = p.generosity[lord] = 0;
    for (const i of p.members[A.id].slice(20)) p.health[i] = 0.2;
    expect(pass(360 * 12, () => B.overlord < 0, true)).toBe(true);
    expect(told('ne va plus à la cour')).toBe(true);
  });

  it('un village fondé par quelqu’un de la famille reste dans la maison du roi', () => {
    const { p, pass, told, tribes: [A, B] } = court(2);
    B.stem = A.id;
    A.relations[B.id] = B.relations[A.id] = 0.6;
    pass(360 * 3);
    expect(B.overlord).toBe(-1);
    p.father[leaderOf(p, B)] = p.father[leaderOf(p, A)] = p.members[A.id][9];
    expect(pass(360 * 3, () => B.overlord === A.id)).toBe(true);
    expect(B.bond).toBe('fief');
    expect(told('est de la famille de')).toBe(true);
  });
});

describe('alliés soldats', () => {
  function league(generosity: number) {
    const f = court();
    const { sim, p, tribes: [A, B, C, D] } = f;
    A.rule = 'conseil';
    A.city = 'Brolgat';
    A.temper = { caution: generosity, generosity, sociability: 0.5 };
    for (const v of [B, C]) submit(p, v, A, 'conquête', 0);
    expect(B.bond).toBe('alliance');
    expect(B.tribute).toBe(0);
    // Trois guerres de suite à ses côtés.
    for (let k = 0; k < 3; k++) {
      startWar(A, D, 0);
      callRealm(p, A, D, sim.chronicle, 0);
      expect(atWar(B, D)).toBe(true);
      for (const t of [A, B, C, D]) t.atWar = [];
    }
    expect(B.served).toBe(3);
    return f;
  }

  it('ils se battent sans payer de tribut, demandent à voter, et la cité partage', () => {
    const { pass, told, tribes: [, B, C] } = league(1);
    expect(pass(360 * 10, () => B.franchise)).toBe(true);
    expect(C.franchise).toBe(true);
    expect(told('des citoyens comme les autres')).toBe(true);
  });

  it('si elle refuse, ils se lèvent ensemble', () => {
    const { p, pass, told, tribes: [A, B, C] } = league(0);
    p.caution.fill(0.1);
    expect(pass(360 * 25, () => B.overlord < 0 || C.overlord < 0)).toBe(true);
    expect(told('refuse')).toBe(true);
    expect(told('ne le sont pas pour voter ses lois')).toBe(true);
    expect([B, C].some((v) => (v.memory[A.id] ?? []).some((m) => m.key === 'refus'))).toBe(true);
  });
});

describe('mariages entre familles de chefs', () => {
  it('deux tribus alliées unissent leurs familles, et cela compte tant que le couple vit', () => {
    const { p, pass, die, told, tribes: [A, B] } = court(2);
    A.allies.push(B.id);
    B.allies.push(A.id);
    expect(allied(A, B)).toBe(true);
    expect(pass(360 * 10, () => A.unions.length > 0)).toBe(true);
    const { a, b } = A.unions[0];
    expect(p.tribe[a]).toBe(p.tribe[b]);
    expect(p.partner[a]).toBe(b);
    expect(B.unions).toHaveLength(1);
    expect(balance(A, B).good).toBeGreaterThan(0.3);
    expect(told('pour épouser')).toBe(true);
    die(a);
    pass(31);
    expect(A.unions).toHaveLength(0);
  });
});
