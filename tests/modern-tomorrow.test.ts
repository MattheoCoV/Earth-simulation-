import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadSim } from '../src/core/save';
import type { Simulation } from '../src/core/simulation';
import type { EdificeId, TechId } from '../src/modern/ids';
import { employ, produce } from '../src/modern/industry';
import { dailyModern, effects, warmth } from '../src/modern/life';
import { missingFor } from '../src/modern/research';
import { buildingsOf } from '../src/modern/state';
import { monthlyWorld } from '../src/modern/today';

const bytes = gunzipSync(readFileSync('public/planetes/monde-moderne.planete')), MONTH = 30 * 24;

/** Une ville qui a des fusées, et l'un de ses bâtiments rebâti en ceci. */
function city(id: EdificeId, tech: TechId) {
  const sim = loadSim(new Uint8Array(bytes)).sim as Simulation, p = sim.people;
  const t = p.tribes.reduce((a, b) => (b.population > a.population ? b : a));
  const b = buildingsOf(p, t).find((o) => o.built >= 1 && o.works.id === 'usineauto2')!;
  Object.assign(b, { form: id });
  Object.assign(b.works, { id, men: [], hours: 0, stop: '', wear: 0, open: undefined });
  t.modern.known[tech] = 1;
  const month = (k: number) => {
    employ(p, t, sim.tick + k * MONTH);
    for (const o of buildingsOf(p, t)) o.works.hours = o.works.men.reduce((x, y) => x + y, 0) * 11 * 26;
    produce(p, sim.world, t, sim.chronicle, sim.tick + k * MONTH);
    effects(p, t, sim.tick + k * MONTH);
  };
  return { sim, p, t, b, month };
}

describe('l’âge des étoiles', () => {
  let sky: ReturnType<typeof city>;
  beforeAll(() => {
    sky = city('aspirateurs', 'captage');
    for (let k = 1; k <= 3; k++) sky.month(k);
  });

  it('une usine à nettoyer le ciel refroidit la planète, et s’arrête sans personne', () => {
    const { sim, p, t, b } = sky;
    expect(b.works.men.reduce((x, y) => x + y, 0)).toBeGreaterThan(3);
    expect(t.modern.fx.puits).toBeGreaterThan(0.4);
    const lost = (puits: number) => {
      p.carbon = 0.6;
      t.modern.fx.puits = puits;
      // (Des jours où cette ville ne fait pas ses comptes du mois.)
      const from = 30 - ((t.id * 7) % 30) + 1;
      for (let d = from; d < from + 10; d++) dailyModern(p, sim.world, sim.rng, sim.chronicle, sim.tick, d);
      return 0.6 - p.carbon;
    };
    const alone = lost(0), helped = lost(1);
    expect(helped).toBeGreaterThan(alone + 0.0003);
    // Personne à l'intérieur : plus rien ne sort du ciel.
    b.works.men.fill(0);
    b.works.hours = 0;
    produce(p, sim.world, t, sim.chronicle, sim.tick);
    effects(p, t, sim.tick);
    expect(t.modern.fx.puits).toBeLessThan(0.05);
  });

  it('on raconte une seule fois que le ciel va mieux', () => {
    const { sim, p, t } = sky, told = () => sim.chronicle.events.filter((e) => /On range/.test(e.text)).length;
    t.modern.fx.puits = 1;
    p.heatTold = 2;
    monthlyWorld(p, 0.9, sim.rng, sim.chronicle, sim.tick);
    expect(told()).toBe(0);
    for (let k = 0; k < 4; k++) monthlyWorld(p, 0.4, sim.rng, sim.chronicle, sim.tick + k);
    expect(told()).toBe(1);
    p.carbon = 0;
    expect(warmth(p)).toBe(0);
  });

  it('l’usine de tri fait de l’acier, du plastique et des puces sans mine ni puits', () => {
    const { p, t, b, month } = city('tri', 'recyclage');
    t.modern.stock.acier = t.modern.stock.plastique = t.modern.stock.puces = 0;
    t.modern.stock.charbon = t.modern.stock.petrole = 0;
    for (const s of ['acierie', 'usinechimique', 'fabpuces', 'mine', 'derrick']) for (const o of buildingsOf(p, t)) if (o.works.id === s) o.ruin = true;
    month(1);
    month(2);
    expect(b.works.men[0]).toBeGreaterThan(2);
    for (const s of ['acier', 'plastique', 'puces'] as const) expect(t.modern.made[s] ?? 0, s).toBeGreaterThan(1);
  });

  it('chaque chose de demain attend celles d’aujourd’hui', () => {
    const { p, t } = sky, mine = buildingsOf(p, t);
    delete t.modern.known.fusion;
    delete t.modern.known.genome;
    expect(missingFor(t, 'baselune', mine)).toContain('la fusion');
    expect(missingFor(t, 'therapie', mine)).toContain('la lecture des gènes');
    expect(missingFor(t, 'cuve', mine)).toContain('la lecture des gènes');
  });
});
