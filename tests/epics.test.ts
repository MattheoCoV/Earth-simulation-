import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { adopt, carrySongs, dailyEpics, mournHero, recite, sharedSongs, sing, songsView, stirring } from '../src/society/epics';

const YEAR = 360 * 24;

function world() {
  const sim = new Simulation(3, 256, 128), { people: p, chronicle, rng } = sim;
  p.refreshMembers();
  for (const t of p.tribes) {
    t.fireFirsts |= FireFirst.Village;
    t.found.push('music');
    t.words = { feu: 'ka', eau: 'mi' };
    for (const o of p.tribes) if (o !== t) t.relations[o.id] = 0.3;
    for (const i of p.members[t.id]) (p.know.music[i] = 0.8), (p.age[i] = 30);
  }
  let day = 19;
  const months = (n: number) => {
    for (let k = 0; k < n; k++) dailyEpics(p, rng, chronicle, day * 24, day), (day += 30);
  };
  const [A, B, C] = p.tribes, hero = p.members[A.id][0];
  const song = () => {
    p.fame[hero] = 'a gagné une bataille';
    p.prestige[hero] = 2;
    mournHero(p, hero, A, 0);
    return sing(p, A, A.heroes[0], 'Mala', rng, chronicle, 3 * YEAR);
  };
  return { sim, p, A, B, C, hero, song, months, rng, chronicle, told: (s: string) => chronicle.events.filter((e) => e.text.includes(s)).length };
}

describe('les grandes histoires', () => {
  it('on ne chante que ceux qui ont fait quelque chose, après leur mort', () => {
    const { p, A, hero, months } = world();
    p.fame[hero] = '';
    mournHero(p, hero, A, 0);
    expect(A.heroes.length).toBe(0);
    p.fame[hero] = 'a fondé une colonie de l’autre côté de la mer';
    p.prestige[hero] = 3;
    mournHero(p, hero, A, 0);
    expect(A.heroes.length).toBe(1);
    months(12);
    expect(p.epics.length).toBe(0);
    // Un poète finit par s'y mettre, tôt ou tard.
    const h = { ...A.heroes[0], died: -5 * YEAR };
    for (let k = 0; k < 4000 && !p.epics.length; k++) (A.heroes = [h]), months(1), (h.died += 30 * 24);
    expect(p.epics[0].theme).toBe('mer');
    expect(p.epics[0].title).toMatch(/Voyage|Retour|Voile/);
  });

  it('grandit d’année en année et d’un peuple à l’autre, puis rapproche ceux qui le chantent', () => {
    const { p, A, B, song, chronicle, months } = world();
    const e = song();
    expect(songsView(p, A)[0].twist).toBe('');
    e.sung[A.id].grown = 0.8;
    adopt(p, e, A, B, chronicle, 4 * YEAR);
    expect(e.sung[B.id].grown).toBeGreaterThan(1);
    expect(songsView(p, B)[0]).toMatchObject({ own: false, hostile: false, peoples: 2, from: A.name });
    expect(songsView(p, B)[0].twist).toContain('contre cent');
    expect(sharedSongs(p, A, B)).toBe(1);
    expect(stirring(p, A)).toBe(true);
    months(24);
    expect(A.memory[B.id].some((m) => m.key === 'chant' && m.w > 0)).toBe(true);
  });

  it('chez l’ennemi, le héros est un brigand', () => {
    const { p, A, B, song, chronicle, told } = world();
    const e = song();
    B.relations[A.id] = -0.6;
    adopt(p, e, A, B, chronicle, 4 * YEAR);
    expect(e.sung[B.id].hostile).toBe(true);
    expect(stirring(p, B)).toBe(false);
    expect(sharedSongs(p, A, B)).toBe(0);
    expect(told('brigand')).toBe(1);
  });

  it('se perd quand plus personne ne sait chanter, sauf si on l’a écrit', () => {
    const { p, A, B, song, chronicle, months, told } = world();
    const e = song();
    adopt(p, e, A, B, chronicle, 4 * YEAR);
    e.sung[B.id].written = 5 * YEAR;
    for (const i of [...p.members[A.id], ...p.members[B.id]]) p.know.music[i] = 0;
    for (const t of p.tribes) if (t !== A && t !== B) t.found = [];
    months(12 * 8);
    expect(e.sung[A.id]).toBeUndefined();
    expect(e.sung[B.id].strength).toBeGreaterThan(0.4);
    A.population = 0;
    months(1);
    expect(told("n'existe plus. Mais")).toBe(1);
    e.sung[B.id].written = -1;
    months(12 * 8);
    expect(p.epics.length).toBe(0);
    expect(told('meurt une seconde fois')).toBe(1);
  });

  it('suit les familles qui partent, et se répand aux grands jeux', () => {
    const { p, A, B, C, song, chronicle, rng } = world();
    const e = song();
    carrySongs(p, A, B);
    expect(e.sung[B.id]).toMatchObject({ grown: 0 });
    let text = '';
    for (let k = 0; k < 30 && !text; k++) text = recite(p, p.members[A.id][1], [A, B, C], rng, chronicle, 5 * YEAR);
    expect(text).toContain('prix du chant');
    expect(e.sung[C.id]).toBeDefined();
  });
});
