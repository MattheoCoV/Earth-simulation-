import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { drawTogether, joins } from '../src/modern/boroughs';
import { inTown } from '../src/render/quarters';
import { dailyFarms } from '../src/society/farms';
import { isStranger } from '../src/society/moving';
import { modernKind } from '../src/ui/modern-moments';
import { modernRows } from '../src/ui/modern-rows';
import { front } from './front';

const MONTH = 30 * 24;

/** Une ville moderne (A), et un tout petit peuple (C) dont le camp est à deux pas de ses rues. */
function world(away = 1.4, n = 18) {
  const f = front(260, 40), { p, sim } = f, W = sim.world.width;
  for (const t of [f.A, f.B, f.C]) t.atWar = [];
  Object.assign(f.A, { city: 'Grandville', age: 13, reach: 1, homes: 50, silver: 100 });
  f.A.modern.open = true;
  const C = f.C;
  C.campX = (f.A.campX + away) % W;
  C.campY = f.A.campY;
  for (const i of p.members[C.id].slice(n)) p.alive[i] = 0;
  C.population = n;
  p.refreshMembers();
  for (const i of p.members[C.id]) (p.x[i] = p.targetX[i] = C.campX), (p.y[i] = p.targetY[i] = C.campY);
  Object.assign(C, { homes: 4, silver: 7, grain: 200, name: 'Tairtair', chief: p.members[C.id][0] });
  f.A.relations[C.id] = C.relations[f.A.id] = 0.7;
  const months = (k: number) => {
    for (let m = 0; m < k; m++) drawTogether(p, sim.world, f.A, sim.rng, sim.chronicle, (m + 1) * MONTH);
  };
  const said = () => sim.chronicle.events.map((e) => e.text).filter((t) => /Tairtair/.test(t));
  const count = (t: Tribe) => Array.from({ length: p.count }, (_, i) => i).filter((i) => p.alive[i] && p.tribe[i] === t.id).length;
  return { ...f, C, W, months, said, count };
}

describe('les petits peuples au bord d’une ville moderne', () => {
  it('entrent dans la ville avec leurs gens, leurs maisons et leur nom', () => {
    const f = world(), before = f.A.population, who = [...f.p.members[f.C.id]], grain = f.A.grain + f.C.grain;
    expect(joins(f.p, f.A, f.C, f.W)).toBe('rues');
    f.months(200);
    expect(f.C.population).toBe(0);
    expect(f.C.into).toBe(f.A.id);
    expect(f.A.population).toBe(before + 18);
    expect(f.count(f.A)).toBe(f.A.population);
    // Personne n'a déménagé : chacun est resté où il vivait, et le lieu garde son nom.
    const place = f.A.farms.find((x) => x.name === 'Tairtair')!;
    expect(place).toMatchObject({ x: f.C.campX, y: f.C.campY, was: f.C.id });
    for (const i of who) expect([f.p.tribe[i], f.p.post[i], f.p.x[i]]).toEqual([f.A.id, place.tile, Math.fround(f.C.campX)]);
    expect([f.A.homes, f.A.silver, f.A.grain]).toEqual([54, 107, grain]);
    // On sait encore d'où ils viennent, et la chronique l'a dit une fois.
    expect(who.every((i) => isStranger(f.p, i))).toBe(true);
    expect(f.said()).toHaveLength(1);
    expect(modernKind(f.said()[0])?.icon).toBe('house');
  });

  it('restent un pays quand ils sont trop nombreux, en guerre, fâchés, ou à une autre ville', () => {
    const f = world(), way = () => joins(f.p, f.A, f.C, f.W);
    f.C.atWar = [f.B.id];
    expect(way()).toBe('');
    f.C.atWar = [];
    f.A.relations[f.C.id] = -0.4;
    expect(way()).toBe('');
    f.months(60);
    expect(f.C.population).toBe(18);
    f.A.relations[f.C.id] = 0.7;
    f.C.overlord = f.B.id;
    expect(way()).toBe('');
    f.C.overlord = f.A.id;
    expect(way()).toBe('rues');
    f.C.population = 61;
    expect(way()).toBe('');
    f.C.population = 18;
    f.A.age = 9;
    f.months(60);
    expect(f.C.population).toBe(18);
  });

  it('un village de la campagne attend d’être devenu le même peuple, des nomades s’arrêtent plus tôt', () => {
    const f = world(3.6), way = () => joins(f.p, f.A, f.C, f.W);
    expect(way()).toBe('');
    f.C.overlord = f.A.id;
    f.C.blend = 0.6;
    expect(way()).toBe('');
    f.C.blend = 1;
    expect(way()).toBe('pays');
    f.months(600);
    expect(f.C.population).toBe(0);
    // Le même peuple depuis longtemps : personne n'y est un étranger.
    expect(f.p.members[f.A.id].some((i) => isStranger(f.p, i))).toBe(false);
    const g = world(3.6);
    g.C.fireFirsts = 0;
    expect(joins(g.p, g.A, g.C, g.W)).toBe('feu');
  });

  it('au cœur de la ville, il n’y a pas la place d’un quartier, mais personne n’est perdu', () => {
    const f = world(0.3), before = f.A.population;
    f.months(200);
    expect(f.A.farms).toHaveLength(0);
    expect(f.A.population).toBe(before + 18);
    expect(f.p.members[f.A.id].every((i) => f.p.post[i] === -1)).toBe(true);
  });

  it('rendent les otages, transmettent leurs pierres, et une vieille sauvegarde les reprend', () => {
    const f = world(), guest = f.p.members[f.B.id][3];
    f.B.population--;
    f.C.population++;
    f.p.tribe[guest] = f.C.id;
    f.p.refreshMembers();
    f.C.hostages = [{ who: guest, from: f.B.id, until: 1e9 }];
    f.p.monuments.push({ ...({ kind: 'stade', built: 1, x: f.C.campX, y: f.C.campY, ruin: false } as any), tribe: f.C.id });
    f.months(200);
    expect(f.p.tribe[guest]).toBe(f.B.id);
    expect(f.p.monuments.at(-1)!.tribe).toBe(f.A.id);
    f.p.monuments.pop();
    const old = loadSim(saveSim(f.sim)).sim.people;
    expect(old.tribes[f.C.id].into).toBe(f.A.id);
    // Une planète d'avant : le champ manque, et un compte était faux.
    delete (f.C as Partial<Tribe>).into;
    f.A.population += 3;
    const again = loadSim(saveSim(f.sim)).sim.people;
    expect(again.tribes[f.C.id].into).toBe(-1);
    expect(again.tribes[f.A.id].population).toBe(f.count(f.A));
  });

  it('se lisent dans la fiche de la ville, comme un quartier', () => {
    const f = world();
    f.months(200);
    const v = packPeople(f.p, -1), t = v.tribes[f.A.id];
    expect(inTown(t, t.farms[0], f.W)).toBe(true);
    const row = modernRows(t, v, f.W).find(([k]) => k === 'Ses quartiers')!;
    expect(row[1]).toMatch(/Tairtair, à l’est .*autrefois un peuple à part/);
    expect(v.tribes[f.C.id].into).toBe(f.A.id);
  });
});

describe('les villages d’une ville d’usines', () => {
  it('perdent les maisons que plus personne n’habite', () => {
    const f = world();
    const tile = Math.floor(f.A.campY) * f.W + Math.floor(f.A.campX + 3);
    f.A.homes = 80;
    f.A.farms = [{ tile, x: f.A.campX + 3, y: f.A.campY, homes: 8, hands: 0, people: 0, name: 'Volets' }];
    for (const i of f.p.members[f.A.id]) f.p.job[i] = 1;
    for (let d = 0; d < 400; d++) dailyFarms(f.p, f.sim.world, f.sim.rng, f.sim.chronicle, d * 24, d);
    expect(f.A.farms[0].homes).toBeLessThanOrEqual(4);
    expect(f.A.homes).toBe(80);
  });
});
