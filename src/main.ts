import './style.css';
import { randomSeed } from './core/rng';
import { SPEEDS } from './core/time';
import { Camera } from './render/camera';
import { MapView } from './render/mapView';
import { formatDate } from './ui/format';
import { attachMapInput } from './ui/input';
import { renderInspector, renderPerson } from './ui/inspector';
import { drawPeople, hitTest } from './render/peopleLayer';
import { ChronicleView } from './ui/chronicle';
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
const tribesEl = document.querySelector<HTMLElement>('#tribes')!;
const loadingEl = document.querySelector<HTMLElement>('#loading')!;
const chronicle = new ChronicleView(
  document.querySelector<HTMLElement>('#chronicle')!,
  document.querySelector<HTMLElement>('#ticker')!,
  document.querySelector<HTMLButtonElement>('#chronicle-btn')!,
);

const worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
const send = (msg: ToWorker) => worker.postMessage(msg);

const mapView = new MapView();
let camera: Camera | null = null;
let world: World | null = null;
let latest: Snapshot | null = null;
let climate: ClimateView | null = null;
let burnt: Uint8Array | undefined;
let currentSeed = -1;
let selected: [number, number] | null = null;
/** Habitant suivi dans l'inspecteur (son identifiant), ou -1. */
let selectedPerson = -1;
let dirty = true;

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if (msg.type === 'world') {
    world = msg.world;
    currentSeed = msg.seed;
    climate = null;
    burnt = undefined;
    mapView.setTerrain(msg.terrain, msg.terrainScale, world.width);
    if (!camera) {
      camera = new Camera(world.width, world.height);
      attachMapInput(canvas, camera, onTap, () => (dirty = true));
    }
    camera.setViewport(canvas.clientWidth, canvas.clientHeight);
    camera.fit();
    selected = null;
    selectedPerson = -1;
    inspectorEl.hidden = true;
    loadingEl.hidden = true;
    chronicle.clear();
    dirty = true;
  } else if (msg.type === 'climate') {
    if (!world || msg.seed !== currentSeed) return;
    climate = msg.climate;
    burnt = msg.burnt;
    mapView.setClimate(world, climate, burnt);
    if (selected) renderInspector(inspectorEl, world, climate, selected[0], selected[1], burnt, latest?.fire);
    dirty = true;
  } else {
    if (msg.seed !== currentSeed) return;
    const first = !latest || latest.seed !== msg.seed;
    latest = msg;
    mapView.setFire(msg.fire, performance.now());
    chronicle.add(msg.events);
    renderTribes();
    // Nouvelle planète : on commence en regardant la première tribu.
    if (first && msg.people.tribes.length) focusTribe(0, false);
    updateControls();
    if (selectedPerson >= 0) {
      const k = msg.people.id.indexOf(selectedPerson);
      if (k >= 0) renderPerson(inspectorEl, msg.people, k);
      else {
        inspectorEl.innerHTML = '<button class="close" aria-label="Fermer">×</button><p>Cette personne est morte.</p>';
        selectedPerson = -1;
      }
    }
    dirty = true;
  }
};

function newWorld() {
  loadingEl.hidden = false;
  send({ type: 'init', seed: randomSeed() });
}
newWorld();

function onTap(sx: number, sy: number) {
  if (!camera || !world) return;
  const hit = latest ? hitTest(camera, latest.people, world.width, sx, sy) : null;
  if (hit?.kind === 'tribe') {
    focusTribe(hit.id, true);
    return;
  }
  if (hit?.kind === 'person' && latest) {
    selectedPerson = latest.people.id[hit.k];
    selected = null;
    renderPerson(inspectorEl, latest.people, hit.k);
    dirty = true;
    return;
  }
  selectedPerson = -1;
  const [wx, wy] = camera.screenToWorld(sx, sy);
  if (wy < 0 || wy >= world.height) return;
  const x = ((Math.floor(wx) % world.width) + world.width) % world.width;
  const y = Math.floor(wy);
  selected = [x, y];
  renderInspector(inspectorEl, world, climate, x, y, burnt, latest?.fire);
  dirty = true;
}

/** Centre la caméra sur le camp d'une tribu (et zoome dessus si demandé). */
function focusTribe(id: number, zoomIn: boolean) {
  if (!camera || !latest) return;
  const t = latest.people.tribes[id];
  if (zoomIn) camera.zoomAt(camera.maxZoom / camera.zoom, camera.viewW / 2, camera.viewH / 2);
  camera.cx = t.campX;
  camera.cy = t.campY;
  camera.panBy(0, 0);
  dirty = true;
}

// Pastilles des tribus : nom, population ; toucher pour aller voir.
let tribesKey = '';
function renderTribes() {
  if (!latest) return;
  const key = latest.people.tribes.map((t) => `${t.name}${t.population}${t.campFire > 0}${t.store / 0.3 >= t.population}${t.field > 0}`).join('|');
  if (key === tribesKey) return;
  tribesKey = key;
  tribesEl.innerHTML = latest.people.tribes
    .map(
      (t) =>
        `<button data-tribe="${t.id}" class="${t.population ? '' : 'gone'}"><span class="dot" style="background:rgb(${t.color.join(',')})"></span>${t.name}${t.campFire > 0 && t.population ? ' <span title="Feu au camp">🔥</span>' : ''}${t.population && t.store / 0.3 >= t.population ? ' <span title="Réserves de nourriture">🍖</span>' : ''}${t.population && t.field > 0 ? ' <span title="Champ semé">🌾</span>' : ''} <b>${t.population || '†'}</b></button>`,
    )
    .join('');
}
tribesEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tribe]');
  if (b) focusTribe(Number(b.dataset.tribe), true);
});

inspectorEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('.close')) {
    inspectorEl.hidden = true;
    selected = null;
    selectedPerson = -1;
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
    mapView.draw(ctx, camera, selected, latest?.fire ?? null, performance.now());
    if (latest && world) drawPeople(ctx, camera, latest.people, world.width, selectedPerson);
    // Les flammes vacillent puis s'estompent : on anime tant qu'il y en a.
    dirty = mapView.glowing;
  }
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
