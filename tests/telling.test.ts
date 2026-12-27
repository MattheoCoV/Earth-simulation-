import { beforeEach, describe, expect, it } from 'vitest';
import { updatePeople } from '../src/agents/people';
import { complete, decode, encode } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { FireFirst } from '../src/agents/people';
import { coldHearth, election, lateAge, oaths, toldDeath } from '../src/events/telling';
import { burnCamps } from '../src/society/disasters';
import { isMajor } from '../src/ui/chronicle';
import { momentKind } from '../src/ui/moments';

const YEAR = 360 * TICKS_PER_DAY;

describe('raconter sans se répéter', () => {
  let sim: Simulation;
  const said = () => sim.chronicle.events.map((e) => e.text);
  /** Le feu entre dans ce camp à cette heure. */
  const burn = (k: number, tick: number, flame = 1) => {
    const p = sim.people, W = sim.world.width;
    sim.fire.flame.fill(0);
    sim.fire.active.length = 0;
    if (k >= 0) {
      const t = p.tribes[k], tile = Math.floor(t.campY) * W + Math.floor(t.campX);
      sim.fire.flame[tile] = flame;
      sim.fire.active.push(tile);
    }
    burnCamps(p, sim.fire, sim.chronicle, tick, W, sim.world.height);
  };
  beforeEach(() => {
    sim = new Simulation(5, 256, 128);
    sim.people.tribes.forEach((t, k) => ((t.campX = 40.5 + 4 * k), (t.campY = 60.5), (t.shelter = 1)));
    sim.people.refreshMembers();
    sim.chronicle.events.length = 0;
  });

  it('un même feu sur plusieurs camps : le premier est raconté, les autres d’un coup quand c’est fini', () => {
    const n = sim.people.tribes.length;
    expect(n).toBeGreaterThan(3);
    for (let k = 0; k < n; k++) burn(k, 1e5 + 24 * k);
    expect(said().length).toBe(1);
    expect(said()[0]).toMatch(/incendie atteint le camp/);
    burn(-1, 1e5 + 24 * n + 9 * 24);
    expect(said().length).toBe(2);
    expect(said()[1]).toMatch(new RegExp(`${n - 1} autres villages.+Grand Feu de l’an|Grand Feu.+${n - 1} autres villages`));
    expect(sim.people.wildfires).toEqual([]);
    expect(momentKind(said()[1]).icon).toBe('flame');
  });

  it('deux feux loin l’un de l’autre sont deux histoires', () => {
    sim.people.tribes[1].campX = 150.5;
    burn(0, 1e5);
    burn(1, 1e5 + 24);
    expect(said().filter((s) => /incendie atteint le camp/.test(s)).length).toBe(2);
    expect(said()[0]).not.toBe(said()[1].replace(sim.people.tribes[1].name, sim.people.tribes[0].name));
  });

  it('un village qui a déjà brûlé et qui a du métal garde une bande de terre nue : le feu passe au large', () => {
    const t = sim.people.tribes[0];
    t.fireFirsts |= FireFirst.Village;
    t.age = 5;
    t.homes = 4;
    t.lastBurn = 1e5 - 3 * YEAR;
    burn(0, 1e5, 0.6);
    expect(t.lastBurn).toBe(1e5 - 3 * YEAR);
    expect(said()[0]).toMatch(/terre nue/);
    burn(0, 1e5 + 24, 0.6);
    expect(said().length).toBe(1);
    // Une première fois, rien ne l'arrête.
    t.lastBurn = -1e9;
    burn(0, 1e5 + 48, 0.6);
    expect(t.lastBurn).toBe(1e5 + 48);
  });

  it('une planète gardée pendant un incendie le finit au réveil, et une ancienne planète n’en a pas', () => {
    burn(0, 1e5);
    const back = decode(encode(sim)) as Simulation;
    expect(back.people.wildfires[0].burnt).toEqual([0]);
    delete (back.people as unknown as Record<string, unknown>).wildfires;
    complete(back);
    expect(back.people.wildfires).toEqual([]);
  });

  it('une mort que l’on vient de raconter n’a pas droit à une deuxième ligne', () => {
    const p = sim.people, [i, j] = p.members[0].filter((k) => k !== p.tribes[0].ruler && k !== p.tribes[0].chief);
    toldDeath(p, i, 1000);
    p.health[j] = 0;
    p.woundedAt[j] = 1000;
    updatePeople(p, sim.world, sim.climate, sim.fire, sim.rng, sim.chronicle, 1001, 1001 % 24);
    expect(p.alive[i] + p.alive[j]).toBe(0);
    expect(said().some((s) => s.startsWith(`${p.names[i]} (`))).toBe(false);
    expect(said().some((s) => s.startsWith(`${p.names[j]} (`) && s.includes('de ses blessures'))).toBe(true);
  });

  it('la même nouvelle, plusieurs façons de la dire, et toujours un mot que le carnet reconnaît', () => {
    const p = sim.people, [a, b, c] = p.tribes;
    const six = (f: () => string) => new Set(Array.from({ length: 5 }, f));
    expect(six(() => coldHearth(p, a, 900)).size).toBe(5);
    expect([...six(() => coldHearth(p, a, 900))].join()).toContain('2 ans');
    expect(six(() => election(p, 'Tartur', 'Yalviar', false)).size).toBe(5);
    for (const s of six(() => lateAge(p, a, 5, b))) expect(momentKind(s).icon).toBe('milestone');
    for (let k = 0; k < 3; k++) expect(oaths(p, [a, b, c], 'Urur', 'Turtur')).toMatch(/jure(nt)? fidélité.*Urur, qui guide désormais Turtur|Urur, qui guide désormais Turtur.*jure fidélité/);
    expect(isMajor(oaths(p, [a], 'Urur', 'Turtur'))).toBe(true);
  });
});
