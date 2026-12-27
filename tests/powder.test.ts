import { describe, expect, it } from 'vitest';
import { Action, type PeopleView } from '../src/agents/people';
import { INVENTIONS, inventHour } from '../src/mind/inventions';
import { catchUpArms } from '../src/modern/catchup';
import { TECH_IDS, type TechId } from '../src/modern/ids';
import { TECHS } from '../src/modern/techs';
import { ArmyTracker } from '../src/render/armies';
import { PIECES, armsWanted, dailyArms } from '../src/society/arms';
import { Job } from '../src/society/trades';
import { front } from './front';

describe('de la poudre aux régiments', () => {
  it('aucune technologie n’attend un savoir qui ne naîtrait que sur un champ de bataille', () => {
    // Longtemps, le fusil a attendu la pique, et la pique une charge de chevaliers que personne n'a jamais vue : pas un régiment sur aucune planète.
    const def = new Map(INVENTIONS.map((d) => [d.id as string, d])), fight = ['Fight', 'Defend', 'Besiege', 'Raid'];
    const peaceful = (id: string): boolean => {
      const d = def.get(id);
      return !!d && d.during.some((a) => !fight.includes(a as string)) && d.needs.every((n) => !def.has(n) || peaceful(n));
    };
    for (const id of TECH_IDS) for (const f of TECHS[id].found ?? []) expect(peaceful(f), `${id} attend ${f}`).toBe(true);
  });

  it('un soldat d’une ville qui craint les chevaux du voisin invente la pique sans attendre la charge', () => {
    const { sim, p, A, B } = front(80, 60), i = p.members[A.id][0], learn = () => {
      p.know.pike[i] = 0;
      let k = 0;
      for (; k < 2e6 && p.know.pike[i] < 0.3; k += 24) inventHour(p, i, Action.Work, A, sim.world, sim.climate, 0, sim.rng, sim.chronicle, k, 24);
      return p.know.pike[i] >= 0.3;
    };
    p.know.spear[i] = p.know.iron[i] = 1;
    Object.assign(A, { city: 'Port', age: 8 });
    B.horses = 0;
    p.job[i] = Job.Soldier;
    expect(learn()).toBe(false);
    B.horses = 12;
    p.job[i] = Job.Smith;
    expect(learn()).toBe(false);
    p.job[i] = Job.Soldier;
    expect(learn()).toBe(true);
    expect(A.found).toContain('pike');
  });

  it('avec les fusils, les vieilles armes ne se refont plus et finissent à la ferraille', () => {
    const { sim, p, A } = front(200, 40);
    A.found.push('iron', 'cord', 'bow', 'wheel', 'horse', 'crossbow', 'mail', 'powder', 'matchlock');
    A.herd = 200;
    A.horses = 40;
    A.levy = 0.1;
    A.city = 'Port';
    for (const i of p.members[A.id]) p.know.bow[i] = p.know.spear[i] = 1;
    const at = (age: number) => ((A.age = age), armsWanted(p, A, 0));
    const [then, renaissance, science, lights] = [8, 9, 10, 11].map(at);
    expect(Math.min(then.bows, then.slings, then.shields, then.chariots, then.crossbows)).toBeGreaterThan(0);
    expect(renaissance.slings + renaissance.chariots).toBe(0);
    expect(renaissance.bows).toBeGreaterThan(0);
    expect(science.bows).toBeLessThan(renaissance.bows);
    expect(science.shields + science.crossbows).toBe(0);
    expect(lights.bows).toBe(0);
    expect(science.arquebuses).toBeGreaterThan(renaissance.arquebuses);
    // Deux saisons plus tard, il n'en reste rien ; et rien ne descend sous zéro.
    Object.assign(A.kit, { slings: 20, chariots: 6, crossbows: 15, shields: 60 });
    for (let d = 0; d < 720; d++) dailyArms(p, sim.rng, sim.chronicle, d * 24, d);
    expect(A.kit.slings + A.kit.chariots + A.kit.crossbows + A.kit.shields).toBeLessThan(3);
    for (const k of PIECES) expect(A.kit[k]).toBeGreaterThanOrEqual(0);
    // Sans la poudre, rien ne change : l'arc reste l'arme de loin.
    A.found = A.found.filter((f) => f !== 'matchlock');
    expect(at(10).bows).toBeGreaterThan(0);
  });

  it('une planète d’avant reçoit ce que son âge savait déjà, sans le raconter, et une seule fois', () => {
    const { p, A, B, C, sim } = front(120, 120);
    const know = (t: typeof A, age: number, upTo: number) => {
      t.modern.open = true;
      t.age = age;
      for (const id of TECH_IDS) if (TECHS[id].era <= upTo && TECHS[id].field !== 'armée') (t.modern.known[id] = 1), (t.modern.at[id] = TECHS[id].era * 1000);
    };
    know(A, 13, 13);
    know(B, 11, 11);
    const said = sim.chronicle.events.length, has = (t: typeof A, id: TechId) => t.modern.known[id] !== undefined;
    catchUpArms(p, 99_999);
    expect(has(A, 'platine') && has(A, 'regiments') && has(A, 'fusilraye')).toBe(true);
    expect(A.modern.at.platine).toBe(10_000);
    // Rien de ce que l'on cherche encore à son âge.
    for (const t of [A, B]) for (const id of TECH_IDS) if (TECHS[id].field === 'armée' && TECHS[id].era >= t.age) expect(has(t, id), id).toBe(false);
    expect(has(B, 'platine')).toBe(true);
    expect(has(B, 'fusilraye')).toBe(false);
    expect(has(C, 'platine')).toBe(false);
    expect(sim.chronicle.events.length).toBe(said);
    // Une planète qui sait déjà n'est plus touchée.
    delete B.modern.known.platine;
    catchUpArms(p, 99_999);
    expect(has(B, 'platine')).toBe(false);
    // Et une planète jeune cherche seule.
    A.age = B.age = 10;
    A.modern.known = {};
    B.modern.known = {};
    catchUpArms(p, 99_999);
    expect(has(A, 'platine')).toBe(false);
  });

  it('les tentes d’une armée débarquée restent sur la plage', () => {
    const t = new ArmyTracker();
    const army = { id: 1, tribe: 0, enemy: 1, target: 1, aid: false, state: 'siège', x: 10, y: 10, men: 60, mounted: 0, captain: 'Nou', food: 20, days: 1, fleet: [], sail: false, ram: true, engine: false, guns: 0, dress: '', park: { guns: 0, tanks: 0, planes: 0, drones: 0 }, steam: false, dug: false, ahead: [] };
    t.update({ armies: [army], battles: [] } as unknown as PeopleView, 1, 0, 0, 16, 512, 504);
    const tribes = [{ campX: 0, campY: 0 }, { campX: 10.7, campY: 10 }] as never, sea = (x: number) => x < 10;
    const dry = t.camps(tribes), wet = t.camps(tribes, sea);
    expect(dry.some((c) => c.x < 10)).toBe(true);
    expect(wet.some((c) => c.x < 10)).toBe(false);
    const tents = (l: typeof dry) => l.filter((c) => c.kind === 'tente').length;
    expect(tents(wet)).toBe(tents(dry));
  });
});
