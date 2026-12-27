import { describe, expect, it } from 'vitest';
import { leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { wayOf } from '../src/society/callings';
import { DEEDS } from '../src/society/deeds';
import { atWar, dailyDiplomacy, endWar, remember, ties } from '../src/society/diplomacy';
import { between, dailyRivals, REASON_WORDS, reasonsOf, rivalMood, rivalOf, spur, type Rival } from '../src/society/rivals';
import { free, submit } from '../src/society/realm';
import { Territory } from '../src/society/territory';
import { STUNT_IDS, STUNTS, type Case, type StuntId } from '../src/society/stunts';
import { momentKind } from '../src/ui/moments';
import { rivalKind } from '../src/ui/rival-moments';
import { rivalBlock, rivalTrial } from '../src/ui/rivals';
import { front } from './front';

const DAY = 24, YEAR = 8640;

/** A et B, voisines, de la même taille, en paix ; C, plus petite. Seules les rivalités avancent. */
function valley(a = 110, b = 104, age = 6) {
  const f = front(a, b), { p, sim, A, B, C, W } = f;
  endWar(A, B, 0);
  for (const t of [A, B, C]) {
    Object.assign(t, { age, rule: 'chef', temper: null, atWar: [], truce: {}, memory: {}, silver: 100, grain: 6000, allies: [] });
    for (const i of p.members[t.id]) (p.caution[i] = 0.4), (p.generosity[i] = 0.5), (p.drive[i] = 0.5), (p.health[i] = 1), (p.partner[i] = -1);
  }
  for (const X of [A, B, C]) for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] = 0.4;
  p.rivals.open = true;
  let day = 0;
  const months = (n: number, until?: () => boolean) => {
    for (const end = day + 30 * n; day < end; day++) {
      p.refreshMembers();
      dailyRivals(p, W, sim.rng, sim.chronicle, day * DAY, day);
      if (until?.()) return true;
    }
    return false;
  };
  const rival = (heat: number, more: Partial<Rival> = {}): Rival => {
    const r: Rival = { a: A.id, b: B.id, heat, since: day * DAY, why: ['voisines'], score: [0, 0], last: -1e9, until: -1, kind: -1e9, war: -1, tally: 0, trophy: null, past: [], ...more };
    p.rivals.list = [r];
    return r;
  };
  const said = () => sim.chronicle.events.map((e) => e.text);
  return { ...f, months, rival, said, now: () => day * DAY };
}

describe('deux villes qui se regardent', () => {
  it('se comparent quand elles sont voisines et de la même taille, et on le raconte', () => {
    const { p, A, B, C, W, months, said } = valley();
    const [first] = reasonsOf(p, A, B, W);
    expect(first[1]).toBeGreaterThan(0.2);
    expect(months(60, () => p.rivals.list.length > 0)).toBe(true);
    const r = rivalOf(p, A) ?? rivalOf(p, C)!;
    expect(r.heat).toBeLessThan(0.3);
    expect(r.why.length).toBeGreaterThan(0);
    expect(said().at(-1)).toMatch(/rivales/);
    // Une seule rivale par ville.
    months(120);
    for (const t of [A, B, C]) expect(p.rivals.list.filter((o) => o.a === t.id || o.b === t.id).length).toBeLessThanOrEqual(1);
  });

  it('ni maîtresse et vassale, ni géante et hameau, ni trop loin, ni si l’on a soufflé l’apaisement', () => {
    for (const set of [
      ({ p, A, B, C }) => (submit(p, B, A, 'serment', 0), submit(p, C, A, 'serment', 0), (C.population = 30)),
      ({ A, B, C }) => ((A.population = 900), (B.population = 200), (C.population = 60)),
      ({ A, B, C, W }) => ((B.campX = (A.campX + W / 2) % W), (C.population = 10)),
      ({ p, A, C }) => ((p.chosen.tribe = A.id), (p.chosen.advice = 'apaiser'), (C.population = 10)),
    ] as ((v: ReturnType<typeof valley>) => void)[]) {
      const v = valley();
      set(v);
      v.months(40);
      expect(v.p.rivals.list).toEqual([]);
    }
  });

  it('une planète d’avant ouvre son livre avec ses rivales, sans rien annoncer', () => {
    const { p, months, said, sim, now } = valley();
    p.rivals.open = false;
    const n = said().length;
    months(1);
    expect(p.rivals.list).toHaveLength(1);
    expect(p.rivals.list[0].since).toBe(-1);
    expect(said()).toHaveLength(n);
    // Une sauvegarde qui n'a jamais entendu parler de rivales se relit, et la suite est la même.
    delete (p as { rivals?: unknown }).rivals;
    const { sim: back } = loadSim(saveSim(sim));
    expect(back.people.rivals).toMatchObject({ list: [], ended: [], open: false });
    expect(now()).toBeGreaterThan(0);
  });

  it('être regardée fait travailler, et l’on s’aime un peu moins', () => {
    const { p, sim, A, B, C, W, rival } = valley();
    expect(spur(p, A)).toBe(1);
    const mood = (heat: number) => {
      rival(heat);
      A.relations[B.id] = B.relations[A.id] = 0.4;
      for (let d = 0; d < 200; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * DAY, W);
      return A.relations[B.id];
    };
    const calm = mood(0), hot = mood(0.7);
    expect(hot).toBeLessThan(calm - 0.3);
    expect(spur(p, A)).toBeCloseTo(1.084);
    expect(spur(p, C)).toBe(1);
    endWar(A, B, 200 * DAY);
    expect(ties(p, A).find((t) => t.id === B.id)).toMatchObject({ status: 'rivale' });
  });
});

describe('ce que l’on se fait entre rivales', () => {
  /** De quoi rendre chaque affaire possible. */
  const ready = (id: StuntId) => {
    const late = STUNTS[id].ages[0] >= 9 ? 13 : 6, v = valley(110, 104, late), { p, A, B, sim } = v;
    const land = (p.land ??= new Territory(v.W * v.sim.world.height));
    for (let k = 0; k < land.owner.length; k++) {
      const x = (k % v.W) + 0.5, y = Math.floor(k / v.W) + 0.5, near = (t: Tribe) => Math.hypot(x - t.campX, y - t.campY);
      if (Math.min(near(A), near(B)) < 5) (land.owner[k] = near(A) < near(B) ? A.id : B.id), (land.claim[k] = 0.8);
    }
    for (const i of p.members[B.id].slice(0, 20)) p.job[i] = 2;
    A.roads[B.id] = B.roads[A.id] = 0.6;
    if (id === 'secours') (B.hardship = [{ id: 1, kind: 'secheresse', deaths: 0 }]), p.members[A.id].forEach((i) => (p.generosity[i] = 0.9)), (A.grain = 9000);
    if (late > 9) for (const t of [A, B]) t.modern.open = true;
    if (id === 'plans') B.modern.known.methode = 1;
    if (id === 'lampes') p.lodes.list = [{ kind: 'or', owner: B.id, left: 50, full: 50, dug: 1, cut: -1, known: [A.id, B.id], name: 'la Mine aux Corbeaux' }] as unknown as typeof p.lodes.list;
    if (id === 'clocher') {
      const like = { ...(p.monuments[0] ?? { id: 0, kind: 'colonnes', x: A.campX, y: A.campY, name: 'le cercle de pierres', began: 0, done: -1, ruin: false, wonder: false }) };
      p.monuments = [{ ...like, tribe: A.id, built: 0.5, ruin: false, works: undefined, name: 'le cercle de pierres' }, { ...like, tribe: B.id, built: 1, ruin: false, works: undefined }] as unknown as typeof p.monuments;
    }
    const c: Case = { p, A, B, W: v.W, heat: 0.6, trophy: null, tick: 100 * DAY, rng: sim.rng };
    return { ...v, c };
  };

  it.each(STUNT_IDS.map((id) => [id]))('%s arrive pour de vrai, se raconte sans trou, et se reconnaît sur une carte', (id) => {
    const { c, A, B, p } = ready(id), before = { silver: [A.silver, B.silver], grain: [A.grain, B.grain], pop: [A.population, B.population], road: A.roads[B.id] };
    const out = STUNTS[id].act(c)!;
    expect(out, id).not.toBeNull();
    expect(out.ways.length).toBeGreaterThanOrEqual(2);
    for (const w of out.ways) {
      expect(w).not.toMatch(/undefined|null|NaN|\[object|  | ,|\.\.|«\S|—|→/);
      expect(w).toMatch(/^[«A-ZÀÉÊÎ]/);
      expect(w).toMatch(/[.»]$/);
      expect(rivalKind(w), w).not.toBeNull();
      expect(momentKind(w)).toEqual(rivalKind(w));
    }
    const changed: Record<StuntId, () => boolean> = {
      borne: () => true, cloche: () => out.trophy?.by === A.id && out.trophy.what.length > 5, champion: () => out.won >= 0, match: () => out.won >= 0, clocher: () => p.monuments[0].built > 0.55,
      debauche: () => A.population === before.pop[0] + 1 && B.population === before.pop[1] - 1, gazette: () => A.population >= before.pop[0], noces: () => A.population === before.pop[0] - 1 && B.population === before.pop[1] + 1,
      foire: () => [...p.health].some((h, i) => p.alive[i] && h < 0.8), octroi: () => A.silver > before.silver[0] && B.silver < before.silver[1], grange: () => B.grain < before.grain[1], lampes: () => p.lodes.list[0].cut > c.tick,
      plans: () => A.modern.study === 'methode' && A.modern.done > 0, travaux: () => (A.id < B.id ? A.roads[B.id] : B.roads[A.id]) < before.road, secours: () => B.grain > before.grain[1] && A.grain < before.grain[0],
    };
    expect(changed[id](), id).toBe(true);
    // Rien ne se perd : ce que l'une paie, l'autre l'a.
    expect(A.silver + B.silver).toBeLessThanOrEqual(before.silver[0] + before.silver[1] + 1e-6);
    expect(A.population + B.population).toBe(before.pop[0] + before.pop[1]);
  });

  it('on reprend ce que l’on s’est fait voler, et l’on ne vole pas deux fois', () => {
    const { c, A, B } = ready('cloche');
    const got = STUNTS.cloche.act(c)!;
    expect(STUNTS.cloche.act({ ...c, trophy: got.trophy! })).toBeNull();
    const back = STUNTS.cloche.act({ ...c, A: B, B: A, trophy: got.trophy! })!;
    expect(back.trophy).toBeNull();
    for (const w of back.ways) expect(rivalKind(w), w).not.toBeNull();
    expect(wayOf('a battu Zol devant tout le monde')?.calling).toBe('champion');
  });

  it('l’alliance ne tient pas à mi-chemin : on le dit une fois, et l’on ne se réallie que contre un ennemi commun', () => {
    const { p, sim, A, B, C, W, rival, months, said, now } = valley();
    C.population = 20;
    rival(0.6, { last: 1e9 });
    const ally = () => ((A.allies = [B.id]), (B.allies = [A.id]));
    ally(), months(1), expect(A.allies).toEqual([]);
    ally(), months(1), expect(B.allies).toEqual([]);
    expect(said().filter((t) => rivalKind(t)?.icon === 'handshake')).toHaveLength(1);
    // Mille bons souvenirs n'y changent rien.
    for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'entente', 1.5, 'nous nous entendons bien', now(), 1.5);
    for (let d = 0; d < 60; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, now() + d * DAY, W);
    expect(A.allies).toEqual([]);
    for (const X of [A, B]) (X.atWar = [C.id]), C.atWar.push(X.id);
    ally(), months(1), expect(A.allies).toEqual([B.id]);
  });

  it('au fil des ans, les affaires s’enchaînent sans se répéter, et l’on en tient le compte', () => {
    const { p, A, B, C, rival, months } = valley();
    C.population = 20;
    const r = rival(0.5);
    // (Que personne ne parte en guerre ici : on veut les voir se taquiner.)
    for (const t of [A, B]) t.pest = 1;
    months(60, () => r.past.length >= 5);
    expect(r.past.length).toBeGreaterThanOrEqual(3);
    for (let k = 1; k < r.past.length; k++) {
      expect(r.past[k].what).not.toBe(r.past[k - 1].what);
      expect(r.past[k].tick - r.past[k - 1].tick).toBeGreaterThan(190 * DAY);
    }
    expect(r.score[0] + r.score[1]).toBe(r.past.filter((o) => o.won >= 0).length);
    expect(p.rivals.list).toContain(r);
  });
});

describe('quand cela déborde, et comment cela finit', () => {
  it('c’est la guerre si l’une pense gagner, avec la dernière affaire pour raison ; après, on souffle', () => {
    const { p, A, B, C, rival, months, said, now } = valley(150, 104);
    C.population = 20;
    A.arms = 300;
    for (const i of p.members[A.id]) p.caution[i] = 0.1;
    const r = rival(0.97, { last: 0, past: [{ what: 'cloche', tick: 0, by: B.id, won: B.id }] });
    p.rivals.told = 1e9; // (pas d'autre affaire en attendant)
    expect(months(36, () => atWar(A, B))).toBe(true);
    expect(said().some((t) => /ils n’ont jamais rendu ce qu’ils ont volé/.test(t))).toBe(true);
    A.tally[B.id] = 2;
    months(1);
    expect(r.war).toBeGreaterThanOrEqual(0);
    endWar(A, B, now());
    r.tally = 2;
    months(1);
    expect(r).toMatchObject({ war: -1, score: [1, 0] });
    expect(r.past.at(-1)).toMatchObject({ what: 'guerre', won: A.id });
    expect(r.heat).toBeLessThan(0.45);
    expect(r.until).toBeGreaterThan(now() + 3 * YEAR);
  });

  it('sous une même couronne, c’est la couronne qui tranche', () => {
    const { p, A, B, C, rival, months, said } = valley();
    submit(p, A, C, 'serment', -1e6), submit(p, B, C, 'serment', -1e6);
    const r = rival(0.97, { score: [5, 0], trophy: { by: A.id, what: 'la cloche' } }), silver = A.silver;
    leaderOf(p, C);
    p.rivals.told = 1e9;
    // (La colère ne retombe pas pendant que l'on attend l'audience.)
    expect(months(60, () => ((r.heat = Math.max(r.heat, r.past.length ? 0 : 0.97)), r.past.at(-1)?.what === 'arbitre'))).toBe(true);
    expect(atWar(A, B)).toBe(false);
    // Qui avait tout pris rend.
    expect(r.past.at(-1)!.won).toBe(B.id);
    expect(A.silver).toBeLessThan(silver);
    expect(r.trophy).toBeNull();
    expect(rivalKind(said().at(-1)!)?.icon).toBe('scale');
  });

  it('une noce ou un hiver difficile, et l’on n’est plus rivales ; sinon on oublie sans le dire', () => {
    for (const kind of [true, false]) {
      const { p, A, B, C, rival, months, said, now } = valley();
      C.population = 20;
      B.population = 30; // l'une des deux n'est plus de taille
      const n = said().length;
      rival(0.1, { kind: kind ? now() : -1e9, last: 1e9 });
      months(40, () => !p.rivals.list.length);
      expect(p.rivals.ended.at(-1)).toMatchObject({ a: A.id, b: B.id, how: kind ? 'amies' : 'oubli' });
      const news = said().slice(n);
      expect(news.length).toBe(kind ? 1 : 0);
      if (kind) expect(rivalKind(news[0])?.icon).toBe('handshake');
    }
  });

  it('si l’une se met à obéir à l’autre, ce n’est plus une rivale', () => {
    const { p, A, B, C, rival, months } = valley();
    C.population = 20;
    rival(0.5, { last: 1e9 });
    submit(p, B, A, 'conquête', 0);
    months(1);
    expect(p.rivals.list).toEqual([]);
    expect(p.rivals.ended.at(-1)!.how).toBe('couronne');
    free(B);
    months(40);
    // On ne recommence pas tout de suite avec la même.
    expect(between(p, A, B)).toBeUndefined();
  });

  it('la même planète, sauvée et reprise, raconte la même suite', () => {
    const { sim, p, A, B, rival } = valley();
    rival(0.6, { past: [{ what: 'borne', tick: 0, by: A.id, won: A.id }], trophy: { by: B.id, what: 'la cloche' } });
    const { sim: back } = loadSim(saveSim(sim));
    expect(back.people.rivals).toEqual(p.rivals);
  });
});

describe('ce que l’on en montre', () => {
  it('la fiche dit qui, pourquoi, où l’on en est et ce que l’autre garde', () => {
    const { p, A, B, rival } = valley();
    rival(0.6, { why: ['voisines', 'mine'], score: [3, 1], trophy: { by: A.id, what: 'la cloche du marché' }, past: [{ what: 'cloche', tick: YEAR, by: A.id, won: A.id }] });
    const v = packPeople(p, -1), row = rivalBlock(v, v.tribes[A.id]);
    for (const w of [B.name, 'On se joue des tours', 'il leur faut la même mine', 'l’a emporté 3 fois, l’autre une fois', 'a toujours la cloche du marché de', 'Le vol dont on rit']) expect(row).toContain(w);
    expect(rivalBlock(v, v.tribes[2])).toBe('');
    expect(rivalTrial(v, v.tribes[A.id])).toBe('');
    rival(0.8);
    expect(rivalTrial(packPeople(p, -1), v.tribes[A.id])).toContain('on ne se pardonne plus rien');
    expect(row).not.toMatch(/undefined|NaN/);
  });

  it('des humeurs qui montent, des raisons qui ont toutes leurs mots, et des pages du carnet', () => {
    expect(new Set([0.1, 0.3, 0.5, 0.8, 0.95].map(rivalMood)).size).toBe(5);
    for (const w of Object.values(REASON_WORDS)) expect(w).toMatch(/^[a-zà]/);
    for (const id of ['fenetre', 'cloche', 'sans-rancune']) expect(DEEDS.some((d) => d.id === id)).toBe(true);
    const { sim, A, B, p, rival, now } = valley();
    const got = (id: string) => DEEDS.find((d) => d.id === id)!.test(sim);
    expect(['fenetre', 'cloche', 'sans-rancune'].map(got)).toEqual([null, null, null]);
    rival(0.4, { trophy: { by: B.id, what: 'la cloche' }, past: [{ what: 'cloche', tick: 0, by: B.id, won: B.id }] });
    p.rivals.ended.push({ a: A.id, b: B.id, tick: now(), how: 'amies', years: 12 });
    expect(['fenetre', 'cloche', 'sans-rancune'].map(got)).toEqual([A.id, B.id, A.id]);
    remember(A, B, 'rivale', -0.1, 'ils ont déplacé la borne', 0, 0.8);
  });
});
