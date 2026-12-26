import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import type { Simulation } from '../src/core/simulation';
import { LATER, LATER_IDS, LATER_OF, isLater } from '../src/modern/later';
import { rehouse } from '../src/modern/life';
import { reach } from '../src/modern/countryside';
import { formToday, renew } from '../src/modern/renewal';
import { STUFF_IDS, type TechId } from '../src/modern/ids';
import { flatRooms, flatsOf } from '../src/modern/state';
import { TECHS } from '../src/modern/techs';
import { NO_MODERN } from '../src/modern/view';
import { hasWheel, lookNow, roadLook } from '../src/render/ages';
import { building } from '../src/render/buildings';
import { LATER_TRADES } from '../src/render/later-shapes';
import { homeKind } from '../src/render/town-shapes';
import { TRADITIONS } from '../src/society/culture';
import { lookOf } from '../src/society/monuments';

const bytes = gunzipSync(readFileSync('public/planetes/monde-moderne.planete'));
function city() {
  const sim = loadSim(new Uint8Array(bytes)).sim as Simulation, p = sim.people;
  const t = p.tribes.reduce((a, b) => (b.population > a.population ? b : a));
  const rich = () => {
    t.stone = t.wood = 500;
    t.grain = 20 * t.population;
    for (const s of STUFF_IDS) t.modern.stock[s] = Math.max(t.modern.stock[s], 200);
  };
  rich();
  return { sim, p, t, rich, view: () => packPeople(p, undefined, sim.tick).tribes[t.id] };
}
const knowAll = (t: ReturnType<typeof city>['t'], age: number, use = 1) => {
  t.age = age;
  t.modern.known = {} as typeof t.modern.known;
  for (const id in TECHS) if (TECHS[id as TechId].era <= age) t.modern.known[id as TechId] = use;
};

describe('les vieux bâtiments suivent leur âge', () => {
  it('chaque forme nouvelle a son dessin, son prix, et vient avec une technologie de son âge ou d’avant', () => {
    for (const f of LATER_IDS) {
      const l = LATER[f];
      expect(TECHS[l.tech].era, f).toBeLessThanOrEqual(l.era);
      expect(Object.keys(l.cost).length, f).toBeGreaterThan(0);
      expect(lookOf(f)[0]).toBe(l.name);
      expect(l.first('Ville'), f).toContain('Ville');
    }
    for (const forms of Object.values(LATER_OF)) for (let k = 1; k < forms!.length; k++) expect(LATER[forms![k]].era).toBeGreaterThan(LATER[forms![k - 1]].era);
    for (const k of [...LATER_IDS, ...LATER_TRADES]) for (const tr of TRADITIONS) expect(building(tr, k).length, `${tr}/${k}`).toBeGreaterThan(12);
  });

  it('une ville refait ses vieux bâtiments un par un, les paie, et ne revient jamais en arrière', () => {
    const { sim, p, t, rich } = city();
    knowAll(t, 14);
    const old = () => p.monuments.filter((m) => m.tribe === t.id && !m.ruin && !m.works && LATER_OF[m.kind] && m.form !== formToday(t, m.kind));
    const before = old().length, stone = t.stone + t.modern.stock.ciment + t.modern.stock.acier;
    expect(before).toBeGreaterThan(4);
    const busy = () => p.monuments.filter((m) => m.tribe === t.id && !m.ruin && m.built < 1 && isLater(m.form)).length;
    let most = 0;
    for (let k = 0; k < 40 && !busy(); k++) renew(p, t, sim.rng, sim.chronicle, sim.tick);
    expect(busy()).toBeGreaterThan(0);
    expect(t.stone + t.modern.stock.ciment + t.modern.stock.acier).toBeLessThan(stone);
    const last = () => sim.chronicle.events[sim.chronicle.events.length - 1], told = last();
    for (let k = 0; k < 260; k++) rich(), renew(p, t, sim.rng, sim.chronicle, sim.tick + k * 720), (most = Math.max(most, busy()));
    expect(most).toBeLessThanOrEqual(1 + Math.floor(t.population / 400));
    expect(old().length).toBe(0);
    expect(last()).not.toBe(told);
    const forms = p.monuments.filter((m) => m.tribe === t.id).map((m) => m.form).join();
    knowAll(t, 12, 0.1);
    for (let k = 0; k < 60; k++) renew(p, t, sim.rng, sim.chronicle, sim.tick);
    expect(p.monuments.filter((m) => m.tribe === t.id).map((m) => m.form).join()).toBe(forms);
  }, 60000);

  it('assiégée, sans grain ou sans pierre, on attend ; un chantier reprend après une sauvegarde', () => {
    const { sim, p, t } = city();
    knowAll(t, 12);
    const forms = () => p.monuments.map((m) => m.form).join(), now = forms();
    t.stone = 0;
    for (let k = 0; k < 60; k++) renew(p, t, sim.rng, sim.chronicle, sim.tick);
    expect(forms()).toBe(now);
    t.stone = 500;
    t.grain = 0;
    for (let k = 0; k < 60; k++) renew(p, t, sim.rng, sim.chronicle, sim.tick);
    expect(forms()).toBe(now);
    t.grain = 20 * t.population;
    for (let k = 0; k < 40 && forms() === now; k++) renew(p, t, sim.rng, sim.chronicle, sim.tick);
    const again = loadSim(saveSim(sim, {} as never)).sim as Simulation, i = p.monuments.findIndex((m) => isLater(m.form) && m.built < 1);
    expect(again.people.monuments[i]).toEqual(p.monuments[i]);
    const o = again.people.tribes[t.id];
    for (let k = 0; k < 14; k++) renew(again.people, o, again.rng, again.chronicle, again.tick);
    expect(again.people.monuments[i].built).toBe(1);
  }, 60000);

  it('chaque âge a sa maison, et une ville garde un peu de vieille ville', () => {
    const { t, view, rich } = city(), LAST = ['facade', 'rangee', 'immeuble', 'residence', 'verre', 'jardin'];
    let rooms = 0;
    t.homes = 260;
    for (const [k, kind] of LAST.entries()) {
      knowAll(t, 11 + k);
      for (let y = 0; y < 60; y++) rich(), rehouse(t);
      const v = view(), seen = Array.from({ length: 260 }, (_, n) => homeKind(v, n)), { fronts, rows, mid, high, glass, green } = flatsOf(t);
      expect(seen, `âge ${11 + k}`).toContain(kind);
      for (const later of LAST.slice(k + 1)) if (!(later === 'immeuble' && k === 1)) expect(seen, `âge ${11 + k}`).not.toContain(later);
      expect(seen.filter((s) => !LAST.includes(s)).length).toBeGreaterThan(8);
      expect(fronts + rows + mid + high + glass + green).toBe(Math.floor(t.modern.flats + 1e-9));
      expect(flatRooms(t)).toBeGreaterThan(rooms);
      rooms = flatRooms(t);
    }
  }, 60000);

  it('fermes, ateliers et moulin changent d’allure peu à peu, et jamais à rebours', () => {
    const { t, view } = city(), seeds = Array.from({ length: 200 }, (_, k) => k * 37 + 5);
    const share = (kind: 'ferme' | 'forge' | 'chasse', look: string) => { const v = view(); return seeds.filter((s) => lookNow(v, kind, s) === look).length / seeds.length; };
    knowAll(t, 11);
    expect(share('ferme', 'ferme')).toBe(1);
    expect(hasWheel(view())).toBe(true);
    knowAll(t, 12, 0.3);
    const few = share('ferme', 'fermebrique');
    expect(few).toBeGreaterThan(0.2);
    expect(few).toBeLessThan(0.7);
    const early = view(), brick = seeds.filter((s) => lookNow(early, 'ferme', s) === 'fermebrique');
    knowAll(t, 12);
    const later = view();
    expect(brick.every((s) => lookNow(later, 'ferme', s) === 'fermebrique')).toBe(true);
    expect(share('ferme', 'fermebrique')).toBe(1);
    expect(hasWheel(view())).toBe(false);
    knowAll(t, 14);
    expect(share('ferme', 'fermetole')).toBe(1);
    expect(share('forge', 'garage')).toBe(1);
    expect(share('chasse', 'pavillon')).toBe(1);
    const v = view();
    expect(roadLook({ ...v, modern: { ...v.modern, cars: 0.6 } }, { ...v, modern: { ...v.modern, cars: 0.6 } })).toBe('goudron');
    const before = { ...v, modern: NO_MODERN };
    expect(roadLook({ ...v, modern: { ...v.modern, cars: 0 } }, before)).toBe('gravier');
    expect(roadLook(before, before)).toBe('terre');
  });

  it('les villages d’une ville moderne la suivent d’un âge en arrière, et gardent ce qu’elle leur a apporté', () => {
    const { sim, p, t } = city(), W = sim.world.width;
    const v = p.tribes.find((o) => o !== t && o.population > 0 && !o.modern.open && packPeople(p, undefined, sim.tick).tribes[o.id].village)!;
    knowAll(t, 14);
    for (const o of p.tribes) if (o !== t && o !== v) o.modern.open = false;
    v.overlord = t.id;
    v.modern.lent = 0;
    v.homes = 40;
    const look = () => packPeople(p, undefined, sim.tick).tribes[v.id], homes = () => { const now = look(); return Array.from({ length: 40 }, (_, n) => homeKind(now, n)); };
    expect(look().modern.era).toBe(0);
    let before = homes();
    expect(before).not.toContain('cottage');
    const told = sim.chronicle.events[sim.chronicle.events.length - 1];
    for (const age of [11, 12, 13]) {
      for (let k = 0; k < 400 && v.modern.lent < age; k++) reach(p, v, W, sim.rng, sim.chronicle, sim.tick);
      expect(look().modern.era).toBe(age);
      const now = homes();
      now.forEach((kind, n) => before[n] === 'cottage' && expect(['cottage', 'pavillon']).toContain(kind));
      before = now;
    }
    expect(before.filter((k) => k === 'cottage').length).toBeGreaterThan(12);
    expect(look().modern.light).toBeGreaterThan(0.4);
    expect(v.modern.fx.champs).toBeGreaterThan(0.1);
    expect(sim.chronicle.events[sim.chronicle.events.length - 1]).not.toBe(told);
    // Elle ne dépasse pas la ville, et la ville peut partir : les lampes restent.
    for (let k = 0; k < 300; k++) reach(p, v, W, sim.rng, sim.chronicle, sim.tick);
    expect(v.modern.lent).toBe(13);
    v.overlord = -1;
    t.modern.open = false;
    for (let k = 0; k < 50; k++) reach(p, v, W, sim.rng, sim.chronicle, sim.tick);
    expect(look().modern.era).toBe(13);
    expect(loadSim(saveSim(sim, {} as never)).sim.people.tribes[v.id].modern.lent).toBe(13);
  });
});
