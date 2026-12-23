import './style.css';
import { icon } from './ui/icons';
import { randomSeed } from './core/rng';
import { DAYLIGHT_MAX_TPS, SPEEDS } from './core/time';
import { localTick } from './climate/sun';
import { Camera } from './render/camera';
import { MapView } from './render/mapView';
import { DetailLayer } from './render/detail';
import { blazing, forgetBlazes, noteBlazes } from './render/cityfire';
import { NightLayer, type Light } from './render/night';
import { Motion } from './render/motion';
import { WeatherLayer } from './render/weather';
import { drawAnimals } from './render/animals';
import { PEOPLE_ZOOM, drawCampGrounds, drawGlows, drawLabels, drawSmoke, drawStanding, hitTest, peopleLights, type PeopleScene } from './render/peopleLayer';
import { formatDate } from './ui/format';
import { attachMapInput } from './ui/input';
import { renderInspector, renderLegend, renderPerson, renderTribe } from './ui/inspector';
import { drawBridges } from './render/bridges';
import { drawGroves } from './render/groves';
import { fleets } from './render/seafight';
import { drawSea } from './render/ships';
import { ArmyTracker, drawArmies } from './render/armies';
import { drawAnomalies, drawRoads, drawTies, flat, type AnomalyView } from './render/politics';
import { drawOres } from './render/ores';
import { drawTrade } from './render/trade';
import { drawCaravans } from './render/market';
import { MAP_MODES, landColors, regions, tribeTag, type MapMode } from './render/mapModes';
import { renderMapKey } from './ui/map-key';
import { AGES } from './mind/inventions';
import { drawTerritory, territoryOutlines, type Outline } from './render/territoryLayer';
import { BattleBanner } from './ui/battle-banner';
import { ChronicleView, isMajor } from './ui/chronicle';
import { HistoryView } from './ui/history';
import { PlanetsPanel } from './ui/planets';
import { cards } from './worker/shelf';
import type { ClimateView } from './climate/climate';
import { type World, tileIndex } from './world/world';
import { waterways } from './world/waterways';
import type { Biome } from './world/biomes';
import type { FromWorker, Page, Snapshot, ToWorker } from './worker/protocol';
import type { Look, Quality, View3D } from './render3d/view3d';
import { listModels, loadSettings, saveSettings } from './llm/ollama';
import { deliberate, tellSaga } from './llm/council';
import { renderAiPanel, type AiStatus } from './ui/ai-panel';
import type { SagaView } from './ui/inspector';
import { COUNCIL_WAIT_MS } from './society/council-ai';
import { addEntry, type JournalEntry } from './ui/ai-journal';

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const ctx = canvas.getContext('2d')!;
const dateEl = document.querySelector<HTMLElement>('#date')!;
const infoEl = document.querySelector<HTMLElement>('#info-text')!;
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
const detail = new DetailLayer();
const night = new NightLayer();
const motion = new Motion();
const weather = new WeatherLayer();
const war = new ArmyTracker();
const battleBanner = new BattleBanner(document.querySelector<HTMLElement>('#battle')!);
let frameDt = 16;
let camera: Camera | null = null;
let world: World | null = null;
let latest: Snapshot | null = null;
let climate: ClimateView | null = null;
let burnt: Uint8Array | undefined;
/** Territoires reçus avec le climat, à redessiner dès qu'on connaît les couleurs des tribus. */
let land: Int16Array | null = null;
let anomalies: AnomalyView[] = [];
/** Contours des territoires, recalculés quand arrivent de nouvelles terres. */
let outlines: Outline[] = [];
/** Pays parcouru (plus large que les terres tenues), et ses contours. */
let range: Int16Array | null = null;
let rangeOutlines: Outline[] = [];
/** Tribu dont la fiche est ouverte, ou -1. */
let selectedTribe = -1;
/** Carte à thème affichée, et la tribu mise en avant dessus (ou -1). */
let mapMode: MapMode = 'normal';
let mapTribe = -1;
/** Couleurs données aux territoires la dernière fois (pour ne les renvoyer à la 3D que si elles changent). */
let landColorKey = '';
/** Habitant que la caméra suit, ou -1. */
let following = -1;
let currentSeed = -1;
let selected: [number, number] | null = null;
/** Habitant suivi dans l'inspecteur (son identifiant), ou -1. */
let selectedPerson = -1;
let dirty = true;
/** IA locale (Ollama) : réglages, état, questions en attente, récits du conteur. */
let ai = loadSettings();
const aiStatus: AiStatus = { state: 'off', models: [], message: '', asked: 0, answered: 0 };
let aiPanelOpen = false;
/** Les questions posées à l'IA sur cette planète, la plus récente d'abord. */
let aiJournal: JournalEntry[] = [];
const councilQueue: { entry: JournalEntry; at: number }[] = [];
let councilBusy = false;
const sagas = new Map<number, SagaView>();
let dpr = 1;

// --- Vue 3D (WebGL) : chargée seulement si on s'en sert ; la carte 2D reste disponible. ---
const host3d = document.querySelector<HTMLElement>('#view3d')!;
const params = new URLSearchParams(location.search);
const stored = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const store = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* stockage refusé : le choix ne sera pas retenu */
  }
};
const hasWebGL = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
})();
/** Qualité de départ : légère sur téléphone et tablette (écran tactile), haute sur ordinateur. */
const touchDevice = window.matchMedia('(pointer: coarse)').matches;
const askedQuality = params.get('qualite') ?? stored('qualite');
let quality: Quality = askedQuality === 'haute' ? 'high' : askedQuality === 'legere' ? 'low' : touchDevice ? 'low' : 'high';
let mode3d = hasWebGL && (params.get('vue') ?? stored('vue')) !== '2d';
/** Style de la vue en relief : 32 bits par défaut (voir Look dans render3d/view3d.ts). */
const LOOKS: { id: Look; key: string; name: string; about: string }[] = [
  { id: '16', key: '16', name: '16 bits', about: 'Gros pixels et contours noirs' },
  { id: '32', key: '32', name: '32 bits', about: 'Pixels fins, plus de couleurs' },
  { id: '64', key: '64', name: '64 bits', about: 'Image nette et lissée' },
  { id: 'real', key: 'reel', name: 'Réaliste', about: 'En perspective, inclinable' },
];
let look: Look = LOOKS.find((l) => l.key === (params.get('style') ?? stored('style')))?.id ?? '32';
let view3d: View3D | null = null;
/** Zoom maximal en 3D (pixels par case) : un habitant fait alors une centaine de pixels. */
const MAX_ZOOM_3D = 2400;
/** Planète actuellement construite en 3D (-1 : aucune). */
let seed3d = -1;
/** Derniers territoires reçus (pour la 3D quand on change de vue). */
let lastLand: Int16Array | null = null;
let lastRange: Int16Array | null = null;
let daylightNow = true;

/** Construit (ou reconstruit) la planète en 3D si ce n'est pas déjà fait. */
function sync3d() {
  if (!view3d || !world || seed3d === currentSeed) return;
  seed3d = currentSeed;
  view3d.forget();
  view3d.setWorld(world);
  if (climate) view3d.setClimate(climate, burnt);
  land = lastLand; // les territoires seront posés au prochain dessin, aux couleurs de la carte choisie
}

async function setMode(want3d: boolean) {
  mode3d = want3d && hasWebGL;
  store('vue', mode3d ? '3d' : '2d');
  if (mode3d && !view3d) {
    try {
      const { View3D } = await import('./render3d/view3d');
      view3d = new View3D(host3d, quality, look);
      view3d.attachInput(() => camera, onTap, () => (dirty = true));
    } catch (err) {
      // Pas de WebGL utilisable sur cet appareil : on reste sur la carte 2D.
      console.error(err);
      mode3d = false;
    }
  }
  document.body.classList.toggle('mode-3d', mode3d);
  // En 3D, on peut s'approcher jusqu'à voir les gestes de chacun.
  if (camera) {
    camera.maxZoom = mode3d ? MAX_ZOOM_3D : 480;
    camera.setViewport(canvas.clientWidth, canvas.clientHeight);
  }
  if (mode3d) {
    view3d?.resize();
    sync3d();
  } else {
    // La vue en relief a pu prendre les dernières terres reçues : la carte 2D les redessine aussi.
    land = lastLand;
    landColorKey = '';
  }
  updateViewButtons();
  dirty = true;
}

const modeBtn = document.querySelector<HTMLButtonElement>('#mode-btn')!;
const qualityBtn = document.querySelector<HTMLButtonElement>('#quality-btn')!;
const styleBtn = document.querySelector<HTMLButtonElement>('#style-btn')!;
const northBtn = document.querySelector<HTMLButtonElement>('#north-btn')!;
function updateViewButtons() {
  modeBtn.hidden = !hasWebGL;
  const relief = look === 'real' ? 'Vue 3D' : 'Vue iso';
  modeBtn.innerHTML = mode3d ? `${icon('map', 14)}<span class="t">Carte 2D</span>` : `${icon(look === 'real' ? 'mountain' : 'box', 14)}<span class="t">${relief}</span>`;
  modeBtn.setAttribute('aria-label', mode3d ? 'Carte 2D' : relief);
  styleBtn.hidden = !mode3d;
  const style = LOOKS.find((l) => l.id === look)!;
  styleBtn.innerHTML = `${icon(look === 'real' ? 'mountain' : 'grid', 14)}<span class="t">Style ${style.name.toLowerCase()}</span>`;
  styleBtn.setAttribute('aria-label', `Style : ${style.name}`);
  styleBtn.title = 'Choisir le style de la vue';
  modeBtn.title = mode3d ? 'Revenir à la carte vue du ciel' : 'Voir le monde en relief';
  qualityBtn.hidden = !mode3d;
  qualityBtn.innerHTML = `${icon('gauge', 14)}<span class="t">${quality === 'high' ? 'Qualité haute' : 'Qualité légère'}</span>`;
  qualityBtn.setAttribute('aria-label', quality === 'high' ? 'Qualité haute' : 'Qualité légère');
  qualityBtn.title = quality === 'high' ? 'Ombres, relief fin, forêts denses (pour ordinateur). Toucher pour alléger.' : 'Allégée pour rester fluide (téléphone). Toucher pour la haute qualité.';
  northBtn.hidden = !mode3d || !view3d || (Math.abs(view3d.yaw % (Math.PI * 2)) < 0.01 && Math.abs(view3d.tilt) < 0.01);
}
northBtn.innerHTML = `${icon('compass', 14)}<span class="t">Nord</span>`;
northBtn.setAttribute('aria-label', 'Nord en haut');
northBtn.title = 'Remettre le nord en haut';
modeBtn.addEventListener('click', () => void setMode(!mode3d));
qualityBtn.addEventListener('click', () => {
  quality = quality === 'high' ? 'low' : 'high';
  store('qualite', quality === 'high' ? 'haute' : 'legere');
  if (view3d) {
    view3d.setLook(quality, look);
    seed3d = currentSeed;
  }
  updateViewButtons();
  dirty = true;
});
// Le choix du style : un petit menu sous le bouton.
const styleMenu = document.querySelector<HTMLElement>('#style-menu')!;
function openStyleMenu(open: boolean) {
  styleMenu.hidden = !open;
  styleBtn.setAttribute('aria-expanded', String(open));
  if (!open) return;
  styleMenu.innerHTML = LOOKS.map((l) => `<button role="menuitemradio" aria-checked="${l.id === look}" data-look="${l.id}"><b>${l.name}</b><span>${l.about}</span></button>`).join('');
  const r = styleBtn.getBoundingClientRect();
  styleMenu.style.top = `${r.bottom + 6}px`;
  styleMenu.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - styleMenu.offsetWidth - 8))}px`;
  styleMenu.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
}
styleBtn.addEventListener('click', () => openStyleMenu(!!styleMenu.hidden));
document.addEventListener('pointerdown', (e) => {
  if (!styleMenu.hidden && !styleMenu.contains(e.target as Node) && !styleBtn.contains(e.target as Node)) openStyleMenu(false);
});
styleMenu.addEventListener('keydown', (e) => {
  const items = [...styleMenu.querySelectorAll('button')], at = items.indexOf(document.activeElement as HTMLButtonElement);
  if (e.key === 'Escape') {
    openStyleMenu(false);
    styleBtn.focus();
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  }
});
styleMenu.addEventListener('click', (e) => {
  const picked = (e.target as HTMLElement).closest<HTMLElement>('[data-look]')?.dataset.look as Look | undefined;
  if (!picked) return;
  openStyleMenu(false);
  styleBtn.focus();
  if (picked === look) return;
  look = picked;
  store('style', LOOKS.find((l) => l.id === look)!.key);
  if (view3d) {
    view3d.setLook(quality, look);
    seed3d = currentSeed;
  }
  updateViewButtons();
  dirty = true;
});
northBtn.addEventListener('click', () => {
  if (view3d) view3d.yaw = view3d.tilt = 0;
  updateViewButtons();
  dirty = true;
});

worker.onmessage = (e: MessageEvent<FromWorker>) => {
  const msg = e.data;
  if (msg.type === 'council') {
    for (const q of msg.requests) councilQueue.push({ entry: addEntry(aiJournal, q), at: performance.now() });
    refreshAiPanel();
    void runCouncils();
    return;
  }
  if (msg.type === 'saved') {
    savedTick = msg.card.tick;
    if (planets.current === msg.card.id) planets.warn('');
    saveDone?.();
    return;
  }
  if (msg.type === 'notSaved') {
    planets.warn(msg.full ? "Il n'y a plus assez de place sur cet appareil pour garder cette planète. En effacer une, ou la garder dans un fichier." : "Ce navigateur n'a pas pu garder cette planète (navigation privée ?). Elle sera perdue en fermant la page.");
    saveDone?.();
    return;
  }
  if (msg.type === 'lost') {
    // Illisible : on ne reste pas devant un écran vide.
    newWorld();
    if (planetsEl.hidden) void planets.toggle();
    planets.say("Cette planète n'a pas pu reprendre : ses données sont abîmées, ou elles viennent d'une version trop différente du site. En voici une nouvelle.");
    return;
  }
  if (msg.type === 'world') {
    world = msg.world;
    latest = null;
    savedTick = -1;
    settled = true;
    store('planete', planets.current);
    outlines = [];
    rangeOutlines = [];
    currentSeed = msg.seed;
    climate = null;
    burnt = undefined;
    forgetBlazes();
    mapView.setTerrain(msg.terrain, msg.terrainScale, world.width);
    detail.setWorld(world);
    // Même numéro ne veut pas dire même planète : sur celle que l'on reprend, des forêts ont été coupées.
    seed3d = -1;
    if (mode3d) sync3d();
    if (!camera) {
      camera = new Camera(world.width, world.height);
      if (mode3d) camera.maxZoom = MAX_ZOOM_3D;
      attachMapInput(canvas, camera, onTap, () => (dirty = true));
    }
    camera.setViewport(canvas.clientWidth, canvas.clientHeight);
    camera.fit();
    selected = null;
    selectedPerson = -1;
    selectedTribe = -1;
    mapTribe = -1;
    following = -1;
    inspectorEl.hidden = true;
    loadingEl.hidden = true;
    chronicle.clear();
    battleBanner.clear();
    history.clear();
    resumed = msg.page ?? null;
    if (resumed) {
      chronicle.restore(resumed.chronicle);
      history.restore(resumed.history);
    }
    dirty = true;
  } else if (msg.type === 'climate') {
    if (!world || msg.seed !== currentSeed) return;
    climate = msg.climate;
    burnt = msg.burnt;
    land = msg.land;
    range = msg.range;
    anomalies = msg.anomalies;
    // Le bois encore debout ; la forêt d'avant les haches est gardée pour dessiner les souches.
    if (!world.forest && msg.wood.some((w, i) => w < world!.wood[i])) world.forest = world.wood.slice();
    world.wood.set(msg.wood);
    if (detail.setWood() && seed3d === currentSeed) view3d?.setWood();
    mapView.setClimate(world, climate, burnt);
    lastLand = msg.land;
    lastRange = msg.range;
    if (seed3d === currentSeed) view3d?.setClimate(climate, burnt);
    if (selected) renderInspector(inspectorEl, world, climate, selected[0], selected[1], burnt, latest?.fire);
    dirty = true;
  } else {
    if (msg.seed !== currentSeed || !world) return;
    const first = !latest || latest.seed !== msg.seed;
    const prevTick = first ? msg.tick : latest!.tick;
    latest = msg;
    // Les habitants glissent jusqu'à leur nouvelle place pendant le temps qui sépare deux états.
    const tps = msg.measuredTps > 0 ? Math.max(Math.min(msg.pace, msg.measuredTps), msg.pace * 0.25) : msg.pace;
    const now = performance.now();
    noteBlazes(msg.people.tribes, now);
    motion.update(msg.seed, msg.tick, msg.people.id, msg.people.x, msg.people.y, world.width, now, ((msg.tick - prevTick) * 1000) / Math.max(0.01, tps));
    mapView.setFire(msg.fire, now);
    if (seed3d === currentSeed) view3d?.setFire(msg.fire, now);
    chronicle.add(msg.events);
    // « Jusqu'au prochain grand moment » : on s'arrête dès qu'il arrive.
    if (skipping && msg.events.some((e) => isMajor(e.text))) {
      skipping = false;
      send({ type: 'setPaused', paused: true });
      if (skipSpeed !== null) send({ type: 'setSpeed', speed: skipSpeed });
      skipSpeed = null;
      nextBtn.classList.remove('active');
    }
    history.addEvents(msg.events);
    history.record(msg.tick, msg.people.tribes);
    renderTribes();
    if (mapTribe >= 0 && !msg.people.tribes[mapTribe]?.population) mapTribe = -1;
    updateMapKey();
    // Nouvelle planète : on commence en regardant la première tribu.
    // Une planète reprise : on revient où on regardait.
    if (first && resumed?.camera && camera) {
      Object.assign(camera, resumed.camera);
      camera.setViewport(canvas.clientWidth, canvas.clientHeight);
    } else if (first && msg.people.tribes.length) focusTribe(0, false);
    updateControls();
    battleBanner.update(msg.people, msg.battle, msg.watching, msg.pace <= DAYLIGHT_MAX_TPS);
    if (selectedPerson >= 0) {
      const k = msg.people.id.indexOf(selectedPerson);
      if (k >= 0) {
        if (!pressing) renderPerson(inspectorEl, msg.people, k, following);
      } else {
        inspectorEl.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><p>Cette personne est morte.</p>`;
        selectedPerson = -1;
        following = -1;
      }
    }
    if (selectedTribe >= 0) showTribe(selectedTribe);
    dirty = true;
  }
};

/**
 * Tant qu'un doigt ou la souris appuie sur la barre des tribus ou sur une fiche, on ne la redessine pas :
 * sinon le bouton serait remplacé entre l'appui et le relâchement, et le clic perdu (en ×20, la barre
 * changeait plusieurs fois par seconde).
 */
let pressing = false;
for (const el of [tribesEl, inspectorEl, document.querySelector<HTMLElement>('#map-key')!]) el.addEventListener('pointerdown', () => (pressing = true));
const release = () => setTimeout(() => (pressing = false), 0);
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);

let tribeHtml = '';
/** Ouvre (ou rafraîchit) la fiche d'une tribu, sans tout redessiner si rien n'a changé. */
let tribeShownAt = 0;
function showTribe(id: number, force = false) {
  if (!latest || (pressing && !force)) return;
  // Ses gens bougent sans cesse : une mise à jour par seconde suffit (et laisse le temps de lire).
  const now = performance.now();
  if (!force && !inspectorEl.hidden && now - tribeShownAt < 1000) return;
  tribeShownAt = now;
  const tmp = document.createElement('div');
  const t = latest.people.tribes[id];
  const chief = latest.people.leaders[id];
  renderTribe(tmp, latest.people, id, {
    history: t ? chronicle.historyOf(id, t.name) : [],
    saga: { ai: ai.on && !!ai.model, ...sagas.get(id) },
    trend: history.trend(id, latest.tick),
    world,
    followingChief: following >= 0 && chief >= 0 && following === chief,
  });
  if (tmp.innerHTML === tribeHtml && !inspectorEl.hidden) return;
  tribeHtml = tmp.innerHTML;
  inspectorEl.innerHTML = tribeHtml;
  inspectorEl.hidden = false;
}

function openTribe(id: number) {
  aiPanelOpen = false;
  selectedTribe = id;
  mapTribe = id;
  updateMapKey(true);
  selectedPerson = -1;
  selected = null;
  tribeHtml = '';
  showTribe(id, true);
  dirty = true;
}

/** Une planète précise peut être ouverte par son numéro dans l'adresse (?graine=1234), pour la partager. */
let askedSeed = Number(new URLSearchParams(location.search).get('graine')) || 0;
// Faire glisser la carte rend la main : la caméra arrête de suivre.
const stopFollowing = (e: PointerEvent) => {
  if (e.buttons && following >= 0) {
    following = -1;
    if (latest && selectedPerson >= 0) {
      const k = latest.people.id.indexOf(selectedPerson);
      if (k >= 0) renderPerson(inspectorEl, latest.people, k, following);
    }
  }
};
canvas.addEventListener('pointermove', stopFollowing);
host3d.addEventListener('pointermove', stopFollowing);

function newWorld() {
  leave(newId());
  loadingEl.textContent = 'Création du monde…';
  send({ type: 'init', seed: askedSeed || randomSeed() });
  send({ type: 'setAi', on: ai.on && !!ai.model });
  sagas.clear();
  aiJournal = [];
  councilQueue.length = 0;
  askedSeed = 0;
}

// --- Les planètes gardées : rangées toutes seules, reprises où on les a laissées. ---
const planetsEl = document.querySelector<HTMLElement>('#planets')!;
const planets = new PlanetsPanel(planetsEl);
/** Heure de jeu de la dernière sauvegarde, et ce que la page avait retenu de la planète reprise. */
let savedTick = -1;
/** Une planète est bien arrivée à l'écran (faux entre deux planètes). */
let settled = false;
let resumed: Page | null = null;
let saveDone: (() => void) | null = null;
const SAVE_EVERY_MS = 30_000;
const newId = () => `${Date.now().toString(36)}-${randomSeed().toString(36)}`;

/** Range la planète en cours, si elle a vécu depuis la dernière fois. */
function savePlanet(): Promise<void> {
  if (!latest || !settled || latest.tick === savedTick) return Promise.resolve();
  const living = latest.people.tribes.filter((t) => t.population > 0).sort((a, b) => b.population - a.population);
  const [all, major] = chronicle.pack();
  const population = living.reduce((n, t) => n + t.population, 0);
  const card = { id: planets.current, seen: Date.now(), population, tribes: living.length, first: living[0]?.name ?? '', age: living[0]?.age ?? '' };
  const view = camera && { cx: camera.cx, cy: camera.cy, zoom: camera.zoom };
  const told = all.length ? all[all.length - 1].id : -1;
  send({ type: 'save', card, page: { chronicle: [all, major], history: history.pack(), camera: view, told, speed: skipSpeed ?? latest.speed, paused: latest.paused } });
  // Une sauvegarde qui ne répond pas ne bloque rien.
  return new Promise((ok) => {
    const timer = setTimeout(ok, 5000);
    saveDone = () => (clearTimeout(timer), ok());
  });
}

/** Quitte la planète en cours (elle est rangée) pour celle-ci. */
function leave(id: string) {
  void savePlanet();
  settled = false;
  planets.current = id;
  loadingEl.hidden = false;
}

function resume(id: string, file?: Uint8Array<ArrayBuffer>) {
  leave(id);
  loadingEl.textContent = 'Retour sur la planète…';
  send({ type: 'resume', id, file });
  send({ type: 'setAi', on: ai.on && !!ai.model });
  sagas.clear();
  aiJournal = [];
  councilQueue.length = 0;
}

planets.onNew = newWorld;
planets.onResume = (id) => resume(id);
planets.onFile = (bytes) => resume(newId(), bytes);
planets.onSave = savePlanet;
setInterval(() => {
  if (!document.hidden) void savePlanet();
}, SAVE_EVERY_MS);
// Sur téléphone, une page cachée peut être fermée sans prévenir : c'est le dernier moment sûr pour ranger.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void savePlanet();
});
window.addEventListener('pagehide', () => void savePlanet());

/** À l'ouverture : la planète d'un lien, sinon celle qu'on regardait, sinon une nouvelle. */
async function start() {
  const kept = askedSeed ? [] : await cards().catch(() => []);
  const last = kept.find((c) => c.id === stored('planete')) ?? kept[0];
  if (last) resume(last.id);
  else newWorld();
  // Le navigateur ne doit pas faire de la place en jetant des planètes. (Firefox poserait la question : on ne l'embête pas.)
  if (!/firefox/i.test(navigator.userAgent)) void navigator.storage?.persist?.().catch(() => false);
}

function onTap(sx: number, sy: number) {
  if (!camera || !world) return;
  // Carte à thème : on touche d'abord le repère d'une tribu, sinon ses terres.
  if (mapMode !== 'normal' && latest) {
    const W = world.width;
    let best = -1, bestD = 22;
    for (const t of latest.people.tribes) {
      if (!t.population) continue;
      const x = t.campX - Math.round((t.campX - camera.cx) / W) * W;
      const at = mode3d && view3d ? view3d.screenOf(x, t.campY) : flat(camera)(x, t.campY);
      const d = at ? Math.hypot(at[0] - sx, at[1] - sy) : Infinity;
      if (d < bestD) (bestD = d), (best = t.id);
    }
    if (best >= 0) {
      setMapTribe(best);
      return;
    }
  }
  if (mode3d && view3d) {
    const hit = view3d.pick(sx, sy, { cam: camera, people: latest?.people ?? null, x: motion.x, y: motion.y });
    if (hit?.kind === 'tile') {
      if (pickLand(hit.x, hit.y)) return;
      selectedTribe = -1;
      selectedPerson = -1;
      selectTile(hit.x, hit.y);
    } else if (hit) applyHit(hit);
    return;
  }
  const hit = latest ? hitTest(camera, latest.people, motion.x, motion.y, world.width, sx, sy) : null;
  if (hit) {
    applyHit(hit);
    return;
  }
  selectedTribe = -1;
  selectedPerson = -1;
  const [wx, wy] = camera.screenToWorld(sx, sy);
  if (wy < 0 || wy >= world.height) return;
  if (pickLand(((Math.floor(wx) % world.width) + world.width) % world.width, Math.floor(wy))) return;
  selectTile(((Math.floor(wx) % world.width) + world.width) % world.width, Math.floor(wy));
}

/** Sur une carte à thème, toucher des terres choisit la tribu qui les tient (ailleurs : on revoit tout le monde). */
function pickLand(x: number, y: number): boolean {
  if (mapMode === 'normal' || !world) return false;
  const i = y * world.width + x;
  const owner = lastLand && lastLand[i] >= 0 ? lastLand[i] : lastRange ? lastRange[i] : -1;
  setMapTribe(owner >= 0 && latest?.people.tribes[owner]?.population ? owner : -1);
  return true;
}

function setMapTribe(id: number) {
  mapTribe = id;
  updateMapKey(true);
  dirty = true;
}

/** On a touché une tribu ou un habitant : sa fiche s'ouvre. */
function applyHit(hit: { kind: 'person'; k: number } | { kind: 'tribe'; id: number }) {
  if (hit.kind === 'tribe') {
    if (mapMode !== 'normal') {
      setMapTribe(hit.id);
      return;
    }
    focusTribe(hit.id, true);
    openTribe(hit.id);
    return;
  }
  selectedTribe = -1;
  if (!latest) return;
  selectedPerson = latest.people.id[hit.k];
  selected = null;
  renderPerson(inspectorEl, latest.people, hit.k, following);
  dirty = true;
}

function selectTile(x: number, y: number) {
  if (!world) return;
  selected = [x, y];
  renderInspector(inspectorEl, world, climate, x, y, burnt, latest?.fire);
  dirty = true;
}

/** Centre la caméra sur le camp d'une tribu (et zoome dessus si demandé, assez pour voir le camp en entier). */
function focusTribe(id: number, zoomIn: boolean) {
  if (!camera || !latest) return;
  const t = latest.people.tribes[id];
  // Sur une carte à thème, on montre la tribu au milieu de ses voisines.
  if (zoomIn && mapMode !== 'normal') {
    frameRegion(id);
    return;
  }
  if (zoomIn) {
    const target = Math.min(camera.maxZoom, Math.max(PEOPLE_ZOOM * 3, Math.min(camera.viewW, camera.viewH) / 1.3));
    camera.zoomAt(target / camera.zoom, camera.viewW / 2, camera.viewH / 2);
  }
  camera.cx = t.campX;
  camera.cy = t.campY;
  camera.panBy(0, 0);
  dirty = true;
}

/** Cadre la carte sur une tribu et celles de sa région. */
function frameRegion(id: number) {
  if (!camera || !latest || !world) return;
  const W = world.width;
  const group = regions(latest.people.tribes, W).find((g) => g.some((t) => t.id === id));
  if (!group) return;
  const o = group[0];
  // Relatif à la première, en passant par le bord est-ouest si c'est plus court.
  const xs = group.map((t) => t.campX - o.campX - Math.round((t.campX - o.campX) / W) * W), ys = group.map((t) => t.campY - o.campY);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const target = Math.min(40, camera.viewW / (x1 - x0 + 9), camera.viewH / (y1 - y0 + 9)) * (mode3d ? 0.8 : 1);
  camera.zoomAt(target / camera.zoom, camera.viewW / 2, camera.viewH / 2);
  camera.cx = o.campX + (x0 + x1) / 2;
  camera.cy = o.campY + (y0 + y1) / 2;
  camera.panBy(0, 0);
  dirty = true;
}

/** Cadre la carte sur toutes les terres d'une tribu (ou sur son camp si elle n'en a pas encore). */
function showLand(id: number) {
  if (!camera || !latest || !world) return;
  const t = latest.people.tribes[id];
  const W = world.width;
  let minX = 0, maxX = 0, minY = 0, maxY = 0, n = 0;
  const grid = lastLand;
  if (grid)
    for (let i = 0; i < grid.length; i++) {
      if (grid[i] !== id) continue;
      // Relatif au camp, en passant par le bord est-ouest si c'est plus court.
      let dx = (i % W) + 0.5 - t.campX;
      if (dx > W / 2) dx -= W;
      if (dx < -W / 2) dx += W;
      const dy = Math.floor(i / W) + 0.5 - t.campY;
      if (!n++) [minX, maxX, minY, maxY] = [dx, dx, dy, dy];
      else [minX, maxX, minY, maxY] = [Math.min(minX, dx), Math.max(maxX, dx), Math.min(minY, dy), Math.max(maxY, dy)];
    }
  if (!n) [minX, maxX, minY, maxY] = [-4, 4, -4, 4];
  // En relief, la caméra inclinée voit moins loin qu'à plat : on recule davantage.
  const target = Math.min(camera.maxZoom, Math.min(camera.viewW / (maxX - minX + 5), camera.viewH / (maxY - minY + 5)) * (mode3d ? 0.7 : 1));
  camera.zoomAt(target / camera.zoom, camera.viewW / 2, camera.viewH / 2);
  camera.cx = t.campX + (minX + maxX) / 2;
  camera.cy = t.campY + (minY + maxY) / 2;
  camera.panBy(0, 0);
  dirty = true;
}

/** Ce que la tribu possède, en petites icônes au trait (avec leur nom pour qui survole). */
function tribeHas(t: { population: number; campFire: number; store: number; field: number; herd: number; atWar: number[]; sick: number; blaze: number; hardship: string[] }): string {
  if (!t.population) return '';
  const has: [string, string][] = [];
  if (t.campFire > 0) has.push(['flame', 'Feu au camp']);
  if (t.store / 0.3 >= t.population) has.push(['beef', 'Réserves de nourriture']);
  if (t.field > 0) has.push(['wheat', 'Champ semé']);
  if (t.herd >= 3) has.push(['paw-print', 'Troupeau']);
  // Ce qu'elle traverse : guerre, fièvre, sécheresse, grand froid (en couleur d'alerte).
  const trials: [string, string][] = [];
  if (t.atWar.length) trials.push(['swords', 'En guerre']);
  if (t.blaze > 0.2) trials.push(['flame', 'Incendie dans la ville']);
  if (t.sick) trials.push(['biohazard', 'Épidémie']);
  if (t.hardship.includes('secheresse')) trials.push(['thermometer-sun', 'Sécheresse']);
  if (t.hardship.includes('froid')) trials.push(['thermometer-snowflake', 'Hiver terrible']);
  return (
    (has.length ? `<span class="has">${has.map(([n, l]) => icon(n, 14, l)).join('')}</span>` : '') +
    (trials.length ? `<span class="has trial">${trials.map(([n, l]) => icon(n, 14, l)).join('')}</span>` : '')
  );
}

// Les tribus : nom, population ; toucher pour aller voir.
let tribesKey = '';
const chipHtml = new WeakMap<Element, string>();
function renderTribes() {
  if (!latest || pressing) return;
  const key = latest.people.tribes.map((t) => `${t.name}${t.population}${t.campFire > 0}${t.store / 0.3 >= t.population}${t.field > 0}${t.herd >= 3}${t.atWar.length}${t.sick > 0}${t.blaze > 0.2}${t.hardship.join()}`).join('|');
  if (key === tribesKey) return;
  tribesKey = key;
  // Bouton par bouton, sans les remplacer : un bouton qui reste en place garde son clic.
  latest.people.tribes.forEach((t, k) => {
    let b = tribesEl.children[k] as HTMLButtonElement | undefined;
    if (!b || b.dataset.tribe !== String(t.id)) {
      b = document.createElement('button');
      b.dataset.tribe = String(t.id);
      tribesEl.insertBefore(b, tribesEl.children[k] ?? null);
    }
    const html = `<span class="mark" style="background:rgb(${t.color.join(',')})"></span>${t.name}${tribeHas(t)}<span class="n">${t.population || 'disparue'}</span>`;
    if (chipHtml.get(b) !== html) {
      b.innerHTML = html;
      chipHtml.set(b, html);
    }
    b.className = t.population ? '' : 'gone';
    b.title = t.population ? `Aller voir la tribu ${t.name}` : `La tribu ${t.name} a disparu`;
  });
  tribesEl.classList.toggle('many', latest.people.tribes.length > 6);
  while (tribesEl.children.length > latest.people.tribes.length) tribesEl.lastElementChild!.remove();
}
tribesEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tribe]');
  if (!b) return;
  focusTribe(Number(b.dataset.tribe), true);
  // Sur téléphone, la fiche cacherait la carte à thème : on la garde pour le bouton « Sa fiche ».
  if (mapMode !== 'normal' && window.matchMedia('(max-width: 720px)').matches) setMapTribe(Number(b.dataset.tribe));
  else openTribe(Number(b.dataset.tribe));
});

// Beaucoup de tribus : la molette fait défiler la barre.
tribesEl.addEventListener('wheel', (e) => {
  if (tribesEl.scrollWidth > tribesEl.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) tribesEl.scrollLeft += e.deltaY;
}, { passive: true });

// --- Les cartes à thème : paysage, territoires, diplomatie, âges, ressources. ---
const mapModesEl = document.querySelector<HTMLElement>('#map-modes')!;
const mapKeyEl = document.querySelector<HTMLElement>('#map-key')!;
mapModesEl.innerHTML = MAP_MODES.map((m) => `<button data-map="${m.id}" title="Carte : ${m.label}" aria-label="${m.label}">${icon(m.icon, 18)}<span class="t">${m.label}</span></button>`).join('');
function setMapMode(m: MapMode) {
  mapMode = m;
  store('carte', m);
  for (const b of mapModesEl.querySelectorAll<HTMLElement>('[data-map]')) b.setAttribute('aria-pressed', String(b.dataset.map === m));
  updateMapKey(true);
  dirty = true;
}
let mapKeyHtml = '';
/** « Voir de près » : déplié sur grand écran, replié sur téléphone, puis comme on l'a laissé. */
let regionsOpen = !window.matchMedia('(max-width: 720px)').matches;
function updateMapKey(force = false) {
  if (pressing && !force) return;
  const html = latest ? renderMapKey(mapMode, latest.people.tribes, mapTribe, AGES, world?.width ?? 1) : '';
  mapKeyEl.hidden = !html;
  if (html === mapKeyHtml) return;
  mapKeyHtml = html;
  mapKeyEl.innerHTML = html;
  const more = mapKeyEl.querySelector('details');
  if (more) more.open = regionsOpen;
}
mapModesEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-map]');
  if (!b) return;
  const before = mapMode;
  setMapMode(b.dataset.map as MapMode);
  // De trop loin (ou de trop près), une carte à thème ne dit rien : on cadre la région la plus proche.
  if (before !== 'normal' || mapMode === 'normal' || !camera || !latest || !world || (camera.zoom > 14 && camera.zoom < 60)) return;
  following = -1;
  const W = world.width;
  let best = -1, bestD = Infinity;
  for (const t of latest.people.tribes) {
    if (!t.population) continue;
    const dx = Math.abs(t.campX - camera.cx);
    const d = Math.hypot(Math.min(dx, W - dx), t.campY - camera.cy);
    if (d < bestD) (bestD = d), (best = t.id);
  }
  if (best >= 0) frameRegion(best);
});
mapKeyEl.addEventListener('toggle', (e) => (regionsOpen = (e.target as HTMLDetailsElement).open), true);
mapKeyEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
  if (!b) return;
  pressing = false;
  // Sur téléphone, la liste repliée laisse voir la région choisie.
  const more = b.closest('details');
  if (more && window.matchMedia('(max-width: 720px)').matches) more.open = false;
  if (b.dataset.key === 'region') frameRegion(Number(b.dataset.tribe));
  else if (b.dataset.key === 'planet') camera?.fit(), (dirty = true);
  else if (b.dataset.key === 'all') setMapTribe(-1);
  else if (mapTribe >= 0) openTribe(mapTribe);
});
{
  const asked = params.get('carte') ?? stored('carte');
  setMapMode(MAP_MODES.find((m) => m.id === asked)?.id ?? 'normal');
}

inspectorEl.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('.ai-test')) {
    void testAi();
    return;
  }
  const sagaBtn = (e.target as HTMLElement).closest<HTMLElement>('.saga-btn');
  if (sagaBtn) {
    void startSaga(Number(sagaBtn.dataset.saga));
    return;
  }
  if ((e.target as HTMLElement).closest('.close')) {
    aiPanelOpen = false;
    inspectorEl.hidden = true;
    selected = null;
    selectedPerson = -1;
    selectedTribe = -1;
    following = -1;
    dirty = true;
    return;
  }
  // Un proche cliquable dans la fiche d'un habitant.
  const kin = (e.target as HTMLElement).closest<HTMLElement>('.person-link');
  if (kin && latest) {
    const k = latest.people.id.indexOf(Number(kin.dataset.person));
    if (k >= 0) {
      selectedPerson = latest.people.id[k];
      selectedTribe = -1;
      if (following >= 0) following = selectedPerson;
      if (camera && motion.x.length > k) {
        camera.cx = motion.x[k];
        camera.cy = motion.y[k];
        camera.panBy(0, 0);
      }
      renderPerson(inspectorEl, latest.people, k, following);
      dirty = true;
    }
    return;
  }
  // Suivre (ou ne plus suivre) un habitant avec la caméra.
  const follow = (e.target as HTMLElement).closest<HTMLElement>('.follow');
  if (follow && latest) {
    const id = Number(follow.dataset.follow);
    following = following === id ? -1 : id;
    if (following >= 0 && camera && camera.zoom < PEOPLE_ZOOM * 2) camera.zoomAt((PEOPLE_ZOOM * 3) / camera.zoom, camera.viewW / 2, camera.viewH / 2);
    const k = latest.people.id.indexOf(id);
    if (k >= 0) renderPerson(inspectorEl, latest.people, k, following);
    dirty = true;
    return;
  }
  // Les boutons de la fiche de tribu : le camp, ses terres, suivre son chef.
  const act = (e.target as HTMLElement).closest<HTMLElement>('.act');
  if (act && latest && selectedTribe >= 0) {
    const id = selectedTribe;
    if (act.dataset.act === 'camp') {
      following = -1;
      focusTribe(id, true);
    } else if (act.dataset.act === 'land') {
      following = -1;
      showLand(id);
    } else if (act.dataset.act === 'chief') {
      const chief = latest.people.leaders[id];
      following = following === chief ? -1 : chief;
      if (following >= 0 && camera && camera.zoom < PEOPLE_ZOOM * 2) camera.zoomAt((PEOPLE_ZOOM * 3) / camera.zoom, camera.viewW / 2, camera.viewH / 2);
    }
    showTribe(id, true);
    dirty = true;
    return;
  }
  // Depuis une fiche de tribu, on passe à une voisine.
  const link = (e.target as HTMLElement).closest<HTMLElement>('.tribe-link');
  if (link) {
    focusTribe(Number(link.dataset.tribe), false);
    openTribe(Number(link.dataset.tribe));
  }
});

// Contrôles du temps
SPEEDS.forEach((s, i) => {
  const b = document.createElement('button');
  b.textContent = s.label;
  b.title = s.title;
  b.setAttribute('aria-label', s.title);
  b.dataset.speed = String(i);
  b.addEventListener('click', () => send({ type: 'setSpeed', speed: s.tps }));
  speedsEl.append(b);
});
// Avancer vite jusqu'au prochain grand moment, puis s'arrêter pour le lire.
let skipping = false;
let skipSpeed: number | null = null;
const nextBtn = document.querySelector<HTMLButtonElement>('#next-moment')!;
nextBtn.innerHTML = `${icon('skip-forward', 20)}<span class="label">Prochain moment</span>`;
nextBtn.title = "Avancer jusqu'au prochain grand moment";
nextBtn.addEventListener('click', () => {
  if (!latest) return;
  if (skipping) {
    skipping = false;
    nextBtn.classList.remove('active');
    if (skipSpeed !== null) send({ type: 'setSpeed', speed: skipSpeed });
    skipSpeed = null;
    return;
  }
  skipping = true;
  skipSpeed = latest.speed;
  nextBtn.classList.add('active');
  send({ type: 'setSpeed', speed: SPEEDS[SPEEDS.length - 1].tps });
  send({ type: 'setPaused', paused: false });
});

// Une bataille commence : le temps ralentit, et un bandeau propose d'aller voir.
const BATTLES_KEY = 'batailles';
let slowForBattles = localStorage.getItem(BATTLES_KEY) !== 'non';
function setSlowForBattles(on: boolean) {
  slowForBattles = on;
  localStorage.setItem(BATTLES_KEY, on ? 'oui' : 'non');
  send({ type: 'setBattles', on });
}
send({ type: 'setBattles', on: slowForBattles });
battleBanner.onWatch = (b) => {
  if (!camera) return;
  send({ type: 'watchBattle', watch: true });
  following = -1;
  if (mapMode !== 'normal') setMapMode('normal');
  // Assez près pour voir les deux lignes, et le village derrière.
  const target = Math.min(camera.maxZoom, Math.min(camera.viewW, camera.viewH) / 0.8);
  camera.zoomAt(target / camera.zoom, camera.viewW / 2, camera.viewH / 2);
  camera.cx = b.x;
  camera.cy = b.y;
  camera.panBy(0, 0);
  dirty = true;
};
battleBanner.onSkip = () => send({ type: 'watchBattle', watch: false });
battleBanner.onNever = () => setSlowForBattles(false);

// Partager cette planète : un lien qui la rouvre telle qu'elle est née.
const shareBtn = document.querySelector<HTMLButtonElement>('#share')!;
shareBtn.innerHTML = `${icon('link', 14)}<span class="t">Partager</span>`;
shareBtn.setAttribute('aria-label', 'Partager');
shareBtn.addEventListener('click', async () => {
  if (!latest) return;
  const url = `${location.origin}${location.pathname}?graine=${latest.seed}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Earth simulation', text: `Monde n°${latest.seed}`, url });
    else {
      await navigator.clipboard.writeText(url);
      shareBtn.innerHTML = `${icon('check', 14)}<span class="t">Lien copié</span>`;
      setTimeout(() => (shareBtn.innerHTML = `${icon('link', 14)}<span class="t">Partager</span>`), 2500);
    }
  } catch {
    /* partage annulé */
  }
});

// --- IA locale (Ollama) : le conseil des chefs et le conteur. ---

async function runCouncils() {
  if (councilBusy) return;
  councilBusy = true;
  while (councilQueue.length) {
    const { entry, at } = councilQueue.shift()!;
    const q = entry.request;
    const started = performance.now();
    aiStatus.asked++;
    try {
      const answer = await deliberate(ai, q);
      aiStatus.answered++;
      // Passé ce délai, la simulation a déjà repris sans la réponse.
      entry.state = performance.now() - at > COUNCIL_WAIT_MS ? 'late' : answer.yes ? 'yes' : 'no';
      entry.speech = answer.speech;
      send({ type: 'councilAnswer', answer });
    } catch {
      aiStatus.state = 'error';
      aiStatus.message = "Ollama n'a pas répondu à temps : les chefs décident d'instinct.";
      send({ type: 'councilDrop', id: q.id });
      entry.state = 'failed';
    }
    entry.seconds = (performance.now() - started) / 1000;
    refreshAiPanel();
  }
  councilBusy = false;
}

/** Met à jour le panneau s'il est à l'écran, sans refermer les détails ouverts ni remonter en haut. */
function refreshAiPanel() {
  if (!aiPanelOpen || inspectorEl.hidden || !inspectorEl.querySelector('.ai-form')) return;
  const open = new Set([...inspectorEl.querySelectorAll<HTMLElement>('.ai-journal details[open]')].map((d) => d.dataset.id));
  const top = inspectorEl.scrollTop;
  showAiPanel();
  for (const d of inspectorEl.querySelectorAll<HTMLDetailsElement>('.ai-journal details')) d.open = open.has(d.dataset.id);
  inspectorEl.scrollTop = top;
}

function showAiPanel() {
  aiPanelOpen = true;
  inspectorEl.innerHTML = renderAiPanel(ai, aiStatus, aiJournal);
  inspectorEl.hidden = false;
}

async function testAi() {
  aiStatus.state = 'testing';
  showAiPanel();
  try {
    aiStatus.models = await listModels(ai.url);
    if (!ai.model || !aiStatus.models.includes(ai.model)) ai.model = aiStatus.models[0] ?? '';
    saveSettings(ai);
    send({ type: 'setAi', on: ai.on && !!ai.model });
    aiStatus.state = aiStatus.models.length ? 'ok' : 'error';
    aiStatus.message = aiStatus.models.length ? '' : 'Ollama répond, mais aucun modèle n’est installé (voir l’étape 3).';
  } catch (err) {
    aiStatus.state = 'error';
    aiStatus.message =
      (err as Error).message === 'refusé'
        ? "Ollama refuse ce site : il manque l'autorisation OLLAMA_ORIGINS (étape 4)."
        : "Impossible de joindre Ollama. Est-il lancé ? Si oui, vérifie que tu n'es pas dans Safari, l'autorisation OLLAMA_ORIGINS (étape 4) et que le navigateur a le droit d'accéder au réseau local.";
  }
  showAiPanel();
}

const aiBtn = document.querySelector<HTMLButtonElement>('#ai-btn')!;
aiBtn.innerHTML = `${icon('cpu', 14)}<span class="t">IA locale</span>`;
aiBtn.setAttribute('aria-label', 'IA locale');
aiBtn.addEventListener('click', () => {
  selected = null;
  selectedPerson = -1;
  selectedTribe = -1;
  showAiPanel();
  if (aiStatus.state === 'off') void testAi();
  dirty = true;
});
inspectorEl.addEventListener('change', (e) => {
  if ((e.target as HTMLElement).matches('[data-battles]')) return setSlowForBattles((e.target as HTMLInputElement).checked);
  const form = (e.target as HTMLElement).closest<HTMLFormElement>('.ai-form');
  if (!form) return;
  const data = new FormData(form);
  const url = String(data.get('url') || '').trim();
  const changedUrl = url !== ai.url;
  ai = { on: data.get('on') === 'on', url: url || ai.url, model: String(data.get('model') || ai.model) };
  saveSettings(ai);
  send({ type: 'setAi', on: ai.on && !!ai.model });
  if (changedUrl) void testAi();
});

async function startSaga(id: number) {
  if (!latest) return;
  const t = latest.people.tribes[id];
  if (!t) return;
  sagas.set(id, { ai: true, loading: true });
  tribeHtml = '';
  showTribe(id, true);
  const events = chronicle.historyOf(id, t.name, 30).reverse().map((e) => e.text);
  try {
    const text = await tellSaga(ai, t.name, events);
    sagas.set(id, { ai: true, text });
  } catch {
    sagas.set(id, { ai: true, error: "Le conteur n'a pas pu parler : Ollama ne répond pas." });
  }
  if (selectedTribe === id) {
    tribeHtml = '';
    showTribe(id);
  }
}

// Légende de la carte.
const legendBtn = document.querySelector<HTMLButtonElement>('#legend-btn')!;
legendBtn.innerHTML = `${icon('circle-help', 14)}<span class="t">Légende</span>`;
legendBtn.setAttribute('aria-label', 'Légende');
legendBtn.addEventListener('click', () => {
  selected = null;
  selectedPerson = -1;
  selectedTribe = -1;
  inspectorEl.innerHTML = renderLegend(slowForBattles);
  inspectorEl.hidden = false;
  dirty = true;
});

chronicle.onPick = (id) => {
  focusTribe(id, true);
  openTribe(id);
};

const historyEl = document.querySelector<HTMLElement>('#history')!;
const history = new HistoryView(historyEl);
const historyBtn = document.querySelector<HTMLButtonElement>('#history-btn')!;
historyBtn.innerHTML = `${icon('chart-line', 20)}<span class="label">Histoire</span>`;
historyBtn.addEventListener('click', () => history.toggle());
history.onPick = (id) => {
  focusTribe(id, true);
  openTribe(id);
};
// La chronique et l'histoire occupent la même place : en ouvrir une ferme l'autre.
{
  const chronicleEl = document.querySelector<HTMLElement>('#chronicle')!;
  const watch = (a: HTMLElement, b: HTMLElement) =>
    new MutationObserver(() => {
      if (!a.hidden) b.hidden = true;
    }).observe(a, { attributes: true, attributeFilter: ['hidden'] });
  watch(historyEl, chronicleEl);
  watch(chronicleEl, historyEl);
  // Les planètes aussi, par-dessus la fiche.
  for (const el of [historyEl, chronicleEl]) watch(planetsEl, el);
  for (const el of [historyEl, chronicleEl, inspectorEl]) watch(el, planetsEl);
  new MutationObserver(() => {
    if (!planetsEl.hidden && !inspectorEl.hidden) inspectorEl.querySelector<HTMLButtonElement>('.close')?.click();
  }).observe(planetsEl, { attributes: true, attributeFilter: ['hidden'] });
}
document.querySelector('#chronicle-btn')!.innerHTML = `${icon('book-open', 20)}<span class="label">Chronique</span>`;
newWorldBtn.innerHTML = `${icon('globe', 20)}<span class="label">Planètes</span>`;
// Sur téléphone, la fiche et la chronique occupent la même place : en ouvrir une ferme l'autre.
{
  const narrow = window.matchMedia('(max-width: 720px)');
  const chronicleEl = document.querySelector<HTMLElement>('#chronicle')!;
  const oneAtATime = (shown: HTMLElement, other: HTMLElement) =>
    new MutationObserver(() => {
      if (narrow.matches && !shown.hidden) other.hidden = true;
    }).observe(shown, { attributes: true, attributeFilter: ['hidden'] });
  oneAtATime(inspectorEl, chronicleEl);
  const historyPanel = document.querySelector<HTMLElement>('#history')!;
  // L'histoire s'ouvre en grand sur tous les écrans : jamais en même temps qu'une fiche.
  new MutationObserver(() => {
    if (!inspectorEl.hidden) historyPanel.hidden = true;
  }).observe(inspectorEl, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => {
    if (!historyPanel.hidden && !inspectorEl.hidden) inspectorEl.querySelector<HTMLButtonElement>('.close')?.click();
  }).observe(historyPanel, { attributes: true, attributeFilter: ['hidden'] });
  // Fermer la fiche par son bouton, pour oublier aussi la case ou l'habitant suivi.
  new MutationObserver(() => {
    if (narrow.matches && !chronicleEl.hidden && !inspectorEl.hidden) inspectorEl.querySelector<HTMLButtonElement>('.close')?.click();
  }).observe(chronicleEl, { attributes: true, attributeFilter: ['hidden'] });
}
playBtn.addEventListener('click', () => {
  if (latest) send({ type: 'setPaused', paused: !latest.paused });
});
newWorldBtn.addEventListener('click', () => void planets.toggle());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    playBtn.click();
  }
  const i = Number(e.key) - 1;
  if (i >= 0 && i < SPEEDS.length) send({ type: 'setSpeed', speed: SPEEDS[i].tps });
  if (camera && (e.key === '+' || e.key === '=')) camera.zoomAt(1.25, camera.viewW / 2, camera.viewH / 2), (dirty = true);
  if (camera && e.key === '-') camera.zoomAt(0.8, camera.viewW / 2, camera.viewH / 2), (dirty = true);
});

function updateControls() {
  if (!latest) return;
  if (playBtn.dataset.paused !== String(latest.paused)) {
    playBtn.dataset.paused = String(latest.paused);
    playBtn.innerHTML = icon(latest.paused ? 'play' : 'pause', 20);
    playBtn.setAttribute('aria-label', latest.paused ? 'Reprendre' : 'Pause');
    playBtn.title = latest.paused ? 'Reprendre (espace)' : 'Pause (espace)';
  }
  speedsEl.querySelectorAll('button').forEach((b, i) => b.classList.toggle('active', Math.abs(SPEEDS[i].tps - latest!.speed) < 1e-6));
  const rate =
    latest.pace <= DAYLIGHT_MAX_TPS
      ? `${Math.round(latest.measuredTps) || '…'} heure${latest.measuredTps >= 1.5 ? 's' : ''}/s`
      : `${Math.round(latest.measuredTps / 24) || '…'} jours/s`;
  const council = latest.deliberating.length ? latest.people.tribes[latest.deliberating[0]] : undefined;
  infoEl.textContent = `Monde n°${latest.seed} · ${council ? `le conseil de la tribu ${council.name} délibère…` : latest.paused ? 'en pause' : latest.battle >= 0 ? 'le temps ralentit pour une bataille' : rate}`;
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * dpr);
  canvas.height = Math.round(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera?.setViewport(canvas.clientWidth, canvas.clientHeight);
  view3d?.resize();
  dirty = true;
}
window.addEventListener('resize', resize);
resize();

/** Temps d'animation (ms) : flammes, fumée, jambes des marcheurs ; il s'arrête en pause. */
let visualTime = 0;
/** Temps des troupeaux (heures de jeu, mais au plus 2 heures par seconde pour qu'ils ne s'agitent pas en accéléré). */
let herdTime = 0;
let lastHerdTick = 0;
let lastFrame = performance.now();
let lastDate = '';

/**
 * Dessin d'une image, couche par couche : terrain, détails du paysage, saisons, camps,
 * bêtes, habitants, fumées, nuit (avec la lumière des feux), flammes, étiquettes.
 */
function draw(now: number) {
  if (!camera) return;
  const themed = mapMode !== 'normal';
  const tribes = latest?.people.tribes ?? [];
  const colors = landColors(mapMode, tribes, mapTribe, AGES);
  const tag = tribeTag(mapMode, tribes, mapTribe);
  const mark = themed ? mapTribe : -1;
  if (mode3d && view3d && seed3d === currentSeed) {
    const key = [...colors].join('|');
    if (key !== landColorKey) land ??= lastLand;
    if (land && latest) {
      landColorKey = key;
      view3d.setTerritory(land, [...colors].map(([id, color]) => ({ id, color })), lastRange);
      land = null;
    }
    view3d.veil = themed ? 0.75 : 0;
    const ready = !!latest && motion.x.length === latest.people.id.length;
    const f = {
      cam: camera,
      people: ready ? latest!.people : null,
      x: motion.x,
      y: motion.y,
      vx: motion.vx,
      vy: motion.vy,
      tick: motion.tick,
      daylight: daylightNow,
      time: visualTime,
      herdTime,
      now,
      dt: frameDt,
      selected,
      selectedPerson,
      climate,
      fire: latest?.fire ?? null,
      war,
    };
    view3d.render(f);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    if (mapMode === 'diplomatie' && latest && world) {
      const v3 = view3d;
      drawTies(ctx, (x, y) => v3.screenOf(x, y), camera, tribes, world.width, mapMode, mapTribe);
    }
    if (mapMode === 'produits' && world) {
      const v3 = view3d;
      drawTrade(ctx, (x, y) => v3.screenOf(x, y), camera, tribes, world.width, mapTribe);
    }
    if (mapMode === 'ressources' && world) {
      const v3 = view3d;
      drawOres(ctx, (x, y) => v3.screenOf(x, y), camera, world);
    }
    view3d.drawLabels(ctx, f, tag, mark, themed);
    if (world && (!themed || mapMode === 'diplomatie')) {
      const v3 = view3d;
      drawArmies(ctx, (x, y) => v3.screenOf(x, y), camera, war, tribes, world.width, visualTime);
    }
    if (northBtn.hidden !== (Math.abs(view3d.yaw % (Math.PI * 2)) < 0.01 && Math.abs(view3d.tilt) < 0.01)) updateViewButtons();
    return;
  }
  mapView.drawTerrain(ctx, camera);
  detail.draw(ctx, camera, dpr);
  mapView.drawOverlay(ctx, camera);
  if (themed) {
    ctx.fillStyle = 'rgba(24,21,17,0.62)';
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
  }
  if (land && world) {
    outlines = territoryOutlines(land, world.width, world.height);
    land = null;
  }
  if (range && world) {
    rangeOutlines = territoryOutlines(range, world.width, world.height);
    range = null;
  }
  if (latest && world) {
    const strong = themed ? mapTribe : selectedTribe;
    const boost = !themed ? 1 : camera.zoom < 12 ? 1.6 : 2.4;
    drawTerritory(ctx, camera, rangeOutlines, colors, world.width, strong, true, boost);
    drawTerritory(ctx, camera, outlines, colors, world.width, strong, false, boost);
  }
  if (latest && world && (!themed || mapMode === 'diplomatie' || mapMode === 'monnaies' || mapMode === 'produits' || mapMode === 'ressources')) drawRoads(ctx, camera, latest.people.tribes, world.width, waterways(world));
  if (latest && !themed && world) drawGroves(ctx, camera, latest.people.tribes, world.width);
  if (latest && world && !themed) drawBridges(ctx, camera, latest.people.bridges, world.width);
  if (latest && world && !themed) drawCaravans(ctx, camera, latest.people.tribes, world.width, herdTime, waterways(world));
  if (latest && world) drawSea(ctx, camera, world, latest.people.tribes, herdTime, themed, themed ? [] : [...war.ships(tribes, herdTime), ...fleets(latest.people.seaFights, tribes, motion.tick, herdTime)]);
  if (world && !themed) drawAnomalies(ctx, camera, anomalies, world.width);
  let scene: PeopleScene | null = null;
  const campBiome = (x: number, y: number) => world!.biome[tileIndex(world!, x, y)] as Biome;
  let torches: ReturnType<typeof drawStanding> = [];
  if (latest && world && motion.x.length === latest.people.id.length) {
    scene = { cam: camera, v: latest.people, x: motion.x, y: motion.y, vx: motion.vx, vy: motion.vy, worldW: world.width, biomeAt: campBiome, waters: waterways(world), selectedId: selectedPerson, time: visualTime, things: war.camps(tribes), now, tick: motion.tick };
    // Sur une carte à thème, les gens et les bêtes n'apparaissent que de près.
    if (!themed || camera.zoom >= 60) {
      drawCampGrounds(ctx, scene);
      drawAnimals(ctx, camera, world, climate, herdTime);
      torches = drawStanding(ctx, scene);
      drawSmoke(ctx, scene);
    }
  }
  mapView.drawFireSmoke(ctx, camera, now);
  if (world && night.strength > 0) {
    night.update(motion.tick, world.width, world.height);
    const lights: Light[] = [];
    if (scene) peopleLights(scene, lights);
    mapView.fireLights(camera, lights);
    night.draw(ctx, camera, world.width, world.height, lights);
  }
  if (!themed) mapView.drawFires(ctx, camera, latest?.fire ?? null, now);
  if (scene && !themed) drawGlows(ctx, scene, torches);
  mapView.drawSelection(ctx, camera, selected);
  if (latest && world) {
    if (!themed || mapMode === 'diplomatie') drawTies(ctx, flat(camera), camera, tribes, world.width, mapMode, mark);
  }
  if (world && !themed) weather.draw(ctx, camera, world, climate, motion.tick, now, frameDt);
  if (world && mapMode === 'produits') drawTrade(ctx, flat(camera), camera, tribes, world.width, mapTribe);
  if (world && mapMode === 'ressources') drawOres(ctx, flat(camera), camera, world);
  if (scene) drawLabels(ctx, scene, tag, mark, themed);
  if (world && (!themed || mapMode === 'diplomatie')) drawArmies(ctx, flat(camera), camera, war, tribes, world.width, visualTime);
}

let drawFailed = false;
function render(now: number) {
  // Rappelé d'abord : une erreur de dessin ne doit jamais arrêter l'affichage (ni le zoom).
  requestAnimationFrame(render);
  try {
    frame(now);
  } catch (err) {
    if (!drawFailed) console.error(err);
    drawFailed = true;
    dirty = true;
  }
}

/** La fiche ouverte : la simulation n'envoie les textes que de cette personne-là. */
let inspected = -1;

function frame(now: number) {
  if (selectedPerson !== inspected) send({ type: 'inspect', id: (inspected = selectedPerson) });
  const dt = Math.min(100, now - lastFrame);
  frameDt = dt;
  lastFrame = now;
  const paused = !latest || latest.paused;
  if (!paused) visualTime += dt;
  const moving = motion.frame(now);
  // La simulation place les gens à la case près : on ramène au bord ceux qui seraient au milieu d'un lac.
  if (world) waterways(world).ashore(motion.ids, motion.x, motion.y);
  // La caméra suit l'habitant choisi.
  if (following >= 0 && camera && latest) {
    const k = latest.people.id.indexOf(following);
    if (k >= 0 && k < motion.x.length) {
      camera.cx = motion.x[k];
      camera.cy = motion.y[k];
      camera.panBy(0, 0);
      dirty = true;
    } else following = -1;
  }
  if (latest && world) war.update(latest.people, latest.seed, motion.tick, visualTime, paused ? 0 : dt, world.width, Math.min(latest.pace, latest.measuredTps || latest.pace));
  const dTick = motion.tick - lastHerdTick;
  lastHerdTick = motion.tick;
  if (dTick > 0) herdTime += Math.min(dTick, (dt / 1000) * 2);
  // Le jour et la nuit ne se montrent que si une journée dure assez longtemps à l'écran (sinon ça clignote).
  // Les cartes à thème se lisent toujours en plein jour.
  const daylight = !!latest && mapMode === 'normal' && (latest.paused || latest.pace <= DAYLIGHT_MAX_TPS);
  daylightNow = daylight;
  const easing = night.ease(daylight ? 1 : 0, dt);
  if (camera && world) {
    // L'heure affichée est celle du lieu regardé (le soleil ne se lève pas partout en même temps).
    const date = formatDate(Math.floor(localTick(motion.tick, camera.cx, world.width)));
    if (date !== lastDate) dateEl.textContent = lastDate = date;
  }
  // On ne redessine que si quelque chose bouge (économise la batterie).
  if (camera && (dirty || moving || easing || !paused || detail.pending || mapView.glowing || blazing() || weather.active || (mode3d && view3d?.animating))) {
    dirty = false;
    draw(now);
  }
}
requestAnimationFrame(render);
void setMode(mode3d);
void start();
