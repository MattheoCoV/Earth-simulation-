import { describe, expect, it } from 'vitest';
import { front } from './front';
import { isBound, isFree, isHired } from '../src/society/bondage';
import { endWar, startWar } from '../src/society/diplomacy';
import { coinUsers, dailyMoney, markets, usesCoin } from '../src/society/money';
import { coinZones } from '../src/render/mapModes';
import { Job, countJob } from '../src/society/trades';
import { packPeople, type People, type Tribe } from '../src/agents/people';

/** Un village qui commerce : des sceaux, du bronze, des artisans. */
function crafty(p: People, t: Tribe, smiths: number): void {
  t.found.push('seal', 'pottery');
  p.members[t.id].slice(0, smiths).forEach((i) => ((p.job[i] = Job.Smith), (p.know.bronze[i] = 0.9)));
}

function town() {
  const f = front(140, 80);
  const { sim, p, A, B, C } = f;
  endWar(A, B, 0);
  A.city = 'Brolgat';
  const link = (X: Tribe, Y: Tribe, use = 0.9) => ((X.id < Y.id ? X.roads : Y.roads)[Math.max(X.id, Y.id)] = use);
  link(A, B);
  link(B, C);
  crafty(p, A, 10);
  crafty(p, B, 1);
  crafty(p, C, 0);
  let day = 0;
  const pass = (days: number, until?: () => boolean) => {
    for (const end = day + days; day < end; day++) {
      dailyMoney(p, sim.world, sim.rng, sim.chronicle, day * 24, day);
      if (until?.()) return true;
    }
    return false;
  };
  return { ...f, link, pass };
}

describe('marchés et monnaie', () => {
  it('l’argent va vers le village des artisans, et un marché s’y installe', () => {
    const { p, A, B, pass } = town();
    A.silver = 100;
    B.silver = 400;
    expect(markets(p, A).map(([t]) => t)).toEqual([B]);
    pass(360 * 3);
    expect(A.silver).toBeGreaterThan(200);
    expect(B.silver).toBeLessThan(330);
    expect(A.market).toBeGreaterThan(0.1);
  });

  it('on pèse l’argent, puis une cité frappe sa pièce, et les voisins l’adoptent', () => {
    const { p, A, C, told, pass } = town();
    A.silver = 200;
    pass(30);
    expect(told(/petit morceau d’argent|petit morceau d'argent/)).toBe(true);
    expect(A.coin).toBe(-1);
    A.silver = 2000;
    expect(pass(360 * 25, () => A.coin === A.id)).toBe(true);
    expect(A.mark).not.toBe('');
    expect(told('Brolgat découpe son argent en petits disques')).toBe(true);
    // La pièce va de proche en proche, jusque chez ceux qui ne connaissent pas la cité.
    expect(pass(360 * 40, () => C.coin === A.id)).toBe(true);
    expect(coinUsers(p, A).length).toBe(3);
    const zones = coinZones(packPeople(p).tribes);
    expect(zones).toHaveLength(1);
    expect(zones[0].from.id).toBe(A.id);
  });

  it('un pouvoir à court d’argent met du cuivre dans ses pièces, et finit par perdre la confiance', () => {
    const { p, A, B, C, told, pass } = town();
    A.mark = 'cheval';
    for (const t of [A, B, C]) t.coin = A.id;
    A.trust = 0.9;
    p.generosity.fill(0.1);
    startWar(A, B, 0);
    const broke = () => ((A.silver = 5), !usesCoin(p, A));
    expect(pass(360 * 40, broke)).toBe(true);
    expect(A.purity).toBeLessThan(0.7);
    expect(told('fait mettre du cuivre dans les pièces')).toBe(true);
    expect(told('Plus personne ne veut de la pièce au cheval')).toBe(true);
    pass(31);
    expect(C.coin).toBe(-1);
  });

  it('avec de l’argent, on achète du grain quand la récolte manque', () => {
    const { A, B, told, pass } = town();
    A.silver = 1000;
    A.grain = 20;
    B.grain = 4000;
    pass(30);
    expect(A.grain).toBeGreaterThan(400);
    expect(B.grain).toBeLessThan(3500);
    expect(told('achète avec son argent le grain')).toBe(true);
  });
});

describe('soldats payés', () => {
  function hired() {
    const f = town();
    const { p, A, B, C, pass } = f;
    // La terre manque chez C, qui n'a rien contre personne.
    C.capacity = 30;
    A.relations[C.id] = C.relations[A.id] = 0.1;
    A.silver = 3000;
    startWar(A, B, 0);
    p.caution.fill(0.4);
    expect(pass(360 * 2, () => A.hired > 0)).toBe(true);
    return f;
  }

  it('ils viennent d’un pays pauvre, se battent, mais ne sont ni des citoyens ni des captifs', () => {
    const { p, A, C, told } = hired();
    const men = p.members[A.id].filter((i) => isHired(p, i));
    expect(men.length).toBeGreaterThanOrEqual(4);
    expect(C.population).toBe(60 - men.length);
    expect(A.population).toBe(140 + men.length);
    for (const i of men) {
      expect(isFree(p, i) || isBound(p, i)).toBe(false);
      expect(p.origin[i]).toBe(C.id);
    }
    expect(countJob(p, A, Job.Soldier)).toBe(men.length);
    expect(told('contre une solde')).toBe(true);
  });

  it('la paix revenue, ils rentrent avec leurs économies', () => {
    const { p, A, B, C, told, pass } = hired();
    const before = C.silver;
    pass(100);
    endWar(A, B, 0);
    pass(70);
    expect(A.hired).toBe(0);
    expect(C.population).toBe(60);
    expect(C.silver).toBeGreaterThan(before);
    expect(p.members[C.id].every((i) => isFree(p, i))).toBe(true);
    expect(told('rentrent chez eux avec leurs économies')).toBe(true);
  });

  it('sans solde, ils se paient dans le grenier', () => {
    const { A, C, told, pass } = hired();
    const grain = A.grain;
    pass(45, () => ((A.silver = 0), false));
    expect(A.hired).toBe(0);
    expect(A.grain).toBeLessThan(grain - 20);
    expect(C.population).toBe(60);
    expect(told('se paient dans le grenier')).toBe(true);
  });
});
