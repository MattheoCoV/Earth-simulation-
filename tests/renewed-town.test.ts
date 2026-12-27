import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { packPeople, type TribeView } from '../src/agents/people';
import { loadSim } from '../src/core/save';
import { isCity } from '../src/render/city-shapes';
import { building } from '../src/render/buildings';
import { shownRoad } from '../src/render/gateways';
import { fieldPlan } from '../src/render/fields';
import { fill, grainLevel, reserves, type Store } from '../src/render/reserves';
import { buildingAt, found, scapeOf } from '../src/render/touched';
import { villagePlan } from '../src/render/village';
import { roadPath } from '../src/world/roads';
import { SHOPS } from '../src/society/workshops';
import { cardOf } from '../src/ui/building-card';
import type { Biome } from '../src/world/biomes';
import { tileIndex } from '../src/world/world';
import { apart } from '../src/render/apart';
import { lookNow, roadsFrom, spotSeed } from '../src/render/ages';
import { HEAVY, type Heavy } from '../src/render/reserves';
import { clad, snowOf, tribePalette } from '../src/render/materials';
import { porters } from '../src/render/porters';
import { noteRuins, ruinsOf } from '../src/render/ruins';
import type { Townscape } from '../src/render/townscape';
import { waterways, type Waterways } from '../src/world/waterways';

/** Une planète toute prête, comme l'affichage la reçoit. */
type Sim = ReturnType<typeof loadSim>['sim'];
interface Planet { name: string; sim: Sim; v: ReturnType<typeof packPeople>; water: Waterways; towns: TribeView[]; biomeAt: (x: number, y: number) => Biome; scape: (o: TribeView) => Townscape }
/** Du premier champ à la ville d'aujourd'hui : les trois quarts des âges et cinq des six traditions s'y trouvent. */
const NAMES = ['premieres-cites', 'temps-des-chateaux', 'temps-de-la-vapeur', 'monde-moderne'];
const planets: Planet[] = [];
/** Chiate, sur la planète « Le temps des châteaux », la ville témoin de la refonte. */
let sim: Sim, v: Planet['v'], water: Waterways, t: TribeView, scape: Planet['scape'], biomeAt: Planet['biomeAt'];
const everyTown = (look: (o: TribeView, p: Planet) => void) => { for (const p of planets) for (const o of p.towns) look(o, p); };
beforeAll(() => {
  for (const name of NAMES) {
    const { sim } = loadSim(new Uint8Array(gunzipSync(readFileSync(`public/planetes/${name}.planete`)))), v = packPeople(sim.people, -1, sim.tick), water = waterways(sim.world);
    // Comme à l'écran : deux camps au même endroit sont montrés côte à côte.
    apart(v, water);
    const biomeAt = (x: number, y: number) => sim.world.biome[tileIndex(sim.world, x, y)] as Biome;
    planets.push({ name, sim, v, water, biomeAt, towns: v.tribes.filter((o) => o.population > 0 && villagePlan(o, water).town), scape: (o) => scapeOf(o, biomeAt(o.campX, o.campY), water)! });
  }
  ({ sim, v, water, scape, biomeAt } = planets[1]);
  t = v.tribes.find((o) => o.city === 'Chiate')!;
}, 60000);
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('le plan d’une ville renouvelée', () => {
  it('garde le rayon que connaît la simulation, et autant de maisons', () => {
    for (const p of planets) expect(p.towns.length).toBeGreaterThan(3);
    expect(new Set(planets.flatMap((p) => p.towns.map((o) => o.culture.tradition))).size).toBeGreaterThan(2);
    everyTown((o, { water }) => {
      // La simulation ne donne pas l'âge : elle reçoit l'ancien plan (voir farm.ts).
      const plan = villagePlan(o, water), old = villagePlan({ ...o, ageRank: undefined } as unknown as TribeView, water);
      expect(old.town).toBeUndefined();
      expect(plan.radius).toBe(old.radius);
      expect(plan.homes.length).toBe(old.homes.length);
    });
  });
  it('ne bâtit ni dans l’eau, ni sur la place, ni sur un voisin', () => {
    everyTown((o, { water }) => {
      const plan = villagePlan(o, water), town = plan.town!;
      plan.homes.forEach((h, n) => {
        expect(water.afloat(o.campX + h.x, o.campY + h.y, 0)).toBe(false);
        expect(Math.hypot(h.x, h.y)).toBeGreaterThan(town.square.r);
        expect(far(h, town.yard)).toBeGreaterThan(town.yard.r * 0.9);
        for (const q of plan.homes.slice(n + 1)) expect(far(h, q)).toBeGreaterThan(0.055);
        for (const s of Object.values(town.shops)) if (s) expect(far(h, s)).toBeGreaterThan(0.07);
      });
      for (const s of Object.values(town.shops)) if (s) expect(water.afloat(o.campX + s.x, o.campY + s.y, 0)).toBe(false);
    });
  });
  it('montre chaque atelier une seule fois : dans la ville, sans cour ni sentier vides dehors', () => {
    let spared = 0;
    everyTown((o, { v, water }) => {
      const at = (a: TribeView) => fieldPlan(a, v.tribes, water, v.monuments), now = at(o), before = at({ ...o, ageRank: undefined } as unknown as TribeView);
      const inside = villagePlan(o, water).town!.shops, crafts = SHOPS.filter((k) => o.shops.built[k] > 0.02);
      for (const k of crafts) expect(now.outskirts.filter((h) => h.kind === k)).toHaveLength(inside[k] ? 0 : before.outskirts.filter((h) => h.kind === k).length);
      // Les fermes et les chasseurs, eux, n'ont pas bougé.
      const rest = (p: typeof now) => p.outskirts.filter((h) => !crafts.includes(h.kind as (typeof SHOPS)[number]));
      expect(rest(now)).toEqual(rest(before));
      if (crafts.some((k) => inside[k]) && o.modern.era < 11) {
        // (Un sentier peut servir aussi à la ferme d'à côté : il reste.)
        expect(now.lanes.length).toBeLessThanOrEqual(before.lanes.length);
        spared += before.lanes.length - now.lanes.length;
      }
    });
    expect(spared).toBeGreaterThan(20);
  });
  it('ne change pas d’une image à l’autre', () => {
    const plan = villagePlan(t, water);
    expect(villagePlan({ ...t }, water)).toBe(plan);
    expect(scape(t)).toBe(scape(t));
  });
  it('mène les routes à une porte ou au port, jamais dans la mer', () => {
    const W = sim.world.width;
    let seen = 0;
    for (const A of v.tribes) {
      if (!A.population) continue;
      for (const [B] of roadsFrom(A, v.tribes, W)) {
        if (A !== t && B !== t) {
          if (!planets[1].towns.includes(A) && !planets[1].towns.includes(B)) expect(shownRoad(A, B, W, water)).toBe(roadPath(A, B, W, water));
          continue;
        }
        const path = shownRoad(A, B, W, water), end = B === t ? path[path.length - 1] : path[0], at = { x: end[0] - t.campX, y: end[1] - t.campY }, { gates, port } = villagePlan(t, water).town!;
        const near = Math.min(...gates.map((g) => far(g, at)), port ? Math.hypot(port.shore[0] - at.x, port.shore[1] - at.y) : 9);
        expect(near).toBeLessThan(0.2);
        for (const [x, y] of path) if (Math.hypot(x - t.campX, y - t.campY) < t.reach + 0.2) expect(water.inSea(x, y)).toBe(false);
        seen++;
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe('ce que l’on y voit', () => {
  it('montre une maison par maison, et rien que des formes connues', () => {
    everyTown((o, { water, scape }) => {
      const things = scape(o).things;
      expect(things.filter((x) => x.about === 'maison').length).toBe(villagePlan(o, water).homes.length);
      for (const x of things) expect(isCity(x.kind) || building(o.culture.tradition, x.kind, false).length > 0).toBe(true);
      // Tout ce qui n'est pas un simple objet d'ambiance s'ouvre au toucher.
      for (const x of things) if (!x.about && !x.decor) expect(['passerelle', 'statue']).toContain(x.kind);
    });
  });
  it('les tas suivent les vrais stocks, au huitième de place près', () => {
    everyTown((o, { scape }) => {
      const s = o.stock, real: Record<Store, number> = { ...(Object.fromEntries(HEAVY.map((k) => [k, o.modern.stock[k] ?? 0])) as Record<Heavy, number>), wood: s.materials.wood.have, stone: s.materials.stone.have, clay: s.materials.clay.have, ...s.ores, jars: s.jars, hides: s.hides, tools: s.spareTools, arms: s.armsHome };
      const drawn = scape(o).things.filter((x) => x.about.startsWith('reserve:'));
      for (const r of reserves(o)) {
        expect(r.have).toBe(real[r.store]);
        const piles = drawn.filter((x) => x.about === `reserve:${r.store}`), unit = r.room / r.bays.length;
        expect(piles.map((x) => x.kind)).toEqual(r.bays.map((b) => b.kind));
        const seen = piles.reduce((m, x) => m + (Number(x.kind.slice(-1)) / 4) * unit, 0);
        expect(Math.abs(seen - r.have)).toBeLessThanOrEqual(unit / 8 + 1e-6);
      }
      // Rien n'est montré que la ville n'ait pas.
      for (const x of drawn) expect(real[x.about.slice(8) as Store] >= 1 || x.kind.endsWith('0') || o.stock.materials[x.about.slice(8) as 'wood']?.goal > 0).toBe(true);
    });
  });
  it('un tas vide, à moitié plein ou plein se distingue', () => {
    expect(fill('wood', 0, 2, 100).bays.map((b) => b.level)).toEqual([0, 0]);
    expect(fill('wood', 50, 2, 100).bays.map((b) => b.level)).toEqual([2, 0]);
    expect(fill('wood', 130, 2, 100).bays.map((b) => b.level)).toEqual([4, 1]);
    expect(fill('wood', 999, 2, 100).bays.map((b) => b.level)).toEqual([4, 4]);
  });
  it('le grenier se remplit et se vide avec le grain', () => {
    const at = (full: number) => scape({ ...t, granary: 1, stood: { ...t.stood, granary: true }, stock: { ...t.stock, grainFull: full } }).things.find((x) => x.about === 'grenier')!.kind;
    expect([0, 0.24, 0.5, 0.76, 1, 1.6].map(at)).toEqual(['silo0', 'silo1', 'silo2', 'silo3', 'silo4', 'silo4']);
    expect(grainLevel(t)).toBe(Math.round(Math.min(1, t.stock.grainFull) * 4));
  });
  it('un atelier arrêté est fermé, un atelier au travail fume', () => {
    everyTown((o, { water, scape }) => {
      const s = scape(o), working = SHOPS.filter((k) => o.shops.state[k].why === 'actif');
      for (const k of SHOPS) {
        const there = s.things.filter((x) => x.about === `atelier:${k}`), { why } = o.shops.state[k];
        if (!villagePlan(o, water).town!.shops[k] || why === 'absent') expect(there.length).toBe(0);
        else if (why === 'chantier' || why === 'ruine') expect(there.length).toBeGreaterThan(0);
        else {
          // À l'âge des machines, l'atelier change de forme : c'est la barrière devant sa porte qui dit qu'il est arrêté.
          const at = villagePlan(o, water).town!.shops[k]!, now = lookNow(o, k, spotSeed(at.x, at.y));
          if (now === k) expect(there[0].kind).toBe(`${k}${why === 'actif' ? 'Actif' : 'Clos'}`);
          else expect(there.map((x) => x.kind)).toEqual(why === 'actif' ? [now] : [now, 'barriere']);
        }
      }
      expect(s.smokes.length).toBeLessThanOrEqual(working.length);
    });
    const off = { ...t.shops.state.brasserie, why: 'matière' as const, lack: 'grain' }, dry = scape({ ...t, shops: { ...t.shops, state: { ...t.shops.state, brasserie: off } } });
    expect(dry.things.find((x) => x.about === 'atelier:brasserie')!.kind).toBe('brasserieClos');
  });
});

describe('la fiche d’un bâtiment', () => {
  it('dit le vrai stock, l’état et ce qui manque', () => {
    const digits = (s: string) => Number(s.replace(/[^\d]/g, ''));
    const wood = cardOf('reserve:wood', t, v.tribes), row = (c: ReturnType<typeof cardOf>, k: string) => c.rows.find((r) => r[0] === k)?.[1] ?? '';
    expect(digits(row(wood, 'En réserve'))).toBe(Math.floor(t.stock.materials.wood.have));
    expect(wood.gauge!.full).toBeCloseTo(t.stock.materials.wood.have / t.stock.materials.wood.goal);
    const barn = cardOf('grenier', t, v.tribes);
    expect(digits(row(barn, 'En réserve'))).toBe(Math.floor(t.stock.grain));
    expect(barn.gauge!.full).toBe(t.stock.grainFull);
    expect(cardOf('grenier', { ...t, stock: { ...t.stock, grainDays: 4, grainFull: 0.05 } }, v.tribes).lack).toContain('grain');
    const forge = (why: 'matière' | 'bras' | 'actif', lack = '') => cardOf('atelier:forge', { ...t, shops: { ...t.shops, state: { ...t.shops.state, forge: { why, hands: 3, lack } } } }, v.tribes);
    expect(forge('matière', 'tin').lack).toBe('Il lui manque de l’étain.');
    expect(forge('bras').lack).toContain('bras');
    expect(forge('actif').lack).toBe('');
  });
  it('s’ouvre pour chaque bâtiment, sans mot vide', () => {
    everyTown((o, { v, scape }) => {
      for (const about of new Set(scape(o).things.map((x) => x.about))) {
        if (!about) continue;
        const c = cardOf(about, o, v.tribes), text = JSON.stringify(c);
        expect(c.title.length).toBeGreaterThan(2);
        expect(c.role.length).toBeGreaterThan(10);
        expect(text).not.toMatch(/undefined|NaN|null|Infinity/);
      }
    });
  });
  it('le doigt trouve le bâtiment de devant, et le retrouve plus tard', () => {
    const zoom = 500, cam = { cx: t.campX, cy: t.campY, zoom, viewW: 1280, viewH: 800 } as never, lift = (x: number, y: number, h: number): [number, number] => [640 + (x - t.campX) * zoom, 400 + (y - t.campY - h * 0.81) * zoom];
    const barn = scape(t).things.find((x) => x.about === 'grenier')!, [sx, sy] = lift(t.campX + barn.x, t.campY + barn.y, 0.03);
    const hit = buildingAt(lift, cam, sim.world.width, v, biomeAt, water, sx, sy)!;
    expect(hit.about).toBe('grenier');
    expect(found(scape(t), hit)).toBe(barn);
    expect(buildingAt(lift, { ...(cam as object), zoom: 40 } as never, sim.world.width, v, biomeAt, water, sx, sy)).toBeNull();
  });
});

describe('la vie de la ville', () => {
  const modern = () => planets[3], big = () => modern().towns.reduce((a, b) => (b.population > a.population ? b : a));
  it('les silos d’une ville moderne montrent le vrai grain', () => {
    const o = big(), at = (full: number) => modern().scape({ ...o, granary: 1, stood: { ...o.stood, granary: true }, stock: { ...o.stock, grainFull: full } }).things.find((x) => x.about === 'grenier')!.kind;
    expect([0, 0.5, 1].map(at)).toEqual(['elevateur0', 'elevateur2', 'elevateur4']);
  });
  it('le charbon et l’acier ont leur tas et leur fiche', () => {
    const o = big(), pile = modern().scape(o).things.filter((x) => x.about === 'reserve:charbon');
    expect(o.modern.stock.charbon).toBeGreaterThan(1);
    expect(pile.length).toBeGreaterThan(0);
    const none = modern().scape({ ...o, modern: { ...o.modern, stock: { ...o.modern.stock, charbon: 0 }, lack: ['charbon'] } });
    expect(none.things.filter((x) => x.about === 'reserve:charbon').map((x) => x.kind)).toEqual(['tascharbon0']);
    expect(Number(cardOf('reserve:charbon', o, modern().v.tribes).rows[0][1].replace(/[^\d]/g, ''))).toBe(Math.floor(o.modern.stock.charbon!));
  });
  it('deux peuples au même endroit sont montrés côte à côte', () => {
    for (const { v, sim } of planets) {
      const camps = v.tribes.filter((o) => o.population > 0 && o.village), W = sim.world.width;
      for (const a of camps) for (const b of camps) if (a.id < b.id) expect(Math.hypot(Math.min(Math.abs(a.campX - b.campX), W - Math.abs(a.campX - b.campX)), a.campY - b.campY)).toBeGreaterThan(Math.max(a.reach, b.reach) * 0.8);
    }
  });
  it('les porteurs suivent les rues, de jour seulement', () => {
    let seen = 0;
    everyTown((o, { sim, water }) => {
      const plan = villagePlan(o, water), W = sim.world.width, noon = Math.round(36 - (o.campX / W) * 24);
      for (let k = 0; k < 24; k += 6)
        for (const p of porters(o, plan, 9000 * k, noon, W)) {
          seen++;
          const road = Math.min(...plan.town!.streets.flatMap((s) => s.pts.map(([x, y]) => Math.hypot(x - p.x, y - p.y))));
          expect(road).toBeLessThan(0.22);
        }
      expect(porters(o, plan, 9000, noon + 12, W)).toHaveLength(0);
    });
    expect(seen).toBeGreaterThan(20);
  });
  it('une maison brûlée laisse une ruine, qu’une maison neuve remplace', () => {
    const plan = villagePlan(t, water), less = { ...plan, homes: plan.homes.slice(0, -4) };
    noteRuins([{ ...t, blaze: 0.5 }], sim.tick);
    expect(ruinsOf(t, plan)).toHaveLength(0);
    const lost = ruinsOf(t, less);
    expect(lost.length).toBeGreaterThan(0);
    expect(lost.every((h) => h.burnt)).toBe(true);
    noteRuins([t], sim.tick + 24 * 400);
    expect(ruinsOf(t, less)).toHaveLength(0);
    expect(ruinsOf(t, plan)).toHaveLength(0);
  });
  it('la neige change les toits, pas les couleurs de la tribu', () => {
    const bare = tribePalette(t, biomeAt(t.campX, t.campY)), white = clad(bare, 2);
    expect(clad(bare, 0)).toBe(bare);
    expect(white).toEqual(bare);
    expect(clad(bare, 2)).toBe(white);
    expect([snowOf(bare), snowOf(white)]).toEqual([0, 2]);
  });
});
