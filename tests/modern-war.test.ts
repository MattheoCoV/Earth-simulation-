import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { armedForDoom, entrenched, firepower, haste, NO_PARK, parkOf, spendShells, uniformOf } from '../src/modern/army';
import { bursts, CLOUD_HOURS, mushroom, warFlights } from '../src/modern/battlefield';
import type { TechId } from '../src/modern/ids';
import { dailyWarfare, digs, dread, dropBomb, fallout, RAID_HOURS } from '../src/modern/warfare';
import { atWar, startWar } from '../src/society/diplomacy';
import { modernKind } from '../src/ui/modern-moments';
import { front } from './front';

const teach = (t: Tribe, ...ids: TechId[]) => {
  t.modern.open = true;
  t.age = 14;
  for (const id of ids) t.modern.known[id] = 1;
};
const full = (t: Tribe) => Object.assign(t.modern.stock, { armes: 400, carburant: 400, avions: 8, acier: 200, uranium: 20 });

describe('l’armée d’après la Renaissance', () => {
  it('l’usine derrière compte plus que le courage : sans munitions, presque plus rien', () => {
    const { A, B } = front(120, 120);
    expect(firepower(A)).toBe(1);
    teach(A, 'regiments', 'fusilraye', 'artillerie');
    A.modern.fx.armes = 0.6;
    full(A);
    const rich = firepower(A);
    expect(rich).toBeGreaterThan(1.8);
    A.modern.stock.armes = 0;
    expect(firepower(A)).toBeLessThan(0.75 * rich);
    full(A);
    spendShells(A, 100);
    expect(A.modern.stock.armes).toBeLessThan(400);
    expect(parkOf(B, 50)).toEqual(NO_PARK);
  });

  it('l’uniforme suit les techniques, et les chars ne roulent pas sans essence', () => {
    const { A } = front(120, 120);
    A.modern.open = true;
    A.age = 10;
    expect(uniformOf(A)).toBe('');
    teach(A, 'regiments');
    expect(uniformOf(A)).toBe('habit');
    teach(A, 'fusilraye');
    expect(uniformOf(A)).toBe('capote');
    teach(A, 'char', 'avion');
    expect(uniformOf(A)).toBe('treillis');
    full(A);
    expect(parkOf(A, 60).tanks).toBeGreaterThan(0);
    expect(parkOf(A, 60).planes).toBeGreaterThan(0);
    A.modern.stock.carburant = 0;
    expect(parkOf(A, 60).tanks + parkOf(A, 60).planes).toBe(0);
    teach(A, 'locomotive');
    expect(haste(A)).toBeGreaterThan(1.5);
  });

  it('la mitrailleuse enterre tout le monde ; le char, lui, passe par-dessus', () => {
    const { A, B } = front(120, 120);
    teach(A, 'regiments', 'fusilraye');
    teach(B, 'regiments', 'fusilraye', 'mitrailleuse');
    full(A), full(B);
    const mud = entrenched(B, A);
    expect(mud).toBeGreaterThan(0.8);
    expect(digs(B, A)).toBe(mud);
    teach(A, 'char');
    expect(entrenched(B, A)).toBeLessThan(0.4 * mud);
    expect(digs(B, A)).toBe(0);
  });
});

describe('une grande ville moderne ne tombe pas sans se battre', () => {
  it('les sirènes rappellent ceux qui travaillent aux usines, loin du centre', () => {
    const falls = (popB: number, modern: boolean) => {
      const s = front(160, popB), { p, A, B } = s;
      teach(A, 'regiments', 'fusilraye', 'artillerie');
      full(A);
      A.modern.fx.armes = 1.4;
      if (modern) teach(B, 'regiments'), (B.modern.fx.armes = 0.3), full(B);
      // Tout le monde ou presque est à l'usine, à deux cases et demie de la grand-place.
      const away = () => p.members[B.id].forEach((i, k) => k % 12 && (p.x[i] = p.targetX[i] = B.campX + 2.5));
      away();
      s.march();
      let men = 0;
      s.days(60, () => {
        const g = p.armies.find((a) => a.tribe === B.id && a.state === 'garnison');
        if (g) men = Math.max(men, g.size);
        else away();
        return !p.armies.some((a) => a.tribe === A.id);
      });
      return { men, quiet: s.told(/sans combat/), fought: s.seen.size > 0 };
    };
    const old = falls(330, false), now = falls(330, true);
    expect(old.men).toBeLessThan(40);
    expect(now.men).toBeGreaterThan(3 * old.men);
    expect(now.quiet).toBe(false);
    expect(now.fought).toBe(true);
  });
});

describe('la guerre vue d’en haut', () => {
  it('un raid tue, coûte des munitions, se voit dans le ciel quelques heures, et ne se raconte pas chaque nuit', () => {
    const { p, sim, world, A, B } = front(160, 200);
    teach(A, 'avion', 'moteur');
    teach(B, 'fusilraye');
    full(A);
    if (!atWar(A, B)) startWar(A, B, 0);
    p.refreshMembers();
    const alive = () => p.members[B.id].filter((i) => p.health[i] > 0).length, before = alive(), told = sim.chronicle.events.length;
    let raids = 0, seen = 0;
    for (let day = 1; day < 400; day++) {
      A.modern.stock.armes = 400;
      A.modern.stock.avions = 8;
      const n = p.raids.length;
      dailyWarfare(p, world, sim.rng, sim.chronicle, day * 24, day);
      if (p.raids.length && !n) {
        raids++;
        const v = { ...packPeople(p, 1, day * 24), battles: [] };
        for (let h = 0; h <= RAID_HOURS; h += 0.5) seen += warFlights(v, world.width, 0, day * 24 + h).length;
        for (const b of bursts(v, 0, day * 24 + 4.5)) expect(b.k >= 0 && b.k <= 1).toBe(true);
      }
    }
    expect(raids).toBeGreaterThan(3);
    expect(seen).toBeGreaterThan(raids);
    expect(alive()).toBeLessThan(before);
    const news = sim.chronicle.events.slice(told).filter((e) => /sirène|avions de/i.test(e.text));
    expect(news.length).toBeGreaterThan(0);
    expect(news.length).toBeLessThan(4);
  });
});

describe('l’arme que l’on n’emploie qu’une fois', () => {
  const armed = () => {
    const s = front(160, 260);
    teach(s.A, 'fission', 'bombe', 'avion');
    teach(s.B, 'fusilraye');
    full(s.A);
    s.A.modern.told.push('silo');
    s.p.refreshMembers();
    return s;
  };

  it('elle n’existe pas sans son silo, et fait peur dès qu’un ami l’a', () => {
    const { p, A, B } = armed();
    expect(armedForDoom(A)).toBe(true);
    A.modern.told.length = 0;
    expect(armedForDoom(A)).toBe(false);
    A.modern.told.push('silo');
    expect(dread(p, B, A)).toBeGreaterThan(1);
    expect(dread(p, A, B)).toBe(0);
  });

  it('elle finit la guerre, vide une ville, et laisse une trace pendant des années', () => {
    const { p, sim, world, A, B } = armed();
    if (!atWar(A, B)) startWar(A, B, 0);
    const n = p.members[B.id].length, homes = B.homes;
    dropBomb(p, A, B, p.members[A.id][0], world.width, sim.rng, sim.chronicle, 1000);
    const [b] = p.blasts;
    expect(b.dead).toBeGreaterThan(0.25 * n);
    expect(b.dead).toBeLessThan(0.55 * n);
    expect(B.homes).toBeLessThanOrEqual(0.4 * homes);
    expect(atWar(A, B)).toBe(false);
    expect(fallout(p, B, 1000)).toBeCloseTo(1);
    expect(fallout(p, B, 1000 + 5 * 8640)).toBeLessThan(1);
    expect(fallout(p, B, 1000 + 80 * 8640)).toBe(0);
    expect(fallout(p, A, 1000)).toBe(0);
    const [boom] = sim.chronicle.events.filter((e) => e.text.includes('deuxième soleil'));
    expect(modernKind(boom.text)?.weight).toBeGreaterThanOrEqual(10);
    // Le nuage monte, s'étale et s'en va.
    expect(mushroom(-1)).toBeNull();
    expect(mushroom(0.5)!.flash).toBeGreaterThan(0.5);
    expect(mushroom(20)!.height).toBeGreaterThan(mushroom(2)!.height);
    expect(mushroom(CLOUD_HOURS + 1)).toBeNull();
    // Et la planète s'en souvient après une sauvegarde.
    expect(loadSim(saveSim(sim, null)).sim.people.blasts).toEqual(p.blasts);
  });

  it('deux villes qui l’ont toutes les deux ne peuvent plus se battre', () => {
    const { p, sim, world, A, B } = armed();
    teach(B, 'fission', 'bombe');
    full(B);
    B.modern.told.push('silo');
    if (!atWar(A, B)) startWar(A, B, 0);
    for (let day = 1; day <= 60; day++) dailyWarfare(p, world, sim.rng, sim.chronicle, day * 24, day);
    expect(atWar(A, B)).toBe(false);
    expect(p.blasts).toEqual([]);
    expect(sim.chronicle.events.some((e) => e.text.includes('ligne de téléphone'))).toBe(true);
  });
});
