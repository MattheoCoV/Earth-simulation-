import { describe, expect, it } from 'vitest';
import { Action, FireFirst, dist, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { atWar, dailyDiplomacy, startWar } from '../src/society/diplomacy';
import { Job, dailyTrades, performWork } from '../src/society/trades';
import { armyOf, campaigns, dailyWar, equipment, forgeArms, meadow, metalOf, updateArmies } from '../src/society/war';
import { Biome } from '../src/world/biomes';
import { landPath } from '../src/world/paths';
import { waterways } from '../src/world/waterways';

/**
 * Trois villages à quelques jours de marche : A, qui part en guerre contre B, et C.
 * Seules les armées avancent (pas la vie de tous les jours) : `days` fait passer les jours, et enterre les morts.
 */
function front(popA: number, popB: number, wall = 0) {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, world = sim.world, W = world.width;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  while (p.tribes.length > 3) p.tribes.pop();
  const water = waterways(world);
  const spots: [number, number][] = [];
  for (let i = 0; i < W * world.height; i += 3) {
    if (world.elevation[i] < 0 || world.plants[i] < 110 || sim.climate.temperature[i] < 12) continue;
    const s = water.campSpot(i);
    if (s) spots.push(s);
  }
  for (const a of spots) {
    const near = spots.filter((b) => dist(a[0], a[1], b[0], b[1], W) > 3 && dist(a[0], a[1], b[0], b[1], W) < 6 && landPath(world, a[0], a[1], b[0], b[1]).length);
    const b = near[0], c = b && near.find((s) => dist(s[0], s[1], b[0], b[1], W) > 3 && dist(s[0], s[1], b[0], b[1], W) < 7);
    if (!c) continue;
    [a, b, c].forEach(([x, y], k) => {
      const t = p.tribes[k];
      [t.campX, t.campY] = [x, y];
      t.population = 0;
      while (t.population < [popA, popB, 60][k]) p.add(t, x, y, 18 + (t.population % 25), t.population % 2, `Nou${t.population}`, sim.rng);
      t.fireFirsts |= FireFirst.Village;
      t.granary = 1;
      t.grain = 40 * t.population;
      t.well = true;
      t.found.push('copper', 'bronze');
    });
    break;
  }
  p.refreshMembers();
  const [A, B, C] = p.tribes as Tribe[];
  for (const t of [A, B, C]) {
    for (const i of p.members[t.id]) (p.x[i] = p.targetX[i] = t.campX), (p.y[i] = p.targetY[i] = t.campY), (p.caution[i] = 0.5);
    leaderOf(p, t);
  }
  B.wall = wall;
  A.arms = 40;
  startWar(A, B, 0);
  let tick = 0;
  const seen = new Set<string>();
  const days = (n: number, until?: () => boolean) => {
    for (const end = tick + n * 24; tick < end; tick++) {
      updateArmies(p, world, sim.climate, sim.rng, sim.chronicle, tick);
      for (const b of p.battles) seen.add(b.kind);
      for (let i = 0; i < p.count; i++) if (p.alive[i] && p.health[i] <= 0) (p.alive[i] = 0), p.tribes[p.tribe[i]].population--;
      if (tick % 24 === 0) {
        p.refreshMembers();
        dailyWar(p, world, sim.climate, sim.rng, sim.chronicle, tick, tick / 24);
      }
      if (until?.()) return true;
    }
    return false;
  };
  const told = (s: string | RegExp) => sim.chronicle.events.some((e) => (typeof s === 'string' ? e.text.includes(s) : s.test(e.text)));
  /** Attend que A lève son armée. */
  const march = () => {
    expect(days(300, () => !!armyOf(p, A))).toBe(true);
    return armyOf(p, A)!;
  };
  return { sim, p, world, W, A, B, C, days, told, march, seen };
}

describe('armes et chevaux', () => {
  it('le bronze ne vaut rien sans étain ; le fer se forge partout', () => {
    const { p, sim, A } = front(60, 40);
    const forge = (found: string[], tin: boolean) => {
      A.found = found as Tribe['found'];
      A.arms = 0;
      A.tin = tin;
      for (let k = 0; k < 500; k++) forgeArms(A);
      return A.arms;
    };
    expect(forge(['polish'], true)).toBe(0);
    const poor = forge(['copper', 'bronze'], false), rich = forge(['copper', 'bronze'], true), iron = forge(['copper', 'bronze', 'iron'], false);
    expect(rich).toBeGreaterThan(poor * 5);
    expect(iron).toBeCloseTo(rich, 5);
    expect(metalOf(A)).toBe('iron');
    // Une forge ne travaille le métal que si l'artisan sait le faire.
    const smith = p.members[A.id][0];
    p.job[smith] = Job.Smith;
    A.arms = 0;
    performWork(p, smith, A, sim.rng);
    expect(A.arms).toBe(0);
    p.know.iron[smith] = 0.9;
    performWork(p, smith, A, sim.rng);
    expect(A.arms).toBeGreaterThan(0);
    // Mieux armé, et à cheval, on vaut plus ; mais une épée ne sert qu'à une personne.
    expect(equipment(A, 10, 10, 0)).toBeGreaterThan(equipment(A, 10, 5, 0));
    expect(equipment(A, 10, 50, 0)).toBe(equipment(A, 10, 10, 0));
    expect(equipment(A, 10, 0, 10)).toBeGreaterThan(1.3);
  });

  it('les chevaux se multiplient dans la prairie, et se perdent chez qui ne sait pas les tenir', () => {
    const { p, world, A, C, days } = front(60, 40);
    A.atWar = [];
    let best = 0;
    for (let i = 0; i < world.biome.length; i++) if (world.biome[i] === Biome.Grassland && meadow(world, (i % world.width) + 0.5, Math.floor(i / world.width) + 0.5) > meadow(world, (best % world.width) + 0.5, Math.floor(best / world.width) + 0.5)) best = i;
    [A.campX, A.campY] = [(best % world.width) + 0.5, Math.floor(best / world.width) + 0.5];
    A.found.push('horse');
    A.horses = 6;
    C.horses = 6;
    days(360);
    expect(A.horses).toBeGreaterThan(7);
    expect(C.horses).toBe(0);
    expect(p.tribes[1].horses).toBe(0);
  });

  it('un chef qui prélève du grain et tient du métal nourrit des soldats de métier', () => {
    const { sim, p, A } = front(100, 40);
    A.levy = 0.15;
    A.chief = p.members[A.id][3];
    for (let d = 0; d < 400; d++) {
      A.levy = 0.15;
      A.grain = 4000;
      A.reserved = 1500;
      dailyTrades(p, sim.rng, sim.chronicle, d * 24, d);
    }
    const soldiers = p.members[A.id].filter((i) => p.job[i] === Job.Soldier);
    expect(soldiers.length).toBeGreaterThan(2);
    expect(sim.chronicle.events.some((e) => e.text.includes('d\'autre métier que la guerre'))).toBe(true);
  });
});

describe('pourquoi on se bat', () => {
  const years = (crowd: number) => {
    const { sim, p, W, A, B, told } = front(90, 60);
    A.atWar = [];
    B.atWar = [];
    for (let d = 0; d < 360 * 5; d++) {
      A.capacity = A.population / crowd;
      B.capacity = B.population / crowd;
      dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, W);
    }
    return { champs: B.memory[A.id]?.some((m) => m.key === 'champs') ?? false, told: told('La terre manque entre deux villages voisins') };
  };

  it('deux villages voisins qui manquent de terre se disputent les mêmes champs', () => {
    expect(years(1)).toEqual({ champs: true, told: true });
  });
  it('tant qu’il y a de la place, personne ne se fâche pour un champ', () => {
    expect(years(0.4)).toEqual({ champs: false, told: false });
  });
});

describe('les armées', () => {
  it('le chemin d’une armée reste sur la terre ferme', () => {
    const { world, W, A, B } = front(60, 40);
    const path = landPath(world, A.campX, A.campY, B.campX, B.campY);
    expect(path.length).toBeGreaterThan(2);
    for (let k = 1; k < path.length; k++)
      for (let f = 0; f <= 1; f += 0.25) {
        const x = path[k - 1][0] + (path[k][0] - path[k - 1][0]) * f, y = path[k - 1][1] + (path[k][1] - path[k - 1][1]) * f;
        expect(world.elevation[Math.floor(y) * W + (((Math.floor(x) % W) + W) % W)]).toBeGreaterThanOrEqual(0);
      }
  });

  it('une bande fait des raids ; seul un village lève une armée', () => {
    const { p, A, B, days } = front(80, 40);
    expect(campaigns(A, B)).toBe(true);
    A.fireFirsts &= ~FireFirst.Village;
    expect(campaigns(A, B)).toBe(false);
    days(200);
    expect(p.armies.length).toBe(0);
  });

  it('une armée marche vraiment, se bat devant le village, et rentre avec ce qu’elle a pris', () => {
    const { sim, p, W, A, B, C, days, told, march, seen } = front(130, 75);
    // Sans grenier où ranger un tribut, on ne gouverne pas les autres : on les pille.
    A.granary = 0.3;
    const army = march();
    const grain = A.grain + A.store, size = army.size;
    expect(size).toBeGreaterThan(20);
    expect(army.men.length).toBeLessThan(A.population / 2);
    expect(army.armed).toBeGreaterThan(30);
    expect(told(/personnes en armes marchent contre/)).toBe(true);
    const far = dist(army.x, army.y, B.campX, B.campY, W);
    days(3);
    const near = dist(army.x, army.y, B.campX, B.campY, W);
    expect(near).toBeLessThan(far - 0.5);
    // Chacun marche avec la colonne, loin de chez lui, et l'affichage le sait.
    expect(army.men.every((i) => dist(p.x[i], p.y[i], army.x, army.y, W) < 0.7)).toBe(true);
    const view = packPeople(p, -1, 72);
    expect(view.armies.find((a) => a.id === army.id)?.men).toBe(army.men.length);
    expect(view.gear[view.id.indexOf(army.men[0])] & 1).toBe(1);
    expect(days(60, () => p.battles.length > 0)).toBe(true);
    // Le village a vu venir : ses défenseurs sont à leur poste.
    expect(p.battles[0].sideB.length).toBe(1);
    expect(days(5, () => p.action[army.men[0]] === Action.Fight)).toBe(true);
    expect(days(120, () => p.armies.length === 0)).toBe(true);
    expect(seen.has('plaine')).toBe(true);
    expect(told(/Bataille devant/)).toBe(true);
    const b = p.battles[0];
    expect(b.won).toBe(true);
    expect(b.deadA + b.deadB).toBeLessThan((b.startA + b.startB) * 0.6);
    expect(told('pille')).toBe(true);
    expect(told(/rentre avec des sacs de grain/)).toBe(true);
    expect(A.grain + A.store).toBeGreaterThan(grain);
    expect(B.overlord).toBe(-1);
    expect([...p.army].filter((a, i) => a >= 0 && p.alive[i]).length).toBe(0);
    expect(C.population).toBe(60);
    expect(sim.chronicle.events.length).toBeGreaterThan(3);
  });

  it('devant une armée bien plus forte, un village sans rempart ouvre ses portes', () => {
    const { p, A, B, days, told, march, seen } = front(130, 60);
    march();
    expect(days(60, () => B.overlord === A.id)).toBe(true);
    expect(told('se soumet sans combattre')).toBe(true);
    expect(seen.size).toBe(0);
    expect(days(60, () => p.armies.length === 0)).toBe(true);
  });

  it('devant un rempart, l’armée fait le siège ; sans grain, le village finit par ouvrir ses portes', () => {
    const { p, B, days, told, march, seen } = front(130, 70, 1);
    const army = march();
    expect(days(60, () => B.besieged >= 0)).toBe(true);
    expect(army.state).toBe('siège');
    expect(seen.size).toBe(0);
    expect(told('ferme ses portes')).toBe(true);
    army.patience = 1e9;
    B.grain = B.store = 0;
    expect(days(60, () => B.besieged < 0)).toBe(true);
    expect(told(/tombe par la faim/)).toBe(true);
    expect(days(80, () => p.armies.length === 0)).toBe(true);
  });

  it('un siège sans vivres se lève tout seul', () => {
    const { p, A, B, days, told, march } = front(130, 70, 1);
    const army = march();
    expect(days(60, () => B.besieged >= 0)).toBe(true);
    army.food = 5;
    army.patience = 1e9;
    B.field = 0;
    expect(days(40, () => B.besieged < 0)).toBe(true);
    expect(told('lève le siège')).toBe(true);
    expect(A.overlord).toBe(-1);
    expect(B.overlord).toBe(-1);
    expect(days(60, () => p.armies.length === 0)).toBe(true);
  });

  it('avec des béliers et assez de monde, on monte à l’assaut du rempart', () => {
    const { p, A, B, days, told, march, seen } = front(170, 60, 1);
    A.found.push('ram');
    const army = march();
    expect(days(60, () => B.besieged >= 0)).toBe(true);
    p.caution[army.captain] = 0;
    const wall = B.wall;
    expect(days(60, () => seen.has('assaut'))).toBe(true);
    expect(B.wall).toBeLessThan(wall);
    expect(days(90, () => p.armies.length === 0)).toBe(true);
    expect(told(/L'assaut est donné|monte à l'assaut/)).toBe(true);
  });

  it('un village assiégé appelle ses alliés, qui prennent les assiégeants à revers', () => {
    const { p, A, B, C, days, told, march, seen } = front(130, 60, 1);
    C.arms = 30;
    B.allies.push(C.id);
    C.allies.push(B.id);
    startWar(C, A, 0);
    march();
    expect(days(80, () => seen.has('secours') || seen.has('plaine'))).toBe(true);
    expect(told(/appelle à l'aide/)).toBe(true);
    expect(days(100, () => p.armies.length === 0)).toBe(true);
    if (seen.has('secours')) expect((B.memory[C.id] ?? []).some((m) => m.key === 'secours')).toBe(true);
  });

  it('quand la paix est faite, tout le monde rentre', () => {
    const { p, A, B, days, march } = front(130, 60);
    march();
    days(3);
    A.atWar = [];
    B.atWar = [];
    expect(atWar(A, B)).toBe(false);
    expect(days(40, () => p.armies.length === 0)).toBe(true);
    expect(p.battles.length).toBe(0);
  });
});
