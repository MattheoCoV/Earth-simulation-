import { describe, expect, it } from 'vitest';
import { Action, FireFirst, dist, packPeople, type Tribe } from '../src/agents/people';
import { atWar, dailyDiplomacy, startWar } from '../src/society/diplomacy';
import { Job, dailyTrades, performWork } from '../src/society/trades';
import { armyOf, campaigns, equipment, forgeArms, meadow, metalOf, musters } from '../src/society/war';
import { Biome } from '../src/world/biomes';
import { landPath } from '../src/world/paths';
import { front } from './front';

describe('armes et chevaux', () => {
  it('le bronze ne vaut rien sans étain ; le fer se forge partout', () => {
    const { p, sim, A } = front(60, 40);
    const forge = (found: string[], tin: boolean) => {
      A.found = found as Tribe['found'];
      A.arms = 0;
      A.lodes = tin ? ['copper', 'tin', 'iron'] : ['copper', 'iron'];
      A.ores = { copper: 0, tin: 0, iron: 0, salt: 0 };
      for (let k = 0; k < 500; k++) forgeArms(A);
      return A.arms;
    };
    expect(forge(['polish'], true)).toBe(0);
    const poor = forge(['copper', 'bronze'], false), rich = forge(['copper', 'bronze'], true), iron = forge(['copper', 'bronze', 'iron'], false);
    expect(rich).toBeGreaterThan(poor * 5);
    expect(iron).toBeGreaterThan(0.8 * rich);
    expect(metalOf(A)).toBe('iron');
    // Une forge ne travaille le métal que si l'artisan sait le faire.
    const smith = p.members[A.id][0];
    p.job[smith] = Job.Smith;
    A.wood = A.stone = 10;
    A.arms = 0;
    performWork(p, smith, A, sim.world, sim.rng);
    expect(A.arms).toBe(0);
    p.know.iron[smith] = 0.9;
    A.ores.iron = 5;
    performWork(p, smith, A, sim.world, sim.rng);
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

  it('à nombre égal, un chef hardi ose partir ; un prudent reste chez lui', () => {
    const leaves = (caution: number) => {
      const { p, A, days } = front(100, 100);
      A.arms = p.tribes[1].arms = 0;
      for (const i of p.members[A.id]) p.caution[i] = caution;
      return days(120, () => !!armyOf(p, A));
    };
    expect(leaves(0.05)).toBe(true);
    expect(leaves(0.95)).toBe(false);
  });

  it('un village trop petit pour lever une armée n’en est pas empêché de piller', () => {
    const { p, W, A, B, sim } = front(40, 60);
    expect(musters(p, A, W)).toBe(true);
    // La fièvre : presque personne ne peut marcher.
    for (const i of p.members[A.id].slice(12)) p.sick[i] = 5;
    expect(campaigns(A, B)).toBe(true);
    expect(musters(p, A, W)).toBe(false);
    for (const i of p.members[A.id]) p.caution[i] = 0;
    for (let d = 200; d < 400 && B.attackedAt < 200 * 24; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, W);
    expect(B.attackedAt).toBeGreaterThanOrEqual(200 * 24);
  });

  it('chevaux et chars tiennent les ailes, et prennent leur place dans la colonne', () => {
    const { p, A, days, march } = front(130, 130);
    Object.assign(A.kit, { chariots: 6, shields: 20 });
    A.horses = 60;
    A.found.push('horse', 'wheel');
    // Sans grenier, on ne soumet pas : il y aura bataille.
    A.granary = 0.3;
    const army = march();
    expect(army.kit.chariots).toBeGreaterThan(0);
    expect(army.mounted).toBeGreaterThan(0);
    expect(days(80, () => p.battles.some((b) => b.end < 0 && b.file.size > 0))).toBe(true);
    const b = p.battles[p.battles.length - 1];
    days(1, () => p.battles.some((x) => x.end >= 0) || p.members[A.id].some((i) => p.action[i] === Action.Fight));
    const aside = (i: number) => Math.abs((p.x[i] - b.x) * -b.dy + (p.y[i] - b.y) * b.dx);
    const horse = Math.floor(army.mounted) + Math.floor(army.kit.chariots);
    const mean = (men: number[]) => men.reduce((s, i) => s + aside(i), 0) / Math.max(1, men.length);
    expect(mean(army.men.slice(0, horse))).toBeGreaterThan(mean(army.men.slice(horse)));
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

  it('en bataille, personne ne dort ni ne saute d’un endroit à l’autre', () => {
    for (const [men, wall] of [[75, 0], [60, 1]]) {
      const { p, W, A, days, march } = front(wall ? 170 : 130, men, wall);
      if (!wall) A.granary = 0.3;
      if (wall) A.found.push('ram');
      p.caution[march().captain] = 0;
      let was = new Map<number, { x: number; y: number; act: Action }>(), fights = 0, fallen = 0, far = 0;
      const until = () => {
        const now = new Map<number, { x: number; y: number; act: Action }>();
        for (const a of p.armies) for (const i of a.men) now.set(i, { x: p.x[i], y: p.y[i], act: p.action[i] });
        const b = p.battles.find((o) => o.end < 0);
        for (const [i, n] of now) {
          const o = was.get(i);
          if (!o) continue;
          const d = dist(o.x, o.y, n.x, n.y, W);
          far = Math.max(far, d);
          // Qui dort ou est à terre ne glisse pas.
          if (n.act === Action.Sleep || n.act === Action.Fallen) expect(d).toBeLessThan(0.02);
        }
        const acts = b ? [...now.values()].map((n) => n.act) : [];
        if (acts.includes(Action.Fight)) {
          fights++;
          expect(acts).not.toContain(Action.Sleep);
          fallen += acts.filter((x) => x === Action.Fallen).length;
        }
        was = now;
        return p.battles.some((o) => o.end >= 0) && !p.armies.length;
      };
      expect(days(200, until)).toBe(true);
      expect(fights).toBeGreaterThan(3);
      expect(fallen).toBeGreaterThan(0);
      expect(far).toBeLessThan(0.25);
      // Tout se décide avant la nuit.
      for (const b of p.battles) expect(b.end - b.start).toBeLessThan(12);
    }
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
    // C ne mène pas sa propre campagne : elle ne viendra que si on l'appelle.
    B.lastRaid = C.lastRaid = 0;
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
