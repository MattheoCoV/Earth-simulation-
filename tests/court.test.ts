import { describe, expect, it } from 'vitest';
import { Action, FireFirst, leaderOf, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { crestSvg } from '../src/render/crest';
import { knightPlaces, mounted } from '../src/society/castles';
import { CHARGES, FIELDS, crestWords, dailyCourt, huntHour, inHunt, onWatch, patrol } from '../src/society/court';
import { dailyChivalry, joustHour } from '../src/society/chivalry';
import { dailyCrown } from '../src/society/crown';
import { entrust } from '../src/society/lords';
import { submit } from '../src/society/realm';
import { Job } from '../src/society/trades';
import { Gear, gearOf } from '../src/society/war';
import { beginWork } from '../src/society/works';

/** Un roi et son vassal, avec des chevaliers et des chevaux. */
function realm() {
  const sim = new Simulation(7), p = sim.people, [K, V] = p.tribes;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const t of p.tribes) (t.population = 0), (t.chief = t.ruler = -1);
  V.campX = K.campX + 4;
  V.campY = K.campY;
  for (const t of [K, V]) {
    for (let j = 0; j < 90; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = 1;
    t.grain = 60 * t.population;
    t.horses = 12;
    t.found = ['horse', 'iron'];
  }
  p.refreshMembers();
  for (const t of [K, V]) {
    t.chief = t.ruler = t.crowned = p.members[t.id][0];
    for (let k = 1; k < 5; k++) p.job[p.members[t.id][k]] = Job.Knight;
  }
  submit(p, V, K, 'conquête', 0);
  entrust(V, leaderOf(p, V));
  K.kingdom = K.lords = true;
  dailyCrown(p, sim.world.width, sim.rng, sim.chronicle, 0, 0);
  sim.climate.temperature.fill(18);
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  return { sim, p, K, V, told };
}


/** Les mois où la tribu y pense, d'affilée. */
const months = (r: ReturnType<typeof realm>, id: number, n: number) => {
  const d = 30 - ((id * 23) % 30);
  for (let k = 0; k < n; k++) dailyCourt(r.p, r.sim.world, r.sim.climate, r.sim.rng, r.sim.chronicle, (d + k * 30) * 24, d);
};

describe('le blason', () => {
  it('un seigneur choisit son signe, deux maisons ne portent pas le même, et il se garde', () => {
    const r = realm(), { p, K, V, sim } = r;
    months(r, K.id, 60);
    months(r, V.id, 60);
    expect(K.crest).toBeTruthy();
    expect(V.crest).toBeTruthy();
    expect(crestWords(K.crest!)).not.toBe(crestWords(V.crest!));
    if (V.crest!.from >= 0) expect(V.crest!.mark).not.toBe('');
    expect(packPeople(p).tribes[K.id].court.crest).toEqual(K.crest);
    expect(loadSim(saveSim(sim)).sim.people.tribes[K.id].crest).toEqual(K.crest);
  });
  it('chaque signe a son dessin', () => {
    for (const charge of CHARGES) for (const field of FIELDS) expect(crestSvg({ charge, field, metal: 'or', mark: 'chef', from: -1 })).toMatch(/<path d="M[^"]{30,}" fill="#e9b93c"/);
  });
});

describe('des chevaliers sans chevaux', () => {
  it('se battent à pied, et le tournoi devient une mêlée', () => {
    const { p, K, V, sim, told } = realm();
    for (const t of [K, V]) (t.horses = 0), (t.found = ['iron']);
    expect(mounted(K)).toBe(false);
    expect(knightPlaces(K)).toBeGreaterThanOrEqual(2);
    const i = p.members[K.id][1];
    p.action[i] = Action.Work;
    expect(gearOf(p, 1).get(i)! & Gear.Mounted).toBe(0);
    expect(gearOf(p, 1).get(i)! & Gear.Knight).toBeTruthy();
    beginWork(p, sim.world, K, 'lices', (w) => w, '', sim.chronicle, 0);
    p.monuments[p.monuments.length - 1].built = 1;
    K.opus = -1;
    const d = 30 - ((K.id * 31) % 30);
    for (let k = 0; k < 40 && !K.joust; k++) dailyChivalry(p, sim.world, sim.climate, sim.rng, sim.chronicle, 1000 + k, d);
    expect(K.joust).toBeGreaterThan(0);
    expect(told('à pied')).toBe(true);
    const [a, b] = K.jousters;
    // À midi, les deux premiers sont face à face, à deux pas.
    const n = K.jousters.length - (K.jousters.length % 2);
    const noon = [...Array(240).keys()].find((h) => (joustHour(p, a, sim.world, h), p.action[a] === Action.Work && (Math.floor(h / 3) * 2) % n === 0))!;
    joustHour(p, a, sim.world, noon);
    joustHour(p, b, sim.world, noon);
    expect(Math.hypot(p.x[a] - p.x[b], p.y[a] - p.y[b])).toBeLessThan(0.1);
  });
});

describe('la chasse du seigneur', () => {
  it('il garde une forêt, y chasse avec ses chevaliers, et rentre', () => {
    const r = realm(), { p, K, sim } = r;
    K.keep = 1;
    sim.world.wood.fill(220);
    sim.climate.game.fill(0.6);
    months(r, K.id, 80);
    expect(K.chase).toBeGreaterThanOrEqual(0);
    K.huntAt = -1e9;
    K.hunting = 0;
    for (let k = 0; k < 60 && !K.hunting; k++) months(r, K.id, 1);
    expect(K.hunting).toBeGreaterThan(0);
    expect(K.hunters).toContain(leaderOf(p, K));
    dailyCourt(p, sim.world, sim.climate, sim.rng, sim.chronicle, 24, 1);
    const i = K.hunters[1];
    expect(inHunt(K, i)).toBe(true);
    for (let h = 0; h < 24; h++) huntHour(p, i, K, sim.world.width, h, 1);
    expect(Math.abs(p.y[i] - Math.floor(K.chase / sim.world.width) - 0.5)).toBeLessThan(0.5);
    for (let d = 2; d < 5; d++) dailyCourt(p, sim.world, sim.climate, sim.rng, sim.chronicle, d * 24, d);
    expect(K.hunting).toBe(0);
    expect(K.hunters).toEqual([]);
  });
});

describe('la ville, la nuit et l’hiver', () => {
  function town() {
    const r = realm(), { p, K } = r;
    for (let j = 0; j < 60; j++) p.add(K, K.campX, K.campY, 25, j % 2, `V${j}`, new Rng(j + 300));
    p.refreshMembers();
    K.city = 'Essai';
    K.wall = 1;
    K.reach = 0.5;
    return r;
  }
  it('le guet tourne la nuit, chacun son tour, et jamais le jour', () => {
    const r = town(), { p, K, sim } = r, W = sim.world.width;
    K.lastBlaze = 0;
    months(r, K.id, 80);
    expect(K.watch).toBe(true);
    const turns = (tick: number) => p.members[K.id].filter((i) => onWatch(p, K, i, tick, W));
    const all = [...Array(24).keys()].map((h) => turns(h + 24 * 5).length);
    expect(Math.max(...all)).toBeGreaterThan(2);
    expect(all.filter((n) => n === 0).length).toBeGreaterThanOrEqual(12);
    const [x, y] = patrol(K, 5, 3, W);
    expect(Math.hypot(x - K.campX, y - K.campY)).toBeLessThan(K.reach);
  });
  it('au carnaval, on couronne un pauvre et la colère retombe', () => {
    const { p, K, sim, told } = town(), day = 346 + (K.id % 9);
    K.grudge = 0.4;
    for (let y = 0; y < 8 && !K.carnivals; y++) dailyCourt(p, sim.world, sim.climate, sim.rng, sim.chronicle, day * 24, day);
    expect(K.carnivals).toBe(1);
    expect(K.fool).not.toBe(K.chief);
    expect(p.job[K.fool]).toBe(0);
    expect(K.grudge).toBeLessThan(0.3);
    expect(K.feastDay).toBe(day);
    expect(told('à l’envers')).toBe(true);
  });
});
