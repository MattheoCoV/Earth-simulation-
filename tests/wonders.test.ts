import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { causesOf, rivalry, dailyConcert } from '../src/modern/concert';
import { EDIFICES } from '../src/modern/edifices';
import type { EdificeId, Pull, TechId } from '../src/modern/ids';
import type { Load } from '../src/modern/recipes';
import { buildingsOf, type Building } from '../src/modern/state';
import { crown, dareWonders, isWonder, marvelViews, marvelsOf, WONDER_IDS } from '../src/modern/wonders';
import { begin, have, put, raise, startYards, wreck } from '../src/modern/yards';
import { powersPage } from '../src/ui/lore/powers';
import { modernKind } from '../src/ui/modern-moments';
import { front } from './front';

const DAY = 24, YEAR = 360 * DAY, MONTH = 30 * DAY;
const PULLS = new Proxy({}, { get: () => 0.6 }) as Record<Pull, number>;
/** Deux villes de l'âge industriel qui ne se battent pas, et qui ont de quoi bâtir. */
function towns(age = 12, ...ids: TechId[]) {
  const f = front(420, 420);
  for (const t of [f.A, f.B]) {
    Object.assign(t, { age, city: t.name, atWar: [], truce: {}, harbour: -1, grain: 60 * t.population, silver: 0 });
    t.modern.open = true;
    for (const id of ids) t.modern.known[id] = 1;
    // Ce que l'on sait depuis longtemps sert tous les jours.
    t.modern.used = Object.fromEntries(ids.map((id) => [id, 1])) as typeof t.modern.used;
    for (const s of ['fonte', 'acier', 'ciment', 'machines', 'puces', 'pierre', 'bois'] as Load[]) put(t, s, 600);
  }
  f.A.relations[f.B.id] = f.B.relations[f.A.id] = 0;
  const { sim, p, world } = f;
  const dare = (t: Tribe, tick: number) => dareWonders(p, world, t, PULLS, sim.rng, sim.chronicle, tick);
  const said = () => sim.chronicle.events.map((e) => e.text);
  const site = (t: Tribe, id: EdificeId, tick: number, built = 0) => Object.assign(begin(p, world, t, id, null, tick)!, { built }) as Building;
  /** Des mois de chantier, avec autant de bras qu'il en faut. */
  const build = (t: Tribe, b: Building, from: number, most = 400) => {
    let k = 0;
    for (; k < most && b.built < 1; k++) (b.works.hours = 20 * 30 * 10), raise(p, t, b, sim.chronicle, from + k * MONTH);
    return from + k * MONTH;
  };
  return { ...f, dare, said, site, build };
}

describe('les merveilles des temps modernes', () => {
  it('chacune a son âge, son prix, son récit, et une ville ordinaire ne les bâtit pas toute seule', () => {
    expect(WONDER_IDS).toHaveLength(9);
    for (const id of WONDER_IDS) {
      const e = EDIFICES[id];
      expect(e.most).toBe(1);
      expect(e.from).toBeGreaterThanOrEqual(300);
      expect(modernKind(e.first('Tartur'))?.icon).toBe('landmark');
    }
    const { p, world, sim, A } = towns(12, 'charpentes', 'machinesoutils');
    for (let k = 0; k < 60; k++) startYards(p, world, A, PULLS, sim.rng, k * MONTH);
    expect(buildingsOf(p, A).length).toBeGreaterThan(0);
    expect(buildingsOf(p, A).some(isWonder)).toBe(false);
  });

  it('une grande ville en paix finit par en commencer une, jamais une petite, une ville en guerre ou une vassale', () => {
    const f = towns(12, 'charpentes', 'machinesoutils'), { p, A, B, dare, said } = f;
    B.population = 200;
    // Une crise finie depuis longtemps ne coupe plus l'envie.
    A.modern.slump = 0;
    let k = 40;
    for (; k < 900 && !p.marvels.length; k++) dare(A, k * MONTH), dare(B, k * MONTH);
    expect(p.marvels).toHaveLength(1);
    expect(['palaisverre', 'tourfer']).toContain(p.marvels[0].id);
    expect(p.marvels[0].by).toBe(-1);
    expect(buildingsOf(p, A).filter(isWonder)).toHaveLength(1);
    expect(said().at(-1)).toMatch(/palais de verre|tour de fer/);
    // Un seul rêve à la fois.
    for (let j = 0; j < 300; j++) dare(A, (k + j) * MONTH);
    expect(buildingsOf(p, A).filter(isWonder)).toHaveLength(1);
    // Pendant la crise, personne n'ose.
    const g0 = towns(12, 'charpentes', 'machinesoutils');
    g0.A.modern.slump = 0;
    for (let j = 0; j < 36; j++) for (let n = 0; n < 20; n++) g0.dare(g0.A, j * MONTH);
    expect(g0.p.marvels).toHaveLength(0);
    for (const stop of [{ atWar: [1] }, { overlord: 0 }, { grain: 0 }, { besieged: 3 }]) {
      const g = towns(12, 'charpentes', 'machinesoutils');
      Object.assign(g.B, stop);
      for (let j = 0; j < 400; j++) g.dare(g.B, j * MONTH);
      expect(buildingsOf(g.p, g.B).some(isWonder)).toBe(false);
    }
  });

  it('on ne bâtit pas un palais de verre au temps des fusées', () => {
    const { p, A, dare } = towns(15, 'charpentes', 'machinesoutils');
    for (let k = 0; k < 400; k++) dare(A, k * MONTH);
    expect(p.marvels).toHaveLength(0);
  });

  it('la première finie gagne ; l’autre rend la moitié de l’acier et change ses plans', () => {
    const { p, A, B, dare, said, site, build } = towns(12, 'charpentes', 'machinesoutils', 'telegraphe', 'vapeur');
    let k = 0;
    for (; k < 900 && !p.marvels.length; k++) dare(A, k * MONTH);
    const id = p.marvels[0].id, mine = buildingsOf(p, A).find(isWonder)!, theirs = site(B, id, k * MONTH, 0.4);
    expect(marvelViews(p)[0].sites.map(([t]) => t).sort()).toEqual([A.id, B.id].sort());
    const metal = Object.keys(EDIFICES[id].cost)[0] as Load, had = have(B, metal), end = build(A, mine, k * MONTH);
    expect(mine.built).toBe(1);
    expect(p.marvels[0]).toMatchObject({ by: A.id, lost: [B.id] });
    expect(p.marvels[0].done).toBe(end - MONTH);
    expect(marvelsOf(p, A)).toHaveLength(1);
    // La perdante : du métal rendu, et un bâtiment utile à la place, ou une carcasse.
    expect(have(B, metal) - had).toBeCloseTo(0.5 * 0.4 * EDIFICES[id].cost[metal]!, 3);
    expect(isWonder(theirs) && !theirs.ruin).toBe(false);
    if (!theirs.ruin) expect(theirs.built).toBeLessThan(1), expect(theirs.form).toBe(theirs.works.id);
    expect(said().some((s) => s === EDIFICES[id].first(A.city))).toBe(true);
    expect(said().at(-1)).toMatch(new RegExp(`${B.city}.*${A.city}|${A.city}.*${B.city}|${B.city} garde`));
    // Plus personne ne recommence celle-là.
    B.population = 420;
    for (let j = 0; j < 500; j++) dare(B, end + j * MONTH);
    expect(buildingsOf(p, B).some((b) => b.works.id === id)).toBe(false);
  });

  it('bâtir la même que l’autre fâche deux puissances, et celle de derrière peut craquer une allumette', () => {
    const f = towns(12, 'charpentes', 'machinesoutils'), { p, world, sim, A, B, dare, said, site } = f;
    dailyConcert(p, world, sim.rng, sim.chronicle, 0, 19);
    const r = rivalry(p, A, B)!;
    expect(r).toBeTruthy();
    const angry = () => causesOf(p, A, B, world.width, 0).find(([c]) => c === 'merveille')?.[1] ?? 0;
    expect(angry()).toBe(0);
    const a = site(A, 'tourfer', 0, 0.7), b = site(B, 'tourfer', 0, 0.3);
    p.marvels.push({ id: 'tourfer', began: 0, by: -1, done: -1, lost: [], told: 0 });
    expect(angry()).toBeGreaterThan(0);
    // Tant que l'on ne se déteste pas, on se contente de compter les étages.
    r.heat = 0.1;
    for (let k = 0; k < 200; k++) dare(A, k * MONTH), dare(B, k * MONTH);
    expect(said().filter((s) => /lunette/.test(s))).toHaveLength(1);
    expect(a.built).toBe(0.7);
    r.heat = 0.7;
    for (let k = 0; k < 400; k++) dare(A, k * MONTH), dare(B, k * MONTH);
    expect(a.built).toBeCloseTo(0.55, 6);
    expect(b.built).toBe(0.3);
    expect(r.heat).toBeGreaterThan(0.75);
    const fire = said().filter((s) => /échafaudages/.test(s));
    expect(fire).toHaveLength(1);
    expect(modernKind(fire[0])?.icon).toBe('flame');
  });

  it('elle attire des visiteurs et leur argent, tombe avec la ville, et se remonte', () => {
    const { p, sim, A, B, dare, said, site, build } = towns(12, 'charpentes', 'machinesoutils');
    const b = site(A, 'tourfer', 0, 0.999);
    p.marvels.push({ id: 'tourfer', began: 0, by: -1, done: -1, lost: [], told: 0 });
    build(A, b, 0);
    b.works.run = 1;
    const silver = A.silver, liked = B.relations[A.id];
    dare(A, YEAR);
    expect(A.silver).toBeGreaterThan(silver);
    expect(B.relations[A.id]).toBeGreaterThan(liked);
    wreck(p, A, 1, sim.rng, sim.chronicle, 2 * YEAR, 'noircie');
    expect(marvelViews(p)[0]).toMatchObject({ by: A.id, fallen: true });
    build(A, b, 3 * YEAR);
    expect(marvelViews(p)[0].fallen).toBe(false);
    expect(p.marvels[0].done).toBe(0);
    expect(said().at(-1)).toMatch(/de nouveau debout\. Ceux qui l’avaient vue tomber/);
  });

  it('l’écran Puissances la montre, une sauvegarde la garde, et une vieille planète s’ouvre sans elle', () => {
    const { p, sim, A, B, site } = towns(12, 'charpentes', 'machinesoutils');
    const page = () => powersPage({ v: packPeople(p) } as never);
    expect(page()).not.toMatch(/Les merveilles/);
    site(A, 'tourfer', 0, 0.62), site(B, 'tourfer', 0, 0.2);
    p.marvels.push({ id: 'tourfer', began: 0, by: -1, done: -1, lost: [], told: 1 });
    expect(page()).toMatch(/Tour de fer[^]*width:62%[^]*width:20%[^]*la deuxième changera ses plans/);
    expect(page()).toMatch(/Il en reste 8/);
    const b = site(A, 'palaisverre', 0, 1);
    crown(p, A, b, sim.chronicle, 5 * YEAR);
    expect(page()).toMatch(/Palais de verre[^]*Finie en l’an/);
    const back = loadSim(saveSim(sim, {} as never)).sim;
    expect(back.people.marvels).toEqual(p.marvels);
    // Une planète d'avant les merveilles.
    delete (p as { marvels?: unknown }).marvels;
    const old = loadSim(saveSim(sim, {} as never)).sim;
    expect(old.people.marvels).toEqual([]);
    expect(() => packPeople(old.people)).not.toThrow();
  });
});
