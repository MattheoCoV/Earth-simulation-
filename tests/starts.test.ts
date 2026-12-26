import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { loadSim } from '../src/core/save';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';
import { STARTS } from '../src/ui/starts';
import type { Page } from '../src/worker/protocol';

/** Les planètes toutes prêtes du site : chacune doit s'ouvrir, dire vrai, et continuer à vivre. */
describe('les planètes déjà vécues', () => {
  /** Ceux dont parle le texte d'arrivée. */
  const cast: Record<string, string[]> = { champs: ['Tridai'], cites: ['Eiei', 'Kreiol'], chateaux: ['Chiate'], caravelles: ['Chiate', 'Vetchat'], vapeur: ['Tartur', 'Chiate'], moderne: ['Tartur', 'Vetchat'] };
  for (const s of STARTS)
    it(s.title, () => {
      const file = `public/planetes/${s.file}`;
      expect(existsSync(file)).toBe(true);
      const bytes = readFileSync(file);
      expect(Math.abs(bytes.length / 1e6 - s.size)).toBeLessThan(0.1);
      const { sim, page } = loadSim(new Uint8Array(gunzipSync(bytes)));
      expect(Math.floor(sim.tick / TICKS_PER_YEAR) + 1).toBe(s.year);
      expect((page as Page).since).toBe(sim.tick);
      // Une image par an depuis le début ; au-delà de 240, le film n'en garde qu'une sur deux au début (voir society/reel.ts).
      expect(sim.reel.length).toBeGreaterThan(s.year <= 240 ? s.year - 5 : 180);
      expect(sim.reel[0].tick).toBeLessThan(TICKS_PER_YEAR);
      expect(sim.tick - sim.reel.at(-1)!.tick).toBeLessThanOrEqual(TICKS_PER_YEAR);
      const names = packPeople(sim.people, -1, sim.tick).tribes.filter((t) => t.population > 0).flatMap((t) => [t.name, t.city]);
      for (const name of cast[s.id]) {
        expect(names).toContain(name);
        expect(s.arrival).toContain(name);
      }

      // Vingt jours de plus. Dès six cents habitants, un village tranquille vit par journées entières :
      // personne ne doit mourir de soif ou de faim à cause de cela.
      const p = sim.people, folk = p.alive.reduce((n, a) => n + a, 0);
      let lost = 0, longest = 0;
      const add = sim.chronicle.add.bind(sim.chronicle);
      sim.chronicle.add = (tick, text, tribe) => {
        if (/est morte? de (faim|soif)/.test(text)) lost++;
        return add(tick, text, tribe);
      };
      const at = p.livedAt.slice();
      for (let h = 0; h < 20 * TICKS_PER_DAY; h++) {
        sim.step();
        for (let i = p.firstAlive; i < at.length; i++)
          if (p.alive[i] && p.livedAt[i] !== at[i]) {
            if (h > 4 * TICKS_PER_DAY) longest = Math.max(longest, p.livedAt[i] - at[i]);
            at[i] = p.livedAt[i];
          }
      }
      expect(lost).toBeLessThanOrEqual(1);
      expect(p.alive.reduce((n, a) => n + a, 0)).toBeGreaterThan(folk * 0.98);
      if (folk > 600) expect(longest).toBeGreaterThan(12);
      else expect(longest).toBeLessThan(5);
    }, 60_000);
});
