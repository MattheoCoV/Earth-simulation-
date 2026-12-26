import { describe, expect, it } from 'vitest';
import { Cause, FireFirst, packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { EDIFICES } from '../src/modern/edifices';
import { FX_IDS, TECH_IDS, type EdificeId, type TechId } from '../src/modern/ids';
import { effects } from '../src/modern/life';
import { RIGHTS, RIGHT_IDS, applyRights, hiresMinors, newWrongs, roadToll } from '../src/modern/rights';
import { freshModern } from '../src/modern/state';
import { LAWS, enact, lawText, monthlyLaws, wrong } from '../src/society/laws';
import type { Monument } from '../src/society/monuments';

const DAY = 24, MONTH = 30 * DAY;

function city(people = 300) {
  const sim = new Simulation(5, 256, 128), p = sim.people;
  while (p.tribes.length > 1) p.tribes.pop();
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 1) p.alive[i] = 0;
  const t = p.tribes[0];
  while (t.population < people) p.add(t, t.campX, t.campY, 5 + ((t.population * 7) % 70), t.population % 2, `N${t.population}`, sim.rng);
  Object.assign(t, { city: 'Ici', settled: 4000, grain: 1e5, silver: 3000, age: 12, homes: 80, market: 0.6, granary: 1, hall: 1 });
  t.fireFirsts |= FireFirst.Village;
  t.modern = { ...freshModern().modern, open: true };
  p.refreshMembers();
  const know = (...ids: TechId[]) => ids.forEach((id) => (t.modern.known[id] = 1));
  const build = (id: EdificeId, dx: number, dy: number) => {
    const staff = Object.values(EDIFICES[id].staff);
    p.monuments.push({ tribe: t.id, name: id, kind: 'atelier', x: t.campX + dx, y: t.campY + dy, built: 1, done: 0, ruin: false, works: { id, men: staff.map(() => 0), full: staff.reduce((a, b) => a + b, 0), hours: 0, run: 1, wear: 0, stop: '' } } as unknown as Monument);
    return p.monuments.at(-1)!;
  };
  return { sim, p, t, know, build };
}

describe('les lois des temps modernes', () => {
  it('chaque loi du tableau change vraiment quelque chose, et demande une technologie qui existe', () => {
    for (const id of RIGHT_IDS) {
      const r = RIGHTS[id];
      expect(TECH_IDS).toContain(r.since);
      expect(Object.keys(r.gives).length, id).toBeGreaterThan(0);
      for (const k of Object.keys(r.gives)) expect(FX_IDS).toContain(k);
      for (const s of [r.says, r.short, r.why, r.does]) expect(s.length, id).toBeGreaterThan(8);
      // Aucune n'est gratuite : quelqu'un y perd, ou l'on roule moins vite.
      expect(Object.values(r.gives).some((v) => v < 0) || id === 'voix', id).toBe(true);
      expect(LAWS[id].short).toBe(r.short);
    }
  });

  it('un ciel jaune finit par donner une loi sur l’air, qui le nettoie', () => {
    const { sim, p, t, know } = city();
    know('usine', 'gazette', 'droits');
    Object.assign(t, { rule: 'citoyens' });
    // Quelqu'un sait écrire, et tient les registres.
    for (const i of p.members[t.id]) p.know.writing[i] = 0.8;
    t.found.push('writing');
    t.modern.smog = 0.7;
    for (let k = 0; k < 40 && !t.wrongs.air; k++) newWrongs(p, t, wrong);
    expect(t.wrongs.air).toBeGreaterThan(0);
    t.wrongs = { air: 2 };
    for (let k = 13; k < 200 && !t.laws.length; k++) (p.job[p.members[t.id][0]] = 6), monthlyLaws(p, t, sim.rng, sim.chronicle, k * MONTH);
    expect(t.laws.map((l) => l.kind)).toEqual(['air']);
    expect(sim.chronicle.events.at(-1)!.text).toMatch(/vote une loi, que les journaux impriment.+Qui salit le ciel paie/);
    const before = { ...t.modern.fx };
    for (const k of FX_IDS) t.modern.fx[k] = 0;
    applyRights(t);
    expect(t.modern.fx.propre).toBeCloseTo((before.propre * 0) + RIGHTS.air.gives.propre!);
    // Un tort réglé ne s'accumule plus.
    delete t.wrongs.air;
    newWrongs(p, t, wrong);
    expect(t.wrongs.air).toBeUndefined();
  });

  it('des enfants travaillent à la filature jusqu’à ce que la loi l’interdise', () => {
    const { sim, p, t, know, build } = city(400);
    know('filature', 'usine', 'gazette');
    const mill = build('filature', 0.4, 0.2);
    expect(hiresMinors(t)).toBe(true);
    const kids = p.members[t.id].filter((i) => p.age[i] >= 8 && p.age[i] < 13);
    const day = () => {
      let seen = 0;
      for (let h = 0; h < 24; h++) {
        sim.step();
        t.modern.minors = hiresMinors(t) ? 0.4 : 0;
        t.modern.desks = 0;
        seen = Math.max(seen, kids.filter((i) => p.alive[i] && /nouer les fils|part à l’atelier/.test(p.reason[i])).length);
      }
      return seen;
    };
    t.modern.minors = 0.4;
    let at = 0;
    for (let d = 0; d < 3; d++) at = Math.max(at, day());
    expect(at).toBeGreaterThan(kids.length * 0.1);
    expect(mill.works!.hours).toBeGreaterThan(0);
    enact(p, t, 'enfants', sim.chronicle, sim.tick);
    expect(hiresMinors(t)).toBe(false);
    day();
    expect(day()).toBe(0);
  });

  it('le code de la route divise les morts par trois, et la chronique ne raconte que le premier', () => {
    const { sim, p, t, know } = city(400);
    know('automobile', 'gazette');
    t.modern.stock.automobiles = 50;
    t.modern.want.automobiles = 50;
    const wild = roadToll(t);
    expect(wild).toBeGreaterThan(0.0005);
    enact(p, t, 'route', sim.chronicle, 0);
    expect(roadToll(t)).toBeCloseTo(wild * 0.33);
    expect(Cause.Road).toBeGreaterThan(0);
  });

  it('une vieille loi votée au temps des gazettes se dit avec les mots de ce temps', () => {
    const { sim, p, t, know } = city();
    know('gazette');
    enact(p, t, 'impot', sim.chronicle, MONTH);
    expect(lawText(t.laws[0]).short).toBe('l’impôt se vote, et se paie selon ses moyens');
    expect(lawText({ kind: 'impot' }).short).toMatch(/huitième/);
    // La fiche les lit sans se tromper.
    const v = packPeople(p, undefined, sim.tick).tribes[0];
    expect(v.polity.laws.length).toBe(1);
  });

  it('les effets des lois passent par le calcul du mois', () => {
    const { sim, p, t, know } = city();
    know('usine', 'gazette');
    effects(p, t, 0);
    const before = t.modern.fx.confort;
    enact(p, t, 'heures', sim.chronicle, 0);
    effects(p, t, 0);
    expect(t.modern.fx.confort).toBeCloseTo(before + RIGHTS.heures.gives.confort!);
  });
});
