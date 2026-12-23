import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { SAROS, dailySky, eclipseOn, inShadow, nextEclipse } from '../src/society/eclipse';
import { atWar, startWar } from '../src/society/diplomacy';
import { artSteps, burnBooks, dailyScholars, foretells, knowsArt, measureEarth, scholarView } from '../src/society/scholars';
import { Job } from '../src/society/trades';

function city() {
  const sim = new Simulation(3, 256, 128), { people: p, world, chronicle, rng } = sim;
  p.refreshMembers();
  const [A, B] = p.tribes;
  for (const t of [A, B]) Object.assign(t, { fireFirsts: t.fireFirsts | FireFirst.Village, population: 150, grain: 6000, granary: 1 }), t.found.push('writing', 'seal');
  A.city = 'Orvane';
  A.relations[B.id] = B.relations[A.id] = 0.4;
  A.roads[B.id] = B.roads[A.id] = 1;
  const adults = p.members[A.id].filter((i) => p.age[i] >= 18);
  const [scribe, ...minds] = adults.slice(0, 4);
  p.job[scribe] = Job.Scribe;
  p.know.writing[scribe] = 1;
  let day = 0;
  const days = (n: number) => {
    for (let k = 0; k < n; k++) dailyScholars(p, world, rng, chronicle, ++day * 24, day);
  };
  const hire = () => {
    for (const i of minds) (p.job[i] = Job.Scholar), (p.curiosity[i] = 0.9), (p.know.writing[i] = 0.8);
  };
  return { sim, p, world, chronicle, A, B, days, hire, minds, told: (s: string) => chronicle.events.some((e) => e.text.includes(s)) };
}

describe('écoles et savants', () => {
  it('un scribe finit par tenir école, et des enfants y apprennent à écrire', () => {
    const { p, A, days, told } = city();
    for (const i of p.members[A.id].slice(-4)) p.age[i] = 9;
    const readers = () => p.members[A.id].filter((i) => p.know.writing[i] >= 0.3).length;
    const before = readers();
    days(360 * 10);
    expect(told('recopier des signes')).toBe(true);
    expect(A.pupils).toBeGreaterThan(0);
    expect(readers()).toBeGreaterThan(before);
  });

  it('les savants avancent pas à pas, et la voisine qui a une école recopie', () => {
    const { p, A, B, days, hire, told, minds } = city();
    A.school = B.school = 1;
    B.population = 60; // pas de scribe : son école ne tient que par ce qui lui reste
    hire();
    days(360 * 12);
    const best = Math.max(...(['ciel', 'nombres', 'corps', 'terre'] as const).map((a) => artSteps(A, a)));
    expect(best).toBeGreaterThan(0);
    expect(told('Orvane')).toBe(true);
    expect(scholarView(p, A).scholars).toBe(minds.length);
    B.school = 1;
    days(360);
    expect(Object.values(B.arts).some((v) => v > 0.005)).toBe(true);
  });

  it('une cité prise perd ses tablettes ; le vainqueur qui sait lire en emporte', () => {
    const { A, B } = city();
    B.arts = { ciel: 0.8 };
    A.school = 1;
    expect(burnBooks(B, A, 0.6)).toBeCloseTo(0.8);
    expect(B.arts.ciel).toBeCloseTo(0.32);
    expect(A.arts.ciel).toBeCloseTo(0.56);
    A.arts = {};
    A.school = 0;
    burnBooks(B, A, 0.6);
    expect(A.arts.ciel).toBeUndefined();
  });

  it('le tour de la Terre, calculé avec deux ombres : juste si les deux villes sont sur la même ligne, faux sinon', () => {
    const { world } = city();
    const true_ = 40000 / 25;
    expect(measureEarth(world, { campX: 40, campY: 40 }, { campX: 40, campY: 50 })).toBe(true_);
    expect(measureEarth(world, { campX: 40, campY: 40 }, { campX: 46, campY: 50 })).toBeGreaterThan(true_ * 1.1);
    expect(measureEarth(world, { campX: 40, campY: 40 }, { campX: 46, campY: 40 })).toBe(0);
  });
});

describe('les éclipses', () => {
  it('le ciel est réglé : la même éclipse revient après un saros, un tiers de tour plus à l’ouest', () => {
    const { world } = city();
    expect(eclipseOn(world, 100)).toBeNull();
    const a = eclipseOn(world, 177 * 5)!, b = eclipseOn(world, 177 * (5 + SAROS))!;
    expect(b.slope).toBeCloseTo(a.slope);
    expect(Math.abs(b.y - a.y)).toBeLessThan(2);
    expect((((a.x - b.x) % 256) + 256) % 256).toBeCloseTo(256 / 3, 3);
  });

  /** Le premier jour d'éclipse, et un endroit qu'elle traverse. */
  const under = (c: ReturnType<typeof city>) => {
    const e = eclipseOn(c.world, 177)!;
    for (const t of [c.A, c.B]) Object.assign(t, { campX: e.x, campY: e.y });
    expect(inShadow(e, e.x, e.y, 256)).toBe(true);
    expect(nextEclipse(c.world, e.x, e.y, 24)).toBe(176);
    return e;
  };

  it('sans savants on a peur, et le chef qu’on n’aime pas en fait les frais', () => {
    const c = city();
    under(c);
    c.A.grudge = 0.5;
    dailySky(c.p, c.world, c.chronicle, 177 * 24, 177);
    expect(['il fait nuit au-dessus', 'Une ombre arrive', 'mord le soleil'].some(c.told)).toBe(true);
    expect(c.A.grudge).toBeGreaterThan(0.5);
  });

  it('avec des savants on l’annonce, et l’on y gagne du respect', () => {
    const c = city();
    under(c);
    c.hire();
    c.A.arts = { ciel: 0.95 };
    c.A.grudge = 0.5;
    expect(knowsArt(c.A, 'ciel', 3)).toBe(true);
    const seer = foretells(c.p, c.A), had = c.p.prestige[seer];
    dailySky(c.p, c.world, c.chronicle, 177 * 24, 177);
    expect(c.told('l\'avait annoncé')).toBe(true);
    expect(c.A.grudge).toBeLessThan(0.5);
    expect(c.p.prestige[seer]).toBeGreaterThan(had);
  });

  it('deux armées face à face posent les armes', () => {
    const c = city();
    const e = under(c);
    startWar(c.A, c.B, 0);
    c.p.armies.push({ id: 1, tribe: c.A.id, enemy: c.B.id, target: c.B.id, lead: 1, state: 'siège', x: e.x, y: e.y, men: [], path: [{ x: e.x, y: e.y, at: 0, sea: false }], gone: 0 } as never);
    dailySky(c.p, c.world, c.chronicle, 177 * 24, 177);
    expect(atWar(c.A, c.B)).toBe(false);
    expect(c.told('on fait la paix sur place')).toBe(true);
  });
});
