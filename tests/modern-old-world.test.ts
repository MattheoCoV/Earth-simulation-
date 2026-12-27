import { describe, expect, it } from 'vitest';
import { ACTION_LABELS, Action, FireFirst, packPeople, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { EDIFICES } from '../src/modern/edifices';
import { ENDS, farewell } from '../src/modern/farewell';
import { CRAFT_IDS, EDIFICE_IDS, type EdificeId, type TechId } from '../src/modern/ids';
import { employ, produce } from '../src/modern/industry';
import { OLD_JOBS, jobNames, keeps } from '../src/modern/oldjobs';
import { CALLINGS, callingOf, edge, sayCalling } from '../src/modern/renown';
import { buildingsOf, flatRooms, freshModern, over } from '../src/modern/state';
import { SAID, modernReason, said } from '../src/modern/words';
import { quartersOf, sideOf } from '../src/render/quarters';
import type { Monument } from '../src/society/monuments';
import { head } from '../src/society/polity';
import { RANKS, monthlyStature, statureOf } from '../src/society/stature';
import { Job, countJob, dailyTrades, jobsLine } from '../src/society/trades';
import { portrait } from '../src/ui/portrait';

const DAY = 24, MONTH = 30 * DAY, YEAR = 12 * MONTH;

function world(people = 300) {
  const sim = new Simulation(5, 256, 128), p = sim.people;
  while (p.tribes.length > 2) p.tribes.pop();
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 2) p.alive[i] = 0;
  p.tribes.forEach((t, k) => {
    while (t.population < people) p.add(t, t.campX, t.campY, 5 + ((t.population * 7) % 70), t.population % 2, `Nou${k}${t.population}`, sim.rng);
    Object.assign(t, { city: ['Ici', 'Ailleurs'][k], settled: 4000, grain: 1e5, silver: 3000, relations: {}, roads: {}, seaRoutes: {}, allies: [], atWar: [], harbour: -1, age: 12, homes: 60, market: 0.6, granary: 1 });
    t.fireFirsts |= FireFirst.Village;
    t.modern = { ...freshModern().modern, open: true };
  });
  p.refreshMembers();
  const know = (t: Tribe, ...ids: TechId[]) => ids.forEach((id) => (t.modern.known[id] = 1));
  const build = (t: Tribe, id: EdificeId, dx: number, dy: number, men = 8) => {
    const staff = Object.values(EDIFICES[id].staff), full = staff.reduce((a, b) => a + b, 0);
    const m = { tribe: t.id, name: id, kind: 'atelier', x: t.campX + dx, y: t.campY + dy, built: 1, done: 0, ruin: false, works: { id, men: staff.map((_, k) => (k ? 0 : men)), full, hours: 0, run: 1, wear: 0, stop: '' } } as unknown as Monument;
    p.monuments.push(m);
    return m;
  };
  return { sim, p, a: p.tribes[0], b: p.tribes[1], know, build };
}

describe('l’ancien monde finit', () => {
  it('les droits de chacun libèrent les serfs, ouvrent les métiers et la forêt, une fois pour toutes', () => {
    const { sim, p, a, know } = world();
    for (const i of p.members[a.id].slice(0, 40)) p.serf[i] = 1;
    Object.assign(a, { guilds: [Job.Potter], chase: 12, justice: 'ordalie', rule: 'chef' });
    for (let k = 0; k < 40; k++) farewell(p, a, sim.rng, sim.chronicle, k * MONTH);
    expect(a.guilds.length).toBe(1);
    expect(p.serf.some((s) => s === 1)).toBe(true);
    know(a, 'droits', 'usine');
    for (let k = 40; k < 160; k++) farewell(p, a, sim.rng, sim.chronicle, k * MONTH);
    expect(p.members[a.id].every((i) => !p.serf[i])).toBe(true);
    expect([a.guilds.length, a.chase, a.justice]).toEqual([0, -1, 'jury']);
    expect(over(a, 'serfs')).toBe(true);
    const said = sim.chronicle.events.map((e) => e.text).join('\n');
    expect(said).toMatch(/On brûle sur la place le registre/);
    // Ce qui n'existait pas ici ne fait pas de bruit.
    expect(said).not.toMatch(/lépreux/);
  });

  it('la deuxième ville le fait à son tour, sans redire « pour la première fois »', () => {
    const { sim, p, a, b, know } = world();
    for (const t of [a, b]) {
      for (const i of p.members[t.id].slice(0, 20)) p.serf[i] = 1;
      know(t, 'droits', 'usine');
      for (let k = 0; k < 120; k++) farewell(p, t, sim.rng, sim.chronicle, k * MONTH);
    }
    const texts = sim.chronicle.events.map((e) => e.text);
    expect(texts.filter((s) => /On brûle sur la place/.test(s)).length).toBe(1);
    expect(texts.filter((s) => /plus personne n’est attaché à la terre/.test(s)).length).toBe(1);
    for (const id in ENDS) expect(ENDS[id].first('Ici', 3)).not.toMatch(/undefined|NaN|'/);
  });

  it('un fief devient un allié, et l’on ne perd pas la province d’un empire qui n’a rien lu', () => {
    const { sim, p, a, b, know } = world();
    know(a, 'droits', 'gazette');
    Object.assign(a, { overlord: b.id, bond: 'fief' });
    for (let k = 0; k < 200 && a.overlord >= 0; k++) farewell(p, a, sim.rng, sim.chronicle, k * MONTH);
    expect(a.overlord).toBe(-1);
    expect(a.allies).toContain(b.id);
    Object.assign(b, { overlord: a.id, bond: 'province' });
    b.modern.known = {};
    a.modern.known = {};
    for (let k = 0; k < 200; k++) farewell(p, b, sim.rng, sim.chronicle, k * MONTH);
    expect(b.overlord).toBe(a.id);
  });

  it('les potiers ferment boutique quand l’usine fait des assiettes, et ceux qui restent changent de nom', () => {
    const { sim, p, a, know } = world();
    const adults = p.members[a.id].filter((i) => p.age[i] >= 18 && p.age[i] < 55);
    adults.slice(0, 24).forEach((i, k) => (p.job[i] = k < 12 ? Job.Potter : Job.Weaver));
    const run = (years: number, from: number) => {
      for (let d = 0; d < years * 360; d += 1) if (d % 10 === a.id % 10) dailyTrades(p, sim.rng, sim.chronicle, (from + d) * DAY, from + d);
    };
    expect(keeps(a, Job.Potter)).toBe(1);
    know(a, 'usine', 'filature');
    expect(keeps(a, Job.Potter)).toBeLessThan(0.6);
    run(3, 1000);
    expect(countJob(p, a, Job.Potter)).toBeLessThan(10);
    expect(countJob(p, a, Job.Weaver)).toBeLessThan(8);
    expect(jobsLine(p, a)).not.toMatch(/potier|tisserand/);
    for (const j in OLD_JOBS) for (const [age, names, reason] of OLD_JOBS[j].since) expect([jobNames(Number(j), age), reason.length > 8]).toEqual([names, true]);
    expect(jobNames(Job.Potter, 8)).toBeNull();
  });

  it('on ne dit plus « le chef » : une radio fait un maréchal, un vote un gouvernement', () => {
    const { p, a, know } = world();
    a.rule = 'chef';
    a.chief = p.members[a.id].find((i) => p.age[i] > 30)!;
    expect(head(p, a)).not.toMatch(/chef/);
    know(a, 'radio');
    expect(head(p, a)).toMatch(/^l[ea] maréchale? /);
    a.rule = 'citoyens';
    expect(head(p, a)).toBe('le gouvernement de Ici');
  });

  it('les portraits s’habillent comme leur époque, et ceux d’avant ne changent pas', () => {
    const f = { id: 4, tribe: 1, color: [120, 90, 60] as [number, number, number], male: true, age: 40, leader: true };
    expect(portrait(f)).toBe(portrait({ ...f, era: 9 }));
    const all = [10, 12, 13, 14].map((era) => portrait({ ...f, leader: false, era }));
    expect(new Set(all).size).toBeGreaterThanOrEqual(3);
    for (const s of all) expect(s).not.toMatch(/undefined|NaN/);
  });
});

describe('le rang d’une ville', () => {
  it('monte avec les gens, les usines et les lignes, et ne redescend qu’après deux ans', () => {
    const { sim, p, a, know } = world();
    const id = () => RANKS[a.stature].id;
    monthlyStature(p, a, sim.chronicle, 0);
    expect(id()).toBe('cite');
    // Une vieille planète n'annonce rien.
    expect(sim.chronicle.events.some((e) => /ville industrielle/.test(e.text))).toBe(false);
    know(a, 'usine', 'dynamo');
    a.modern.staff = 60;
    monthlyStature(p, a, sim.chronicle, MONTH);
    expect(id()).toBe('industrielle');
    expect(sim.chronicle.events.some((e) => /première ville industrielle/.test(e.text))).toBe(true);
    a.modern.staff = 0;
    monthlyStature(p, a, sim.chronicle, 2 * MONTH);
    expect(id()).toBe('industrielle');
    a.modern.staff = 60;
    monthlyStature(p, a, sim.chronicle, 3 * MONTH);
    a.modern.staff = 0;
    monthlyStature(p, a, sim.chronicle, 4 * MONTH);
    monthlyStature(p, a, sim.chronicle, 4 * MONTH + YEAR);
    expect(id()).toBe('industrielle');
    monthlyStature(p, a, sim.chronicle, 4 * MONTH + 2 * YEAR);
    expect(id()).toBe('cite');
    expect(statureOf(p, a)).toBe(a.stature);
  });
});

describe('ce pour quoi une ville est connue', () => {
  it('vient du métier qui occupe ses ouvriers, rend ses ateliers meilleurs, et se perd', () => {
    const { sim, p, a, b, build } = world();
    const mill = build(a, 'filature', 1.4, 0, 16);
    build(a, 'gare', 1.4, 0.6, 6);
    build(b, 'mine', 1.4, 0, 9);
    build(b, 'usine', 1.4, 0.6, 9);
    a.modern.staff = 22;
    b.modern.staff = 18;
    const list = buildingsOf(p, a);
    for (let k = 0; k < 90; k++) callingOf(p, a, list, sim.chronicle, k * MONTH), sayCalling(p, a, sim.chronicle, k * MONTH);
    expect(a.modern.calling).toBe('drap');
    expect(edge(a, 'filature')).toBeCloseTo(1.25);
    expect(edge(a, 'gare')).toBe(1);
    expect(sim.chronicle.events.some((e) => /ville du drap/.test(e.text))).toBe(true);
    (mill as unknown as { works: { men: number[] } }).works.men = [0];
    for (let k = 90; k < 160; k++) callingOf(p, a, list, sim.chronicle, k * MONTH);
    expect(a.modern.calling).not.toBe('drap');
    expect(sim.chronicle.events.some((e) => /n’est plus la ville du drap/.test(e.text))).toBe(true);
    // Chaque bâtiment n'appartient qu'à un métier de ville.
    const by = Object.values(CALLINGS).flatMap((c) => c.by);
    expect(new Set(by).size).toBe(by.length);
  });

  it('un atelier fait vraiment plus là où l’on connaît le métier', () => {
    const { sim, p, a, build } = world();
    const mill = build(a, 'filature', 1.4, 0, 8) as unknown as { works: { hours: number; men: number[]; wear: number } };
    a.modern.known.filature = 1;
    const month = () => {
      a.modern.stock.fibres = 1e5;
      a.modern.stock.drap = 0;
      mill.works.hours = 8 * 240;
      mill.works.wear = 0;
      produce(p, sim.world, a, sim.chronicle, MONTH);
      return a.modern.made.drap ?? 0;
    };
    a.modern.want.drap = 1e6;
    const plain = month();
    a.modern.calling = 'drap';
    a.modern.renown = 1;
    expect(plain).toBeGreaterThan(0);
    expect(month()).toBeGreaterThanOrEqual(plain);
  });
});

describe('les quartiers', () => {
  it('des bâtiments qui se touchent portent un nom, le même d’une image à l’autre, et la mine a le sien toute seule', () => {
    const { sim, p, a, build } = world();
    build(a, 'filature', 1.4, 0);
    build(a, 'usine', 1.9, 0.3);
    build(a, 'mine', -2, 0.2);
    build(a, 'solaire', 0, 3);
    build(a, 'cafe', 0, -1.4);
    const v = packPeople(p, undefined, sim.tick), t = v.tribes[a.id], list = quartersOf(t, v.monuments, 256);
    expect(list.length).toBe(2);
    expect(new Set(list.map((q) => q.name)).size).toBe(2);
    expect(list.map((q) => sideOf(q, t, 256)).sort()).toEqual(['à l’est', 'à l’ouest']);
    expect(quartersOf(t, [...v.monuments], 256).map((q) => q.name)).toEqual(list.map((q) => q.name));
    // Quand tout ferme, le nom reste sur des murs vides.
    p.monuments.forEach((m) => m.works && (m.ruin = true));
    const after = quartersOf(t, [...p.monuments], 256);
    expect(after.map((q) => q.name).sort()).toEqual(list.map((q) => q.name).sort());
    expect(after.every((q) => q.empty)).toBe(true);
  });

  it('des tours logent plus de monde que des rangées', () => {
    const { a, know } = world();
    a.modern.flats = 40;
    const rows = flatRooms(a);
    know(a, 'ciment', 'beton');
    // (Des tours, mais pas avant l'âge atomique.)
    a.age = 14;
    expect(flatRooms(a)).toBeGreaterThan(1.5 * rows);
    expect(EDIFICE_IDS.length + CRAFT_IDS.length).toBeGreaterThan(70);
  });

  it('les gestes se disent avec les mots de l’époque, et un geste inconnu ne change pas', () => {
    const none = () => 0, all = () => 1;
    for (const key of Object.keys(SAID)) {
      expect(modernReason(key, none), key).toBeTruthy();
      expect(modernReason(key, all), key).not.toMatch(/camp\b|feu du|peau|silex/);
      // La dernière façon de le dire convient toujours, même sans rien savoir.
      expect(SAID[key].at(-1)![0], key).toBe('');
    }
    expect(modernReason('apprend le violon', all)).toBe('apprend le violon');
    expect(modernReason('nourrit le feu pour ne pas fâcher Oumak', none)).toBe('allume une bougie pour Oumak');
    for (const a of Object.values(ACTION_LABELS)) expect(said(a, true)).not.toMatch(/\bcamp\b/);
    expect(said(ACTION_LABELS[Action.GoCamp], false)).toMatch(/camp/);
  });

  it('les enfants vont à l’école en semaine, et pas le dimanche', () => {
    const { sim, p, a, know, build } = world(200);
    know(a, 'droits', 'ecole', 'usine');
    build(a, 'ecole', 0.3, 0.2);
    build(a, 'ecole', -0.3, 0.2);
    a.modern.desks = 1;
    // Assez de réserves : la ville vit ses journées d'un trait.
    const kids = p.members[a.id].filter((i) => p.age[i] >= 7 && p.age[i] < 13);
    expect(kids.length).toBeGreaterThan(5);
    const seen = new Set<number>();
    for (let d = 0; d < 7; d++) {
      let at = 0;
      for (let h = 0; h < 24; h++) {
        sim.step();
        a.modern.desks = 1;
        at = Math.max(at, kids.filter((i) => p.alive[i] && /école/.test(p.reason[i])).length);
      }
      seen.add(at > kids.length / 2 ? 1 : 0);
    }
    expect([...seen].sort()).toEqual([0, 1]);
  });

  it('une grande ville agrandit ses services quand les usines n’ont plus besoin de bras', () => {
    const { p, a, know, build } = world(700);
    know(a, 'usine', 'charpentes', 'gratteciel', 'tracteur');
    build(a, 'bureaux', 0.3, 0.2);
    build(a, 'supermarche', -0.3, 0.2);
    a.modern.fx.bras = 0.6;
    for (const i of p.members[a.id]) p.know.writing[i] = 0.8;
    a.modern.level = 0;
    employ(p, a, 0);
    const poor = a.modern.staff;
    a.modern.level = 1.5;
    employ(p, a, 0);
    const rich = a.modern.staff;
    expect(rich).toBeGreaterThan(poor * 1.8);
    // La bourse tombe : les services renvoient leur monde les premiers.
    a.modern.slump = 0;
    employ(p, a, MONTH);
    expect(a.modern.staff).toBeLessThan(rich);
    for (const b of buildingsOf(p, a)) expect(b.works.men.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(b.works.full);
  });
});
