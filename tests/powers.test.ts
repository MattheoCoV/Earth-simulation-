import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';
import { BREATH_MAX, BREATH_START, DEEDS, watchDeeds } from '../src/society/deeds';
import { atWar, startWar } from '../src/society/diplomacy';
import { POWERS, usePower } from '../src/society/powers';
import { icon } from '../src/ui/icons';

const fresh = () => {
  const sim = new Simulation(7, 128, 64);
  sim.people.refreshMembers();
  return { sim, p: sim.people, t: sim.people.tribes[0] };
};

describe('pouvoirs', () => {
  it('sans souffle rien ne se passe, et un geste raté ne coûte rien', () => {
    const { sim, t } = fresh();
    sim.breath = 1;
    expect(usePower(sim, 'pluie', t.campX, t.campY).ok).toBe(false);
    expect(sim.breath).toBe(1);
    sim.breath = 12;
    expect(usePower(sim, 'guerison', t.campX, t.campY).ok).toBe(false); // tout le monde va bien
    const sea = sim.world.elevation.findIndex((e, i) => e < 0 && [-1, 1, 128, -128].every((d) => sim.world.elevation[i + d] < 0));
    expect(usePower(sim, 'foudre', (sea % 128) + 0.5, Math.floor(sea / 128) + 0.5).ok).toBe(false);
    expect(sim.breath).toBe(12);
  });

  it('la sécheresse vient, la pluie y met fin', () => {
    const { sim, t } = fresh();
    sim.breath = 12;
    expect(usePower(sim, 'secheresse', t.campX, t.campY).ok).toBe(true);
    expect(sim.anomalies.list.some((a) => a.kind === 'secheresse')).toBe(true);
    const r = usePower(sim, 'pluie', t.campX, t.campY);
    expect(r.text).toContain('prend fin');
    expect(sim.breath).toBe(12 - 1 - 2);
  });

  it('la guérison remet les malades debout', () => {
    const { sim, p, t } = fresh();
    sim.breath = 12;
    const ill = p.members[t.id].slice(0, 4);
    for (const i of ill) (p.sick[i] = 1), (p.health[i] = 0.2);
    expect(usePower(sim, 'guerison', t.campX, t.campY).ok).toBe(true);
    for (const i of ill) expect(p.health[i]).toBeGreaterThan(0.8);
  });

  it('le rêve fait trouver une chose que la tribu ne savait pas', () => {
    const { sim, t } = fresh();
    sim.breath = 12;
    const before = sim.chronicle.events.length;
    const r = usePower(sim, 'reve', t.campX, t.campY);
    expect(r.ok).toBe(sim.breath === 8);
    if (r.ok) expect(sim.chronicle.events.length).toBeGreaterThan(before);
  });

  it('le signe de paix arrête une guerre', () => {
    const { sim, p, t } = fresh();
    sim.breath = 12;
    const o = p.tribes[1];
    t.relations[o.id] = o.relations[t.id] = -0.8;
    startWar(t, o, 0);
    expect(atWar(t, o)).toBe(true);
    expect(usePower(sim, 'paix', t.campX, t.campY).ok).toBe(true);
    expect(atWar(t, o)).toBe(false);
  });
});

describe('carnet', () => {
  it('ne change jamais le hasard de la partie, et une page ne se remplit qu’une fois', () => {
    const { sim } = fresh();
    sim.tick = 5 * TICKS_PER_DAY;
    const before = JSON.stringify(sim.rng);
    for (let k = 0; k < 4; k++) watchDeeds(sim);
    expect(JSON.stringify(sim.rng)).toBe(before);
    expect(new Set(sim.deeds.map((d) => d.id)).size).toBe(sim.deeds.length);
  });

  it('se remplit en jouant, donne du souffle, et se garde avec la planète', () => {
    const { sim, t } = fresh();
    t.fireFirsts |= FireFirst.Village;
    for (let k = 0; k < 90 * TICKS_PER_DAY; k++) sim.step();
    expect(sim.deeds.length).toBeGreaterThan(0);
    expect(sim.breath).toBe(Math.min(BREATH_MAX, BREATH_START + sim.deeds.length));
    const back = loadSim(saveSim(sim)).sim;
    expect(back.deeds).toEqual(sim.deeds);
    expect(back.breath).toBe(sim.breath);
  });

  it('une vieille planète retrouve ce qu’elle a déjà vécu, sans souffle offert', () => {
    const { sim, t } = fresh();
    sim.tick = 50 * TICKS_PER_YEAR + 5 * TICKS_PER_DAY;
    t.found.push('wheel');
    watchDeeds(sim);
    expect(sim.deeds.length).toBeGreaterThan(0);
    expect(sim.deeds.every((d) => d.tick === -1)).toBe(true);
    expect(sim.breath).toBe(BREATH_START);
  });

  it('chaque page et chaque geste a son dessin', () => {
    for (const x of [...DEEDS, ...POWERS]) expect(icon(x.icon, 20)).toMatch(/<(path|circle|rect|line|polyline|ellipse|polygon)/);
    expect(new Set(DEEDS.map((d) => d.id)).size).toBe(DEEDS.length);
  });
});
