import { describe, expect, it } from 'vitest';
import { leaderOf, packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { warFlights } from '../src/modern/battlefield';
import { causesOf, concertView, CRISES, CRISIS_IDS, dailyConcert, nerve, powersOf, rivalry, type CrisisId, type Rivalry } from '../src/modern/concert';
import { dreams } from '../src/modern/freedom';
import type { TechId } from '../src/modern/ids';
import { REACH } from '../src/modern/worldwide';
import { allied, atWar, declareWar, endWar, startWar } from '../src/society/diplomacy';
import { gain } from '../src/society/pacts';
import { conquestFor, submit } from '../src/society/realm';
import { airlifts, routeTo } from '../src/society/war';
import { powersPage } from '../src/ui/lore/powers';
import { modernKind } from '../src/ui/modern-moments';
import { TECHS } from '../src/modern/techs';
import { VEIN_KINDS } from '../src/veins/kinds';
import { hunger } from '../src/veins/monthly';
import { front } from './front';

const DAY = 24, YEAR = 360 * DAY;
const teach = (t: Tribe, age: number, ...ids: TechId[]) => {
  Object.assign(t, { age, city: t.name });
  t.modern.open = true;
  for (const id of ids) t.modern.known[id] = 1;
};
/** Deux villes de quatre cents habitants qui se connaissent, et une troisième, petite. */
function world() {
  const f = front(400, 400);
  teach(f.A, 13, 'regiments', 'fusilraye', 'gazette', 'droits');
  teach(f.B, 13, 'regiments', 'fusilraye', 'gazette', 'droits');
  for (const t of [f.A, f.B]) Object.assign(t.modern.stock, { armes: 60, carburant: 60, avions: 6 });
  endWar(f.A, f.B, 0);
  f.A.truce = {};
  f.B.truce = {};
  f.A.relations[f.B.id] = f.B.relations[f.A.id] = 0;
  return f;
}
/** Le mois où l'on compte les puissances. */
const month = (f: ReturnType<typeof world>, tick: number) => dailyConcert(f.p, f.sim.world, f.sim.rng, f.sim.chronicle, tick, 19);
const said = (f: ReturnType<typeof world>) => f.sim.chronicle.events.map((e) => e.text).join('\n');
const pair = (f: ReturnType<typeof world>): Rivalry => rivalry(f.p, f.A, f.B)!;

describe('le concert des puissances', () => {
  it('seules comptent les villes libres d’après la Renaissance qui ont du monde derrière elles', () => {
    const f = world();
    expect(powersOf(f.p).map((t) => t.id).sort()).toEqual([f.A.id, f.B.id].sort());
    f.B.age = 8;
    expect(powersOf(f.p)).toEqual([f.A]);
    f.B.age = 13;
    submit(f.p, f.B, f.A, 'conquête', 0);
    expect(powersOf(f.p)).toEqual([f.A]);
    month(f, 0);
    expect(f.p.concert.pairs).toHaveLength(0);
  });

  it('elles se fâchent quand il leur faut les mêmes mines, et se calment après un traité', () => {
    const f = world();
    month(f, 0);
    const r = pair(f), mines = () => causesOf(f.p, f.A, f.B, f.sim.world.width, 0).find(([k]) => k === 'mines')![1], calm = mines();
    // Des machines à vapeur des deux côtés, et du charbon nulle part.
    for (const t of [f.A, f.B]) for (const id of ['vapeur', 'coke', 'usine', 'acier', 'moteur', 'petrole'] as const) if (id in TECHS) t.modern.known[id as TechId] = 1;
    expect(VEIN_KINDS.some((k) => Math.min(hunger(f.A, k), hunger(f.B, k)) > 0.2)).toBe(true);
    expect(mines()).toBeGreaterThan(calm + 0.03);
    f.A.memory[f.B.id] = [{ key: 'tue', tick: 0, w: -1.2, why: 'ils ont tué' }];
    r.crisis = null;
    r.last = 1e9;
    for (let k = 1; k <= 36; k++) month(f, k * 30 * DAY);
    const hot = r.heat;
    expect(hot).toBeGreaterThan(0.3);
    expect(r.why).toContain('rancune');
    expect(f.A.modern.alarm).toBeCloseTo(hot, 5);
    r.until = 1e9;
    for (let k = 37; k <= 72; k++) month(f, k * 30 * DAY);
    expect(r.heat).toBeLessThan(hot - 0.1);
    // Le traité expire ; une alliance retient autant qu'une signature.
    r.until = 0;
    f.A.allies = [f.B.id];
    f.B.allies = [f.A.id];
    for (let k = 73; k <= 108; k++) month(f, k * 30 * DAY);
    expect(r.heat).toBeLessThan(hot - 0.1);
  });

  it('chaque crise a son récit, ses trois issues et sa ligne dans les grands moments', () => {
    const f = world(), { p, A, B, sim } = f, V = p.tribes[2] ?? B;
    p.prestige[p.members[A.id][3]] = 5;
    for (const kind of CRISIS_IDS) {
      const d = CRISES[kind as CrisisId], c = { p, world: sim.world, A, B, tick: 0, rng: sim.rng };
      if (kind === 'filon') continue;
      const stake = kind === 'espion' ? { id: 40, what: 'le moteur' } : kind === 'attentat' ? { id: p.members[A.id][3], what: 'Untel' } : { id: V.id, what: 'Bourg' };
      const texts = [d.begin(c, stake), d.won(c, stake, A, B), d.won(c, stake, B, A), d.deal(c, stake), d.why(c, stake)];
      for (const t of texts) expect(t).not.toMatch(/undefined|NaN|null|\s\s|\[object/);
      expect(modernKind(texts[0]), kind).not.toBeNull();
      expect(new Set(texts).size).toBe(5);
    }
  });

  it('deux orgueils égaux font la guerre ; une peureuse cède, et s’en souvient ; la bombe rend prudent', () => {
    const run = (cautionA: number, cautionB: number) => {
      const f = world();
      month(f, 0);
      const r = pair(f);
      for (const i of f.p.members[f.A.id]) f.p.caution[i] = cautionA;
      for (const i of f.p.members[f.B.id]) f.p.caution[i] = cautionB;
      r.heat = 0.8;
      r.crisis = { kind: 'cargo', by: f.A.id, stake: { id: -1, what: '' }, since: 0, end: 20 * DAY };
      dailyConcert(f.p, f.sim.world, f.sim.rng, f.sim.chronicle, 20 * DAY, 20);
      expect(r.crisis).toBeNull();
      return { f, r };
    };
    const war = run(0, 0);
    expect(atWar(war.f.A, war.f.B)).toBe(true);
    expect(war.r.past.at(-1)!.how).toBe('guerre');
    expect(war.f.A.aims[war.f.B.id]).toBe('puissance');
    const bow = run(0, 1);
    expect(atWar(bow.f.A, bow.f.B)).toBe(false);
    expect(bow.r.past.at(-1)).toMatchObject({ how: 'cede', won: bow.f.A.id });
    expect(bow.f.B.memory[bow.f.A.id].some((m) => m.key === 'humiliation')).toBe(true);
    // La même dispute, avec un arsenal en face.
    const { f, r } = run(1, 1), before = nerve(f.p, f.A, f.B, r, 0);
    teach(f.B, 14, 'bombe', 'fusee');
    f.B.modern.stock.uranium = 30;
    expect(nerve(f.p, f.A, f.B, r, 0)).toBeLessThanOrEqual(before);
  });

  it('dès la Renaissance : deux fois, un traité ou un mariage déplace une ville sur la carte', () => {
    const settle = (kind: CrisisId, age: number, winner: 'A' | 'B') => {
      const f = world(), { p, A, B, C } = f;
      A.age = B.age = age;
      A.rule = B.rule = 'chef';
      C.city = 'Vewe';
      submit(p, C, B, 'conquête', 0);
      month(f, 0);
      const r = pair(f), stake = CRISES[kind].spark({ p, world: f.sim.world, A, B, tick: 0, rng: f.sim.rng })!;
      expect(stake).toMatchObject({ id: C.id, what: 'Vewe' });
      for (const i of p.members[A.id]) p.caution[i] = winner === 'A' ? 0 : 1;
      for (const i of p.members[B.id]) p.caution[i] = winner === 'A' ? 1 : 0;
      r.crisis = { kind, by: A.id, stake, since: 0, end: 20 * DAY };
      dailyConcert(p, f.sim.world, f.sim.rng, f.sim.chronicle, 20 * DAY, 20);
      expect(r.past.at(-1)).toMatchObject({ what: kind, how: 'cede', won: winner === 'A' ? A.id : B.id });
      return C.overlord === A.id ? 'A' : C.overlord === B.id ? 'B' : '';
    };
    expect(settle('dot', 9, 'A')).toBe('A');
    expect(settle('dot', 9, 'B')).toBe('B');
    expect(settle('couloir', 13, 'A')).toBe('A');
    expect(settle('couloir', 13, 'B')).toBe('B');
  });

  it('deux villes de la Renaissance qui ne prient pas de la même façon se regardent de travers ; à l’âge atomique, on a oublié', () => {
    const f = world(), { p, A, B, sim } = f, foi = () => causesOf(p, A, B, sim.world.width, 0).find(([k]) => k === 'foi')![1];
    A.age = B.age = 9;
    A.modern.open = B.modern.open = false;
    month(f, 0);
    expect(powersOf(p)).toHaveLength(2);
    expect(pair(f)).toBeTruthy();
    expect(foi()).toBe(0);
    A.flock = { 0: 0.8 };
    B.flock = { 1: 0.8 };
    expect(foi()).toBeGreaterThan(0.1);
    const c = { p, world: sim.world, A, B, tick: 0, rng: sim.rng };
    expect(CRISES.fenetre.spark(c)).not.toBeNull();
    B.flock = { 0: 0.8 };
    expect(CRISES.fenetre.spark(c)).toBeNull();
    B.flock = { 1: 0.8 };
    A.age = B.age = 14;
    expect(foi()).toBe(0);
  });

  it('la paix retire au vaincu ceux qu’il tenait de force', () => {
    const f = world(), { p, A, B } = f, C = f.C;
    month(f, 0);
    const r = pair(f);
    teach(C, 12);
    submit(p, C, B, 'conquête', 0);
    startWar(A, B, 10 * DAY);
    A.tally[B.id] = 3;
    dailyConcert(p, f.sim.world, f.sim.rng, f.sim.chronicle, 11 * DAY, 11);
    expect(r.war).toBe(11 * DAY);
    endWar(A, B, 90 * DAY);
    dailyConcert(p, f.sim.world, f.sim.rng, f.sim.chronicle, 91 * DAY, 91);
    expect(r.war).toBe(-1);
    expect(r.past.at(-1)).toMatchObject({ what: 'guerre', won: A.id });
    expect(C.overlord).toBe(-1);
    expect(said(f)).toContain('toute en miroirs');
    expect(r.until).toBeGreaterThan(91 * DAY + 5 * YEAR);
  });

  it('la bataille d’une alliée compte dans la balance, et personne n’attaque sa propre vassale', () => {
    const f = world(), { p, A, B, C, sim } = f;
    month(f, 0);
    submit(p, C, A, 'conquête', 0);
    startWar(A, B, 0);
    startWar(C, B, 0);
    dailyConcert(p, sim.world, sim.rng, sim.chronicle, DAY, 1);
    gain(p, C, B, 1.5);
    expect(pair(f).tally).toBe(1.5);
    gain(p, B, A, 1);
    expect(pair(f).tally).toBe(0.5);
    // C appartient à A ; B l'attaque, et A est aussi l'alliée de B.
    endWar(A, B, 2 * DAY);
    endWar(C, B, 2 * DAY);
    A.allies = [B.id];
    B.allies = [A.id];
    A.memory[B.id] = [{ key: 'pacte', tick: 0, w: 1.5, why: 'le même pacte' }];
    declareWar(p, B, C, leaderOf(p, B), ['pour voir'], p.tribes, sim.chronicle, 3 * DAY);
    expect(atWar(A, C)).toBe(false);
  });

  it('qui vient aider prend la ville au nom de celle dont c’est la guerre, et une ville prise ne signe plus rien', () => {
    const f = world(), { p, A, B, C, sim } = f;
    month(f, 0);
    Object.assign(A, { granary: 1 });
    Object.assign(B, { granary: 1 });
    A.allies = [C.id];
    C.allies = [A.id];
    startWar(A, B, 0);
    A.aims[B.id] = 'serment';
    startWar(C, B, 0);
    expect(C.aims[B.id]).toBe('aide');
    expect(conquestFor(p, C, B)).toBe(A);
    expect(conquestFor(p, A, B)).toBe(A);
    // Une alliée qui a ses propres raisons garde ce qu'elle prend.
    C.aims[B.id] = 'terres';
    expect(conquestFor(p, C, B)).toBe(C);
    C.aims[B.id] = 'aide';
    dailyConcert(p, sim.world, sim.rng, sim.chronicle, DAY, 1);
    A.tally[B.id] = 3;
    submit(p, B, conquestFor(p, C, B), 'conquête', 30 * DAY);
    expect(B.overlord).toBe(A.id);
    expect(atWar(C, B) || atWar(A, B)).toBe(false);
    dailyConcert(p, sim.world, sim.rng, sim.chronicle, 31 * DAY, 31);
    expect(said(f)).not.toContain('toute en miroirs');
  });

  it('quand deux grandes s’en veulent, elles arment les ennemis des autres', () => {
    const f = world(), { p, A, B, C } = f;
    month(f, 0);
    const r = pair(f), D = p.tribes[p.tribes.length] = Object.assign(Object.create(Object.getPrototypeOf(C)), structuredClone({ ...C }), { id: 3, name: 'Dolbar', city: '' }) as Tribe;
    p.members[D.id] = [];
    startWar(C, D, 0);
    C.relations[A.id] = D.relations[B.id] = 0.8;
    C.relations[B.id] = D.relations[A.id] = -0.4;
    r.heat = 0.9;
    r.until = -1;
    r.last = 1e9;
    const guns = A.modern.stock.armes;
    for (let k = 1; k < 60 && r.lent < 0; k++) (r.heat = 0.9), month(f, k * 30 * DAY);
    expect(r.lent).toBeGreaterThan(0);
    expect(A.modern.stock.armes).toBeLessThan(guns);
    expect(C.kit.muskets).toBeGreaterThan(0);
    expect(C.memory[A.id].some((m) => m.key === 'aide')).toBe(true);
  });

  it('la page des puissances et la sauvegarde montrent la même chose', () => {
    const f = world();
    month(f, 0);
    const r = pair(f);
    r.heat = 0.6;
    r.why = ['mines', 'armes'];
    r.crisis = { kind: 'match', by: f.A.id, stake: { id: -1, what: '' }, since: 0, end: 12 * DAY };
    r.past.push({ what: 'cargo', tick: 0, how: 'accord', won: -1 });
    const { sim } = loadSim(saveSim(f.sim)), v = packPeople(sim.people, 0), html = powersPage({ v, tick: 0, t: v.tribes[f.A.id] });
    expect(concertView(sim.people, 0).pairs).toHaveLength(1);
    expect(html).toContain('Le but refusé');
    expect(html).toContain('affaire réglée à l’amiable');
    expect(html).not.toMatch(/undefined|NaN/);
    expect(v.tribes[f.A.id].ties.find((t) => t.id === f.B.id)!.status).toBe('rivale');
    // Une planète d'avant, qui n'en a jamais entendu parler.
    delete (f.sim.people as unknown as Record<string, unknown>).concert;
    for (const t of f.p.tribes) delete (t.modern as unknown as Record<string, unknown>).flag;
    const old = loadSim(saveSim(f.sim)).sim;
    expect(old.people.concert.pairs).toEqual([]);
    expect(old.people.tribes[f.A.id].modern.flag).toBe(0);
  });
});

describe('une armée qui prend l’avion', () => {
  it('ne part que s’il y a une piste, des appareils et de l’essence, et seulement pour aller loin', () => {
    const f = world(), { p, A, B, sim } = f;
    expect(airlifts(A)).toBe(false);
    A.modern.reach = REACH.avion;
    expect(airlifts(A)).toBe(true);
    expect(routeTo(p, sim.world, A, B)!.path.some((s) => s.air)).toBe(false);
    B.campX = (A.campX + 45) % sim.world.width;
    const way = routeTo(p, sim.world, A, B)!;
    expect(way.path.filter((s) => s.air)).toHaveLength(1);
    expect(way.days).toBeLessThan(3);
    A.modern.stock.carburant = 0;
    expect(routeTo(p, sim.world, A, B)?.path.some((s) => s.air) ?? false).toBe(false);
  });

  it('se pose près de la ville, et l’on voit les avions sur la carte', () => {
    const f = world(), { p, A, B, sim } = f;
    A.modern.reach = REACH.avion;
    B.campX = (A.campX + 45) % sim.world.width;
    startWar(A, B, 0);
    A.grain = 1e5;
    A.lastRaid = -1e9;
    for (const i of p.members[A.id]) (p.caution[i] = 0), (p.x[i] = A.campX), (p.y[i] = A.campY);
    let flew = false, landed = false;
    let k = 0;
    f.days(400, () => {
      k++;
      const a = p.armies.find((o) => o.tribe === A.id && o.state !== 'garnison');
      if (a?.air && !flew) {
        const v = packPeople(p, k);
        const seen = warFlights(v, sim.world.width, 0, k + 0.5);
        if (v.armies.find((o) => o.id === a.id)!.air) (flew = true), expect(seen.length).toBeGreaterThan(0);
      }
      if (a?.air && a.state !== 'marche') landed = true;
      return landed;
    });
    expect(said(f)).toContain('moteurs tournants');
    expect(flew).toBe(true);
    expect(landed).toBe(true);
  });
});

describe('les villes qui veulent leur nom sur la carte', () => {
  const held = () => {
    const f = world();
    submit(f.p, f.B, f.A, 'conquête', 0);
    f.B.modern.fx.nouvelles = 1;
    return f;
  };
  it('l’idée monte avec ce qu’on lit et ce qu’on paie, et retombe quand on ne fait plus qu’un', () => {
    const f = held(), { p, B, sim } = f, months = (n: number) => {
      for (let k = 0; k < n; k++) dreams(p, B, sim.rng, sim.chronicle, k * 30 * DAY);
      return B.modern.flag;
    };
    const quiet = months(6);
    B.modern.flag = 0;
    B.strain = 0.8;
    const angry = months(6);
    expect(angry).toBeGreaterThan(1.3 * quiet);
    B.blend = 1;
    B.strain = 0;
    B.modern.flag = 0.5;
    expect(months(12)).toBeLessThan(0.5 + 6 * quiet);
  });

  it('on lui rend ses clefs, ou elle les prend', () => {
    const end = (generous: number, caution: number) => {
      const f = held(), { p, A, B, sim } = f;
      for (const i of p.members[A.id]) (p.generosity[i] = generous), (p.caution[i] = caution);
      A.crisis = generous;
      B.modern.flag = 1;
      let k = 0;
      while (B.overlord >= 0 && k < 100) dreams(p, B, sim.rng, sim.chronicle, k++ * 30 * DAY);
      return f;
    };
    const kind = end(1, 1);
    expect(kind.B.overlord).toBe(-1);
    expect(allied(kind.A, kind.B)).toBe(true);
    expect(atWar(kind.A, kind.B)).toBe(false);
    const hard = end(0, 0);
    expect(hard.B.overlord).toBe(-1);
    expect(allied(hard.A, hard.B)).toBe(false);
    expect(said(hard)).toContain('rompt avec');
  });
});
