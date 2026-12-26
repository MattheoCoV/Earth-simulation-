import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { decode, encode, loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { nextAge } from '../src/mind/inventions';
import { KNOWS } from '../src/mind/learning';
import { abroad, latecomer } from '../src/modern/abroad';
import { EDIFICES } from '../src/modern/edifices';
import { FIRST_ERA } from '../src/modern/eras';
import type { EdificeId, TechId } from '../src/modern/ids';
import { appetite, consume, employ, produce, workShift } from '../src/modern/industry';
import { dailyModern } from '../src/modern/life';
import { missingFor, research, TEMPO } from '../src/modern/research';
import { buildingsOf, craftOf, freshModern, useOf, type Building } from '../src/modern/state';
import { TECHS } from '../src/modern/techs';
import { begin, have, wreck } from '../src/modern/yards';
import { PULLS, TECH_IDS } from '../src/modern/ids';
import { Job } from '../src/society/trades';
import { waterways } from '../src/world/waterways';

const MONTH = 30 * 24;
const calm = Object.fromEntries(PULLS.map((k) => [k, 0.4])) as Record<(typeof PULLS)[number], number>;

/** Une ville de la Renaissance, avec ses savants, ses réserves et du fer à portée. */
function town(seed = 5, people = 260) {
  const sim = new Simulation(seed, 256, 128), p = sim.people, { world } = sim, W = world.width, water = waterways(world);
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 1) p.alive[i] = 0;
  while (p.tribes.length > 1) p.tribes.pop();
  const [t] = p.tribes;
  let home: [number, number] | null = null;
  for (let i = W * 40; i < W * 90 && !home; i++) if (world.elevation[i] >= 0 && world.plants[i] > 80) home = water.campSpot(i);
  if (!home) throw new Error('pas de place');
  [t.campX, t.campY] = home;
  while (t.population < people) p.add(t, home[0], home[1], 18 + (t.population % 40), t.population % 2, `Nou${t.population}`, sim.rng);
  t.fireFirsts |= 0xffff;
  t.found.push('press', 'glasses', 'spyglass', 'clock', 'weave', 'musket', 'wheellock', 'pike', 'rotation', 'iron', 'powder', 'compass', 'writing');
  t.lodes.push('iron');
  Object.assign(t, { city: 'Essai', age: 9, grain: 1e5, wood: 5000, stone: 5000, tools: 100, silver: 5000, capacity: 800, school: 1 });
  t.ores.iron = 2000;
  Object.assign(t.arts, { ciel: 1, nombres: 1, corps: 1, terre: 1 });
  p.refreshMembers();
  for (const i of p.members[t.id]) (p.x[i] = home[0]), (p.y[i] = home[1]), (p.health[i] = 1), (p.know.writing[i] = i % 2 ? 1 : KNOWS / 2);
  for (const i of p.members[t.id].slice(0, 10)) p.job[i] = Job.Scholar;
  return { sim, p, world, t };
}
type Town = ReturnType<typeof town>;

const teach = (t: Tribe, use: number, ...ids: TechId[]) => {
  t.modern.open = true;
  for (const id of ids) t.modern.known[id] = use;
};
/** Un bâtiment debout, tout neuf. */
function build({ p, world, t }: Town, id: EdificeId): Building {
  const b = begin(p, world, t, id, null, 0);
  if (!b) throw new Error(`pas de terrain pour ${id}`);
  b.built = 1;
  return b;
}
/** Un mois de travail : on embauche, on vient tous les jours, on compte à la fin. */
function month(s: Town, k = 1) {
  const { p, t, world, sim } = s;
  employ(p, t, 0);
  for (const i of p.members[t.id]) if (p.job[i] === Job.Worker) workShift(p, i, 11 * 30);
  produce(p, world, t, sim.chronicle, k * MONTH);
  consume(t);
}

describe('chercher', () => {
  it('sans ce qu’il faut avant, on ne cherche pas ; avec, on trouve, on le raconte, et l’usage vient peu à peu', () => {
    const { p, t, sim } = town();
    t.modern.open = true;
    expect(missingFor(t, 'gravitation', [])).toContain('la méthode expérimentale');
    expect(missingFor(t, 'methode', [])).toEqual([]);
    const pace = TEMPO.pace;
    TEMPO.pace = 40;
    try {
      for (let k = 1; k < 40 && Object.keys(t.modern.known).length < 9; k++) research(p, t, calm, sim.rng, sim.chronicle, k * MONTH);
    } finally {
      TEMPO.pace = pace;
    }
    const known = Object.keys(t.modern.known) as TechId[];
    expect(known.length).toBeGreaterThanOrEqual(5);
    expect(known).toContain('methode');
    for (const id of known) if (TECHS[id].needs.length) expect(TECHS[id].needs.every((n) => t.modern.at[n]! <= t.modern.at[id]!), id).toBe(true);
    for (const id of known) expect(t.modern.at[id]).toBeGreaterThan(0);
    // Ce que l'on vient d'apprendre n'est pas encore dans les ateliers ; ce que l'on sait depuis longtemps, davantage.
    expect(useOf(t, known[0])).toBeGreaterThan(useOf(t, known[known.length - 1]));
    expect(sim.chronicle.events.length).toBeGreaterThanOrEqual(5);
  });

  it('une ville voisine copie plus vite que celle qui a cherché seule', () => {
    const alone = town(), helped = town(), months = (s: Town, friend: boolean) => {
      const { p, t, sim } = s;
      teach(t, 1, 'methode');
      if (friend) {
        const o = structuredClone({ ...t, modern: { ...freshModern().modern, open: true, known: {} } }) as Tribe;
        o.id = 1;
        o.name = 'Voisine';
        o.modern.known = { methode: 1, gravitation: 1, microscope: 1, vide: 1, pendule: 1, calcul: 1, gazette: 1, actions: 1, manufacture: 1, platine: 1, baionnette: 1, regiments: 1, prairies: 1, ecluses: 1 };
        p.tribes.push(o);
        t.allies.push(1);
      }
      p.members.push([]);
      let k = 1;
      for (; k < 4000 && Object.keys(t.modern.known).length < 4; k++) research(p, t, calm, sim.rng, sim.chronicle, k * MONTH);
      return k;
    };
    expect(months(helped, true)).toBeLessThan(0.7 * months(alone, false));
  });

  it('la première trouvaille ouvre une époque quand la ville s’en sert vraiment', () => {
    const { t } = town();
    expect(nextAge(t)!.name).toBe('Siècle des sciences');
    expect(nextAge(t)!.missing.length).toBeGreaterThan(0);
    teach(t, 1, 'methode', 'gravitation', 'pendule', 'manufacture');
    expect(nextAge(t)!.missing).toEqual([]);
    expect(FIRST_ERA).toBe(10);
  });
});

describe('rattraper', () => {
  /** La même ville, et une voisine qui a cinq âges d'avance. */
  function pair() {
    const s = town(), { p, t } = s;
    const o = structuredClone({ ...t, modern: { ...freshModern().modern, open: true } }) as Tribe;
    Object.assign(o, { id: 1, name: 'Avance', city: 'Avance', age: 14, chief: -1, population: 900, relations: { 0: 0.4 }, allies: [] });
    for (const id of TECH_IDS) if (TECHS[id].era <= 13) o.modern.known[id] = 1;
    p.tribes.push(o);
    p.members[1] = [];
    t.relations[1] = 0.4;
    t.modern.open = true;
    return { ...s, o };
  }

  it('plus le voisin a d’avance, plus vite on copie ce qu’il ne regarde même plus', () => {
    expect(latecomer(0)).toBe(1);
    expect(latecomer(5)).toBeGreaterThan(2);
    const months = (age: number) => {
      const { p, t, o, sim } = pair();
      o.age = age;
      t.allies.push(1);
      let k = 1;
      for (; k < 4000 && Object.keys(t.modern.known).length < 5; k++) research(p, t, calm, sim.rng, sim.chronicle, k * MONTH);
      return k;
    };
    expect(months(15)).toBeLessThan(0.7 * months(10));
  });

  it('des étudiants partent vraiment, vivent là-bas, et rentrent avec de quoi apprendre plus vite', () => {
    const { p, t, o, sim } = pair(), { chronicle, rng } = sim, before = t.population, there = o.population;
    let k = 0;
    while (!t.modern.mission && k < 2000) abroad(p, t, [[o, 0.8]], rng, chronicle, ++k * MONTH);
    const { who, back } = t.modern.mission!;
    expect(who.length).toBeGreaterThanOrEqual(3);
    expect(who.every((i) => p.tribe[i] === 1)).toBe(true);
    expect([t.population, o.population]).toEqual([before - who.length, there + who.length]);
    // L'un d'eux s'est marié là-bas.
    p.partner[who[0]] = who[0];
    // Une planète gardée puis reprise pendant leur absence ne les perd pas.
    const again = loadSim(saveSim(sim)).sim.people.tribes[0].modern;
    expect(again.mission).toEqual(t.modern.mission);
    abroad(p, t, [[o, 0.8]], rng, chronicle, back + 1);
    expect(t.modern.mission).toBeNull();
    const home = who.filter((i) => p.tribe[i] === 0);
    expect(p.tribe[who[0]]).toBe(1);
    expect(home.length).toBeGreaterThanOrEqual(who.length - 2);
    expect(home.every((i) => p.know.writing[i] >= KNOWS)).toBe(true);
    expect(t.modern.tutor).toBeGreaterThan(back + 5 * 12 * MONTH);
    expect(chronicle.events.some((e) => /malles de plans/.test(e.text))).toBe(true);
  });

  it('un traité forcé prend l’argent, monte les gens, et se déchire quand on est devenu fort', () => {
    const { p, t, o, sim } = pair(), { chronicle, rng } = sim;
    t.modern.grip = { by: 1, since: 0 };
    t.modern.sent = 0;
    t.age = 11;
    const [had, his] = [t.silver, o.silver];
    abroad(p, t, [[o, 0.8]], rng, chronicle, MONTH);
    expect(t.silver).toBeLessThan(had);
    expect(o.silver - his).toBeCloseTo(had - t.silver, 5);
    expect(t.grudge).toBeGreaterThan(0);
    expect(t.modern.grip).not.toBeNull();
    t.age = 13;
    abroad(p, t, [[o, 0.8]], rng, chronicle, 72 * MONTH);
    expect(t.modern.grip).toBeNull();
    expect(chronicle.events.some((e) => /déchire le traité/.test(e.text))).toBe(true);
  });
});

describe('fabriquer', () => {
  it('un chantier demande des matières et des bras, et il s’arrête s’il manque de l’un', () => {
    const s = town(), { p, t, world, sim } = s;
    teach(t, 1, 'manufacture');
    const b = begin(p, world, t, 'manufacture', null, 0)!;
    expect(b.built).toBeLessThan(1);
    t.wood = t.stone = 0;
    month(s);
    expect(b.built).toBeLessThan(0.05);
    expect(['bois', 'pierre']).toContain(b.works.stop);
    t.wood = t.stone = 5000;
    let k = 2;
    for (; k < 60 && b.built < 1; k++) month(s, k);
    expect(b.built).toBe(1);
    expect(t.wood).toBeLessThan(5000);
    expect(k).toBeGreaterThan(3);
    expect(sim.chronicle.events.some((e) => /manufacture/i.test(e.text))).toBe(true);
  });

  it('une manufacture emploie des gens, mange des fibres et rend du drap ; sans fibres, elle le dit', () => {
    const s = town(), { p, t } = s;
    teach(t, 1, 'manufacture');
    const b = build(s, 'manufacture');
    t.modern.stock.fibres = 400;
    month(s);
    month(s, 2);
    expect(b.works.men.reduce((x, y) => x + y, 0)).toBeGreaterThan(0);
    expect(t.modern.staff).toBe(p.members[t.id].filter((i) => p.job[i] === Job.Worker).length);
    expect(t.modern.made.drap ?? 0).toBeGreaterThan(0);
    expect(t.modern.stock.fibres).toBeLessThan(400);
    // La laine et le lin de la ville ne suffisent plus à deux cents métiers : l'atelier attend, et l'écrit sur sa porte.
    t.herd = 0;
    let bare = false;
    for (let k = 3; k < 12 && !bare; k++) (t.modern.stock.fibres = 0), (t.modern.stock.drap = 0), month(s, k), (bare = b.works.stop === 'fibres');
    expect(bare).toBe(true);
  });

  it('les chaînes tiennent ensemble : charbon et fer font la fonte, la fonte fait les machines', () => {
    const s = town(7, 420), { t } = s;
    teach(t, 1, 'manufacture', 'coke', 'vapeur', 'usine', 'machinesoutils');
    build(s, 'hautfourneau');
    build(s, 'usine');
    t.modern.stock.charbon = 5000;
    let cast = 0, engines = 0;
    for (let k = 1; k <= 12; k++) {
      month(s, k);
      cast += t.modern.made.fonte ?? 0;
      engines += t.modern.made.machines ?? 0;
    }
    expect(cast).toBeGreaterThan(0);
    expect(engines).toBeGreaterThan(0);
    expect(have(t, 'fer')).toBeLessThan(2000);
    // Plus de charbon : le fourneau s'éteint, et la ville sait pourquoi.
    t.modern.stock.charbon = t.modern.stock.fonte = 0;
    t.modern.known.vapeur = 1;
    let dark = false;
    for (let k = 13; k < 18; k++) (t.modern.stock.charbon = 0), month(s, k), (dark ||= t.modern.lack.includes('charbon'));
    expect(dark).toBe(true);
  });

  it('jamais plus de monde au travail que la ville ne peut en retirer des champs, et chacun à une vraie place', () => {
    const s = town(9, 300), { p, t } = s;
    teach(t, 1, 'manufacture', 'gazette', 'actions', 'regiments');
    for (const id of ['manufacture', 'bourse', 'gazette', 'caserne', 'arsenal'] as EdificeId[]) build(s, id);
    month(s);
    const m = t.modern;
    expect(m.staff).toBeGreaterThan(0);
    expect(m.staff).toBeLessThanOrEqual(m.hands);
    for (const i of p.members[t.id]) if (p.job[i] === Job.Worker) {
      const b = p.monuments[p.bench[i]] as Building;
      expect(b.tribe).toBe(t.id);
      expect(Object.keys(EDIFICES[b.works.id].staff)).toContain(craftOf(p.craft[i]));
      expect(p.age[i]).toBeGreaterThanOrEqual(12);
    }
    for (const b of buildingsOf(p, t)) expect(b.works.men.reduce((x, y) => x + y, 0)).toBeLessThanOrEqual(b.works.full);
  });

  it('un bâtiment détruit devient une carcasse, et ceux qui y travaillaient la relèvent', () => {
    const s = town(), { p, t, sim } = s;
    teach(t, 1, 'manufacture');
    const b = build(s, 'manufacture');
    t.modern.stock.fibres = 400;
    month(s);
    expect(p.members[t.id].some((i) => p.job[i] === Job.Worker)).toBe(true);
    expect(wreck(p, t, 1, sim.rng, sim.chronicle, MONTH, 'sous les obus')).toBe(1);
    expect(b.built).toBeLessThan(0.5);
    expect(sim.chronicle.events.at(-1)!.text).toContain('carcasse');
    // Ceux qui restent relèvent les murs.
    employ(p, t, 0);
    for (const i of p.members[t.id]) if (p.job[i] === Job.Worker) expect(craftOf(p.craft[i])).toBe('batisseur');
  });
});

describe('vivre avec', () => {
  it('rien ne devient négatif ni infini en deux ans de vie moderne', () => {
    const s = town(3, 320), { p, t, world, sim } = s;
    teach(t, 1, 'methode', 'manufacture', 'gazette', 'coke', 'vapeur', 'filature', 'chimie', 'vaccin', 'usine', 'machinesoutils', 'gaz', 'ecole', 'egouts');
    for (let day = 1; day <= 720; day++) {
      for (const i of p.members[t.id]) if (p.job[i] === Job.Worker) workShift(p, i, 11);
      dailyModern(p, world, sim.rng, sim.chronicle, day * 24, day);
    }
    const m = t.modern;
    for (const [k, v] of Object.entries(m.stock)) expect(Number.isFinite(v) && v >= 0, k).toBe(true);
    for (const v of [t.ores.iron, t.wood, t.stone, t.grain, t.tools, t.silver, m.level, m.smog]) expect(Number.isFinite(v) && v >= 0).toBe(true);
    expect(m.smog).toBeLessThanOrEqual(1);
    expect(buildingsOf(p, t).length).toBeGreaterThan(1);
    // Et la page peut tout afficher.
    const view = packPeople(p, 1, 720 * 24).tribes[0].modern;
    expect(view.open).toBe(true);
    expect(view.known.manufacture).toBe(1);
    expect(JSON.stringify(view)).not.toContain('null');
  });

  it('l’envie d’une chose vient avec elle, et s’en va quand mieux arrive', () => {
    const { t } = town();
    t.modern.open = true;
    expect(appetite(t, 'gaz')).toBe(0);
    teach(t, 1, 'gaz');
    expect(appetite(t, 'gaz')).toBeGreaterThan(0.5);
    teach(t, 1, 'gratteciel');
    expect(appetite(t, 'gaz')).toBeLessThan(0.3);
  });
});

describe('les vieilles planètes', () => {
  it('une planète d’avant les temps modernes se recharge, et peut y entrer', () => {
    const s = town(11, 120), { sim, p, t } = s;
    // On retire tout ce que cette mise à jour a ajouté, comme dans un fichier de la semaine d'avant.
    const raw = decode(saveSim(sim, null)) as { sim: { people: Record<string, unknown> & { tribes: Record<string, unknown>[] } } };
    const old = raw.sim.people;
    for (const k of ['craft', 'bench', 'lines', 'carbon', 'raids', 'blasts', 'toll', 'nations']) {
      expect(k in old, k).toBe(true);
      delete old[k];
    }
    for (const o of old.tribes) delete o.modern;
    const back = loadSim(encode(raw)).sim, q = back.people, T = q.tribes[0];
    expect(T.modern).toEqual(freshModern().modern);
    expect(q.craft).toHaveLength(q.capacity);
    expect(q.bench).toHaveLength(q.capacity);
    expect(q.lines).toEqual([]);
    expect(q.nations).toBe(-1);
    expect(T.population).toBe(t.population);
    for (let k = 0; k < 24 * 5; k++) back.step();
    expect(q.population).toBeGreaterThan(0);
    void p;
  }, 60_000);

  it('une ville moderne se retrouve telle quelle', () => {
    const s = town(5, 260), { sim, t } = s;
    teach(t, 0.7, 'methode', 'manufacture');
    build(s, 'manufacture');
    t.modern.stock.fibres = 77;
    month(s);
    const again = loadSim(saveSim(sim, null)).sim.people, T = again.tribes[0];
    expect(T.modern).toEqual(t.modern);
    expect(buildingsOf(again, T).map((b) => [b.works.id, b.works.men])).toEqual(buildingsOf(s.p, t).map((b) => [b.works.id, b.works.men]));
    expect(again.members[T.id].filter((i) => again.job[i] === Job.Worker).length).toBe(t.modern.staff);
  });
});
