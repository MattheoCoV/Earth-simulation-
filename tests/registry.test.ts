import { describe, expect, it } from 'vitest';
import type { People, Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { Chronicle } from '../src/events/chronicle';
import { customOf, dailyRegistry, fuse, isFamilyName, registered } from '../src/modern/registry';
import { dailyNicknames, firstName } from '../src/society/nicknames';

const YEAR = 360 * 24;
/** Une petite ville où les droits de chacun sont entrés dans la vie : trois générations, et quelques surnoms. */
function town() {
  const sim = new Simulation(5, 128, 64), p = sim.people, t = p.tribes[0], rng = new Rng(5);
  sim.step();
  const old: number[] = [], grown: number[] = [], small: number[] = [];
  for (let k = 0; k < 40; k++) old.push(p.add(t, t.campX, t.campY, 60, k % 2, `Vieux${k}`, rng));
  for (let k = 0; k < 40; k++) {
    const i = p.add(t, t.campX, t.campY, 32, k % 2, `Fils${k}`, rng);
    (p.mother[i] = old[k - (k % 2)]), (p.father[i] = old[k - (k % 2) + 1]);
    grown.push(i);
  }
  for (let k = 0; k < 40; k++) {
    const i = p.add(t, t.campX, t.campY, 6, k % 2, `Petit${k}`, rng);
    (p.mother[i] = grown[k - (k % 2)]), (p.father[i] = grown[(k - (k % 2) + 3) % 40]);
    small.push(i);
  }
  t.city = 'Brolgat';
  t.modern.open = true;
  t.modern.known.droits = 1;
  p.refreshMembers();
  return { sim, p, t, old, grown, small };
}
const surname = (p: People, i: number) => p.names[i].slice(p.names[i].indexOf(' ') + 1);
function years(p: People, t: Tribe, chronicle: Chronicle, from: number, days: number): void {
  for (let d = 0; d < days; d++) dailyRegistry(p, t, chronicle, from + d * 24, d);
}

describe('L’état civil', () => {
  it('écrit les surnoms comme on les entend', () => {
    expect(['le Jeune', 'la Rousse', 'l’Ours', 'des Champs', 'du Pont', 'Nez-au-Vent', 'Pas-à-Pas', 'À-Quoi-Bon'].map(fuse)).toEqual(['Lejeune', 'Larousse', 'Lours', 'Deschamps', 'Dupont', 'Nezauvent', 'Pasapas', 'Aquoibon']);
  });

  it('donne un nom de famille à chacun en un an, le même pour toute une famille, et le garde pour toujours', () => {
    const { p, t, old, grown, small } = town(), chronicle = new Chronicle(), first = p.names.map(firstName);
    p.names[old[3]] += ' le Jeune';
    p.byname[old[3]] = 'quelqu’un de plus âgé porte déjà ce nom';
    p.alive[old[4]] = p.alive[old[5]] = 0;
    years(p, t, chronicle, YEAR, 60);
    expect(t.modern.registry.share).toBeLessThan(0.7);
    years(p, t, chronicle, YEAR, 400);
    expect(t.modern.registry.share).toBe(1);
    const line = (i: number) => (customOf(t).mother ? p.mother[i] : p.father[i]);
    for (const i of [...grown, ...small]) if (t.ruler !== i) expect(surname(p, i)).toBe(surname(p, line(i)));
    for (const i of [...old, ...grown, ...small]) if (p.alive[i]) (expect(isFamilyName(p.byname[i])).toBe(true), expect(firstName(p.names[i])).toBe(first[i]), expect(surname(p, i)).not.toBe(first[i]));
    // Deux enfants d'un même mort portent le même nom.
    expect(surname(p, grown[4])).toBe(surname(p, grown[5]));
    const before = [...p.names];
    years(p, t, chronicle, 3 * YEAR, 60);
    dailyNicknames(p, chronicle, 3 * YEAR, 0);
    expect(p.names).toEqual(before);
    expect(chronicle.events.length).toBe(1);
    expect(t.modern.registry.top[0][1]).toBeGreaterThan(1);
  });

  it('ne commence pas avant les droits de chacun, et sert à quelque chose', () => {
    const { p, t } = town(), chronicle = new Chronicle(), before = [...p.names];
    t.modern.known.droits = 0.1;
    years(p, t, chronicle, YEAR, 60);
    expect(p.names).toEqual(before);
    const tax = t.modern.fx.tresor;
    registered(t);
    expect(t.modern.fx.tresor).toBe(tax);
    t.modern.registry.share = 1;
    registered(t);
    expect(t.modern.fx.tresor).toBeGreaterThan(tax);
  });

  it('se garde, et une vieille planète sans registre s’ouvre', () => {
    const { sim, p, t } = town();
    years(p, t, new Chronicle(), YEAR, 400);
    const again = (loadSim(saveSim(sim, {})) as { sim: Simulation }).sim;
    expect(again.people.names.slice(0, p.count)).toEqual(p.names.slice(0, p.count));
    expect(again.people.tribes[0].modern.registry).toEqual(t.modern.registry);
    delete (t.modern as { registry?: unknown }).registry;
    expect((loadSim(saveSim(sim, {})) as { sim: Simulation }).sim.people.tribes[0].modern.registry).toEqual({ since: -1, share: 0, top: [] });
  });
});

describe('Les surnoms d’une grande ville', () => {
  it('ne se répètent plus par centaines', () => {
    const { p, t } = town(), rng = new Rng(8);
    t.modern.open = false;
    for (let k = 0; k < 600; k++) p.add(t, t.campX, t.campY, 25, k % 2, `Nom${k % 40}`, rng);
    p.refreshMembers();
    for (let m = 0; m < 24; m++) for (let day = 0; day < 30; day++) dailyNicknames(p, new Chronicle(), 1e6 + m * 720, day + m * 30);
    const by = new Map<string, number>();
    let n = 0;
    for (const i of p.members[t.id]) if (p.byname[i]) n++, by.set(surname(p, i), (by.get(surname(p, i)) ?? 0) + 1);
    expect(n).toBeGreaterThan(200);
    expect(by.size).toBeGreaterThan(40);
    expect(Math.max(...by.values())).toBeLessThan(n * 0.08);
  });
});
