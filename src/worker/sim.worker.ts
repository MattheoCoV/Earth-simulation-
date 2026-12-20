/// <reference lib="webworker" />
import { Simulation } from '../core/simulation';
import { Clock } from './clock';
import type { FromWorker, ToWorker } from './protocol';

const FRAME_MS = 1000 / 30; // la simulation avance par petites tranches ~30 fois par seconde
const SNAPSHOT_MS = 1000 / 20; // l'affichage reçoit l'état ~20 fois par seconde

let sim: Simulation | null = null;
let paused = false;
let speed = 1;
const clock = new Clock();

let last = performance.now();
let lastSnapshot = 0;
let tpsWindowStart = last;
let tpsWindowTicks = 0;
let measuredTps = 0;

function post(msg: FromWorker) {
  (self as DedicatedWorkerGlobalScope).postMessage(msg);
}

function snapshot() {
  if (!sim) return;
  post({ type: 'snapshot', seed: sim.seed, tick: sim.tick, paused, speed, measuredTps });
}

function frame() {
  const now = performance.now();
  const elapsed = now - last;
  last = now;

  if (sim && !paused) {
    const n = clock.ticksFor(elapsed, speed);
    for (let i = 0; i < n; i++) sim.step();
    tpsWindowTicks += n;
  }

  if (now - tpsWindowStart >= 1000) {
    measuredTps = (tpsWindowTicks * 1000) / (now - tpsWindowStart);
    tpsWindowStart = now;
    tpsWindowTicks = 0;
  }

  if (now - lastSnapshot >= SNAPSHOT_MS) {
    lastSnapshot = now;
    snapshot();
  }

  setTimeout(frame, FRAME_MS);
}

self.onmessage = (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  switch (msg.type) {
    case 'init':
      sim = new Simulation(msg.seed);
      clock.reset();
      break;
    case 'setPaused':
      paused = msg.paused;
      clock.reset();
      break;
    case 'setSpeed':
      speed = msg.speed;
      break;
  }
  snapshot();
};

frame();
