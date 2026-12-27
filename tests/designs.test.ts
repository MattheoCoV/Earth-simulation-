import { describe, expect, it } from 'vitest';
import { leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { plansOf } from '../src/render/designs';
import { dailyAnnals } from '../src/society/annals';
import { crownWish, dailyDesigns } from '../src/society/designs';
import { atWar, dailyDiplomacy, endWar } from '../src/society/diplomacy';
import { free, submit } from '../src/society/realm';
import { designLine } from '../src/ui/designs';
import { momentKind } from '../src/ui/moments';
import { front } from './front';

const DAY = 24, YEAR = 8640;

/** B et C obéissent à A. Celui qui mène B est hardi et avide ; celle de A, comme on le demande. */
function realm(a: number, b: number, lord: Partial<Record<'caution' | 'generosity', number>> = {}) {
  const f = front(a, b), { p, sim, A, B, C } = f;
  endWar(A, B, 0);
  for (const t of [A, B, C]) Object.assign(t, { age: 6, rule: 'chef', temper: null, atWar: [], truce: {} });
  submit(p, B, A, 'serment', -10 * YEAR);
  submit(p, C, A, 'serment', -10 * YEAR);
  const mood = (t: Tribe, m: { drive: number; caution: number; generosity: number }) => { for (const i of p.members[t.id]) (p.drive[i] = m.drive), (p.caution[i] = m.caution), (p.generosity[i] = m.generosity), (p.prestige[i] = 0); };
  mood(A, { drive: 0.5, caution: lord.caution ?? 0.3, generosity: lord.generosity ?? 0.2 });
  mood(B, { drive: 0.9, caution: 0.15, generosity: 0.1 });
  mood(C, { drive: 0.5, caution: 0.5, generosity: 0.5 });
  let day = 0;
  /** Seules les visées avancent : ni moissons, ni naissances. */
  const months = (n: number, until?: () => boolean) => {
    for (const end = day + 30 * n; day < end; day++) {
      B.grain = 9000;
      dailyDesigns(p, f.W, sim.rng, sim.chronicle, day * DAY, day);
      if (until?.()) return true;
    }
    return false;
  };
  return { ...f, months, now: () => day * DAY };
}

describe('un seigneur veut sa couronne', () => {
  it('y pense s’il est fort et ambitieux, pas s’il est de la famille ou s’il a un enfant là-bas', () => {
    const { p, A, B, C } = realm(130, 100);
    const wish = crownWish(p, B, A);
    expect(wish).toBeGreaterThan(0.6);
    expect(crownWish(p, C, A)).toBeLessThan(wish - 0.15);
    B.kin = 1;
    expect(crownWish(p, B, A)).toBeLessThan(wish - 0.3);
    B.kin = 0;
    A.hostages.push({ who: p.members[B.id][0], from: B.id, until: 1e9 });
    expect(crownWish(p, B, A)).toBeLessThan(wish);
  });

  it('se prépare des années, puis se lève : plus de tribut, et la guerre porte son nom', () => {
    const { p, sim, A, B, months, now, told } = realm(130, 110);
    B.relations[A.id] = A.relations[B.id] = 0.3;
    expect(months(60, () => !!B.design)).toBe(true);
    const since = B.design!.since, arms = B.arms;
    expect(B.design).toMatchObject({ kind: 'couronne', of: A.id, war: -1 });
    expect(B.overlord).toBe(A.id);
    expect(months(84, () => B.overlord < 0)).toBe(true);
    expect(now() - since).toBeGreaterThan(YEAR);
    expect(B.arms).toBeGreaterThan(arms + 2);
    expect(told(/reprend sa parole à la tribu/)).toBe(true);
    expect(atWar(A, B)).toBe(true);
    expect(B.aims[A.id]).toBe('couronne');
    dailyAnnals(p, sim.chronicle, now());
    // C'est elle qui a commencé, même si c'est l'autre qui a déclaré la guerre.
    expect(p.annals.wars[0]).toMatchObject({ a: B.id, b: A.id, aim: 'couronne' });
  });

  it('range sa couronne quand celui d’en face est bien trop fort', () => {
    const { A, B, C, months, told } = realm(300, 82);
    // (Et personne à qui en parler.)
    free(C);
    B.design = { kind: 'couronne', of: A.id, since: 0, ready: 0.9, with: [], war: -1, vein: -1, back: false };
    B.franchise = true;
    const quiet = months(96, () => !B.design || B.design.war >= 0);
    expect(quiet).toBe(true);
    // Trop tôt, parce que l'on a parlé, ou jamais.
    expect(told(/prêts ou non|avec un an d’avance/) ? B.overlord < 0 : B.overlord === A.id && told(/La date est passée|caler une table/)).toBe(true);
  });

  it('un bon maître qui l’apprend l’invite à dîner et baisse le tribut', () => {
    const { p, A, B, C, months, told } = realm(300, 82, { generosity: 0.95, caution: 0.6 }), before = B.tribute;
    // L'autre vassale est de la famille : dès qu'on lui en parle, elle va tout raconter.
    C.kin = 1;
    for (const i of p.members[C.id]) (p.drive[i] = 0), (p.caution[i] = 1), (p.generosity[i] = 1);
    B.design = { kind: 'couronne', of: A.id, since: -2 * YEAR, ready: 0.1, with: [], war: -1, vein: -1, back: false };
    expect(months(60, () => !B.design)).toBe(true);
    expect(told(/sans couronne, et de bonne humeur|un peu petite/)).toBe(true);
    expect(B.tribute).toBeCloseTo(before / 2);
    expect(B.overlord).toBe(A.id);
    expect(atWar(A, B)).toBe(false);
  });

  it('la guerre finie, garde sa couronne ou la rend, et n’y repense pas avant longtemps', () => {
    for (const won of [true, false]) {
      const { p, sim, A, B, months, now, told } = realm(130, 110);
      months(150, () => atWar(A, B));
      expect(atWar(A, B)).toBe(true);
      endWar(A, B, now());
      if (!won) submit(p, B, A, 'conquête', now());
      months(2);
      expect(B.design).toBe(null);
      expect(told(won ? /garde sa couronne/ : /rend sa couronne à/)).toBe(true);
      expect(momentKind(sim.chronicle.events.at(-1)!.text)).toMatchObject({ icon: 'crown' });
      months(24);
      expect(B.design).toBe(null);
    }
  });
});

describe('une ville en regarde une autre', () => {
  it('reprend une ancienne vassale quand elle est prête, et ne touche pas à ses amies', () => {
    const { p, A, B, months, told } = realm(150, 60);
    B.overlord = -1;
    B.felon = A.id;
    B.felonAt = 0;
    A.relations[B.id] = B.relations[A.id] = 0;
    A.designedAt = -1e9;
    for (const i of p.members[A.id]) p.caution[i] = 0.1;
    A.silver = 100;
    expect(months(120, () => !!A.design)).toBe(true);
    expect(A.design).toMatchObject({ kind: 'conquête', of: B.id, back: true });
    expect(months(100, () => atWar(A, B))).toBe(true);
    expect(A.aims[B.id]).toBe('serment');
    expect(told(/repris sa parole un jour/)).toBe(true);
  });

  it('range ses cartes si l’on est devenu un seul royaume', () => {
    const { p, A, B, months } = realm(150, 60);
    A.design = { kind: 'conquête', of: B.id, since: 0, ready: 0.9, with: [], war: -1, vein: -1, back: false };
    expect(B.overlord).toBe(A.id);
    months(2);
    expect(A.design).toBe(null);
    expect(atWar(A, B)).toBe(false);
    expect(leaderOf(p, A)).toBeGreaterThanOrEqual(0);
  });
});

describe('ce que l’on en voit', () => {
  it('une phrase dans la fiche, une flèche sur la carte', () => {
    const { p, A, B, C } = realm(130, 110);
    B.design = { kind: 'couronne', of: A.id, since: 0, ready: 0.1, with: [C.id], war: -1, vein: -1, back: false };
    const v = packPeople(p, -1);
    expect(designLine(v, v.tribes[B.id])).toBe(`La tribu ${B.name} ne veut plus obéir à la tribu ${A.name}. Elle commence à y penser, avec la tribu ${C.name}.`);
    expect(designLine(v, v.tribes[A.id])).toBe('');
    // (On ne devine rien le premier mois.)
    expect(plansOf(v.tribes)).toEqual([]);
    B.design.war = 5;
    expect(plansOf(packPeople(p, -1).tribes)).toMatchObject([{ war: true, crown: true }]);
  });

  it('se garde avec la planète, et une ancienne planète n’en a pas encore', () => {
    const { sim, A, B } = realm(130, 110);
    B.design = { kind: 'couronne', of: A.id, since: 0, ready: 0.4, with: [], war: -1, vein: -1, back: false };
    expect(loadSim(saveSim(sim)).sim.people.tribes[B.id].design).toEqual(B.design);
    delete (B as Partial<Tribe>).design;
    delete (B as Partial<Tribe>).designedAt;
    const old = loadSim(saveSim(sim)).sim.people.tribes[B.id];
    expect(old.design).toBe(null);
    expect(old.designedAt).toBeLessThan(0);
  });
});

it('deux ennemies trop éloignées pour se voisiner finissent quand même par se parler', () => {
  const { p, sim, W, A, B } = front(60, 60);
  const far = p.tribes[1];
  far.campX = (A.campX + W / 2) % W;
  for (const i of p.members[far.id]) p.x[i] = far.campX;
  A.relations[B.id] = B.relations[A.id] = -0.5;
  for (let day = 1; day < 360 * 5 && atWar(A, B); day++) dailyDiplomacy(p, sim.rng, sim.chronicle, day * DAY, W);
  expect(atWar(A, B)).toBe(false);
});
