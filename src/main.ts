import './style.css';
import { randomSeed } from './core/rng';
import { SPEEDS } from './core/time';
import { Camera } from './render/camera';
import { MapView } from './render/mapView';
import { formatDate } from './ui/format';
import { attachMapInput } from './ui/input';
import { renderInspector } from './ui/inspector';
import type { ClimateView } from './climate/climate';
import type { World } from './world/world';
import type { FromWorker, Snapshot, ToWorker } from './worker/protocol';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ctx = canvas.getContext('2d')!;
const dateEl = document.querySelector<HTMLElement>('#date')!;
const infoEl = document.querySelector<HTMLElement>('#info')!;
const playBtn = document.querySelector<HTMLButtonElement>('#play')!;
const speedsEl = document.querySelector<HTMLElement>('#speeds')!;
const newWorldBtn = document.querySelector<HTMLButtonElement>('#new-world')!;
const inspectorEl = document.querySelector<HTMLElement>('#inspector')!;
const loadingEl = document.querySelector<HTMLElement>('#loading')!;

const worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
const send = (msg: ToWorker) => worker.postMessage(msg);

const mapView = new MapView();
let camera: Camera | null = null;
let world: World | null = null;
let latest: Snapshot | null = null;
let climate: ClimateView | null = null;
let currentSeed = -1;
let selected: [number, number] | null = null;
let dirty = true;

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if (msg.type === 'world') {
    world = msg.world;
    currentSeed = msg.seed;
    climate = null;
    mapView.setTerrain(msg.terrain, msg.terrainScale, world.width);
    if (!camera) {
      camera = new Camera(world.width, world.height);
      attachMapInput(canvas, camera, onTap, () => (dirty = true));
    }
    camera.setViewport(canvas.clientWidth, canvas.clientHeight);
    camera.fit();
    selected = null;
    inspectorEl.hidden = true;
    loadingEl.hidden = true;
    dirty = true;
  } else if (msg.type === 'climate') {
    if (!world || msg.seed !== currentSeed) return;
    climate = msg.climate;
    mapView.setClimate(world, climate);
    if (selected) renderInspector(inspectorEl, world, climate, selected[0], selected[1]);
    dirty = true;
  } else {
    latest = msg;
    updateControls();
  }
};

function newWorld() {
  loadingEl.hidden = false;
  send({ type: 'init', seed: randomSeed() });
}
newWorld();

function onTap(sx: number, sy: number) {
  if (!camera || !world) return;
  const [wx, wy] = camera.screenToWorld(sx, sy);
  if (wy < 0 || wy >= world.height) return;
  const x = ((Math.floor(wx) % world.width) + world.width) % world.width;
  const y = Math.floor(wy);
  selected = [x, y];
  renderInspector(inspectorEl, world, climate, x, y);
  dirty = true;
}

inspectorEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('.close')) {
    inspectorEl.hidden = true;
    selected = null;
    dirty = true;
  }
});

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
newWorldBtn.addEventListener('click', newWorld);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    playBtn.click();
  }
  const i = Number(e.key) - 1;
  if (i >= 0 && i < SPEEDS.length) send({ type: 'setSpeed', speed: SPEEDS[i] });
  if (camera && (e.key === '+' || e.key === '=')) camera.zoomAt(1.25, camera.viewW / 2, camera.viewH / 2), (dirty = true);
  if (camera && e.key === '-') camera.zoomAt(0.8, camera.viewW / 2, camera.viewH / 2), (dirty = true);
});

function updateControls() {
  if (!latest) return;
  playBtn.textContent = latest.paused ? '▶' : '❚❚';
  playBtn.setAttribute('aria-label', latest.paused ? 'Reprendre' : 'Pause');
  for (const b of speedsEl.querySelectorAll('button')) {
    b.classList.toggle('active', Number(b.dataset.speed) === latest.speed);
  }
  dateEl.textContent = formatDate(latest.tick);
  infoEl.textContent = `Monde n°${latest.seed} · ${latest.paused ? "en pause" : `${Math.round(latest.measuredTps / 24) || "…"} jours/s`}`;
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera?.setViewport(canvas.clientWidth, canvas.clientHeight);
  dirty = true;
}
window.addEventListener('resize', resize);
resize();

// On ne redessine la carte que si quelque chose a changé (économise la batterie).
function render() {
  if (dirty && camera) {
    mapView.draw(ctx, camera, selected);
    dirty = false;
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
