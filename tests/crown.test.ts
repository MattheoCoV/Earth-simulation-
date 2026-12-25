import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { fieldMax, tillage } from '../src/mind/farm';
import { AGES, dailyInventions } from '../src/mind/inventions';
import { atWar, strength } from '../src/society/diplomacy';
import { dailyCrown, monthlyCustom, rankOf } from '../src/society/crown';
import { entrust } from '../src/society/lords';
import { dailyPrestige } from '../src/society/prestige';
import { dailyPlough } from '../src/society/plough';
import { callRealm, dailyRealm, realmOf, rupture, submit, topOf, vassalHelp, vassalsOf } from '../src/society/realm';
import { landColors, realmTitle } from '../src/render/mapModes';

/** Un roi et ses seigneurs, posés en ligne aux distances `at` ; chacun a des enfants adultes. */
function court(at: number[]) {
  const sim = new Simulation(5, 256, 128), p = sim.people, n = at.length;
  while (p.tribes.length > n) p.tribes.pop();
  while (p.tribes.length < n) p.tribes.push({ ...structuredClone({ ...p.tribes[0], language: null }), language: p.tribes[0].language, id: p.tribes.length, name: `Neuf${p.tribes.length}`, population: 0, relations: {} } as unknown as Tribe);
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= n) p.alive[i] = 0;
  const x0 = p.tribes[0].campX, y0 = p.tribes[0].campY;
  p.tribes.forEach((t, k) => {
    t.campX = x0 + at[k];
    t.campY = y0;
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
    t.chief = t.ruler = t.crowned = c;
    p.prestige[c] = 5;
    p.age[c] = 50;
    p.members[t.id].filter((i) => i !== c).slice(0, 4).forEach((i) => ((p.father[i] = c), (p.age[i] = 22)));
  }
  const [K, ...rest] = p.tribes as Tribe[];
  for (const v of rest) submit(p, v, K, 'conquête', 0), entrust(v, leaderOf(p, v));
  K.kingdom = K.lords = true;
  let day = 0;
  const crown = () => dailyCrown(p, 256, sim.rng, sim.chronicle, day * 24, day);
  const pass = (days: number, until?: () => boolean) => {
    for (const end = day + days; day < end; day++) {
      crown();
      if (until?.()) return true;
    }
    return false;
  };
  /** Le chef meurt ; `heir` lui succède. */
  const die = (t: Tribe, heir: number) => {
    const old = leaderOf(p, t);
    p.prestige[heir] = 8;
    p.alive[old] = 0;
    t.population--;
    p.refreshMembers();
    dailyPrestige(p, sim.chronicle, ++day * 24);
    expect(leaderOf(p, t)).toBe(heir);
    crown();
    p.refreshMembers();
    return old;
  };
  const child = (t: Tribe, k = 0) => p.members[t.id].filter((i) => p.father[i] === leaderOf(p, t))[k];
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, K, rest, pass, die, child, told, crown, day: () => day };
}

describe('rois, ducs et comtes', () => {
  it('le rang se lit dans les liens, et change avec eux', () => {
    const { p, K, rest: [A, B, C], crown, told, sim } = court([0, 2, 4, 5]);
    crown();
    expect([K, A, B, C].map((t) => t.rank)).toEqual(['royaume', 'seigneurie', 'seigneurie', 'seigneurie']);
    B.overlord = A.id;
    crown();
    expect(A.rank).toBe('comté');
    C.overlord = A.id;
    crown();
    expect(A.rank).toBe('duché');
    expect(told("c'est un duché")).toBe(true);
    expect(topOf(p, C)).toBe(K);
    // Il a des vassaux et un palais, mais il n'est pas roi.
    dailyRealm(p, sim.world, sim.rng, sim.chronicle, 24, 1);
    expect([K.kingdom, A.kingdom]).toEqual([true, false]);
    // Un village que l'on gouverne à plusieurs n'a pas de duc.
    A.rule = 'conseil';
    expect(rankOf(p, A)).toBe('');
  });

  it('un roi qui a trop de seigneurs en confie à un duc, qui devient plus fort', () => {
    const { p, K, rest, pass, told } = court([0, -2, 8, 9, 10, 11]);
    const before = rest.map((v) => strength(p, v) + vassalHelp(p, v));
    expect(pass(360 * 20, () => rest.some((v) => v.rank === 'duché'))).toBe(true);
    const duke = rest.find((v) => v.rank === 'duché')!;
    expect(vassalsOf(p, K).length).toBeLessThan(5);
    expect(realmOf(p, K)).toHaveLength(6);
    expect(strength(p, duke) + vassalHelp(p, duke)).toBeGreaterThan(before[duke.id - 1]);
    expect(told("n'y suffit plus")).toBe(true);
    // Le voisin du roi, de l'autre côté, reste à lui.
    expect(rest[0].overlord).toBe(K.id);
    const view = packPeople(p).tribes;
    expect(realmTitle(view[duke.id])).toMatch(/^Duché d/);
    const colors = landColors('royaumes', view, -1, []);
    expect(colors.get(duke.id)).not.toEqual(colors.get(K.id));
  });

  it('les vassaux d’un duc le suivent quand le roi appelle', () => {
    const { p, K, rest: [A, B, E], sim } = court([0, 2, 4, 9]);
    E.overlord = -1;
    B.overlord = A.id;
    for (const v of [A, B]) v.strain = 0;
    callRealm(p, K, E, sim.chronicle, 0);
    expect(atWar(A, E) && atWar(B, E)).toBe(true);
  });

  it('sans héritier la terre revient au roi, et l’héritier paie pour la garder', () => {
    const { p, K, rest: [A, B], die, child, told } = court([0, 2, 4]);
    const grain = K.grain;
    die(A, child(A));
    expect(A.bond).toBe('fief');
    expect(K.grain).toBeGreaterThan(grain);
    const stranger = p.members[B.id].find((i) => p.father[i] !== leaderOf(p, B) && i !== leaderOf(p, B) && p.father[i] < 0 && p.mother[i] < 0)!;
    die(B, stranger);
    expect(B.bond).toBe('serment');
    expect(B.lapsed).toBe(true);
    expect(told('la terre revient')).toBe(true);
  });

  it('un duc qui trahit et perd la guerre perd aussi ses vassaux', () => {
    const { p, K, rest: [A, B, C], crown, sim, told } = court([0, 2, 4, 5]);
    B.overlord = C.overlord = A.id;
    rupture(p, A, K, '', sim.rng, sim.chronicle, 0);
    expect(A.overlord).toBe(-1);
    expect(B.overlord).toBe(A.id);
    submit(p, A, K, 'conquête', 24);
    crown();
    expect(B.overlord).toBe(K.id);
    expect(C.overlord).toBe(K.id);
    expect(told('paie sa trahison')).toBe(true);
  });

  it('les enfants se partagent le royaume, puis la famille apprend à tout laisser à un seul', () => {
    const { p, K, rest, die, child, told, sim } = court([0, 2, 8, 9]);
    die(K, child(K));
    const [A, B, C] = rest;
    expect(told('se partagent le royaume')).toBe(true);
    expect(C.overlord).toBe(-1);
    expect(B.overlord).toBe(C.id);
    expect(A.overlord).toBe(K.id);
    K.lords = true;
    p.age[leaderOf(p, K)] = 45;
    for (let d = 0; d < 360 * 80 && K.custom === 'partage'; d++) monthlyCustom(p, sim.rng, sim.chronicle, d * 24, d);
    expect(K.custom).toBe('aîné');
  });

  it('avec un seul héritier, l’autre reçoit une terre, ou prend les armes avec un mécontent', () => {
    const gifted = court([0, 2, 4]);
    gifted.K.custom = 'aîné';
    gifted.rest[1].bond = 'conquête';
    for (const i of gifted.p.members[0]) gifted.p.generosity[i] = 1;
    gifted.die(gifted.K, gifted.child(gifted.K));
    expect(gifted.told('une terre plutôt qu\'une guerre')).toBe(true);
    expect(gifted.rest[1].bond).toBe('fief');

    const war = court([0, 2, 4]);
    war.K.custom = 'aîné';
    for (const i of war.p.members[0]) (war.p.drive[i] = 1), (war.p.caution[i] = 0);
    for (const v of war.rest) v.strain = 0.8;
    while (war.K.population > 60) (war.p.alive[war.p.members[0].at(-1)!] = 0), war.K.population--, war.p.refreshMembers();
    war.die(war.K, war.child(war.K));
    expect(war.told('réclame la couronne')).toBe(true);
    expect(war.rest.some((v) => atWar(v, war.K))).toBe(true);
  });
});

describe('labours', () => {
  it('la charrue ne sert que dans une terre lourde, le collier qu’avec des chevaux', () => {
    const { K } = court([0]);
    Object.assign(K, { found: ['iron', 'sow'], herd: 10, horses: 0, heavy: 1, summer: 1 });
    const bare = tillage(K), field = fieldMax(K);
    K.found.push('plough');
    expect(tillage(K)).toBeGreaterThan(bare + 0.3);
    expect(fieldMax(K)).toBeGreaterThan(field);
    K.heavy = 0;
    expect(tillage(K)).toBe(bare);
    K.found.push('collar');
    expect(tillage(K)).toBe(bare);
    K.horses = 6;
    expect(tillage(K)).toBeGreaterThan(bare);
  });

  it('les pays diffèrent : ici la terre est lourde, là elle est légère', () => {
    const sim = new Simulation(5, 256, 128), p = sim.people, t = p.tribes[0], seen: number[] = [];
    for (let i = 0; i < sim.world.elevation.length; i += 37) {
      if (sim.world.elevation[i] < 0) continue;
      (t.campX = i % 256), (t.campY = Math.floor(i / 256));
      dailyPlough(p, sim.world, 30 - ((t.id * 3) % 30));
      seen.push(t.heavy);
    }
    const share = (ok: (h: number) => boolean) => seen.filter(ok).length / seen.length;
    expect(share((h) => h > 0.5)).toBeGreaterThan(0.1);
    expect(share((h) => h < 0.2)).toBeGreaterThan(0.2);
  });

  it('on entre dans le Moyen Âge par la terre et le serment, pas par une date', () => {
    const { sim, p, K, rest: [A], crown, told } = court([0, 2]);
    crown();
    for (const s of ['iron', 'plough', 'rotation'] as const) p.know[s].fill(1);
    dailyInventions(p, sim.chronicle, 24);
    expect(AGES[A.age]).toBe('Moyen Âge');
    expect(told('entre dans le Moyen Âge')).toBe(true);
    // Le même savoir, sans aucun lien : pas encore.
    A.bond = '';
    A.overlord = -1;
    K.lords = K.kingdom = false;
    crown();
    dailyInventions(p, sim.chronicle, 48);
    expect(AGES[A.age]).not.toBe('Moyen Âge');
  });
});
