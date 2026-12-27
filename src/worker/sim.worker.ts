/// <reference lib="webworker" />
import { type Kept, packPeople } from '../agents/people';
import { atlases } from '../society/voyages';
import { packClimate } from '../climate/climate';
import { packLand, packRange } from '../society/territory';
import { packFire } from '../climate/fire';
import { Simulation } from '../core/simulation';
import { loadSim, saveSim } from '../core/save';
import { renderTerrain } from '../render/terrain';
import { DAYLIGHT_MAX_TPS, DEFAULT_TPS, SPEEDS, TICKS_PER_DAY } from '../core/time';
import { fightsToWatch } from '../society/war';
import { BattleWatch } from './battle-watch';
import { Clock } from './clock';
import { follow, packHouse } from '../society/house';
import { frameOf } from '../society/reel';
import { aim, choose, chosenView, whisper } from '../society/chosen';
import { startTrial, viewTrial } from '../society/trials';
import { usePower } from '../society/powers';
import type { FromWorker, Page, ToWorker } from './protocol';
import { put, squeeze, take, unsqueeze } from './shelf';
import { aiCouncil, COUNCIL_WAIT_MS } from '../society/council-ai';

/** Le conseil délibère au plus ce temps (réel) ; ensuite le chef décide d'instinct. */
const askedAt = new Map<number, number>();

const FRAME_MS = 1000 / 30; // la simulation avance par petites tranches ~30 fois par seconde
const SNAPSHOT_MS = 1000 / 20; // l'affichage reçoit l'état ~20 fois par seconde
const CLIMATE_MS = 250; // et le climat ~4 fois par seconde au plus
const STEP_BUDGET_MS = 45; // temps de calcul maximum d'une tranche

let sim: Simulation | null = null;
let paused = false;
/** La personne dont la fiche est ouverte (-1 : aucune). */
let inspected = -1;
let speed = DEFAULT_TPS;
/** Vitesse tenue en ce moment (plus lente que demandé pendant une bataille). */
let pace = speed;
const clock = new Clock();
const watch = new BattleWatch();

let last = performance.now();
let lastSnapshot = 0;
let snapshotEvery = SNAPSHOT_MS;
let lastClimate = 0;
let sentClimateVersion = -1;
let tpsWindowStart = last;
let tpsWindowTicks = 0;
let measuredTps = 0;

/** Résolution de l'image de la carte : pixels par case. */
const TERRAIN_SCALE = 4;

function post(msg: FromWorker, transfer: Transferable[] = []) {
  (self as DedicatedWorkerGlobalScope).postMessage(msg, transfer);
}

function sendClimate(s: Simulation) {
  sentClimateVersion = s.climate.version;
  const climate = packClimate(s.climate);
  const burnt = new Uint8Array(s.fire.burnt.length);
  for (let i = 0; i < burnt.length; i++) burnt[i] = s.fire.burnt[i] * 255;
  const land = s.people.land ? packLand(s.people.land) : new Int16Array(s.world.width * s.world.height).fill(-1);
  const range = s.people.land ? packRange(s.people.land) : new Int16Array(s.world.width * s.world.height).fill(-1);
  const day = s.tick / 24;
  const anomalies = s.anomalies.list.map((a) => ({ kind: a.kind, x: a.x, y: a.y, radius: a.radius, s: s.anomalies.strengthAt(a, a.x, a.y, day) }));
  const wood = s.world.wood.slice();
  const maps = atlases(s.people);
  post({ type: 'climate', seed: s.seed, tick: s.tick, climate, burnt, wood, land, range, anomalies, atlases: maps }, [...Object.values(climate).map((a) => a.buffer), burnt.buffer, wood.buffer, land.buffer, range.buffer, ...maps.map((a) => a.seen.buffer as ArrayBuffer)]);
}

function sendWorld(s: Simulation, page?: Page) {
  const terrain = renderTerrain(s.world, TERRAIN_SCALE);
  // Copie des données de la carte pour l'affichage (la simulation garde les siennes).
  const w = s.world;
  const world = {
    ...w,
    elevation: w.elevation.slice(),
    temperature: w.temperature.slice(),
    moisture: w.moisture.slice(),
    coastDistance: w.coastDistance.slice(),
    biome: w.biome.slice(),
    plants: w.plants.slice(),
    game: w.game.slice(),
    wood: w.wood.slice(),
    stone: w.stone.slice(),
    freshwater: w.freshwater.slice(),
    forest: w.forest?.slice(),
  };
  const transfer = [terrain.data.buffer, ...Object.values(world).filter((v) => ArrayBuffer.isView(v)).map((v) => (v as Uint8Array).buffer)];
  post({ type: 'world', seed: s.seed, world, terrain, terrainScale: TERRAIN_SCALE, page }, transfer);
}

let lastEventId = -1;
/** Tick du dernier instantané : aux vitesses lentes, inutile de renvoyer l'état tant que rien n'a bougé. */
let snapshotTick = -1;
let snapshotForced = true;

/** Le jour de la dernière famille envoyée : elle ne change qu'une fois par jour. */
let houseDay = -1;
function houseNow(s: Simulation) {
  const day = s.house ? Math.floor((s.tick - 9) / TICKS_PER_DAY) : -2; // (à neuf heures : voir watchHouse)
  if (day === houseDay) return {};
  houseDay = day;
  return { house: packHouse(s) };
}

/** Le peuple choisi : son rang demande de compter tout le monde, on ne le refait que tous les cinq jours, ou quand on vient de décider quelque chose. */
let chosenDay = -1;
function chosenNow(s: Simulation) {
  const day = s.people.chosen.tribe < 0 ? -2 : Math.floor(s.tick / (5 * TICKS_PER_DAY));
  if (day === chosenDay) return {};
  chosenDay = day;
  return { chosen: chosenView(s) };
}

/** Les pages des peuples, d'un instantané au suivant : on n'en relit qu'une sur six à chaque fois, et toutes quand on vient d'agir. */
const kept: Kept = { turn: 0, pages: new Map() };

function snapshot() {
  if (!sim) return;
  snapshotTick = sim.tick;
  if (snapshotForced) kept.pages.clear();
  snapshotForced = false;
  const events = sim.chronicle.since(lastEventId);
  if (events.length) lastEventId = events[events.length - 1].id;
  const fire = packFire(sim.fire);
  post(
    { type: 'snapshot', seed: sim.seed, tick: sim.tick, paused, speed, pace, battle: watch.id, watching: watch.watching, measuredTps, people: packPeople(sim.people, inspected, sim.tick, kept), fire, events, deliberating: [...aiCouncil.pending.values()].map((q) => q.facts.a), deeds: sim.deeds, breath: sim.breath, chill: sim.climate.chill, trial: viewTrial(sim), ...houseNow(sim), ...chosenNow(sim) },
    [fire.tiles.buffer, fire.flame.buffer, fire.ember.buffer],
  );
}

function frame() {
  const now = performance.now();
  const elapsed = now - last;
  last = now;

  // Les grandes questions partent vers la page, qui interroge l'IA locale.
  if (aiCouncil.outbox.length) {
    for (const q of aiCouncil.outbox) askedAt.set(q.id, now);
    post({ type: 'council', requests: aiCouncil.outbox });
    aiCouncil.outbox = [];
  }
  for (const [id, t] of askedAt) {
    if (!aiCouncil.pending.has(id)) askedAt.delete(id);
    else if (now - t > COUNCIL_WAIT_MS) (aiCouncil.drop(id), askedAt.delete(id));
  }
  // Pendant que le conseil délibère, le temps s'arrête.
  const waiting = aiCouncil.pending.size > 0;
  if (waiting) clock.reset();

  if (sim && !paused && !waiting) {
    const before = pace;
    pace = watch.pace(speed, fightsToWatch(sim.people, sim.tick), now);
    if (pace !== before) clock.reset();
    sim.people.closeUp = pace <= DAYLIGHT_MAX_TPS;
    const n = clock.ticksFor(elapsed, pace);
    // Si l'appareil ne suit pas, la simulation ralentit au lieu de bloquer : on s'arrête après STEP_BUDGET_MS,
    // pour que la pause et les changements de vitesse répondent tout de suite.
    let done = 0;
    while (done < n) {
      sim.step();
      done++;
      // Une bataille va s'engager : le temps ralentit tout de suite, au milieu de la tranche.
      if (watch.spot(fightsToWatch(sim.people, sim.tick), sim.tick, now, speed)) {
        pace = watch.pace(speed, fightsToWatch(sim.people, sim.tick), now);
        snapshotForced = true;
        break;
      }
      if ((done & 15) === 0 && performance.now() - now > STEP_BUDGET_MS) break;
    }
    if (done < n) clock.reset();
    tpsWindowTicks += done;
  }

  if (now - tpsWindowStart >= 1000) {
    measuredTps = (tpsWindowTicks * 1000) / (now - tpsWindowStart);
    tpsWindowStart = now;
    tpsWindowTicks = 0;
  }

  if (sim && sim.climate.version !== sentClimateVersion && now - lastClimate >= CLIMATE_MS) {
    lastClimate = now;
    sendClimate(sim);
  }

  if (now - lastSnapshot >= snapshotEvery && (snapshotForced || !sim || sim.tick !== snapshotTick || now - lastSnapshot >= 1000)) {
    lastSnapshot = now;
    snapshot();
    // Plus il y a de monde, plus un état coûte à préparer : on en envoie un peu moins souvent (5 par seconde au moins).
    snapshotEvery = Math.min(200, Math.max(SNAPSHOT_MS, (performance.now() - now) * 15));
  }

  setTimeout(frame, Math.max(0, FRAME_MS - (performance.now() - now)));
}

/** Une planète commence, ou reprend. */
function begin(s: Simulation, page?: Page) {
  sim = s;
  watch.reset();
  aiCouncil.reset();
  askedAt.clear();
  lastEventId = page?.told ?? -1;
  houseDay = -1;
  chosenDay = -1;
  kept.pages.clear();
  // Réglé ici et non par la page : le temps qu'elle réponde, la planète aurait déjà avancé.
  if (page) {
    paused = page.paused === true;
    speed = pace = page.speed > 0 ? Math.min(page.speed, SPEEDS[SPEEDS.length - 1].tps) : DEFAULT_TPS;
  }
  sendWorld(s, page);
  sendClimate(s);
  clock.reset();
  last = performance.now();
}

/** Le nom de ce fichier change à chaque version du site : il dit si la planète vient d'une autre version. */
const BUILD = self.location.pathname;
/** Jours vécus à l'essai par une planète venue d'une autre version, avant de la montrer. */
const TRIAL_DAYS = 8;
/** Change à chaque planète demandée : une reprise trop lente ne doit pas remplacer la suivante. */
let asked = 0;

async function save(msg: ToWorker & { type: 'save' }) {
  if (!sim) return;
  try {
    // Tout est écrit d'un coup, entre deux heures de jeu ; compresser et ranger peuvent prendre leur temps.
    const s = sim, tick = s.tick;
    const world = await squeeze(saveSim(s, { ...msg.page, build: BUILD }));
    const card = { ...msg.card, seed: s.seed, tick, size: world.length, build: BUILD };
    await put(card, world);
    post({ type: 'saved', card });
  } catch (e) {
    console.warn('Planète non gardée', e);
    post({ type: 'notSaved', full: (e as Error)?.name === 'QuotaExceededError' });
  }
}

const challenged = (s: Simulation, trial?: string) => {
  if (trial) startTrial(s, trial);
  return s;
};

async function resume(id: string, file?: Uint8Array<ArrayBuffer>, tried = false, trial?: string) {
  const turn = ++asked;
  sim = null;
  try {
    const bytes = await unsqueeze(file ?? ((await take(id)) as Uint8Array<ArrayBuffer>));
    if (turn !== asked) return;
    const saved = loadSim(bytes, !!file);
    const page = saved.page as (Page & { build?: string }) | null;
    if (!tried && (file || page?.build !== BUILD)) {
      const probe = loadSim(bytes).sim;
      for (let k = 0; k < TRIAL_DAYS * TICKS_PER_DAY; k++) probe.step();
    }
    begin(challenged(saved.sim, trial), page ?? undefined);
    snapshotForced = true;
    snapshot();
  } catch (e) {
    console.warn('Planète illisible', e);
    if (turn === asked) post({ type: 'lost', id });
  }
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'init':
      asked++;
      begin(challenged(new Simulation(msg.seed), msg.trial));
      break;
    case 'save':
      void save(msg);
      return;
    case 'resume':
      void resume(msg.id, msg.file, msg.tried, msg.trial);
      return;
    case 'setPaused':
      paused = msg.paused;
      clock.reset();
      break;
    case 'setSpeed':
      speed = msg.speed;
      if (watch.id < 0) pace = speed;
      break;
    case 'watchBattle':
      if (msg.watch) watch.watch(performance.now());
      else watch.stop();
      break;
    case 'setBattles':
      watch.on = msg.on;
      if (!msg.on) watch.stop();
      break;
    case 'house':
      if (sim) follow(sim, msg.id);
      houseDay = -1;
      break;
    case 'reel':
      if (sim) post({ type: 'reel', seed: sim.seed, frames: [...sim.reel.filter((f) => f.tick < sim!.tick), frameOf(sim)] });
      return;
    case 'choose':
      if (sim) choose(sim, msg.tribe);
      chosenDay = -1;
      break;
    case 'aim':
      if (sim) aim(sim, msg.k);
      chosenDay = -1;
      break;
    case 'whisper':
      if (sim) whisper(sim, msg.advice);
      chosenDay = -1;
      break;
    case 'dropTrial':
      if (sim) sim.trial = null;
      break;
    case 'inspect':
      inspected = msg.id;
      break;
    case 'setAi':
      aiCouncil.on = msg.on;
      if (!msg.on) aiCouncil.reset();
      break;
    case 'councilAnswer':
      aiCouncil.answer(msg.answer);
      break;
    case 'councilDrop':
      aiCouncil.drop(msg.id);
      break;
    case 'power':
      if (sim) post({ ...usePower(sim, msg.power, msg.x, msg.y), type: 'power' });
      if (sim) sentClimateVersion = -1; // la carte montre tout de suite ce qui a changé
      break;
  }
  snapshotForced = true;
  snapshot();
};

frame();
