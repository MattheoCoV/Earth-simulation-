/**
 * Fabrique les planètes toutes prêtes du site (public/planetes) : de vraies parties, vécues sans y toucher,
 * et photographiées tous les dix ans, et à la fin, avec leur chronique et leurs courbes.
 *
 *   npm run planetes -- <graine> <années> <dossier>
 *   npm run planetes -- <fichier.planete> <années de plus> <dossier>
 *
 * On choisit ensuite les meilleures, et on les décrit dans src/ui/starts.ts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { packPeople } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { DEFAULT_TPS, TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';
import type { ChronicleEvent } from '../src/events/chronicle';
import { isMajor } from '../src/ui/chronicle';
import { MARKS, type Mark, SAMPLE_DAYS, type Sample, marksOf, packPast, sampleOf } from '../src/ui/history';
import type { Page } from '../src/worker/protocol';

const [from, years, out] = [process.argv[2], Number(process.argv[3]), process.argv[4]];
if (!from || !years || !out) throw new Error('planetes <graine ou fichier.planete> <années> <dossier>');
mkdirSync(out, { recursive: true });

const old = from.endsWith('.planete') ? (loadSim(new Uint8Array(gunzipSync(readFileSync(from)))) as { sim: Simulation; page: Page }) : null;
const sim = old?.sim ?? new Simulation(Number(from)), seed = sim.seed;
const [all, major] = old?.page.chronicle ?? [[], []];
const past = (old?.page.history ?? { samples: [], marks: [] }) as { samples: Sample[]; marks: Mark[] };
// (Les repères sont rangés avec leur nom : voir packPast.)
const samples = past.samples, marks: Mark[] = past.marks.map((m) => ({ ...m, kind: MARKS.findIndex((k) => k.label === (m.kind as unknown as string)) }));
let told = old?.page.told ?? -1;
const started = performance.now();
const born = sim.tick / TICKS_PER_DAY;
const end = born + Math.round(years * (TICKS_PER_YEAR / TICKS_PER_DAY));
for (let day = born + 1; day <= end; day++) {
  for (let k = 0; k < TICKS_PER_DAY; k++) sim.step();
  const events = sim.chronicle.since(told);
  if (events.length) told = events[events.length - 1].id;
  all.push(...events);
  all.splice(0, all.length - 500);
  major.push(...events.filter((e) => isMajor(e.text)));
  major.splice(0, major.length - 1500);
  marks.push(...marksOf(events));
  if (day % SAMPLE_DAYS === 1) samples.push(sampleOf(sim.tick, packPeople(sim.people, -1, sim.tick).tribes));
  if (day % (10 * (TICKS_PER_YEAR / TICKS_PER_DAY)) !== 0 && day !== end) continue;
  const year = Math.floor(sim.tick / TICKS_PER_YEAR) + 1;
  const page: Page = { chronicle: [all, major], history: packPast(samples, marks), camera: null, told, speed: DEFAULT_TPS, paused: false, since: sim.tick };
  const bytes = gzipSync(saveSim(sim, page), { level: 9 });
  writeFileSync(`${out}/${seed}-an-${year}.planete`, bytes);
  const alive = packPeople(sim.people, -1, sim.tick).tribes.filter((t) => t.population > 0).sort((a, b) => b.population - a.population);
  console.log(`${seed} an ${year} : ${alive.reduce((n, t) => n + t.population, 0)} habitants, ${alive.length} tribus, ${sim.deeds.length} pages, ${(bytes.length / 1e6).toFixed(1)} Mo, ${Math.round((performance.now() - started) / 1000)} s. ${alive.slice(0, 3).map((t) => `${t.city || t.name} ${t.population} (${t.age})`).join(', ')}`);
}
