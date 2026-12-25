import { describe, expect, it } from 'vitest';
import { leaderOf, packPeople } from '../src/agents/people';
import { PIECES, addKit, armsWanted, boltShare, dailyArms, dropKit, guardOf, kitPower, kitWords, noKit, shareArms, takeKit, volley } from '../src/society/arms';
import { Gear, armyOf, gearOf } from '../src/society/war';
import { Job } from '../src/society/trades';
import { stockBlock } from '../src/ui/stock';
import { front } from './front';

const make = (f: ReturnType<typeof front>, days: number) => {
  for (let d = 0; d < days; d++) dailyArms(f.p, f.sim.rng, f.sim.chronicle, d * 24, d);
};

describe('lances, arcs, boucliers', () => {
  it('chacun refait sa lance avec du bois ; sans savoir, personne n’en a', () => {
    const f = front(60, 40), { p, A, B } = f;
    A.wood = 100;
    for (const i of p.members[A.id]) p.know.spear[i] = 0.9;
    make(f, 200);
    expect(A.kit.spears).toBeGreaterThan(50);
    expect(A.kit.spears).toBeLessThanOrEqual(60);
    expect(A.wood).toBeLessThan(97);
    expect(A.speared).toBeGreaterThan(0.9);
    expect(B.kit.spears).toBe(0);
  });

  it('on ne fait des boucliers que si l’on craint quelqu’un, et il faut des peaux', () => {
    const f = front(60, 40), { p, A, B } = f;
    A.found = B.found = [];
    A.wood = B.wood = 500;
    A.fireFirsts |= 256;
    B.fireFirsts |= 256;
    A.herd = 100;
    B.herd = 0;
    make(f, 300);
    expect(A.kit.shields).toBeGreaterThan(5);
    expect(A.herd).toBeLessThan(100);
    expect(B.kit.shields).toBe(0);
    A.atWar = [];
    A.attackedAt = -1e9;
    expect(armsWanted(p, A, 0).shields).toBe(0);
    expect(f.told('ses premiers boucliers')).toBe(true);
  });

  it('un char demande des roues, des chevaux, du bronze et un chef qui prélève', () => {
    const f = front(120, 40), { p, A } = f;
    A.horses = 40;
    A.wood = 1000;
    A.herd = 200;
    A.levy = 0.1;
    A.found = ['copper', 'bronze', 'horse'];
    expect(armsWanted(p, A, 0).chariots).toBe(0);
    A.found.push('wheel');
    make(f, 600);
    expect(A.kit.chariots).toBeGreaterThan(2);
    expect(f.told('premiers chars de guerre')).toBe(true);
  });

  it('rien ne se crée ni ne se perd quand on emporte, partage ou ramasse', () => {
    const { A, B } = front(60, 40);
    A.kit = { spears: 40, bows: 30, slings: 10, shields: 20, armour: 5, chariots: 3, crossbows: 0, mail: 0, guns: 0, cannons: 0, arquebuses: 0, muskets: 0, pistols: 0 };
    A.horses = 20;
    const out = takeKit(A, 20, false);
    expect(out).toMatchObject({ spears: 20, bows: 8, shields: 20, armour: 5, chariots: 3 });
    expect(takeKit(A, 20, true).chariots).toBe(0);
    const lost = dropKit(out, 0.5);
    addKit(out, lost);
    expect(out.spears).toBe(20);
    B.kit = noKit();
    A.kit.spears = 20;
    shareArms(A, B, 0.25);
    expect([A.kit.spears, B.kit.spears]).toEqual([15, 5]);
    expect(kitWords({ ...noKit(), spears: 2.5, shields: 1 }, 3)).toBe('3 armes de métal, 2 lances et 1 bouclier');
  });

  it('les boucliers arrêtent les flèches, les lances arrêtent les chars', () => {
    const bows = { ...noKit(), bows: 30 }, shields = { ...noKit(), shields: 40 }, cars = { ...noKit(), chariots: 10 };
    expect(volley(bows, shields, 40)).toBeLessThan(0.5 * volley(bows, noKit(), 40));
    expect(guardOf(shields, 40)).toBeGreaterThan(0.2);
    expect(kitPower(cars, 40, 1)).toBeLessThan(kitPower(cars, 40, 0));
    expect(kitPower(noKit(), 40)).toBe(1);
    for (const k of PIECES) expect(kitPower({ ...noKit(), [k]: 40 }, 40)).toBeGreaterThan(1);
  });
});

describe('les armes à la guerre', () => {
  it('l’armée emporte ses armes, on les voit, et le vainqueur ramasse celles du vaincu', () => {
    const f = front(130, 60), { p, A, B, days, told, march } = f;
    A.granary = 0.3; // Elle pille, elle ne gouverne pas.
    A.arms = 100;
    A.kit = { ...noKit(), spears: 100, shields: 60, bows: 30 };
    B.kit = { ...noKit(), spears: 40, shields: 10 };
    B.arms = 20;
    // Un chef téméraire tient plus longtemps.
    p.caution[leaderOf(p, A)] = 0.1;
    const army = march();
    expect(army.kit.spears).toBeGreaterThan(20);
    expect(A.kit.spears + army.kit.spears).toBeCloseTo(100, 5);
    const s = packPeople(p).tribes[A.id].stock;
    expect(s.kitAway.spears).toBeCloseTo(army.kit.spears, 5);
    expect(stockBlock(packPeople(p).tribes[A.id], null)).toContain('avec l’armée');
    const gear = [...gearOf(p, 0)].filter(([i]) => p.army[i] === army.id).map(([, g]) => g);
    expect(gear.some((g) => g & Gear.Bow)).toBe(true);
    expect(gear.some((g) => g & Gear.Shield)).toBe(true);
    expect(gear.every((g) => !(g & Gear.Bow && g & Gear.Shield))).toBe(true);
    expect(days(200, () => !armyOf(p, A))).toBe(true);
    expect(told('Les vainqueurs ramassent')).toBe(true);
    // Rien ne s'est créé en route.
    expect(A.kit.spears + B.kit.spears).toBeLessThanOrEqual(140.001);
    expect(A.arms + B.arms).toBeLessThanOrEqual(120.001);
  });
});

describe('armes du Moyen Âge', () => {
  it('une arbalète perce ce qui arrête les flèches et les lames', () => {
    const bows = { ...noKit(), bows: 20 }, bolts = { ...noKit(), crossbows: 20 }, bare = noKit(), shields = { ...noKit(), shields: 40 }, mail = { ...noKit(), mail: 40 };
    const kept = (k: typeof bows) => volley(k, shields, 40) / volley(k, bare, 40);
    expect(kept(bolts)).toBeGreaterThan(kept(bows) * 1.5);
    expect(guardOf(mail, 40)).toBeGreaterThan(2 * guardOf({ ...noKit(), armour: 40 }, 40));
    expect(guardOf(mail, 40, 1)).toBeLessThan(0.4 * guardOf(mail, 40));
    expect(boltShare(bolts)).toBe(1);
    expect(boltShare(bows)).toBe(0);
  });

  it('arbalètes et mailles demandent un savoir et du fer', () => {
    const f = front(120, 40), { p, A } = f;
    A.wood = 1000;
    A.found = ['copper', 'bronze', 'iron'];
    A.ores.iron = 500;
    make(f, 300);
    expect(A.kit.crossbows + A.kit.mail).toBe(0);
    A.found.push('crossbow', 'mail');
    const iron = A.ores.iron;
    make(f, 600);
    expect(A.kit.crossbows).toBeGreaterThan(4);
    expect(A.kit.mail).toBeGreaterThan(1);
    expect(A.ores.iron).toBeLessThan(iron);
    expect(armsWanted(p, A, 0).mail).toBeLessThan(armsWanted(p, A, 0).crossbows);
    expect(f.told('à l\'arbalète')).toBe(true);
  });

  it('un trébuchet se monte sur place et abat le rempart bien plus vite que des béliers', () => {
    const wallAfter = (engine: boolean) => {
      const f = front(150, 60, 1), { A, B } = f;
      A.found.push('ram');
      if (engine) A.found.push('trebuchet');
      const army = f.march();
      expect(f.days(60, () => B.besieged >= 0)).toBe(true);
      army.patience = 1e9;
      B.grain = 1e5;
      army.food = 1e5;
      f.days(25);
      expect(!!army.engine).toBe(engine);
      expect(f.told('un trébuchet')).toBe(engine);
      return B.wall;
    };
    expect(wallAfter(true)).toBeLessThan(wallAfter(false) - 0.15);
  });

  it('devant des piquiers, les chevaliers n’enfoncent plus rien', () => {
    const toll = (pike: boolean) => {
      const g = front(120, 80);
      g.A.horses = 60;
      g.B.kit.spears = 80;
      for (const i of g.p.members[g.A.id].slice(0, 20)) g.p.job[i] = Job.Knight;
      if (pike) g.B.found.push('pike');
      g.p.caution[g.march().captain] = 0;
      g.days(60, () => g.p.battles.some((b) => b.end >= 0));
      const b = g.p.battles[0];
      return b ? b.deadA - b.deadB : 99;
    };
    expect(toll(true)).toBeGreaterThanOrEqual(toll(false));
  });
});
