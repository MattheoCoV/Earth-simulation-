import { describe, expect, it } from 'vitest';
import { FireFirst, dist, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import type { EdificeId, TechId } from '../src/modern/ids';
import { battle, dailyNavy, fleetWanted, overseas, seaMight } from '../src/modern/navy';
import { inland, seekCoast } from '../src/modern/outport';
import { layLines } from '../src/modern/lines';
import { shutIn, type Building } from '../src/modern/state';
import { plot } from '../src/modern/yards';
import { EDIFICES } from '../src/modern/edifices';
import { trackOf } from '../src/modern/tracks';
import { roadsFrom } from '../src/render/ages';
import { quays, ships } from '../src/render/ships';
import { endWar, startWar } from '../src/society/diplomacy';
import { markets } from '../src/society/money';
import { sinkShips } from '../src/society/piracy';
import { dailySea } from '../src/society/seafaring';
import { routeTo } from '../src/society/war';
import { modernKind } from '../src/ui/modern-moments';
import { seaOf } from '../src/world/sea';
import { waterways } from '../src/world/waterways';
import type { Monument } from '../src/society/monuments';
import { strait } from './strait';

const DAY = 24;
const teach = (t: Tribe, age: number, ...ids: TechId[]) => {
  Object.assign(t, { age, city: t.name });
  t.modern.open = true;
  for (const id of ids) t.modern.known[id] = 1;
};
const raise = (p: Simulation['people'], t: Tribe, id: EdificeId, dx = 1) =>
  p.monuments.push({ tribe: t.id, name: id, kind: 'edifice', form: id, x: t.campX + dx, y: t.campY, built: 1, done: 0, ruin: false, culture: t.culture, works: { id, men: [], full: 1, hours: 0, run: 1, wear: 0, stop: '' } } as unknown as Monument);

/** Deux ports des temps du moteur, en guerre, et un troisième qui commerce avec les deux. */
function harbours() {
  const f = strait(), { p, sim, A, B, C } = f;
  for (const t of [A, B]) {
    teach(t, 14, 'cuirasse', 'sousmarin', 'moteur', 'bateauvapeur');
    while (t.population < 320) p.add(t, t.campX, t.campY, 20 + (t.population % 20), t.population % 2, `Nou${t.population}`, sim.rng);
    Object.assign(t.modern.stock, { acier: 400, carburant: 200, charbon: 200, armes: 60 });
    t.modern.alarm = 0.6;
    raise(p, t, 'chantier');
  }
  p.refreshMembers();
  for (const t of [A, B]) leaderOf(p, t);
  B.seaRoutes[C.id] = 0.9;
  A.seaRoutes[C.id] = 0.9;
  A.relations[C.id] = B.relations[C.id] = C.relations[A.id] = C.relations[B.id] = 0.4;
  const navy = (from: number, days: number) => {
    for (let d = from; d < from + days; d++) {
      dailyNavy(p, sim.world, sim.rng, sim.chronicle, d * DAY, d);
      for (let h = 0; h < DAY; h++) sinkShips(p, sim.chronicle, d * DAY + h);
    }
  };
  const said = () => sim.chronicle.events.map((e) => e.text).join('\n');
  return { ...f, navy, said };
}

describe('la mer des grandes puissances', () => {
  it('un cuirassé demande un chantier, de l’acier et une raison', () => {
    const { p, A, B, navy, said } = harbours();
    expect(fleetWanted(p, A).iron).toBeGreaterThan(0.5);
    B.modern.stock.acier = 0;
    navy(0, 360);
    expect(A.galleys).toBeGreaterThan(1);
    expect(A.modern.stock.acier).toBeLessThan(400);
    expect(B.galleys).toBe(0);
    expect(said()).toMatch(/premier cuirassé/);
    expect(modernKind(said().split('\n').find((s) => /cuirassé/.test(s))!)?.icon).toBe('ship');
    // Plus de soucis, plus de flotte.
    A.modern.alarm = 0;
    const had = A.galleys;
    navy(360, 720);
    expect(A.galleys).toBeLessThan(had);
  });

  it('qui tient la mer ferme le port de l’autre : plus de marché par bateau, puis tout rouvre à la paix', () => {
    const { p, sim, A, B, C, navy, said } = harbours();
    A.galleys = 6;
    B.modern.from.engrais = C.id;
    expect(markets(p, B).map(([t]) => t.id)).toContain(C.id);
    startWar(A, B, 0);
    navy(0, 10);
    expect(B.modern.navy.by).toBe(A.id);
    expect(shutIn(B)).toBe(true);
    expect(markets(p, B).map(([t]) => t.id)).not.toContain(C.id);
    expect(overseas(p, B, sim.world.width)).toContain('l’engrais');
    // On les voit, au large, et plus rien ne part.
    const v = packPeople(p, sim.tick), water = waterways(sim.world), steel = ships(sim.world, v.tribes, 3).filter((s) => s.rig === 'cuirassé' && s.color === v.tribes[A.id].color);
    expect(v.tribes[B.id].modern.navy.by).toBe(A.id);
    expect(steel.length).toBeGreaterThan(1);
    for (const s of steel) expect(water.inSea(s.x, s.y)).toBe(true);
    navy(10, 90);
    const text = said();
    expect(text).toMatch(/ferme le port/);
    endWar(A, B, 100 * DAY);
    navy(100, 10);
    expect(shutIn(B)).toBe(false);
    expect(said()).toMatch(/On l’applaudit comme une actrice|Les dockers ont oublié où/);
    expect(markets(p, B).map(([t]) => t.id)).toContain(C.id);
  });

  it('deux flottes qui se valent se battent : des navires coulent, des marins meurent, et l’on raconte', () => {
    const { p, sim, A, B, said } = harbours();
    A.galleys = B.galleys = 6;
    startWar(A, B, 0);
    const f = battle(p, A, B, sim.rng, 0), lost = f.sunk.length;
    expect(lost).toBeGreaterThan(1);
    for (let h = 0; h <= f.end; h++) sinkShips(p, sim.chronicle, h);
    expect(A.galleys + B.galleys).toBe(12 - lost);
    expect(p.lostAtSea.size).toBeGreaterThan(0);
    expect(said()).toMatch(/perd (un navire|\d+ navires)/);
  });

  it('le plus faible construit des sous-marins, et des cargos ne rentrent pas', () => {
    const { p, A, B, navy, said } = harbours();
    A.galleys = 7;
    A.ships = 18;
    startWar(A, B, 0);
    expect(fleetWanted(p, B).subs).toBeGreaterThan(1);
    navy(0, 240);
    expect(B.modern.navy.subs).toBeGreaterThan(1);
    expect(A.modern.navy.sunk).toBeGreaterThan(1);
    expect(A.ships).toBeLessThan(18);
    expect(said()).toMatch(/sous l’eau|comptent aussi|on tire un trait|gâteau sans sucre/);
    expect(seaMight(B)).toBeGreaterThan(0);
  });

  it('une vieille planète reçoit une marine vide et pas d’avant-port', () => {
    const { sim, p, A } = harbours();
    for (const t of p.tribes) delete (t.modern as Partial<Tribe['modern']>).navy, delete (t.modern as Partial<Tribe['modern']>).outport;
    const t = loadSim(saveSim(sim, {})).sim.people.tribes[A.id];
    expect(t.modern.navy).toMatchObject({ subs: 0, decks: 0, by: -1 });
    expect(t.modern.outport).toMatchObject({ cell: -1, built: 0 });
  });
});

/** Une ville des Lumières à quelques lieues de la mer, et un port sur le même océan. */
function upcountry() {
  const sim = new Simulation(5, 256, 128), p = sim.people, world = sim.world, W = world.width, sea = (p.sea = seaOf(world)), water = waterways(world);
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  while (p.tribes.length > 2) p.tribes.pop();
  const land: [number, number][] = [], coast: [number, number, number][] = [];
  for (let i = 0; i < W * world.height; i++) {
    const s = world.elevation[i] >= 0 && world.elevation[i] < 400 && world.plants[i] > 60 ? water.campSpot(i) : null;
    if (!s) continue;
    const h = sea.harbour(s[0], s[1]);
    if (h < 0) land.push(s);
    else coast.push([s[0], s[1], h]);
  }
  const near = (s: [number, number]) => Math.min(...coast.map((c) => dist(s[0], s[1], c[0], c[1], W)));
  const inner = land.find((s) => near(s) > 3 && near(s) < 5)!;
  const shore = coast.filter((c) => dist(c[0], c[1], inner[0], inner[1], W) < 6)[0], other = coast.find((c) => sea.sameSea(c[2], shore[2]) && dist(c[0], c[1], inner[0], inner[1], W) > 20)!;
  const [A, B] = p.tribes as Tribe[];
  for (const [t, [x, y]] of [[A, inner], [B, other]] as [Tribe, number[]][]) {
    [t.campX, t.campY] = [x, y];
    t.population = 0;
    while (t.population < (t === A ? 300 : 80)) p.add(t, x, y, 18 + (t.population % 25), t.population % 2, `Nou${t.population}`, sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = 1;
    t.grain = 60 * t.population;
    t.homes = 70;
    t.stone = t.wood = 900;
    t.farms = [];
    t.found.push('boat', 'sail', 'caravel');
  }
  p.refreshMembers();
  for (const t of [A, B]) leaderOf(p, t), (t.harbour = sea.harbour(t.campX, t.campY));
  teach(A, 12, 'bateauvapeur', 'locomotive');
  const months = (from: number, n: number) => {
    for (let m = from; m < from + n; m++) {
      seekCoast(p, world, A, sim.rng, sim.chronicle, m * 30 * DAY);
      layLines(p, world, A, sim.rng, sim.chronicle, m * 30 * DAY);
      dailySea(p, sim.rng, sim.chronicle, m * 30 * DAY, m * 30, W, world.height);
    }
  };
  const said = () => sim.chronicle.events.map((e) => e.text).join('\n');
  return { sim, p, world, W, sea, water, A, B, months, said };
}

describe('l’avant-port', () => {
  it('une ville de l’intérieur bâtit ses quais sur la côte, y loge du monde, et prend la mer', () => {
    const { sim, p, world, W, water, A, B, months, said } = upcountry();
    expect(A.harbour).toBe(-1);
    months(0, 48);
    const o = A.modern.outport;
    expect(o.built).toBe(1);
    expect(A.harbour).toBe(o.cell);
    expect(A.port).toBeGreaterThan(0.5);
    expect(A.ships).toBeGreaterThanOrEqual(1);
    expect(A.farms.find((f) => f.tile === o.tile)?.name).toBe(o.name);
    expect(said()).toMatch(/plante un piquet|trois tentes|port des autres/);
    // On le voit : un ponton au bord de l'eau, une route, et des navires à flot.
    const v = packPeople(p, sim.tick), q = quays(world, v.tribes).find((k) => k.tribe.id === A.id)!;
    expect(dist(q.x, q.y, o.x, o.y, W)).toBeLessThan(2.4);
    expect(water.inSea(q.x, q.y)).toBe(true);
    expect(roadsFrom(v.tribes[A.id], v.tribes, W).some(([t]) => t.campX === o.x)).toBe(true);
    // Les chantiers de la mer vont à l'avant-port, pas en ville.
    const at = plot(p, world, A, EDIFICES.chantier)!;
    expect(dist(at[0], at[1], o.x, o.y, W)).toBeLessThan(3.4);
    expect(water.inSea(at[0], at[1])).toBe(false);
    // Une armée part de ces quais et débarque les pieds au sec.
    B.port = 1;
    A.relations[B.id] = B.relations[A.id] = 0;
    const way = routeTo(p, world, A, B)!;
    expect(way.path.some((s) => s.sea)).toBe(true);
    const end = way.path[way.path.length - 1];
    expect(water.inSea(end.x, end.y)).toBe(false);
  });

  it('le train y va, et le trajet compte moins', () => {
    const { p, sim, W, water, A, months, said } = upcountry();
    months(0, 48);
    const before = inland(p, A, W);
    expect(before).toBeGreaterThan(1);
    raise(p, A, 'gare');
    Object.assign(A.modern.stock, { fonte: 500, acier: 500 });
    for (let k = 0; k < 40; k++) (A.wood = 900), months(48 + k, 1);
    const line = p.lines.find((l) => l.a === A.id && l.b === A.id)!;
    expect(line.built).toBe(1);
    expect(inland(p, A, W)).toBeLessThan(before / 2);
    expect(said()).toMatch(/des seaux et des pelles/);
    const v = packPeople(p, sim.tick), t = trackOf(line, v.tribes, v.monuments as Building[], W, water), last = t.path[t.path.length - 1];
    expect(dist(last[0], last[1], A.modern.outport.x, A.modern.outport.y, W)).toBeLessThan(1);
    expect(t.len).toBeGreaterThan(1);
  });

  it('une grande cité d’avant les machines a aussi son port, mais il y faut des années ; un bourg n’y pense pas', () => {
    const { sim, p, A, B, months, said } = upcountry();
    A.modern.open = false;
    A.modern.known = {};
    Object.assign(A, { age: 7, city: 'Nakro' });
    months(0, 40);
    expect(A.modern.outport.cell).toBe(-1);
    while (A.population < 480) p.add(A, A.campX, A.campY, 20, A.population % 2, `Nou${A.population}`, sim.rng);
    A.grain = 60 * A.population;
    p.refreshMembers();
    let m = 40;
    while (A.modern.outport.cell < 0 && m < 100) months(m++, 1);
    const start = m;
    while (A.modern.outport.built < 1 && m < 200) months(m++, 1);
    expect(m - start).toBeGreaterThan(24);
    expect(m - start).toBeLessThan(60);
    expect(A.harbour).toBe(A.modern.outport.cell);
    expect(said()).toMatch(/pieux pour ses futurs quais|ce sera son port|veut des navires à elle/);
    expect(said()).not.toMatch(/ingénieur|écoliers/);
    for (const e of sim.chronicle.events.filter((e) => /pieux|port|quais/.test(e.text))) expect(modernKind(e.text)?.icon, e.text).toBe('ship');
    // De là, on va partout où l'on n'est pas attendu.
    B.port = 1;
    A.relations[B.id] = B.relations[A.id] = 0;
    expect(routeTo(p, sim.world, A, B)?.path.some((s) => s.sea)).toBe(true);
  });

  it('si l’on rase l’avant-port, la ville perd la mer', () => {
    const { A, months, said } = upcountry();
    months(0, 48);
    A.farms = [];
    A.homes = 10;
    A.grain = 0;
    months(48, 2);
    expect(A.modern.outport.cell).toBe(-1);
    expect(A.harbour).toBe(-1);
    expect(A.ships).toBe(0);
    expect(said()).toMatch(/carte des marées/);
  });
});
