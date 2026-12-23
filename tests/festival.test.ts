import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { atWar, startWar } from '../src/society/diplomacy';
import { GAMES_YEARS, dailyFestival, dancer, entrants, feasting, festivalView, type Games } from '../src/society/festival';

const YEAR = 360;

function country() {
  const sim = new Simulation(3, 256, 128), { people: p, chronicle, rng } = sim;
  p.refreshMembers();
  const [A, B, C, D] = p.tribes;
  for (const [k, t] of p.tribes.entries()) {
    Object.assign(t, { fireFirsts: t.fireFirsts | FireFirst.Village, campX: 100 + 2 * k, campY: 60, population: 100, grain: 8000, hall: 1 });
    for (const o of p.tribes) if (o !== t) t.relations[o.id] = 0.3;
    for (const i of p.members[t.id]) (p.hunger[i] = 0.1), (p.health[i] = 1);
  }
  let day = 0;
  const days = (n: number, each?: () => void) => {
    for (let k = 0; k < n; k++) each?.(), dailyFestival(p, rng, chronicle, ++day * 24, day, 256);
  };
  const games = (home = A): Games => {
    const g: Games = { home: home.id, name: home.name, faith: -1, born: 0, held: 0, last: -1e9, entrants: [], winners: [], wins: {}, crowns: {}, ended: false };
    p.games.push(g);
    return g;
  };
  return { sim, p, A, B, C, D, days, games, today: () => day, told: (s: string) => chronicle.events.some((e) => e.text.includes(s)) };
}

describe('la fête des moissons', () => {
  it('le grain rentré, on danse deux soirs ; la colère retombe et les voisins s’en souviennent', () => {
    const { p, A, B, days, today, told } = country();
    Object.assign(A, { reaped: true, grudge: 0.5, lavishAt: 0 });
    for (const i of p.members[A.id]) p.loneliness[i] = 0.8;
    const grain = A.grain;
    days(1);
    expect(told('fête des moissons')).toBe(true);
    expect(A.grain).toBeLessThan(grain);
    expect(A.grudge).toBeLessThan(0.5);
    expect(p.loneliness[p.members[A.id][0]]).toBeLessThan(0.5);
    expect(B.memory[A.id].some((m) => m.key === 'fete')).toBe(true);
    expect(feasting(A, today() + 1, 20)).toBe(true);
    expect(feasting(A, today() + 1, 9)).toBe(false);
    expect(feasting(A, today() + 5, 20)).toBe(false);
    // La ronde tourne : personne ne reste à la même place, et personne ne s'éloigne du feu.
    const i = p.members[A.id][0], [x, y] = dancer(A, i, 18), [x2, y2] = dancer(A, i, 19);
    expect(Math.hypot(x - x2, y - y2)).toBeGreaterThan(0.01);
    expect(Math.hypot(x - A.campX, y - A.campY)).toBeLessThan(0.15);
  });

  it('un chef généreux peut vider son grenier en un soir, et y gagner', () => {
    const { p, A, B, days, told } = country();
    A.temper = { caution: 0, generosity: 1, sociability: 1 };
    A.chief = p.members[A.id][0];
    const had = p.prestige[A.chief];
    for (let k = 0; k < 12 && A.lavishAt < 0; k++) (A.reaped = true), (A.grain = 8000), days(360);
    expect(told('fait ouvrir le grenier')).toBe(true);
    expect(p.prestige[A.chief]).toBeGreaterThan(had + 0.5);
    expect(B.relations[A.id]).toBeGreaterThan(0.35);
  });

  it('pas de fête quand le grenier est vide', () => {
    const { A, days, told } = country();
    A.reaped = true;
    A.grain = 2 * A.population;
    days(1);
    expect(A.feastDay).toBe(-1);
    expect(told('fête')).toBe(false);
  });
});

describe('les grands jeux', () => {
  it('ils naissent, reviennent tous les quatre ans, et leurs vainqueurs sont honorés', () => {
    const { p, days, told } = country();
    days(YEAR * 40, () => p.tribes.forEach((t) => (t.grain = 80 * t.population)));
    const g = p.games[0];
    expect(g).toBeDefined();
    expect(told('recommencer tous les quatre ans')).toBe(true);
    expect(g.held).toBeGreaterThan(1);
    expect(g.winners.length).toBeGreaterThan(1);
    expect(p.fame[g.winners[0].who]).toContain('aux jeux de');
    expect(Object.values(g.wins).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(g.held * 2);
    expect(festivalView(p, p.tribes[g.home]).games!.villages).toBeGreaterThanOrEqual(3);
  });

  it('des ennemis y viennent, et il arrive qu’ils en repartent en paix', () => {
    const { p, B, C, days, games, told } = country();
    games();
    startWar(B, C, 0);
    B.relations[p.tribes[0].id] = C.relations[p.tribes[0].id] = 0.3;
    for (let k = 0; k < 20 && atWar(B, C); k++) days(YEAR * GAMES_YEARS);
    expect(atWar(B, C)).toBe(false);
    expect(told('Ils rentrent chez eux avec la paix')).toBe(true);
  });

  it('un village inconnu, assiégé ou malade n’y va pas', () => {
    const { p, A, B, C, D } = country();
    expect(entrants(p, A, 256).length).toBe(p.tribes.length);
    B.besieged = 1;
    C.plague = 1;
    delete A.relations[D.id];
    expect(entrants(p, A, 256)).toEqual(p.tribes.filter((t) => ![B, C, D].includes(t)));
  });

  it('quand le village qui les tenait disparaît, les jeux finissent par s’oublier', () => {
    const { A, days, games, told } = country();
    const g = games();
    days(1);
    expect(g.held).toBe(1);
    A.population = 5;
    days(YEAR * 13);
    expect(g.ended).toBe(true);
    expect(told('personne ne les attendait plus')).toBe(true);
  });
});
