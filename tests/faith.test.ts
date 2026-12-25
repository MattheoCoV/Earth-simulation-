import { describe, expect, it } from 'vitest';
import { FireFirst, leaderOf, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { startWar } from '../src/society/diplomacy';
import { convert, dailyFaith, isWise, mainFaith, sameFaith, trouble } from '../src/society/faith';
import { MONUMENT_FORMS, building, countryAt, dailyMonuments, formFor, lighthouse, raiseMonument, type Country, type MonumentKind } from '../src/society/monuments';
import { will } from '../src/society/polity';
import { building as shape } from '../src/render/buildings';
import { Job } from '../src/society/trades';
import { Biome } from '../src/world/biomes';
import { waterways } from '../src/world/waterways';

/** Des villages voisins qui commercent ; le premier est une cité qui sait écrire. */
function land(n = 4) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people;
  while (p.tribes.length > n) p.tribes.pop();
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= n) p.alive[i] = 0;
  const x0 = p.tribes[0].campX, y0 = p.tribes[0].campY;
  p.tribes.forEach((t, k) => {
    t.campX = x0 + k * 2;
    t.campY = y0;
    while (t.population < (k ? 50 : 160)) p.add(t, t.campX, t.campY, 30, t.population % 2, `Nou${t.population}`, sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = 1;
    t.hallKind = 'temple';
    t.city = k ? '' : 'Brolgat';
    t.grain = 60 * t.population;
    for (const o of p.tribes) if (o !== t) (t.relations[o.id] = 0.2), (t.roads[o.id] = 0.8);
  });
  const A = p.tribes[0];
  A.found.push('writing');
  p.refreshMembers();
  p.members[0].slice(0, 6).forEach((i, k) => (p.job[i] = k < 3 ? Job.Priest : Job.Scribe));
  let day = 0;
  const pass = (days: number, until?: () => boolean) => {
    for (const end = day + days; day < end; day++) {
      dailyFaith(p, sim.rng, sim.chronicle, day * 24, day);
      dailyMonuments(p, sim.world, sim.rng, sim.chronicle, day * 24, day);
      if (until?.()) return true;
    }
    return false;
  };
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, A, tribes: p.tribes, pass, told };
}

describe('religions', () => {
  it('un esprit très prié, avec une maison et des prêtres, devient le dieu de la cité', () => {
    const { A, p, pass, told } = land(1);
    A.beliefs.push({ kind: 'feu', name: 'Oum', strength: 0.8 });
    expect(pass(360 * 10, () => mainFaith(A) >= 0)).toBe(true);
    expect(p.faiths[0]).toMatchObject({ form: 'dieu', name: 'Oum', from: 0 });
    expect(A.creed).toBe(0);
    expect(told("C'est désormais le dieu de Brolgat")).toBe(true);
    expect(packPeople(p).tribes[0].faiths[0]).toMatchObject({ name: 'Oum', creed: true });
  });

  it('une parole de sagesse naît là où l’on sait écrire et où l’on souffre, et passe les frontières', () => {
    const calm = land(2);
    expect(trouble(calm.p, calm.A)).toBeLessThan(0.15);
    calm.pass(360 * 30);
    expect(calm.p.faiths.some((f) => f.form === 'parole')).toBe(false);

    const { p, tribes, pass, told, A } = land();
    const troubled = () => tribes.forEach((t) => (t.grudge = 0.8));
    expect(pass(360 * 30, () => (troubled(), p.faiths.length > 0))).toBe(true);
    const f = p.faiths[0];
    expect(f.form).toBe('parole');
    expect(told('cela vaut pour tous les peuples')).toBe(true);
    expect(pass(360 * 60, () => (troubled(), tribes.every((t) => mainFaith(t) === f.id)))).toBe(true);
    expect(sameFaith(A, tribes[2])).toBe(true);
    // Partagée par plusieurs villages, elle a son sanctuaire.
    pass(400);
    expect(f.shrine).toBeGreaterThanOrEqual(0);
    expect(told('sanctuaire')).toBe(true);
  });

  it('un chef généreux fait la parole sienne et gouverne autrement ; un chef dur la persécute, et elle part chez les voisins', () => {
    for (const kind of [true, false]) {
      const { p, A, tribes, pass, told } = land(2);
      p.faiths.push({ id: 0, form: 'parole', name: 'Tolwan', spirit: '', from: 0, shrine: -1, born: 0, truce: false, wide: false });
      convert(A, 0, 0.4);
      const chief = leaderOf(p, A);
      p.generosity[chief] = kind ? 0.95 : 0.05;
      const before = will(p, A).generosity;
      expect(pass(360 * 6, () => told('la parole de Tolwan'))).toBe(true);
      expect(isWise(p, A)).toBe(kind);
      if (kind) expect(will(p, A).generosity).toBeGreaterThanOrEqual(before);
      else {
        expect(told("s'enfuient")).toBe(true);
        expect(tribes[1].flock[0]).toBeGreaterThan(0.05);
      }
    }
  });

  it('les parts des religions ne dépassent jamais le village entier', () => {
    const { A } = land(1);
    convert(A, 0, 0.8);
    convert(A, 1, 0.6);
    expect(A.flock[0] + A.flock[1]).toBeCloseTo(1);
  });
});

describe('monuments', () => {
  it('une cité riche bâtit ce qui compte pour elle ; le premier du genre est une merveille', () => {
    const { sim, p, A, pass, told } = land(1);
    A.port = 1;
    A.ships = 4;
    expect(pass(360 * 20, () => A.work >= 0)).toBe(true);
    const m = p.monuments[0];
    expect(m.name).toMatch(/^(le phare|la tour à feu) de Brolgat$/);
    expect(waterways(sim.world).isWet(m.x, m.y, 0.1)).toBe(false);
    expect(building(A)).toBe(true);
    const grain = A.grain;
    for (let k = 0; k < 1_000_000 && m.built < 1; k++) raiseMonument(p, A, sim.chronicle, 1000);
    expect(m.built).toBe(1);
    expect(A.grain).toBeLessThan(grain);
    expect(m.wonder).toBe(true);
    expect(told('cette merveille')).toBe(true);
    expect(lighthouse(p, A)).toBe(true);
    expect(packPeople(p).monuments).toHaveLength(1);
  });

  it('chaque pays a ses monuments : pas de pyramide lisse ni de sphinx hors du désert', () => {
    const kinds: Exclude<MonumentKind, 'chateau'>[] = ['tombeau', 'dieu', 'phare', 'theatre', 'bibliotheque', 'gardien', 'stade'];
    const lands: Country[] = ['desert', 'maquis', 'savane', 'jungle', 'steppe', 'foret', 'froid', 'roche'];
    const culture = { tradition: 'ronde' as const, motif: 0, pigment: 0, from: -1 };
    const of = (c: Country) => new Set(kinds.flatMap((k) => Array.from({ length: 30 }, (_, id) => formFor(k, c, culture, id))));
    const used = new Set(lands.flatMap((c) => [...of(c)]));
    expect([...used].sort()).toEqual([...MONUMENT_FORMS].sort());
    for (const only of ['pyramide', 'pylones', 'sphinx', 'centcolonnes'] as const) expect(lands.filter((c) => of(c).has(only))).toEqual(['desert']);
    // Une colonie garde la façon de faire du peuple dont elle vient.
    expect(formFor('dieu', 'maquis', { ...culture, from: 3 }, 8)).toBe(formFor('dieu', 'maquis', culture, 3));
    const { sim } = land(1);
    sim.world.biome.fill(Biome.Desert);
    expect(countryAt(sim.world, 10, 10)).toBe('desert');
  });

  it('toutes les formes se dessinent, et tiennent dans leur image', () => {
    for (const f of MONUMENT_FORMS) {
      const v = shape('ronde', f).flatMap((x) => x.v);
      expect(v.length, f).toBeGreaterThan(20);
      expect(v.every((q) => q.every(Number.isFinite)), f).toBe(true);
      expect(Math.max(...v.map((q) => Math.abs(q[0]))), f).toBeLessThan(1.2);
      expect(Math.max(...v.map((q) => q[1])), f).toBeLessThan(1.72);
    }
  });

  it('on ne porte pas de pierres pendant la guerre ni la disette', () => {
    const { sim, A, tribes } = land(2);
    A.work = 0;
    expect(building(A)).toBe(true);
    A.grain = 100;
    expect(building(A)).toBe(false);
    A.grain = 9000;
    startWar(A, tribes[1], sim.tick);
    expect(building(A)).toBe(false);
  });

  it('le monument reste debout quand la cité n’est plus là', () => {
    const { p, A, pass, told } = land(1);
    p.monuments.push({ kind: 'dieu', form: 'ziggourat', tribe: 0, x: A.campX - 1, y: A.campY, built: 1, began: 0, done: 10, name: 'la montagne de Oum', who: -1, culture: A.culture, wonder: true, closed: false, ruin: false });
    A.population = 0;
    pass(2);
    expect(p.monuments[0].ruin).toBe(true);
    expect(told('elles tiennent debout')).toBe(true);
  });
});
