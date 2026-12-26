import { describe, expect, it } from 'vitest';
import { Action, FireFirst, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { inventHour } from '../src/mind/inventions';
import { fieldMax } from '../src/mind/farm';
import { caravans } from '../src/render/market';
import { fieldPlan } from '../src/render/fields';
import { dailyMills, grinding, haul, raiseMill, wantsMill } from '../src/society/mills';
import { abandonTrades, jobSlots } from '../src/society/trades';
import { waterways } from '../src/world/waterways';
import { displayView } from './fields-view';

/** Un village de 120 personnes au bord d'une rivière, avec du grain et des bêtes. */
function riverside() {
  const sim = new Simulation(5, 256, 128), { people: p, world, climate } = sim, t = p.tribes[0], waters = waterways(world);
  while (t.population < 120) p.add(t, t.campX, t.campY, 25, 0, 'Nou', sim.rng);
  p.refreshMembers();
  t.fireFirsts |= FireFirst.Village;
  t.grain = 30 * t.population;
  t.herd = 6;
  t.reach = 0.4;
  const month = (d = 30 - ((t.id * 7) % 30)) => dailyMills(p, world, climate, sim.chronicle, d * 24, d);
  // Le premier camp possible à portée d'une rivière.
  for (let tile = 0; tile < world.elevation.length && !t.millAt; tile++) {
    const spot = world.elevation[tile] > 20 && waters.riverDistance((tile % 256) + 0.5, Math.floor(tile / 256) + 0.5) < 0.3 ? waters.campSpot(tile) : null;
    if (!spot) continue;
    [t.campX, t.campY] = spot;
    month();
  }
  const at = t.millAt!, tile = Math.floor(t.campY + at.y) * 256 + Math.floor(t.campX + at.x);
  climate.water[tile] = 200;
  climate.temperature[tile] = 12;
  return { sim, p, t, waters, at, tile, climate, month };
}

describe('la roue et les moulins', () => {
  it('le moulin se pose au bord de la rivière, la roue du côté de l’eau, hors du village', () => {
    const { t, at, waters } = riverside();
    const d = (k: number) => waters.riverDistance(t.campX + at.x + Math.cos(at.rot) * k, t.campY + at.y - Math.sin(at.rot) * k);
    expect(d(0)).toBeGreaterThan(0.03);
    expect(d(0.062)).toBeLessThan(0.01);
    expect(Math.hypot(at.x, at.y)).toBeGreaterThan(t.reach);
  });

  it('il faut le savoir, puis le bâtir ; il tourne, s’arrête quand la rivière est basse, et reste derrière quand on part', () => {
    const { sim, p, t, climate, tile, month } = riverside();
    expect(wantsMill(t)).toBe(false);
    t.found.push('grind', 'quern', 'wheel', 'watermill');
    expect(wantsMill(t)).toBe(true);
    for (let h = 0; h < 1100 && t.mill < 1; h++) raiseMill(p, t, sim.chronicle, 0);
    expect(t.mill).toBe(1);
    const before = jobSlots(t);
    month();
    expect(grinding(t)).toBe('eau');
    expect(jobSlots(t)).toBeGreaterThan(before);
    climate.water[tile] = 10;
    month();
    expect(grinding(t)).toBe('tournante');
    expect(sim.chronicle.events.some((e) => e.text.includes('trop basse'))).toBe(true);
    abandonTrades(p, t);
    expect(t.mill).toBe(0);
  });

  it('une charrette ne sert que s’il y a des bêtes et un pays ouvert', () => {
    const { t } = riverside();
    t.rolling = 0.8;
    const bare = fieldMax(t);
    t.found.push('wheel');
    expect(haul(t)).toBe(0.8);
    expect(fieldMax(t)).toBeGreaterThan(bare);
    t.herd = 0;
    expect(haul(t)).toBe(0);
  });

  it('la roue naît chez qui garde des bêtes, jamais dans un pays où rien ne roule', () => {
    for (const rolling of [0, 1]) {
      const { sim, p, t, tile } = riverside();
      const i = p.members[t.id].find((k) => p.age[k] === 25)!;
      t.rolling = rolling;
      p.know.polish[i] = p.kBuild[i] = p.kHerd[i] = p.curiosity[i] = 1;
      p.job[i] = 0;
      t.found.push('copper');
      for (let h = 0; h < 1_500_000 && !t.found.includes('wheel'); h++) inventHour(p, i, Action.Tend, t, sim.world, sim.climate, tile, sim.rng, sim.chronicle, 0);
      expect(t.found.includes('wheel')).toBe(rolling === 1);
    }
  });

  it('à l’écran : le moulin est hors les murs et les champs l’évitent ; les marchands ont une charrette', () => {
    const { tribe, waters } = displayView();
    const mill = { ...tribe(0, 200).mill, built: 1, x: 0.7, y: -0.3, rot: 1, carts: true };
    const t = tribe(0, 200, { mill });
    const plan = fieldPlan(t, [t], waters);
    expect(plan.outskirts.filter((o) => o.kind === 'moulin')).toHaveLength(1);
    for (const f of plan.plots) for (let k = 0; k < f.plants.length; k += 2) expect(Math.hypot(f.plants[k] - 0.7, f.plants[k + 1] + 0.3)).toBeGreaterThan(0.15);
    const b = tribe(1, 200, { campX: t.campX + 3, campY: t.campY, mill });
    t.money = { ...t.money, market: 0.5 };
    t.realm = { ...t.realm, roads: [[1, 0.8]] };
    const seen = new Set<string>();
    for (let h = 0; h < 200; h++) for (const c of caravans([t, b], 256, h, waters)) seen.add(c.what);
    expect([...seen].sort()).toEqual(['boeuf', 'charrette', 'marchand']);
  });

  it('la vue reçoit le moulin', () => {
    const { p, t } = riverside();
    t.mill = 1;
    expect(packPeople(p).tribes[0].mill).toMatchObject({ built: 1, turning: false, beast: false });
  });
});
