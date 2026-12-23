import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Sun } from '../src/climate/sun';
import { cohesion, splitReason } from '../src/society/cohesion';
import { outerHomes, villagePlan } from '../src/render/village';
import { waterways } from '../src/world/waterways';
import { fieldMax } from '../src/mind/farm';

/** Une tribu de n personnes, avec ou sans village. */
function tribeOf(n: number, village: boolean) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, t = p.tribes[0];
  while (t.population < n) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  p.refreshMembers();
  t.capacity = 1000;
  if (village) t.fireFirsts |= FireFirst.Village;
  return { sim, p, t };
}

describe('vivre ensemble', () => {
  it('une bande se sépare vers 40 personnes, un village uni tient bien au-delà', () => {
    const band = tribeOf(60, false);
    expect(splitReason(band.p, band.t)).toBe('entente');
    const { p, t } = tribeOf(110, true);
    expect(cohesion(p, t).limit).toBeLessThan(110);
    t.found.push('music', 'burial', 'count');
    t.beliefs.push({ kind: 'ancetres', name: 'Oum', strength: 1 });
    t.grain = 1000;
    t.chief = p.members[t.id][0];
    p.prestige[t.chief] = 3;
    expect(cohesion(p, t).limit).toBeGreaterThan(110);
    expect(cohesion(p, t).limit).toBeLessThanOrEqual(158);
    expect(cohesion(p, t).bonds).toContain('ses rites');
    expect(splitReason(p, t)).toBeNull();
  });

  it('la mort d’un chef respecté et un grenier vide font baisser la limite', () => {
    const { p, t } = tribeOf(50, true);
    t.grain = 1000;
    t.chief = p.members[t.id][0];
    p.prestige[t.chief] = 3;
    const before = cohesion(p, t).limit;
    p.alive[t.chief] = 0;
    t.grain = 0;
    expect(cohesion(p, t).limit).toBeLessThan(before - 30);
  });

  it('aucun nombre n’oblige un village à se séparer, mais la colère peut le déchirer s’il est trop peu uni', () => {
    const { p, t } = tribeOf(400, true);
    expect(splitReason(p, t)).toBeNull();
    t.grudge = 0.6;
    expect(splitReason(p, t)).toBe('colère');
  });

  it('on part aussi quand la terre ne nourrit plus tout le monde', () => {
    const { p, t } = tribeOf(50, true);
    expect(splitReason(p, t)).toBeNull();
    t.capacity = 30;
    // Des réserves pleines retiennent encore tout le monde ; la faim, non.
    expect(splitReason(p, t)).toBeNull();
    t.wants.nourriture = 0.6;
    expect(splitReason(p, t)).toBe('terres');
  });

  it('un village qui se divise reste debout', () => {
    const { sim, p, t } = tribeOf(130, true);
    t.grudge = 0.9;
    for (const i of p.members[t.id]) p.curiosity[i] = 0.9;
    const tribes = p.tribes.length;
    for (let k = 0; k < 24 && p.tribes.length === tribes; k++) sim.step();
    expect(p.tribes.length).toBe(tribes + 1);
    expect(t.population).toBeGreaterThan(80);
    expect(sim.chronicle.events.some((e) => e.text.includes('ne supportaient plus ceux'))).toBe(true);
  });

  it('un village bien équipé sème plus grand, et ses huttes gagnent de nouveaux cercles', () => {
    const { sim, t } = tribeOf(50, true);
    const before = fieldMax(t);
    t.found.push('polish');
    expect(fieldMax(t)).toBeGreaterThan(before);
    // Une maison pour cinq personnes ; celles qui sont là ne bougent pas quand le village grandit.
    const plan = (population: number) => villagePlan({ ...t, homes: population / 5, village: true }, waterways(sim.world));
    const small = plan(40), big = plan(140);
    expect(small.homes).toHaveLength(8);
    // Dans un bourg, une partie des gens vit hors les murs, près des champs.
    expect(big.homes).toHaveLength(22);
    expect(outerHomes({ ...t, homes: 28, village: true })).toBe(6);
    expect(big.homes.slice(0, 8)).toEqual(small.homes);
    expect(big.radius).toBeGreaterThan(small.radius);
  });
});

it('le calcul rapide du jour et de la nuit donne la même chose que le calcul exact', () => {
  const sun = new Sun(512, 256);
  for (let k = 0; k < 400; k++) {
    const tick = k * 97, x = (k * 37) % 512, y = (k * 53) % 256;
    sun.at(tick);
    expect(sun.nightAt(y, sun.cosHour(x))).toBe(sun.night(x + 0.5, y + 0.5));
  }
});
