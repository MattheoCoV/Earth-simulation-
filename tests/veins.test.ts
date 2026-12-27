import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { postParts } from '../src/render/veins';
import { terms } from '../src/society/pacts';
import { strength } from '../src/society/diplomacy';
import { advanceTreks, claims } from '../src/veins/claims';
import { lineSpeed, loaded, steel } from '../src/veins/effects';
import { PLACES, VEINS, VEIN_KINDS } from '../src/veins/kinds';
import { roadTo } from '../src/veins/land';
import { dailyVeins, find, hunger, open, sells } from '../src/veins/monthly';
import { freshLodes, freshVeins, wantOf, type Vein } from '../src/veins/state';
import { renderVein, veinBlock, veinStrip } from '../src/ui/veins';
import { waterways } from '../src/world/waterways';

const YEAR = 8640;
const planet = (name: string): Simulation => (loadSim(new Uint8Array(gunzipSync(readFileSync(`public/planetes/${name}.planete`)))) as { sim: Simulation }).sim;

describe('la table des ressources', () => {
  it('chaque ressource a tout ce qu’il lui faut, et des noms de lieux à elle', () => {
    const all = VEIN_KINDS.flatMap((k) => PLACES[k]);
    expect(new Set(all).size).toBe(all.length);
    for (const k of VEIN_KINDS) {
      expect(PLACES[k].length).toBeGreaterThanOrEqual(9);
      for (const s of [VEINS[k].name, VEINS[k].some, VEINS[k].the, VEINS[k].of, VEINS[k].makes, VEINS[k].without]) expect(s.length).toBeGreaterThan(1);
    }
  });
});

describe('une vieille planète reçoit ses gisements', () => {
  let sim: Simulation, A: Tribe, B: Tribe, v: Vein, k: number;
  const p = () => sim.people, rng = new Rng(7);
  const told = () => sim.chronicle.events.map((e) => e.text).join('\n');
  beforeAll(() => {
    sim = planet('temps-des-chateaux');
    expect(p().lodes.list.length).toBe(0);
    dailyVeins(p(), sim.world, rng, sim.chronicle, sim.tick, Math.floor(sim.tick / 24));
  });

  it('elle en a, certains ont déjà un maître, et aucun n’est dans l’eau', () => {
    const { list } = p().lodes, waters = waterways(sim.world);
    expect(list.length).toBeGreaterThan(30);
    expect(list.some((o) => o.owner >= 0)).toBe(true);
    expect(list.some((o) => o.found < 0)).toBe(true);
    expect(new Set(list.map((o) => o.name)).size).toBe(list.length);
    const view = packPeople(p(), -1, sim.tick);
    // Ce que personne n'a trouvé ne se voit pas.
    expect(view.lodes.veins.length).toBe(list.filter((o) => o.found >= 0).length);
    for (const o of list) expect(waters.afloat(o.x, o.y, 0.05)).toBe(false);
    for (const o of view.lodes.veins) if (o.owner >= 0) {
      const parts = postParts({ ...o, wall: 1 }, view.tribes[o.owner], waters);
      expect(parts.length).toBeGreaterThan(2);
      for (const b of parts) expect(waters.afloat(o.x + b.x, o.y + b.y, 0.015)).toBe(false);
    }
  });

  it('les fiches s’écrivent pour tout le monde', () => {
    const view = packPeople(p(), -1, sim.tick);
    for (const o of view.lodes.veins) expect(renderVein(o, view)).not.toMatch(/undefined|NaN/);
    for (const t of view.tribes) expect(veinBlock(t, view) + veinStrip(t)).not.toMatch(/undefined|NaN/);
  });

  it('elle se garde et se reprend', () => {
    const back = (loadSim(saveSim(sim, null)) as { sim: Simulation }).sim;
    expect(back.people.lodes).toEqual(p().lodes);
    expect(back.people.tribes.map((t) => t.veins)).toEqual(p().tribes.map((t) => t.veins));
  });

  /** Deux voisins qui se connaissent, et un gisement de fer entre eux, sur la terre ferme. */
  function neighbours() {
    const alive = p().tribes.filter((t) => t.population > 60).sort((a, b) => b.population - a.population);
    for (const t of p().tribes) Object.assign(t, freshVeins());
    Object.assign(p().lodes, freshLodes());
    for (const a of alive) for (const b of alive) {
      if (a === b || a.relations[b.id] === undefined) continue;
      for (let i = 0; i < sim.world.elevation.length; i++) {
        const s = Math.abs((i % sim.world.width) - a.campX) < 6 && Math.abs(Math.floor(i / sim.world.width) - a.campY) < 6 ? waterways(sim.world).campSpot(i) : null;
        if (!s || Math.hypot(s[0] - a.campX, s[1] - a.campY) < 3) continue;
        const spot = { x: s[0], y: s[1], tile: i };
        if (!roadTo(sim.world, a, spot).length) continue;
        [A, B] = [a, b];
        for (const t of [a, b]) Object.assign(t, { atWar: [], allies: [], overlord: -1 });
        v = { kind: 'fer', size: 2, name: 'la Colline rouillée', ...spot, shore: -1, left: 2000, full: 2600, found: sim.tick - YEAR, known: [a.id, b.id], rush: -1e9, owner: -1, since: 0, hands: 0, wall: 0, dug: 0, lord: -1, share: 0, fought: -1e9, cut: 0, told: 0, past: [] };
        p().lodes.list.push(v);
        k = 0;
        return;
      }
    }
    throw new Error('pas de voisins');
  }

  it('une grande découverte met tout le monde au courant', () => {
    neighbours();
    Object.assign(v, { found: -1, known: [], size: 3 });
    find(p(), v, A, rng, sim.chronicle, sim.tick);
    expect(v.found).toBe(sim.tick);
    expect(v.known).toContain(B.id);
    expect(told()).toMatch(/C’est la ruée/);
  });

  it('on n’envoie pas de mineurs quand rien ne manque, et on y va quand cela manque', () => {
    neighbours();
    p().land?.owner.fill(-1);
    A.veins.supply = { fer: 1 };
    claims(p(), sim.world, [A], rng, sim.chronicle, sim.tick);
    expect(p().lodes.treks.length).toBe(0);
    A.veins.supply = { fer: 0 };
    claims(p(), sim.world, [A], rng, sim.chronicle, sim.tick);
    expect(p().lodes.treks).toMatchObject([{ from: A.id, vein: k, goal: 'fonder' }]);
    advanceTreks(p(), sim.world, rng, sim.chronicle, p().lodes.treks[0].eta);
    expect(v.owner).toBe(A.id);
  });

  it('la mine creuse, remplit les réserves, puis s’épuise et le dit', () => {
    neighbours();
    open(p(), sim.world, v, A, sim.tick);
    A.veins.hoard.fer = 0;
    const day = 7, before = v.left;
    dailyVeins(p(), sim.world, rng, sim.chronicle, sim.tick, day);
    expect(v.left).toBeLessThan(before);
    v.left = 0.6;
    v.hands = 1;
    dailyVeins(p(), sim.world, rng, sim.chronicle, sim.tick, day);
    expect(v.left).toBe(0);
    expect(v.owner).toBe(-1);
    expect(told()).toMatch(/la Colline rouillée est épuisé/);
  });

  it('un voisin fâché n’en vend pas, un voisin aimable et riche si', () => {
    neighbours();
    B.veins.hoard.fer = 30 * wantOf(B, 'fer') + 10;
    B.relations[A.id] = 0.4;
    expect(sells(p(), B, A, 'fer', sim.tick)).toBe(true);
    B.relations[A.id] = -0.6;
    expect(sells(p(), B, A, 'fer', sim.tick)).toBe(false);
  });

  it('à la paix, le gisement change de mains ou paie un tribut', () => {
    neighbours();
    open(p(), sim.world, v, B, sim.tick);
    A.veins.aim[B.id] = k;
    expect(terms(p(), A, B, 'gisement', 1.4, sim.world.width, sim.tick)).toMatch(/laisse la Colline rouillée/);
    expect(v.owner).toBe(A.id);
    neighbours();
    open(p(), sim.world, v, B, sim.tick);
    v.dug = 4;
    A.veins.aim[B.id] = k;
    terms(p(), A, B, 'gisement', 0.9, sim.world.width, sim.tick);
    expect(v.owner).toBe(B.id);
    expect(B.veins.dues).toMatchObject([{ to: A.id, kind: 'fer' }]);
  });

  it('ce qui manque se paie : lames, canons et chaînes', () => {
    neighbours();
    A.veins.supply.fer = 1;
    const strong = strength(p(), A), good = steel(A);
    A.veins.supply.fer = 0;
    expect(steel(A)).toBeLessThan(good);
    expect(strength(p(), A)).toBeLessThan(strong);
    expect(lineSpeed(A, 'fer')).toBeLessThan(0.2);
    expect(hunger(A, 'fer')).toBeGreaterThan(0.5);
    if (!A.found.includes('powder')) A.found.push('powder');
    A.veins.supply.salpetre = 0;
    expect(loaded(A, { ...A.kit, cannons: 5 }).cannons).toBe(0);
    A.veins.supply.salpetre = 0.8;
    expect(loaded(A, { ...A.kit, cannons: 5 }).cannons).toBe(5);
  });
});
