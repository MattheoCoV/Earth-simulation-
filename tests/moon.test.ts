import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import type { Simulation } from '../src/core/simulation';
import { LAUNCH, MODULES, MODULE_IDS, ROLES } from '../src/moon/modules';
import { de, GROUND_IDS, GROUNDS, SITE_COUNT, sitesOf, where } from '../src/moon/ground';
import { bornAloft, dailyMoon, maySettle, moonGifts, moonHour, moonJob, reachMoon, wanted } from '../src/moon/life';
import { MOON_SCENES, MOON_SCENE_IDS, playMoon, togetherness, type MoonSceneId } from '../src/moon/scenes';
import { basesOf, beds, isAloft, nowhere, type Base } from '../src/moon/state';
import { moonView } from '../src/moon/view';
import { buildingsOf } from '../src/modern/state';
import { startWar } from '../src/society/diplomacy';
import { moveHome } from '../src/society/realm';
import { isApart } from '../src/society/roamers';
import { PAD, PLACES } from '../src/render3d/moon/models';
import { RADIUS } from '../src/render3d/moon/ground';
import { icon } from '../src/ui/icons';
import { kindOf } from '../src/ui/moments';

const DAY = 24, MONTH = 30 * DAY, YEAR = 360 * DAY;
const PULLS = new Proxy({}, { get: () => 0.6 }) as Parameters<typeof reachMoon>[2];
let bytes: Uint8Array;
beforeAll(() => {
  const raw = readFileSync('public/planetes/monde-moderne.planete');
  bytes = new Uint8Array(raw[0] === 0x1f ? gunzipSync(raw) : raw);
});

/** La planète toute prête ; deux villes qui savent vivre là-haut, chacune avec sa base de lancement et de quoi partir. */
function planet() {
  const sim = loadSim(new Uint8Array(bytes)).sim as Simulation, p = sim.people;
  p.refreshMembers();
  const towns = p.tribes.filter((t) => t.population > 0 && buildingsOf(p, t).some((b) => b.works.id === 'basespatiale' && b.built >= 1)).sort((a, b) => b.population - a.population);
  const ready = (t: Tribe) => {
    t.modern.known.baselune = 1;
    t.silver = 1e6;
    t.modern.slump = -1;
    for (const s of ['acier', 'carburant', 'ordinateurs', 'machines', 'plastique', 'puces', 'uranium', 'conserves'] as const) t.modern.stock[s] = 5000;
    for (const b of buildingsOf(p, t)) if (b.works.id === 'basespatiale') b.works.run = 1;
  };
  let day = Math.floor(sim.tick / DAY);
  const live = (days: number, until?: () => boolean) => {
    for (const end = day + days; day < end; day++) {
      const tick = day * DAY;
      if (day % 30 === 0) for (const t of towns.slice(0, 2)) ready(t), reachMoon(p, t, PULLS, sim.rng, tick);
      dailyMoon(p, sim.rng, sim.chronicle, tick, day);
      if (until?.()) return true;
    }
    return false;
  };
  return { sim, p, towns, ready, live, now: () => day * DAY };
}
type Sky = ReturnType<typeof planet>;
/** Attend que chacune des deux villes ait sa maison là-haut. */
function settled(): Sky & { a: Base; b: Base } {
  const s = planet();
  expect(s.live(6 * 360, () => new Set(s.p.moon.bases.map((x) => x.tribe)).size > 1)).toBe(true);
  const [a, b] = s.towns.slice(0, 2).map((t) => basesOf(s.p, t)[0]);
  return { ...s, a, b };
}
const give = (b: Base, ...ids: (typeof MODULE_IDS)[number][]) => ids.forEach((id) => b.parts.push({ id, built: 1, at: 0 }));
/** Chacun n'est compté qu'une fois, et ceux d'en haut sont bien les gens de leur ville. */
function honest({ p }: Sky) {
  const all = p.moon.bases.flatMap((b) => b.crew.map((h) => h.who));
  expect(new Set(all).size).toBe(all.length);
  for (const b of p.moon.bases) for (const h of b.crew) {
    expect(p.alive[h.who]).toBe(1);
    expect(p.tribe[h.who]).toBe(b.tribe);
    expect(isAloft(p.tribes[b.tribe], h.who)).toBe(true);
  }
  for (const t of p.tribes) for (const i of t.modern.aloft) expect(all.includes(i) || p.moon.rockets.some((r) => r.who.includes(i))).toBe(true);
}

describe('les tableaux de la Lune', () => {
  it('toujours la même Lune, et dix-huit endroits différents', () => {
    expect(sitesOf(77)).toEqual(sitesOf(77));
    expect(sitesOf(77)).toHaveLength(SITE_COUNT);
    expect(new Set(sitesOf(77).map((s) => s.ground)).size).toBe(GROUND_IDS.length);
    for (const s of sitesOf(78)) expect(Math.hypot(s.u, s.v)).toBeLessThan(1);
  });
  it('un module ne demande jamais ce qu’il ne peut pas avoir, et quelqu’un sait s’en occuper', () => {
    for (const id of MODULE_IDS) {
      const m = MODULES[id];
      for (const q of m.needs ?? []) expect(MODULE_IDS.indexOf(q)).toBeGreaterThanOrEqual(0);
      for (const r of m.staff) expect(ROLES[r]).toBeTruthy();
      expect(m.does.length).toBeGreaterThan(20);
    }
  });
  it('les lieux se disent en bon français', () => {
    expect(where('mer', 'la mer du Retour')).toBe('sur la mer du Retour');
    expect(where('tunnel', 'le Terrier')).toBe('près du Terrier');
    expect(de('les monts Tranquilles')).toBe('des monts Tranquilles');
    for (const g of GROUND_IDS) for (const n of GROUNDS[g].names) expect(where(g, n)).toMatch(/^(sur (le|la|les) |près (du|de la|des) )/);
  });
  it('à l’écran, chaque module a sa place, et aucune ne se marche dessus', () => {
    const all = [...MODULE_IDS.flatMap((id) => PLACES[id].map((s) => ({ ...s, id: id as string }))), { ...PAD, id: 'fusée' }];
    for (const id of MODULE_IDS) expect(PLACES[id].length, id).toBeGreaterThanOrEqual(MODULES[id].most);
    for (const [k, a] of all.entries()) {
      expect(Math.hypot(a.x, a.z), a.id).toBeLessThan(RADIUS - 0.6);
      for (const b of all.slice(k + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z), `${a.id} et ${b.id}`).toBeGreaterThan(Math.max(a.r, b.r) + 0.4);
    }
  });
});

describe('partir', () => {
  it('une ville sans carburant regarde la Lune, et reste chez elle', () => {
    const s = planet(), t = s.towns[0];
    for (let k = 0; k < 40; k++) {
      s.ready(t);
      t.modern.stock.carburant = LAUNCH.carburant! - 1;
      reachMoon(s.p, t, PULLS, s.sim.rng, s.now() + k * MONTH);
    }
    expect(s.p.moon.rockets).toHaveLength(0);
    expect(moonView(s.p, s.now())).toBeNull();
  });

  it('de vrais habitants partent, bâtissent, et rentrent', () => {
    const s = settled(), { p, sim, a } = s, t = p.tribes[a.tribe], folk = t.population;
    honest(s);
    expect(sim.chronicle.events.some((e) => e.text.includes('a une maison sur la Lune') && e.about?.base !== undefined)).toBe(true);
    // Là-haut, on ne marche plus sur la carte, et l'on a de quoi manger.
    const i = a.crew[0].who, W = sim.world.width;
    expect(isApart(t, i)).toBe(true);
    moonHour(p, i, W, s.now() + 12, 1);
    expect([p.x[i], p.y[i]]).toEqual(nowhere(W, a.id).map((v) => expect.closeTo(v, 3)));
    expect(p.hunger[i]).toBeLessThan(0.6);
    expect(p.reason[i].length).toBeGreaterThan(8);
    expect(moonJob(p, i)).toContain('sur la Lune');
    // Trois ans plus tard : une base plus grande, une relève, et personne de perdu en route.
    const first = a.crew.filter((h) => !h.stay).map((h) => h.who);
    s.live(3 * 360);
    honest(s);
    expect(a.parts.filter((x) => x.built >= 1).length).toBeGreaterThan(4);
    expect(a.crew.length).toBeGreaterThan(3);
    expect(a.crew.length).toBeLessThanOrEqual(beds(a) + 1);
    expect(first.some((w) => !a.crew.some((h) => h.who === w))).toBe(true);
    expect(t.population).toBe(folk);
    const view = moonView(p, s.now())!;
    expect(view.bases.find((b) => b.id === a.id)!.crew).toHaveLength(a.crew.length);
  });

  it('on bâtit d’abord ce dont on manque', () => {
    const s = settled(), { a, p } = s;
    a.parts = [{ id: 'sas', built: 1, at: 0 }];
    a.power = 6;
    a.load = 3;
    expect(wanted(p, a, PULLS, s.sim.rng)).toBe('glace');
    a.load = 6;
    expect(wanted(p, a, PULLS, s.sim.rng)).toBe('panneaux');
  });
});

describe('ce qui leur arrive', () => {
  /** De quoi jouer chacune de ces histoires. */
  const stage: Partial<Record<MoonSceneId, (s: Sky & { a: Base; b: Base }) => void>> = {
    match: (s) => [s.a, s.b].forEach((x) => crowd(s, x, 5)),
    guerre: (s) => startWar(s.p.tribes[s.a.tribe], s.p.tribes[s.b.tribe], s.now()),
    trait: (s) => ([s.p.tribes[s.a.tribe].relations[s.b.tribe], s.p.tribes[s.b.tribe].relations[s.a.tribe]] = [-0.2, -0.2]),
    genoux: (s) => (give(s.a, 'serre'), (s.p.age[s.a.crew[0].who] = 55), (s.a.crew[0].stay = false)),
    battement: (s) => give(s.a, 'oreille'),
    pate: (s) => give(s.a, 'serre'),
    poussiere: (s) => give(s.a, 'mine'),
    greve: (s) => s.a.crew.forEach((h) => ((h.stay = false), (h.since = s.now() - 3 * YEAR))),
    noces: (s) => ([s.a, s.b].forEach((x, k) => x.crew.forEach((h) => ((s.p.partner[h.who] = -1), (s.p.age[h.who] = 30), (s.p.sex[h.who] = k))))),
    pommier: (s) => give(s.a, 'coupole'),
  };
  const crowd = (s: Sky, b: Base, n: number) => {
    const t = s.p.tribes[b.tribe];
    for (const i of s.p.members[t.id]) if (b.crew.length < n && s.p.alive[i] && s.p.age[i] > 20 && s.p.age[i] < 50 && !isApart(t, i)) b.crew.push({ who: i, role: 'ingenieur', since: 0, stay: false }), t.modern.aloft.push(i);
  };

  it('chaque histoire se joue, se dit bien, et a sa carte', () => {
    const seen = new Set<string>();
    for (const id of MOON_SCENE_IDS) {
      const s = settled(), { sim, p, a } = s;
      [a, s.b].forEach((x) => x.crew.forEach((h) => (p.age[h.who] = Math.min(p.age[h.who], 45))));
      p.moon.pact = -1;
      a.parts = a.parts.filter((x) => x.id !== 'pile');
      stage[id]?.(s);
      let done = false;
      for (let k = 0; k < 30 && !done; k++) done = playMoon(p, a, sim.rng, sim.chronicle, s.now() + k, id) === id;
      expect(done, id).toBe(true);
      const e = sim.chronicle.events[sim.chronicle.events.length - 1];
      expect(e.text, id).not.toMatch(/undefined|\bnull\b|NaN/);
      expect(e.text.length, id).toBeGreaterThan(80);
      expect(e.about?.base, id).toBeDefined();
      expect(icon(kindOf(e).icon, 20), `${id} : ${kindOf(e).icon}`).toMatch(/<(path|circle|rect|line)/);
      expect(a.past[a.past.length - 1].text === MOON_SCENES[id].name || id === 'nuit', id).toBe(true);
      honest(s);
      seen.add(e.text);
    }
    expect(seen.size).toBe(MOON_SCENE_IDS.length);
  }, 120_000);

  it('un enfant naît sous la coupole, et nulle part ailleurs là-haut', () => {
    const s = settled(), { p, sim, a } = s, t = p.tribes[a.tribe];
    const [x, y] = [a.crew[0].who, a.crew[1].who];
    (p.sex[x] = 0), (p.sex[y] = 1), (p.partner[x] = y), (p.partner[y] = x);
    expect(maySettle(p, x)).toBe(false);
    give(a, 'coupole', 'chambres');
    expect(maySettle(p, x)).toBe(true);
    const kid = p.members[t.id].find((i) => p.alive[i] && p.age[i] < 1 && !isAloft(t, i))!;
    p.father[kid] = y;
    expect(bornAloft(p, x, kid, sim.chronicle, s.now())).toBe(true);
    expect(a.crew.find((h) => h.who === kid)?.role).toBe('enfant');
    expect(a.crew.find((h) => h.who === x)?.stay).toBe(true);
    expect(a.born).toBe(1);
    honest(s);
    // En bas, rien n'a changé pour personne.
    const other = p.members[t.id].find((i) => p.partner[i] >= 0 && p.tribe[p.partner[i]] === t.id && !isAloft(t, i) && !isAloft(t, p.partner[i]))!;
    expect(maySettle(p, other)).toBe(true);
    expect(bornAloft(p, other, kid, sim.chronicle, s.now())).toBe(false);
  });

  it('sans vivres, un voisin partage ; sans voisin, tout le monde rentre', () => {
    const s = settled(), { p, sim, a, b } = s, t = p.tribes[a.tribe], O = p.tribes[b.tribe], was = t.relations[O.id] ?? 0, day = 30 * 1000 - a.id * 11 + 30 * 11 * 30;
    a.parts = [{ id: 'sas', built: 1, at: 0 }];
    a.food = a.water = 0;
    b.food = b.water = 150;
    dailyMoon(p, sim.rng, sim.chronicle, day * DAY, day);
    expect(a.closed).toBe(-1);
    expect(a.food).toBeGreaterThan(20);
    expect(t.relations[O.id]).toBeGreaterThan(was);
    const crew = a.crew.map((h) => h.who);
    a.food = a.water = b.food = b.water = 0;
    dailyMoon(p, sim.rng, sim.chronicle, day * DAY, day);
    expect(a.closed).toBeGreaterThan(0);
    for (const i of crew) {
      expect(isAloft(t, i)).toBe(false);
      expect(p.x[i]).toBeCloseTo(t.campX);
    }
    expect(moonView(p, day * DAY + 7)!.bases.find((x) => x.id === a.id)!.closed).toBeGreaterThan(0);
  });

  it('un traité, puis une seule ville', () => {
    const s = settled(), { p, sim, a, b } = s;
    p.moon.told.secours = 1;
    let tick = s.now();
    for (let k = 0; k < 400 && p.moon.pact < 0; k++) togetherness(p, sim.rng, sim.chronicle, (tick += MONTH));
    expect(p.moon.pact).toBeGreaterThan(0);
    give(a, 'coupole');
    crowd(s, a, 30);
    crowd(s, b, 24);
    for (let k = 0; k < 400 && !p.moon.town; k++) togetherness(p, sim.rng, sim.chronicle, (tick += MONTH));
    expect(p.moon.town).toBeTruthy();
    expect(a.crew.some((h) => h.who === p.moon.town!.mayor)).toBe(true);
  });
});

describe('la Lune et la ville', () => {
  it('ce qui descend sert vraiment en bas', () => {
    const s = settled(), { p, a } = s, t = p.tribes[a.tribe];
    give(a, 'labo', 'oreille');
    (a.power = 60), (a.load = 20), (a.sent.gas = 3), (a.sent.metal = 8);
    const before = { ...t.modern.fx };
    moonGifts(p, t);
    for (const k of ['savoir', 'propre', 'industrie', 'tresor'] as const) expect(t.modern.fx[k]).toBeGreaterThan(before[k]);
  });

  it('partir vivre dans une autre ville fait descendre de la Lune ; une ville absorbée garde sa base', () => {
    const s = settled(), { p, sim, a } = s, t = p.tribes[a.tribe], O = s.towns[2] ?? p.tribes.find((x) => x.population > 0 && x !== t && x !== s.towns[1])!;
    const one = a.crew[a.crew.length - 1].who;
    moveHome(p, one, t, O);
    dailyMoon(p, sim.rng, sim.chronicle, s.now(), 1);
    expect(a.crew.some((h) => h.who === one)).toBe(false);
    honest(s);
    for (const h of [...a.crew]) moveHome(p, h.who, t, O);
    dailyMoon(p, sim.rng, sim.chronicle, s.now(), 1);
    expect(a.tribe).toBe(O.id);
    expect(a.crew.length).toBeGreaterThan(0);
    honest(s);
  });

  it('la Lune se garde avec la planète, et une planète d’avant n’en a pas', () => {
    const s = settled(), { p, sim } = s, back = loadSim(new Uint8Array(saveSim(sim))).sim as Simulation;
    expect(back.people.moon).toEqual(p.moon);
    expect(back.people.tribes.map((t) => t.modern.aloft)).toEqual(p.tribes.map((t) => t.modern.aloft));
    // Un champ de plus dans la Lune, demain : les planètes gardées aujourd'hui le recevront.
    delete (p.moon as Partial<typeof p.moon>).back;
    expect((loadSim(new Uint8Array(saveSim(sim))).sim as Simulation).people.moon.back).toEqual({});
    const old = loadSim(new Uint8Array(bytes)).sim as Simulation;
    expect(old.people.moon.bases).toEqual([]);
    expect(old.people.tribes.every((t) => t.modern.aloft.length === 0)).toBe(true);
  });
});
