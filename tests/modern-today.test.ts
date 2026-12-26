import { describe, expect, it } from 'vitest';
import { FireFirst, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { effects, warmth } from '../src/modern/life';
import { FX_IDS, PULLS, type Fx, type TechId } from '../src/modern/ids';
import { applyProgram, govern, PROGRAM_IDS, PROGRAMS, votes, wishes } from '../src/modern/programs';
import { freshModern } from '../src/modern/state';
import { flu, monthlyCity, monthlyWorld } from '../src/modern/today';
import { REACH, widen, worldLink } from '../src/modern/worldwide';
import { markets } from '../src/society/money';

const MONTH = 30 * 24, YEAR = 12 * MONTH;
const pulls = Object.fromEntries(PULLS.map((k) => [k, 0.3])) as Record<(typeof PULLS)[number], number>;

/** Deux villes d'aujourd'hui, chacune à un bout de la planète, et un village qui n'a jamais vu une roue. */
function world() {
  const sim = new Simulation(5, 256, 128), p = sim.people;
  while (p.tribes.length > 3) p.tribes.pop();
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 3) p.alive[i] = 0;
  p.tribes.forEach((t, k) => {
    while (t.population < (k < 2 ? 300 : 60)) p.add(t, t.campX, t.campY, 5 + ((t.population * 7) % 80), t.population % 2, `Nou${k}${t.population}`, sim.rng);
    Object.assign(t, { city: k < 2 ? ['Ici', 'Ailleurs'][k] : '', settled: 4000, grain: 1e5, silver: 3000, relations: {}, roads: {}, seaRoutes: {}, allies: [], atWar: [], harbour: -1 });
    t.fireFirsts |= FireFirst.Village;
    if (k < 2) Object.assign(t, { age: 15, homes: 80 });
  });
  p.refreshMembers();
  const know = (t: Tribe, ...ids: TechId[]) => ((t.modern = { ...freshModern().modern, open: true }), ids.forEach((id) => (t.modern.known[id] = 1)));
  return { sim, p, a: p.tribes[0], b: p.tribes[1], c: p.tribes[2], know };
}

describe('la planète rétrécit', () => {
  it('sans machines on ne va que chez ses voisins ; un vapeur, puis un avion relient les deux bouts du monde', () => {
    const { p, a, b, know, sim } = world();
    know(a, 'bateauvapeur');
    know(b);
    a.relations[1] = b.relations[0] = 0.2;
    expect(worldLink(a, b)).toBe(0);
    a.harbour = 5;
    widen(p, a, sim.rng, sim.chronicle, MONTH);
    expect(a.modern.reach).toBe(REACH.vapeur);
    const one = worldLink(a, b);
    expect(one).toBeGreaterThan(0.25);
    expect(markets(p, a).map(([o]) => o.id)).toContain(1);
    a.modern.reach = b.modern.reach = REACH.jet;
    expect(worldLink(a, b)).toBeGreaterThan(2 * one);
    // On ne commerce pas avec qui l'on déteste.
    a.relations[1] = b.relations[0] = -0.6;
    expect(worldLink(a, b)).toBe(0);
  });

  it('un vapeur finit par trouver ceux que personne ne connaissait', () => {
    const { p, a, b, c, know, sim } = world();
    know(a, 'bateauvapeur');
    a.harbour = 5;
    for (let k = 1; k < 400; k++) widen(p, a, sim.rng, sim.chronicle, k * MONTH);
    expect(a.relations[b.id]).toBeDefined();
    expect(a.relations[c.id]).toBeDefined();
    expect(sim.chronicle.events.filter((e) => /laissaient en blanc/.test(e.text)).length).toBeGreaterThan(0);
  });
});

describe('gouverner', () => {
  it('chaque programme donne quelque chose, et aucun n’est gratuit', () => {
    for (const id of PROGRAM_IDS) {
      const f = PROGRAMS[id], bad = Object.values(f.gives).some((v) => v < 0);
      expect(Object.keys(f.gives).every((k) => (FX_IDS as readonly string[]).includes(k))).toBe(true);
      expect(Object.values(f.gives).some((v) => v > 0), id).toBe(true);
      expect(bad || f.cost > 0 || f.mood > 0, id).toBe(true);
    }
  });

  it('on vote pour ce qui fait mal, et un chef pour ce qu’il aime', () => {
    const { p, a, know } = world();
    know(a, 'gazette', 'droits', 'usine', 'ecologie');
    const smog = wishes(p, a, { ...pulls, air: 1 }, 'democratie', 1.5), best = Object.entries(smog).sort((x, y) => y[1] - x[1])[0][0];
    expect(best).toBe('nature');
    const alone = wishes(p, a, pulls, 'dictature', 0);
    expect(alone.grandeur).toBeGreaterThan(wishes(p, a, pulls, 'democratie', 0).grandeur);
    expect([votes('democratie'), votes('dictature')]).toEqual([true, false]);
  });

  it('les élections reviennent tous les cinq ans, et une promesse que l’on ne peut pas payer ne donne rien', () => {
    const { p, a, know, sim } = world();
    know(a, 'gazette', 'droits');
    let polls = 0, last = a.modern.voted;
    for (let k = 1; k <= 241; k++) {
      govern(p, a, pulls, 'democratie', 0, sim.rng, sim.chronicle, k * MONTH);
      if (a.modern.voted !== last) (last = a.modern.voted), polls++;
    }
    expect(polls).toBe(5);
    expect(a.modern.elected).toBe(true);
    a.modern.program = 'soins';
    const run = (silver: number) => {
      a.silver = silver;
      effects(p, a, YEAR);
      return [a.modern.fx.sante, a.silver];
    };
    const [rich, left] = run(5000), [poor] = run(0);
    expect(left).toBeLessThan(5000);
    expect(rich - poor).toBeCloseTo(PROGRAMS.soins.gives.sante!, 5);
    const before = { ...a.modern.fx };
    a.modern.program = '';
    applyProgram(a);
    for (const k of FX_IDS) expect(a.modern.fx[k as Fx]).toBe(before[k as Fx]);
  });
});

describe('un monde relié, et qui chauffe', () => {
  it('un virus prend l’avion, touche les vieux, puis s’en va ; même un village sans machine le voit passer', () => {
    const { p, a, b, c, know, sim } = world(), { rng, chronicle } = sim;
    know(a, 'avion', 'vaccin');
    know(b, 'avion', 'vaccin');
    a.modern.reach = b.modern.reach = REACH.jet;
    a.relations[1] = b.relations[0] = 0.3;
    c.roads = {};
    p.tribes.forEach((t) => (t.modern.ill = -1));
    p.virus = { name: 'la grippe d’Ici', born: 0, from: 0, cure: -1, dead: 0, been: [0, 2] };
    a.modern.ill = c.modern.ill = 0;
    for (let k = 1; k < 40 && p.virus; k++) {
      for (const t of p.tribes) flu(p, t, rng, chronicle, k * MONTH);
      monthlyWorld(p, 0, rng, chronicle, k * MONTH);
    }
    expect(p.virus).toBeNull();
    expect(p.virusAt).toBeGreaterThan(6 * MONTH);
    expect(b.modern.ill).toBe(-1);
    const gone = [...p.lostToVirus];
    expect(gone.length).toBeGreaterThan(3);
    expect(gone.filter((i) => p.age[i] > 62).length).toBeGreaterThan(0.6 * gone.length);
    expect(gone.some((i) => p.tribe[i] === 1)).toBe(true);
  });

  it('la planète qui chauffe brûle les étés et mouille les ports, jusqu’à la digue et l’accord', () => {
    const { p, a, b, know, sim } = world(), { rng, chronicle } = sim;
    p.carbon = 1.2;
    const heat = warmth(p);
    expect(heat).toBeGreaterThan(1.5);
    know(a, 'ecologie', 'beton');
    know(b, 'ecologie');
    a.harbour = 5;
    a.modern.stock.ciment = 1000;
    const grain = a.grain;
    for (let k = 1; k < 900; k++) monthlyCity(p, sim.world, a, heat, rng, chronicle, k * MONTH), monthlyWorld(p, heat, rng, chronicle, k * MONTH);
    expect(p.lostToHeat.size).toBeGreaterThan(0);
    expect(a.grain).toBeLessThan(grain);
    expect(a.modern.told).toContain('inondation');
    expect(a.modern.told).toContain('digue');
    expect(a.modern.stock.ciment).toBeLessThan(1000);
    expect(p.accord).toBeGreaterThan(0);
    expect(b.modern.told).toContain('accord');
  });
});
