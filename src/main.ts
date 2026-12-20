import './style.css';
import { randomSeed } from './core/rng';
import { BASE_TICKS_PER_SECOND, SPEEDS } from './core/time';
import { drawSky } from './render/sky';
import { formatDate } from './ui/format';
import type { FromWorker, Snapshot, ToWorker } from './worker/protocol';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ctx = canvas.getContext('2d')!;
const dateEl = document.querySelector<HTMLElement>('#date')!;
const infoEl = document.querySelector<HTMLElement>('#info')!;
const playBtn = document.querySelector<HTMLButtonElement>('#play')!;
const speedsEl = document.querySelector<HTMLElement>('#speeds')!;

const worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
const send = (msg: ToWorker) => worker.postMessage(msg);

let latest: Snapshot | null = null;
let receivedAt = 0;

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  latest = e.data;
  receivedAt = performance.now();
  updateControls();
};

send({ type: 'init', seed: randomSeed() });

// Contrôles du temps
for (const s of SPEEDS) {
  const b = document.createElement('button');
  b.textContent = `×${s}`;
  b.dataset.speed = String(s);
  b.addEventListener('click', () => send({ type: 'setSpeed', speed: s }));
  speedsEl.append(b);
}
playBtn.addEventListener('click', () => {
  if (latest) send({ type: 'setPaused', paused: !latest.paused });
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    playBtn.click();
  }
  const i = Number(e.key) - 1;
  if (i >= 0 && i < SPEEDS.length) send({ type: 'setSpeed', speed: SPEEDS[i] });
});

function updateControls() {
  if (!latest) return;
  playBtn.textContent = latest.paused ? '▶' : '❚❚';
  playBtn.setAttribute('aria-label', latest.paused ? 'Reprendre' : 'Pause');
  for (const b of speedsEl.querySelectorAll('button')) {
    b.classList.toggle('active', Number(b.dataset.speed) === latest.speed);
  }
  dateEl.textContent = formatDate(latest.tick);
  infoEl.textContent = `Monde n°${latest.seed} · ${Math.round(latest.measuredTps / 24)} jours de jeu par seconde`;
}

// Affichage : on interpole entre deux instantanés pour un mouvement fluide.
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// Au-delà de 2 jours de jeu par seconde réelle, le cycle jour/nuit clignoterait : on le masque.
const MAX_VISIBLE_HOURS_PER_SECOND = 48;

function render() {
  if (latest) {
    const hoursPerSecond = latest.paused ? 0 : BASE_TICKS_PER_SECOND * latest.speed;
    const extra = Math.min((performance.now() - receivedAt) / 1000, 0.1) * hoursPerSecond;
    drawSky(
      ctx,
      canvas.clientWidth,
      canvas.clientHeight,
      latest.tick + extra,
      hoursPerSecond <= MAX_VISIBLE_HOURS_PER_SECOND,
    );
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
