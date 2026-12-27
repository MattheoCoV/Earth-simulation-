import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { homesNeeded, roofless } from '../src/society/homes';
import { SUBURB_FORMS } from '../src/society/monuments';
import { Job } from '../src/society/trades';
import { type Better, burnBetter, dailyUpgrades, raiseBetter, stout } from '../src/society/upgrades';
import { dailySuburb } from '../src/society/suburb';
import { beginWork, hasWork, raiseWork, yardWaits, type SuburbKind } from '../src/society/works';
import { building } from '../src/render/buildings';
import { SUBURB } from '../src/render/suburb-shapes';
import { TOWN_KINDS, homeKind } from '../src/render/town-shapes';
import { villagePlan, wallParts } from '../src/render/village';
import { waterways } from '../src/world/waterways';

/** Une cité marchande de 200 habitants, bien nourrie. */
function city() {
  const sim = new Simulation(7), p = sim.people, t = p.tribes[1];
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const o of p.tribes) (o.population = 0), (o.chief = o.ruler = -1);
  for (let j = 0; j < 200; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${j}`, new Rng(j + 1));
  t.fireFirsts |= FireFirst.Village;
  t.granary = t.hall = t.wall = 1;
  t.homes = 40;
  t.solid = 0;
  t.grain = 60 * 200;
  t.found = ['horse', 'iron', 'windmill', 'rotation', 'trebuchet', 'wheel'];
  t.market = 0.6;
  t.city = 'Essai';
  t.guilds = [Job.Potter, Job.Smith];
  p.refreshMembers();
  p.members[t.id].slice(1, 7).forEach((i) => (p.job[i] = Job.Merchant));
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const day = (d: number) => dailyUpgrades(p, sim.rng, d * 24, d);
  const work = (n: number) => { for (let k = 0; k < n; k++) raiseBetter(p, t, sim.chronicle, k); };
  return { sim, p, t, told, day, work };
}

describe('refaire en mieux', () => {
  it('les maisons se refont une par une, puis montent, et logent plus de monde', () => {
    const { p, t, told, work } = city();
    t.better = 'maisons';
    work(50000);
    expect(t.solid).toBeGreaterThan(5);
    expect(t.solid).toBeLessThan(15);
    expect(t.storeys).toBe(0);
    for (let k = 0; k < 60 && t.better; k++) work(50000);
    expect(t.better).toBe('');
    expect(t.solid).toBeGreaterThanOrEqual(40);
    expect(t.storeys).toBeGreaterThan(10);
    expect(t.mansions).toBeGreaterThan(0);
    expect(told('La place manque')).toBe(true);
    expect(told('ni terre ni titre')).toBe(true);
    expect(homesNeeded(t)).toBeLessThan(40);
    expect(roofless(t)).toBe(0);
    const v = packPeople(p).tribes[t.id], kinds = new Set(Array.from({ length: 40 }, (_, n) => homeKind(v, n)));
    expect(kinds).toContain('etage');
    expect(kinds).toContain('hotel');
  });

  it('une maison refaite ne redevient jamais ce qu’elle était', () => {
    const at = (solid: number, storeys: number) => Array.from({ length: 60 }, (_, n) => ['village', 'cite', 'etage'].indexOf(homeKind({ id: 3, village: true, better: { solid, storeys, mansions: 0 } }, n)));
    let before = at(0, 0);
    for (let k = 1; k <= 60; k++) {
      const now = at(k, k >> 1);
      now.forEach((v, n) => expect(v).toBeGreaterThanOrEqual(before[n]));
      before = now;
    }
    expect(Math.min(...before)).toBeGreaterThan(0);
  });

  it('le rempart devient muraille, avec des tours et une porte, et tombe avec lui', () => {
    const { sim, p, t, told, work, day } = city();
    const plan = villagePlan(packPeople(p).tribes[t.id], waterways(sim.world));
    // De bois d'abord : une palissade, ses guettes et ses portes.
    expect(wallParts(packPeople(p).tribes[t.id], plan).every((w) => ['palissade', 'vigie', 'portail'].includes(w.kind))).toBe(true);
    t.better = 'muraille';
    work(700100);
    expect(told('achève sa muraille')).toBe(true);
    expect(stout(t)).toBeGreaterThan(1.3);
    const kinds = wallParts(packPeople(p).tribes[t.id], plan).map((w) => w.kind);
    for (const k of ['muraille', 'tour', 'porte']) expect(kinds).toContain(k);
    for (const k of ['rempart', 'palissade', 'vigie', 'portail']) expect(kinds).not.toContain(k);
    t.wall = 0.2;
    day(1);
    expect(t.masonry).toBeLessThanOrEqual(0.2);
  });

  it('chacun choisit selon ce qu’il a, et rien sans grain', () => {
    const { t, day } = city();
    const seen = new Set<Better>();
    for (let k = 0; k < 90; k++) (t.better = ''), day(k * 30 + 30 - ((t.id * 23) % 30)), seen.add(t.better);
    expect(seen).toContain('maisons');
    expect(seen).toContain('muraille');
    expect(seen).toContain('grange');
    expect(seen).not.toContain('marteaux');
    t.grain = 0;
    t.better = '';
    day(30 - ((t.id * 23) % 30));
    expect(t.better).toBe('');
  });

  it('le feu les prend aussi, et une vieille planète garde ses maisons de cité', () => {
    const { t, day } = city();
    t.solid = 40;
    t.storeys = 20;
    burnBetter(t, 0.5);
    expect(t.storeys).toBe(10);
    t.solid = -1;
    day(1);
    expect(t.solid).toBe(40);
  });
});

describe('les faubourgs', () => {
  it('une ville de marchands bâtit pour tous, sans bloquer ses grands ouvrages', () => {
    const { sim, p, t } = city();
    t.fairs = 2;
    t.pests = 1;
    t.well = true;
    t.chartered = true;
    t.opus = -1;
    beginWork(p, sim.world, t, 'beffroi', (w) => w, '', sim.chronicle, 0);
    const seen = new Set<string>();
    for (let k = 0; k < 900; k++) {
      dailySuburb(p, sim.world, sim.rng, sim.chronicle, k, 30 - ((t.id * 13) % 30));
      if (!yardWaits(p, t)) continue;
      seen.add(p.monuments[t.yard].kind);
      p.monuments[t.yard].built = 0.99999;
      raiseWork(p, t, sim.chronicle, k, 'yard');
    }
    for (const k of ['halle', 'hospice', 'bains', 'maisonguilde'] as SuburbKind[]) expect(hasWork(p, t, k), k).toBe(true);
    expect(seen.size).toBeLessThanOrEqual(5);
    expect(p.monuments[t.opus].kind).toBe('beffroi');
  });

  it('chaque dessin tient dans son image', () => {
    expect(Object.keys(SUBURB).sort()).toEqual([...SUBURB_FORMS].sort());
    for (const k of [...TOWN_KINDS, 'marteaux'] as const)
      for (const c of ['ronde', 'longue', 'terrasse', 'pilotis', 'feutre', 'tertre'] as const) {
        const v = building(c, k).flatMap((f) => f.v);
        expect(v.every((q) => q.every(Number.isFinite)), `${c}/${k}`).toBe(true);
        expect(Math.max(...v.map((q) => q[1])), `${c}/${k}`).toBeLessThan(2.4);
        expect(Math.max(...v.map((q) => Math.abs(q[0]))), `${c}/${k}`).toBeLessThan(1.3);
      }
  });
});
