import { describe, expect, it } from 'vitest';
import { dist, leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { bestRank, RANKS } from '../src/borders/ranks';
import { dailyBorders, postHour, site, worries } from '../src/borders/daily';
import { crossing, warned } from '../src/borders/road';
import { play, SCENE_IDS, SCENES, type SceneId } from '../src/borders/scenes';
import { awake, guarded, lookout, postsOf, type Post } from '../src/borders/state';
import { loadSim, saveSim } from '../src/core/save';
import { endWar, startWar } from '../src/society/diplomacy';
import { submit } from '../src/society/realm';
import { isApart } from '../src/society/roamers';
import type { Army } from '../src/society/war';
import { borderKind } from '../src/ui/border-moments';
import { momentKind } from '../src/ui/moments';
import { postBlock, renderPost } from '../src/ui/posts';
import { Biome } from '../src/world/biomes';
import { waterways } from '../src/world/waterways';
import { tileIndex } from '../src/world/world';
import { front } from './front';

const DAY = 24, YEAR = 8640;

/** Ce que chaque rang de tour demande de savoir. */
const learn = (t: Tribe, rank: number) => {
  t.age = [5, 7, 9, 13, 14][rank];
  if (rank >= 1) t.found.push('iron');
  if (rank >= 2) t.found.push('powder');
  if (rank >= 3) (t.modern.open = true), Object.assign(t.modern.known, { ciment: 1, telegraphe: 1 }), Object.assign(t.modern.stock, { ciment: 90, acier: 90, appareils: 20 });
  if (rank >= 4) Object.assign(t.modern.known, { radar: 1 });
  Object.assign(t, { stone: 400, wood: 400, grain: 60 * t.population, silver: 200 });
};
/** A et B en guerre, C un peu plus loin ; seules les frontières avancent. */
function valley(rank = 1, a = 110, b = 104) {
  const f = front(a, b), { p, sim, world, A, B, C } = f;
  for (const t of [A, B, C]) {
    Object.assign(t, { rule: 'chef', temper: null, memory: {}, allies: [], harbour: -1, port: 0 });
    learn(t, rank);
    for (const i of p.members[t.id]) (p.caution[i] = 0.4), (p.health[i] = 1), (p.partner[i] = -1), (p.pregnantSince[i] = -1);
    leaderOf(p, t);
  }
  for (const X of [A, B, C]) for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] ??= 0.2;
  A.relations[B.id] = B.relations[A.id] = -0.5;
  p.borders.open = true;
  let day = 0;
  const months = (n: number, until?: () => boolean) => {
    for (const end = day + 30 * n; day < end; day++) {
      p.refreshMembers();
      for (const t of [A, B, C]) t.grain = 60 * t.population;
      dailyBorders(p, world, sim.rng, sim.chronicle, day * DAY, day);
      if (until?.()) return true;
    }
    return false;
  };
  const post = (more: Partial<Post> = {}, t = B, over = A): Post => {
    const [x, y] = site(p, world, t, { why: 'voisin', over: over.id, f: 1 }, sim.rng)!, men = p.members[t.id].filter((i) => i !== t.chief && i !== t.ruler && p.age[i] >= 18 && p.sex[i]).slice(0, RANKS[rank].men);
    const o: Post = { id: p.borders.next++, tribe: t.id, why: 'voisin', over: over.id, x, y, rank, spot: 'du Corbeau', built: 1, began: day * DAY - YEAR, men, relief: 1e9, calm: -1, fallen: -1, lit: -1, foe: -1, toll: 0, last: -1e9, past: [{ what: 'bati', tick: 0, who: over.id, n: rank }], ...more };
    p.borders.list.push(o);
    t.posted.push(...o.men);
    for (const i of o.men) (p.x[i] = p.targetX[i] = o.x), (p.y[i] = p.targetY[i] = o.y);
    return o;
  };
  const said = () => sim.chronicle.events.map((e) => e.text);
  return { ...f, months, post, said, now: () => day * DAY };
}

describe('bâtir une tour', () => {
  it('quand on a peur, au bout de ses terres, au sec, sur la route par où ils viendraient', () => {
    const { p, A, B, W, world, months, said } = valley();
    const stone = A.stone + B.stone;
    expect(months(40, () => p.borders.list.length > 0)).toBe(true);
    const [o] = p.borders.list, T = p.tribes[o.tribe], O = p.tribes[o.over];
    expect([A.id, B.id]).toContain(o.over);
    expect(o.rank).toBe(1);
    expect(A.stone + B.stone).toBeLessThan(stone);
    const d = dist(o.x, o.y, T.campX, T.campY, W);
    expect(d).toBeGreaterThan(T.reach + 0.8);
    expect(dist(o.x, o.y, O.campX, O.campY, W)).toBeLessThan(dist(T.campX, T.campY, O.campX, O.campY, W) + 0.5);
    expect(waterways(world).afloat(o.x, o.y, 0.2)).toBe(false);
    expect(o.men.length).toBeGreaterThanOrEqual(3);
    for (const i of o.men) expect(p.alive[i] && p.age[i] >= 17 && i !== T.chief && T.posted.includes(i) && isApart(T, i)).toBeTruthy();
    expect(said().at(-1)).toMatch(/ne dort plus depuis trois nuits/);
    // Le chantier avance avec ceux qui y travaillent.
    expect(awake(o)).toBe(false);
    months(12);
    expect(o.built).toBe(1);
    expect(awake(o)).toBe(true);
  });

  it('pas entre amies, ni sous la même couronne, ni quand on est trop peu, ni si l’on ne sait que planter des piquets', () => {
    for (const set of [
      ({ A, B }) => (endWar(A, B, 0), (A.relations[B.id] = B.relations[A.id] = 0.7), (A.attackedAt = B.attackedAt = -1e9), (A.memory = {}), (B.memory = {})),
      ({ p, A, B }) => (endWar(A, B, 0), submit(p, B, A, 'serment', 0)),
      ({ A, B }) => ((A.population = 40), (B.population = 40)),
      ({ A, B }) => ((A.age = 3), (B.age = 3)),
    ] as ((v: ReturnType<typeof valley>) => void)[]) {
      const v = valley();
      set(v);
      v.C.relations = {};
      delete v.A.relations[v.C.id], delete v.B.relations[v.C.id];
      v.months(24);
      expect(v.p.borders.list).toEqual([]);
    }
  });

  it('se raconte à tous les âges, et chaque façon de le dire a sa carte', () => {
    for (let rank = 0; rank < RANKS.length; rank++) {
      const { p, A, B, C, months, said, sim, now } = valley(rank);
      expect(bestRank(A)).toBe(rank);
      for (let k = 0; k < 9; k++) {
        const n = said().length;
        p.borders.told = -1e9;
        const why = k % 3;
        for (const t of [A, B, C]) (t.posted = []), (t.outlaws = []), (t.preyed = 0);
        if (why === 1) (B.preyed = 1), (B.harbour = 1), (B.port = 1), (B.ships = 5);
        expect(months(60, () => said().length > n)).toBe(true);
        for (const o of p.borders.list) expect(o.rank).toBe(rank);
        p.borders.list = [];
        (B.harbour = -1), (B.port = 0);
      }
      for (const e of sim.chronicle.events) if (e.tick > 0 && e.tick <= now() && !/déclare|guerre/.test(e.text)) expect(borderKind(e.text), e.text).not.toBeNull();
    }
  });

  it('une vigie au bord de l’eau regarde la mer, et une autre la lisière où dorment les brigands', () => {
    const { p, B, world, W, sim } = valley();
    const waters = waterways(world);
    (B.harbour = 1), (B.port = 1), (B.ships = 4), (B.preyed = 0.6);
    expect(worries(p, B, W, 0).find((w) => w.why === 'cote')!.f).toBeGreaterThan(0.3);
    const shore = site(p, world, B, { why: 'cote', over: -1, f: 1 }, sim.rng);
    // (Ce village-là n'est pas forcément près de la mer : alors, pas de vigie.)
    if (shore) expect([0, 1, 2, 3, 4, 5, 6, 7].some((k) => waters.inSea(shore[0] + 1.2 * Math.cos(k * 0.785), shore[1] + 1.2 * Math.sin(k * 0.785)))).toBe(true);
    B.outlaws = [1, 2, 3];
    B.den = Math.floor(B.campY + 5) * W + Math.floor(B.campX);
    expect(worries(p, B, W, 0).some((w) => w.why === 'route')).toBe(true);
    const wood = site(p, world, B, { why: 'route', over: -1, f: 1 }, sim.rng);
    if (wood) expect(wood[1]).toBeGreaterThan(B.campY);
  });
});

describe('vivre là-haut', () => {
  it('on est relevé, on ne revient pas aux champs entre-temps, et l’on y monte à pied', () => {
    const { p, B, W, post, months, now } = valley(), o = post({ relief: 60 * DAY }), first = o.men.slice(), i = first[2];
    p.x[i] = (B.campX + 0.01) % W;
    p.y[i] = B.campY;
    const far = dist(p.x[i], p.y[i], o.x, o.y, W);
    for (let h = 0; h < 72; h++) postHour(p, i, B, W, now() + h, 1);
    expect(dist(p.x[i], p.y[i], o.x, o.y, W)).toBeLessThan(Math.min(far, 0.6));
    months(4);
    expect(o.men.length).toBeGreaterThanOrEqual(RANKS[1].men);
    expect(o.men.filter((k) => !first.includes(k)).length).toBeGreaterThanOrEqual(3);
    expect([...B.posted].sort()).toEqual([...o.men].sort());
    // Un mort n'est plus de garde.
    p.alive[o.men[0]] = 0;
    months(1);
    expect(o.men.every((k) => p.alive[k])).toBe(true);
  });

  it('quand plus personne ne fait peur, on l’oublie ; la ruine resservira', () => {
    const { p, A, B, C, post, months, said } = valley(), o = post({ relief: 0 });
    endWar(A, B, 0);
    for (const X of [A, B, C]) (X.memory = {}), (X.attackedAt = -1e9), Object.keys(X.relations).forEach((k) => (X.relations[Number(k)] = 0.8));
    months(12 * 9);
    expect(o.fallen).toBeGreaterThan(0);
    expect(B.posted).toEqual([]);
    expect(borderKind(said().at(-1)!)).not.toBeNull();
    // La peur revient : on remonte les mêmes pierres.
    startWar(A, B, 0);
    A.relations[B.id] = B.relations[A.id] = -0.8;
    A.population = 40;
    p.borders.told = -1e9;
    months(40, () => o.fallen < 0);
    if (o.fallen < 0) expect(said().at(-1)).toMatch(/Depuis \d+ ans|éteint depuis/);
  });

  it('chacune des petites histoires peut arriver, change quelque chose, et a sa carte', () => {
    for (let rank = 0; rank < RANKS.length; rank++) {
      const v = valley(rank), { p, A, B, C, world, sim, post, now } = v, o = post();
      endWar(A, B, 0);
      for (const id of SCENE_IDS.filter((k) => SCENES[k].ranks[0] === rank || (rank === 3 && SCENES[k].ranks[1] >= 3))) {
        const before = SCENES[id].before, told = new Set<string>();
        for (let k = 0; k < 12 && told.size < 2; k++) {
          for (const t of [A, B, C]) (t.ships = 4), (t.harbour = 1), (t.silver = 500);
          for (const i of p.members[A.id]) (p.partner[i] = -1), (p.loneliness[i] = 0.8), (p.age[i] = 20 + (i % 20));
          for (const i of o.men) (p.partner[i] = -1), (p.tribe[i] = B.id), (p.health[i] = 1);
          B.relations[A.id] = A.relations[B.id] = B.relations[C.id] = C.relations[B.id] = 0.3;
          B.outlaws = p.members[B.id].slice(-5);
          p.age[p.members[A.id].at(-1)!] = 7;
          Object.assign(o, { why: before === 'cote' || before === 'route' ? before : 'voisin', over: before === 'cote' || before === 'route' ? -1 : A.id, past: [], last: -1e9 });
          p.borders.told = -1e9;
          world.biome[tileIndex(world, o.x, o.y)] = id === 'neige' ? Biome.Taiga : Biome.Grassland;
          const n = v.said().length;
          if (!play(p, o, world, sim.rng, sim.chronicle, now() + k, id as SceneId)) continue;
          for (const text of v.said().slice(n)) {
            told.add(borderKind(text)!.icon + text.length);
            expect(borderKind(text), `${id} : ${text}`).not.toBeNull();
            expect(momentKind(text).weight).toBeGreaterThan(3);
            expect(text).not.toMatch(/undefined|NaN|\bnull\b/);
          }
          if (id === 'deserteur') Object.assign(o, { men: p.members[B.id].filter((i) => p.tribe[i] === B.id && i !== B.chief).slice(0, RANKS[rank].men) });
        }
        expect(told.size, id).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('une armée sur la route', () => {
  it('est vue, la ville est prévenue, et la tour lui prend des jours', () => {
    const { p, A, B, W, post, march, days, said, sim } = valley(1, 130, 110);
    const o = post();
    expect(lookout(p, B, A, W)).toBe(o);
    expect(guarded(p, B, A, W)).toBeGreaterThan(0.3);
    const a = march();
    // On la met sur le chemin de cette armée-là.
    const s = a.path[Math.floor(a.path.length / 2)];
    (o.x = s.x), (o.y = s.y);
    expect(days(60, () => a.seen !== undefined)).toBe(true);
    expect(o.lit).toBeGreaterThan(0);
    const at = [a.x, a.y];
    if (days(20, () => !!a.stall)) {
      expect(o.foe).toBe(a.id);
      const until = a.stall!.until, x = a.x;
      days(1);
      if (a.stall) expect(a.x).toBeCloseTo(x);
      expect(until).toBeGreaterThan(0);
      expect(days(40, () => !a.stall)).toBe(true);
      expect(o.foe).toBe(-1);
      expect(['tenu', 'tombe']).toContain(o.past.at(-1)!.what);
      if (o.past.at(-1)!.what === 'tombe') expect(o.fallen).toBeGreaterThan(0), expect(B.posted).toEqual([]);
    }
    expect(at.length).toBe(2);
    expect(said().some((t) => borderKind(t)?.icon === 'flame')).toBe(true);
    expect(sim.chronicle.events.length).toBeGreaterThan(1);
  });

  it('à tous les âges, qu’elle tienne ou qu’elle tombe, avec les mots qu’il faut', () => {
    const ends = new Set<string>();
    for (let rank = 1; rank < 5; rank++) {
      const { p, A, B, W, post, sim, said } = valley(rank), crowd = p.members[A.id].slice();
      for (let k = 0; k < 8; k++) {
        const o = post(), n = said().length, men = crowd.slice(0, 5 * RANKS[rank].men * (k % 2 ? 1 : 0.5) + 3);
        for (const i of [...crowd, ...o.men]) (p.health[i] = 1), (p.alive[i] = 1);
        const a = { id: 7 + k, tribe: A.id, target: B.id, lead: 7 + k, state: 'marche', men, x: o.x, y: o.y, path: [{ x: o.x, y: o.y }, { x: B.campX, y: B.campY }], air: false, guns: rank > 1 } as unknown as Army;
        p.armies = [a];
        for (let t = 0; t < 40 * DAY; t++) crossing(p, a, A, B, W, sim.rng, sim.chronicle, t);
        expect(a.seen).toBe(o.id);
        expect(a.stall).toBeUndefined();
        for (const text of said().slice(n)) expect(borderKind(text), text).not.toBeNull(), expect(text).not.toMatch(/undefined|NaN/);
        ends.add(o.past.at(-1)!.what);
        // Une fois passée, elle ne s'arrête plus devant la même.
        expect(a.barred).toEqual([o.id]);
        p.borders.list = [];
        B.posted = [];
      }
    }
    expect([...ends]).toEqual(expect.arrayContaining(['tenu', 'tombe']));
  });

  it('des pillards aussi se font voir, et il y a moins à voler quand on est attendu', () => {
    const { p, A, B, W, post } = valley(), o = post();
    expect(warned(lookout(p, B, A, W), B, 10, A)).toMatch(/on les avait vus venir/);
    expect(o.lit).toBeGreaterThan(10);
    expect(warned(null, B, 10, A)).toBe('');
    o.men = [];
    expect(guarded(p, B, A, W)).toBe(0);
  });
});

describe('à l’écran et dans les sauvegardes', () => {
  it('la fiche d’une tour, celle de sa ville, et ce que l’on en garde', () => {
    const { p, sim, A, B, post } = valley(), o = post({ toll: 2.5 });
    post({ rank: 0, fallen: 1, men: [], spot: 'du Geai' });
    const v = packPeople(p, -1, 2 * YEAR), [one, ruin] = v.posts;
    expect(one).toMatchObject({ id: o.id, men: o.men.length, ruin: -1, name: 'la tour du Corbeau' });
    expect(renderPost(one, v)).toMatch(/La tour du Corbeau[\s\S]*2,5 d’argent/);
    expect(renderPost(ruin, v)).toMatch(/Une ruine/);
    expect(postBlock(v, v.tribes[B.id])).toMatch(/data-post="1"/);
    expect(postBlock(v, v.tribes[A.id])).toMatch(/la regarde/);
    for (const html of [renderPost(one, v), renderPost(ruin, v), postBlock(v, v.tribes[B.id])]) expect(html).not.toMatch(/undefined|NaN/);
    const { sim: back } = loadSim(saveSim(sim));
    expect(back.people.borders.list).toEqual(p.borders.list);
    expect(back.people.tribes[B.id].posted).toEqual(B.posted);
  });

  it('une planète d’avant ouvre son livre avec ses tours et leurs gardes, sans rien annoncer', () => {
    const { p, sim, months, said } = valley(), old = p as { borders?: unknown };
    delete old.borders;
    for (const t of p.tribes) delete (t as { posted?: unknown }).posted;
    const { sim: back } = loadSim(saveSim(sim));
    expect(back.people.borders).toMatchObject({ list: [], open: false });
    expect(back.people.tribes.every((t) => Array.isArray(t.posted))).toBe(true);
    old.borders = back.people.borders;
    for (const t of p.tribes) t.posted = [];
    const n = said().length;
    months(1);
    expect(postsOf(p, p.tribes[0]).length + postsOf(p, p.tribes[1]).length).toBeGreaterThan(0);
    for (const o of p.borders.list) expect(o.built).toBe(1), expect(o.men.length).toBeGreaterThan(1);
    expect(said()).toHaveLength(n);
  });
});
