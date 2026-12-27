import './style.css';
import { icon } from './ui/icons';
import { randomSeed } from './core/rng';
import { DAYLIGHT_MAX_TPS, SPEEDS, TICKS_PER_YEAR, tickToDate } from './core/time';
import { localHour, localTick } from './climate/sun';
import { Camera } from './render/camera';
import { MapView } from './render/mapView';
import { DetailLayer } from './render/detail';
import { blazing, forgetBlazes, noteBlazes } from './render/cityfire';
import { forgetRuins, noteRuins, ruinsOf } from './render/ruins';
import { villagePlan } from './render/village';
import { drawScars, drawWarSky } from './render/modern-war';
import { drawAvenues, drawCityLights, drawFlights, drawTracks, drawTraffic, drawWorksSmoke, type Map2D } from './render/modern-map';
import { NightLayer, type Light } from './render/night';
import { Motion } from './render/motion';
import { shortName } from './events/nations';
import { Sharpness } from './render/sharpness';
import { patience } from './render/fields';
import { Still } from './render/still';
import { Streets } from './render/streets';
import { WeatherLayer, showerAt } from './render/weather';
import { drawAnimals } from './render/animals';
import { FIGURE_ZOOM, PEOPLE_ZOOM, drawCampGrounds, drawGlows, drawLabels, drawSmoke, drawStanding, hitTest, peopleLights, type PeopleScene } from './render/peopleLayer';
import { formatDate } from './ui/format';
import { attachMapInput } from './ui/input';
import { renderInspector, renderLegend, renderPerson, renderTribe, type Tab } from './ui/inspector';
import { drawBridges } from './render/bridges';
import { drawGroves } from './render/groves';
import { fleets } from './render/seafight';
import { Chart, drawVoyages, knownFrame, voyageShips, type Atlas } from './render/chart';
import { drawSea } from './render/ships';
import { ArmyTracker, drawArmies } from './render/armies';
import { drawAnomalies, drawRoads, drawTies, flat, type AnomalyView } from './render/politics';
import { drawDesigns } from './render/designs';
import { drawOres, seamsAsked } from './render/ores';
import { banner } from './render/labels';
import { drawQuarters } from './render/quarters';
import { drawTrade } from './render/trade';
import { drawCaravans, drawPacks } from './render/market';
import { convoyFires, convoyPacks, convoyShips, drawConvoys } from './render/convoys';
import { MAP_MODES, faithZones, landColors, regions, tribeTag, type MapMode } from './render/mapModes';
import { renderMapKey } from './ui/map-key';
import { AGES } from './mind/inventions';
import { drawVeins, veinAt } from './render/veins';
import { drawPosts, postAt } from './render/posts';
import { drawFigures, figureAt } from './render/figures';
import { buildingAt, drawTouched, flatLift, found, portraitOf, scapeOf, type Lift, type Touched } from './render/touched';
import { cardOf, renderCard } from './ui/building-card';
import { renderVein } from './ui/veins';
import { paintPost, renderPost } from './ui/posts';
import { drawTerritory, territoryOutlines, type Outline } from './render/territoryLayer';
import { BattleBanner } from './ui/battle-banner';
import { ChronicleView, isMajor } from './ui/chronicle';
import { HistoryView } from './ui/history';
import { LorePanel } from './ui/lore/panel';
import { AgeWatch, NewAgePage, type Step } from './ui/new-age';
import { WarEndPage, WarWatch, worthPage } from './ui/war-end';
import type { War } from './society/annals';
import { Liftoffs } from './render/liftoff';
import { AgeParties } from './render/age-party';
import { MiniMap, cornersOf } from './ui/minimap';
import { buildTime, sharper, unhurried } from './render/building-sprites';
import { Album } from './ui/album/album';
import { Spyglass, sightsOf, type Sight } from './ui/spyglass';
import { kindOf, Moments } from './ui/moments';
import { MoonScreen } from './ui/moon/screen';
import { CarnetPanel } from './ui/carnet';
import { PowersBar } from './ui/powers-bar';
import { Director, type Shot } from './ui/director';
import { LOOKS, renderSettings } from './ui/settings';
import { AppShell, Awake, FrameRate, canFullscreen, toggleFullscreen } from './ui/app';
import { BREATH_PER_PAGE, DEED } from './society/deeds';
import { Film, type News } from './ui/film';
import type { Frame } from './society/reel';
import { Flight } from './render/flight';
import { drawBanners } from './render/crest';
import { Gestures, drawAim } from './render/gestures';
import { MEDALS, type TrialDef, scoreOf } from './society/trials';
import { ChosenPanel } from './ui/chosen';
import { Trials } from './ui/trials';
import { PlanetsPanel } from './ui/planets';
import { listen } from './ui/ears';
import { FamilyPanel, drawKin } from './ui/family';
import type { HouseView } from './society/house';
import type { PeopleView, TribeView } from './agents/people';
import type { ChronicleEvent } from './events/chronicle';
import { Soundscape, VOLUMES, type Volume } from './ui/sound';
import { STARTS, type Start, Welcome, fetchStart } from './ui/starts';
import { cards } from './worker/shelf';
import type { ClimateView } from './climate/climate';
import { type World, tileIndex } from './world/world';
import { apart } from './render/apart';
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
const yearEl = document.querySelector<HTMLElement>('#year i')!;
const infoEl = document.querySelector<HTMLElement>('#info-text')!;
const playBtn = document.querySelector<HTMLButtonElement>('#play')!;
const speedsEl = document.querySelector<HTMLElement>('#speeds')!;
const inspectorEl = document.querySelector<HTMLElement>('#inspector')!;
const tribesEl = document.querySelector<HTMLElement>('#tribes')!;
const loadingEl = document.querySelector<HTMLElement>('#loading')!;
const chronicle = new ChronicleView(
  document.querySelector<HTMLElement>('#chronicle')!,
  document.querySelector<HTMLButtonElement>('#chronicle-btn')!,
);

const worker = new Worker(new URL('./worker/sim.worker.ts', import.meta.url), { type: 'module' });
const send = (msg: ToWorker) => worker.postMessage(msg);

const mapView = new MapView();
const detail = new DetailLayer();
const night = new NightLayer();
const motion = new Motion();
const streets = new Streets();
const weather = new WeatherLayer();
const war = new ArmyTracker();
const battleBanner = new BattleBanner(document.querySelector<HTMLElement>('#battle')!);
const moments = new Moments(document.querySelector<HTMLElement>('#moment')!);
const flight = new Flight();
/** Tribu dont on regarde le camp : la caméra y retourne quand il déménage, tant qu'on n'a pas touché à la carte (-1 : aucune). */
let watching = -1;
const gestures = new Gestures();
const family = new FamilyPanel(document.querySelector<HTMLElement>('#family')!, () => pressing);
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
/** Tribu dont la fiche est ouverte, ou -1, et l'onglet qu'on y lit. */
let selectedTribe = -1;
/** Le gisement dont la fiche est ouverte (-1 : aucun). */
let selectedVein = -1;
let selectedPost = -1;
/** Le bâtiment dont la fiche est ouverte (voir render/touched.ts). */
let touched: Touched | null = null;
let tribeTab: Tab = 'apercu';
/** Carte à thème affichée, et la tribu mise en avant dessus (ou -1). */
let mapMode: MapMode = 'normal';
/** Le parchemin des marins, et ce qu'ils y ont dessiné (voir render/chart.ts). */
const chart = new Chart();
let atlases: Atlas[] = [];
let mapTribe = -1;
/** Couleurs données aux territoires la dernière fois (pour ne les renvoyer à la 3D que si elles changent). */
let landColorKey = '';
/** Habitant que la caméra suit, ou -1. */
let following = -1;
/** La caméra suit cette personne, ou plus personne. Suivre quelqu'un d'autre fait aussi quitter la famille que l'on suivait. */
function follow(id: number) {
  following = id;
  if (id !== family.view?.head) family.tracking = false;
}
function showPerson(k: number) {
  const v = latest!.people;
  renderPerson(inspectorEl, v, k, following, !!family.view?.living.includes(v.id[k]));
}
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
/** Style de la vue en relief : 32 bits par défaut. */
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
/** Au cinéma et à l'arrivée sur une planète, une scène qui tombe en pleine nuit se montre en plein jour. */
let brighten = false;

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
    still.drop();
    detail.pending = false;
    view3d?.resize();
    sync3d();
  } else {
    // La vue en relief a pu prendre les dernières terres reçues : la carte 2D les redessine aussi.
    land = lastLand;
    landColorKey = '';
  }
  updateViewButtons();
  // (Les deux vues n'ont pas la même finesse.)
  resize();
}

const northBtn = document.querySelector<HTMLButtonElement>('#north-btn')!;
northBtn.innerHTML = `${icon('compass', 14)}<span class="t">Nord</span>`;
northBtn.setAttribute('aria-label', 'Nord en haut');
northBtn.title = 'Remettre le nord en haut';
const turned = () => !!view3d && (Math.abs(view3d.yaw % (Math.PI * 2)) >= 0.01 || Math.abs(view3d.tilt) >= 0.01);
function updateViewButtons() {
  northBtn.hidden = !mode3d || !turned();
  showSettings();
}

// --- Les réglages : la vue, son style, sa qualité, et les aides. ---
const settingsEl = document.querySelector<HTMLElement>('#settings')!;
function showSettings() {
  if (!settingsEl.hidden) settingsEl.innerHTML = renderSettings({ volume: sound.level, webgl: hasWebGL, mode3d, look, high: quality === 'high', slowForBattles, aiOn: ai.on && !!ai.model, fps: showFps, mini: minimap.on, spy: spyglass.on, album: album.on, install: shell.state, full: canFullscreen() && shell.state !== 'faite' ? !!document.fullscreenElement : null });
}
// Le son : fabriqué sur place, à partir de ce que l'on regarde. Il attend le premier geste, comme l'exigent les navigateurs.
const sound = new Soundscape(VOLUMES.find(([v]) => v === stored('son'))?.[0] ?? 'doux');
/** Le volume d'avant la coupure, pour le bouton « Son ». */
let louder: Volume = sound.level === 'coupe' ? 'doux' : sound.level;
function setVolume(v: Volume) {
  if (v !== 'coupe') louder = v;
  sound.setVolume(v);
  store('son', v);
  showSound();
  showSettings();
}
function showSound() {
  const off = sound.level === 'coupe';
  tool('#sound-btn', off ? 'volume-x' : 'volume-2', 'Son', off ? 'Remettre le son' : 'Couper le son').setAttribute('aria-pressed', String(!off));
}
for (const gesture of ['pointerdown', 'keydown']) window.addEventListener(gesture, () => sound.wake(), { passive: true });
document.addEventListener('visibilitychange', () => sound.hide(document.hidden));
/** Quatre fois par seconde : ce que l'on entend d'où l'on regarde. */
setInterval(() => {
  if (document.hidden || sound.level === 'coupe' || !camera || !world) return;
  const hour = localHour(motion.tick, camera.cx, world.width), shower = showerAt(camera, world, climate, motion.tick);
  sound.update(
    listen({
      world,
      climate,
      tribes: latest?.people.tribes ?? [],
      x: camera.cx,
      y: camera.cy,
      zoom: camera.zoom,
      view: Math.min(camera.viewW, camera.viewH),
      night: daylightNow ? Math.max(0, Math.min(1, (Math.abs(hour - 12) - 5.5) / 1.5)) : 0,
      rain: shower.snow ? 0 : shower.force,
      battle: !!latest && latest.battle >= 0 && latest.watching,
    }),
  );
}, 250);
// Installer le jeu, le garder sans réseau, laisser l'écran allumé pendant un film.
const shell = new AppShell();
const awake = new Awake();
shell.onChange = showSettings;
document.addEventListener('fullscreenchange', showSettings);
// Pour savoir si un téléphone suit : la mesure s'affiche à côté du nombre d'habitants.
const frameRate = new FrameRate();
const fpsEl = document.querySelector<HTMLElement>('#fps')!;
let showFps = stored('images') === 'oui';
fpsEl.hidden = !showFps;
function restyle() {
  if (view3d) {
    view3d.setLook(quality, look);
    seed3d = currentSeed;
  }
  updateViewButtons();
  dirty = true;
}
settingsEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('.close')) settingsEl.hidden = true;
  const go = target.closest<HTMLElement>('[data-go]')?.dataset.go;
  if (go === 'legende') showLegend();
  else if (go === 'ia') openAi();
  else if (go === 'installer') void shell.install();
  else if (go === 'plein') void toggleFullscreen().catch(() => undefined);
  else if (go === 'partage') void share(target.closest<HTMLElement>('[data-go]')!);
  const b = target.closest<HTMLElement>('[data-set]');
  if (!b) return;
  const { set, value } = b.dataset;
  if (set === 'vue') void setMode(value === '3d');
  else if (set === 'son') setVolume(value as Volume);
  else if (set === 'qualite') {
    quality = value === 'haute' ? 'high' : 'low';
    store('qualite', value!);
    restyle();
  } else if (set === 'style' && value !== look) {
    look = value as Look;
    store('style', LOOKS.find((l) => l.id === look)!.key);
    restyle();
  }
});
settingsEl.addEventListener('change', (e) => {
  const box = e.target as HTMLInputElement;
  if (box.matches('[data-battles]')) setSlowForBattles(box.checked);
  else if (box.matches('[data-fps]')) {
    showFps = box.checked;
    fpsEl.hidden = !showFps;
    store('images', showFps ? 'oui' : 'non');
  } else if (box.matches('[data-spy]')) {
    spyglass.on = box.checked;
    store('lunette', box.checked ? 'oui' : 'non');
    dirty = true;
  } else if (box.matches('[data-album]')) {
    album.on = box.checked;
    store('album', box.checked ? 'oui' : 'non');
  } else if (box.matches('[data-mini]')) {
    minimap.on = box.checked;
    store('petite-carte', box.checked ? 'oui' : 'non');
    dirty = true;
  }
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
  if (msg.type === 'power') {
    powers.result(msg);
    if (msg.ok && msg.id === 'foudre') sound.cue('tonnerre');
    gestures.add(msg, performance.now());
    dirty = true;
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
    sound.setSeed(currentSeed);
    climate = null;
    atlases = [];
    burnt = undefined;
    forgetBlazes();
    forgetRuins();
    minimap.clear();
    spyglass.lookout.clear();
    parties.clear();
    liftoffs.clear();
    newAge.close();
    warEnd.close();
    mapView.setTerrain(msg.terrain, msg.terrainScale, world.width);
    detail.setWorld(world);
    still.drop();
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
    // Sans cela, la caméra d'une planète reprise repartait vers la tribu que l'on regardait sur la précédente.
    watching = -1;
    following = -1;
    inspectorEl.hidden = true;
    loadingEl.hidden = true;
    chronicle.clear();
    moments.clear();
    moonScreen.clear();
    family.tracking = false;
    family.update(null, []);
    houseRead = Infinity;
    carnet.clear(msg.page?.since);
    flight.stop();
    stopCinema();
    battleBanner.clear();
    history.clear();
    lore.clear();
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
    atlases = msg.atlases;
    // Le bois encore debout ; la forêt d'avant les haches est gardée pour dessiner les souches.
    if (!world.forest && msg.wood.some((w, i) => w < world!.wood[i])) world.forest = world.wood.slice();
    world.wood.set(msg.wood);
    if (detail.setWood() && seed3d === currentSeed) view3d?.setWood();
    mapView.setClimate(world, climate, burnt);
    weatherNews++;
    lastLand = msg.land;
    lastRange = msg.range;
    if (seed3d === currentSeed) view3d?.setClimate(climate, burnt);
    if (selected) renderInspector(inspectorEl, world, climate, selected[0], selected[1], burnt, latest?.fire);
    dirty = true;
  } else if (msg.type === 'reel') {
    if (msg.seed === currentSeed) showFilm(msg.frames);
  } else {
    if (msg.seed !== currentSeed || !world) return;
    const first = !latest || latest.seed !== msg.seed;
    const prevTick = first ? msg.tick : latest!.tick;
    if (world) apart(msg.people, waterways(world));
    latest = msg;
    // Les habitants glissent jusqu'à leur nouvelle place pendant le temps qui sépare deux états.
    const tps = msg.measuredTps > 0 ? Math.max(Math.min(msg.pace, msg.measuredTps), msg.pace * 0.25) : msg.pace;
    const now = performance.now();
    noteBlazes(msg.people.tribes, now);
    noteRuins(msg.people.tribes, msg.tick);
    // Une ville qui brûle hors de l'écran : on retient ses maisons pour montrer plus tard celles qu'elle a perdues.
    for (const t of msg.people.tribes) if (t.blaze > 0 && t.village) ruinsOf(t, villagePlan(t, waterways(world)));
    motion.update(msg.seed, msg.tick, msg.people.id, msg.people.x, msg.people.y, world.width, now, ((msg.tick - prevTick) * 1000) / Math.max(0.01, tps));
    mapView.setFire(msg.fire, now);
    if (seed3d === currentSeed) view3d?.setFire(msg.fire, now);
    const big = chronicle.add(msg.events);
    for (const w of warWatch.look(msg.people.wars, first)) settleAccounts(w, msg.people.tribes);
    for (const s of ageWatch.look(msg.people.tribes, first)) celebrate(s, msg.people.tribes[s.tribe], msg.tick, now);
    if (!first) for (const e of big) callOnMap(e, msg.people.tribes, now);
    if (!first) moments.add(big, msg.people.tribes, chosen.view?.tribe, msg.people.figures);
    if (first) void album.open(planets.current, msg.tick, cards);
    else album.hear(big, msg.people, chosen.view?.tribe ?? -1);
    director.hear(big, msg.people);
    moonScreen.update(msg.people.moon, msg.people.tribes, msg.tick);
    liftoffs.look(msg.people.moon, msg.people.monuments, (id) => msg.people.tribes[id].color, now);
    for (const d of carnet.update(msg.deeds, first)) moments.deed(DEED.get(d.id)!.title, d.name, DEED.get(d.id)!.icon, BREATH_PER_PAGE);
    if (trials.update(msg.trial, first)) carnet.refreshTrial();
    if (chosen.update(msg.chosen, msg.people.tribes, msg.tick, msg.breath, first)) carnet.refreshChosen();
    powers.update(msg.breath);
    if (msg.house !== undefined) hearHouse(msg.house, msg.tick, msg.people);
    else if (family.view) family.render();
    updateMapModes();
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
    lore.own = chosen.view && !chosen.view.gone ? chosen.view.tribe : -1;
    lore.update(msg.people, msg.tick);
    renderTribes();
    if (mapTribe >= 0 && !msg.people.tribes[mapTribe]?.population) mapTribe = -1;
    updateMapKey();
    // Nouvelle planète : on commence en regardant la première tribu.
    // Une planète reprise : on revient où on regardait.
    if (first && resumed?.camera && camera) {
      Object.assign(camera, resumed.camera);
      camera.setViewport(canvas.clientWidth, canvas.clientHeight);
    } else if (first && msg.people.tribes.length) {
      if (msg.tick < TICKS_PER_YEAR / 10 || arriving) opening(msg, arriving);
      else focusTribe(biggest(msg).id, true);
    }
    updateControls();
    if (director.on && msg.battle >= 0 && msg.battle !== filmed) filmBattle(msg);
    keepWatching(msg);
    battleBanner.update(msg.people, msg.battle, msg.watching, msg.pace <= DAYLIGHT_MAX_TPS);
    if (selectedPerson >= 0) {
      const k = msg.people.id.indexOf(selectedPerson);
      if (k >= 0) {
        if (!pressing) showPerson(k);
      } else {
        inspectorEl.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><p>Cette personne est morte.</p>`;
        selectedPerson = -1;
        following = -1;
      }
    }
    if (selectedTribe >= 0) showTribe(selectedTribe);
    if (selectedVein >= 0) showVein();
    if (selectedPost >= 0) showPost();
    if (touched) showCard();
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
    history: t ? chronicle.historyOf(id, t.name, 6, t.city) : [],
    saga: { ai: ai.on && !!ai.model, ...sagas.get(id) },
    trend: history.trend(id, latest.tick),
    world,
    tab: tribeTab,
    mine: chosen.view?.tribe === id && (chosen.view.goal?.title ?? true),
    spied: spyglass.lookout.pinned === id,
    followingChief: following >= 0 && chief >= 0 && following === chief,
  });
  if (tmp.innerHTML === tribeHtml && !inspectorEl.hidden) return;
  tribeHtml = tmp.innerHTML;
  inspectorEl.innerHTML = tribeHtml;
  inspectorEl.hidden = false;
}

let veinHtml = '';
/** La fiche d'un gisement, tenue à jour tant qu'elle est ouverte. */
function showVein(force = false) {
  // Une autre fiche a pris la place.
  if (selectedTribe >= 0 || selectedPerson >= 0 || selectedPost >= 0 || selected || (inspectorEl.hidden && !force)) return void (selectedVein = -1);
  const o = latest?.people.lodes.veins.find((x) => x.id === selectedVein);
  if (!latest || !o || (pressing && !force)) return;
  const html = renderVein(o, latest.people);
  if (html === veinHtml && !force) return;
  inspectorEl.innerHTML = veinHtml = html;
  inspectorEl.hidden = false;
}
function openVein(id: number, go = false) {
  const o = latest?.people.lodes.veins.find((x) => x.id === id);
  if (!o || !camera) return;
  aiPanelOpen = false;
  selectedTribe = selectedPerson = selectedPost = -1;
  selected = null;
  selectedVein = id;
  touched = null;
  showVein(true);
  inspectorEl.scrollTop = 0;
  if (go) follow(-1), flyBeside(o.x, o.y, mapMode === 'normal' ? closeUp(1.4) : Math.max(camera.zoom, 22));
  dirty = true;
}
/** Le pays où se trouve un camp. */
const campBiome = (x: number, y: number) => world!.biome[tileIndex(world!, x, y)] as Biome;
const campSnow = (x: number, y: number) => climate?.snow[tileIndex(world!, x, y)] ?? 0;

// Un dessin plus fin vient d'être préparé à l'image d'avant : on redessine.
sharper.ask = () => (dirty = true);
let cardHtml = '';
/** La fiche d'un bâtiment, tenue à jour tant qu'elle est ouverte. */
function showCard(force = false) {
  if (selectedTribe >= 0 || selectedPerson >= 0 || selectedVein >= 0 || selectedPost >= 0 || selected || (inspectorEl.hidden && !force)) return void (touched = null);
  if (!latest || !world || !touched || (pressing && !force)) return;
  const t = latest.people.tribes[touched.tribe], thing = t && found(scapeOf(t, campBiome(t.campX, t.campY), waterways(world)), touched);
  // Il n'est plus là : la fiche se referme avec lui.
  if (!thing) return void ((touched = null), (inspectorEl.hidden = true));
  const html = renderCard(cardOf(touched.about, t, latest.people.tribes), t, portraitOf(t, thing));
  if (html === cardHtml && !force) return;
  inspectorEl.innerHTML = cardHtml = html;
  inspectorEl.hidden = false;
}
/** Où tombe à l'écran un point du monde et sa hauteur, dans la vue du moment. */
const lifted = (): Lift => {
  const v3 = mode3d ? view3d : null;
  return v3 ? (x, y, h) => v3.screenOf(x, y, h) : flatLift(flat(camera!), camera!.zoom);
};
/** On touche un bâtiment d'une ville renouvelée. */
function tapBuilding(sx: number, sy: number): boolean {
  if (!camera || !world || !latest || mapMode !== 'normal') return false;
  const hit = buildingAt(lifted(), camera, world.width, latest.people, campBiome, waterways(world), sx, sy);
  if (!hit) return false;
  aiPanelOpen = false;
  selectedTribe = selectedPerson = selectedVein = selectedPost = -1;
  selected = null;
  touched = hit;
  showCard(true);
  inspectorEl.scrollTop = 0;
  dirty = true;
  return true;
}
/** Le cerne du bâtiment choisi, par-dessus la vue. */
function ringTouched(ctx: CanvasRenderingContext2D) {
  if (!touched || !latest || !world || !camera) return;
  const t = latest.people.tribes[touched.tribe], thing = t && found(scapeOf(t, campBiome(t.campX, t.campY), waterways(world)), touched);
  if (thing) drawTouched(ctx, lifted(), camera, world.width, t, thing);
}
/** Les signes des gisements sont dessinés par-dessus tout : on les touche d'abord. */
function tapVein(sx: number, sy: number): boolean {
  if (!camera || !world || !latest || (mapMode !== 'normal' && mapMode !== 'ressources')) return false;
  const v3 = mode3d ? view3d : null, id = veinAt(v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera, world.width, latest.people, mapMode === 'ressources', sx, sy);
  if (id >= 0) openVein(id);
  return id >= 0;
}

let postHtml = '';
/** La fiche d'une tour de frontière, tenue à jour tant qu'elle est ouverte. */
function showPost(force = false) {
  if (selectedTribe >= 0 || selectedPerson >= 0 || selectedVein >= 0 || selected || (inspectorEl.hidden && !force)) return void (selectedPost = -1);
  const o = latest?.people.posts.find((x) => x.id === selectedPost);
  if (!latest || !world || !o || (pressing && !force)) return;
  const html = renderPost(o, latest.people);
  if (html === postHtml && !force) return;
  inspectorEl.innerHTML = postHtml = html;
  inspectorEl.hidden = false;
  paintPost(inspectorEl.querySelector<HTMLCanvasElement>('.post-pic')!, o, latest.people.tribes[o.tribe], world.biome[tileIndex(world, o.x, o.y)]);
}
function openPost(id: number, go = false) {
  const o = latest?.people.posts.find((x) => x.id === id);
  if (!o || !camera) return;
  aiPanelOpen = false;
  selectedTribe = selectedPerson = selectedVein = -1;
  selected = null;
  touched = null;
  selectedPost = id;
  showPost(true);
  inspectorEl.scrollTop = 0;
  if (go) follow(-1), flyBeside(o.x, o.y, mapMode === 'normal' ? closeUp(1.1) : Math.max(camera.zoom, 22));
  dirty = true;
}
/** Où l'on montre les tours : dans le paysage, et sur les cartes qui parlent de frontières. */
const showsPosts = () => mapMode === 'normal' || mapMode === 'territoires' || mapMode === 'diplomatie';
function tapPost(sx: number, sy: number): boolean {
  if (!camera || !world || !latest || !showsPosts()) return false;
  const v3 = mode3d ? view3d : null, id = postAt(v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera, world.width, latest.people, mapMode !== 'normal', sx, sy);
  if (id >= 0) openPost(id);
  return id >= 0;
}

const ageWatch = new AgeWatch();
const parties = new AgeParties();
/** Les fusées qui partent vers la Lune, et les capsules qui en reviennent. */
const liftoffs = new Liftoffs();
const newAge = new NewAgePage(document.querySelector<HTMLElement>('#new-age')!);
let feast: Parameters<AgeParties['add']>[0] | null = null;
// On y va pour voir la fête : elle recommence quand on arrive.
newAge.onSee = (id) => (focusTribe(id, true), feast && parties.add(feast, performance.now()));
newAge.onTree = (id) => lore.openOn(id, 'arbre');
/** Un peuple change d'âge : la fête sur la carte, et la page de l'époque si c'est le nôtre (ou le tout premier, quand on n'en a pas choisi). */
function celebrate(s: Step, t: TribeView, tick: number, now: number) {
  parties.add({ x: t.campX, y: t.campY, reach: t.reach, age: s.age, color: t.color }, now);
  const own = chosen.view && !chosen.view.gone ? chosen.view.tribe : -1;
  if (director.on || film.open || !(own < 0 ? s.first : own === t.id)) return;
  sound.cue('joie');
  feast = { x: t.campX, y: t.campY, reach: t.reach, age: s.age, color: t.color };
  newAge.show(t, s, `An ${tickToDate(tick).year}`);
}

const warWatch = new WarWatch();
const warEnd = new WarEndPage(document.querySelector<HTMLElement>('#war-end')!);
warEnd.onSee = (id) => focusTribe(id, true);
warEnd.onBook = () => lore.openOn(-1, 'guerres');
/** Le jour de la paix, les comptes des deux camps, si c'est notre guerre (ou une très grande, quand on n'a pas choisi de peuple). */
function settleAccounts(w: War, tribes: TribeView[]) {
  const own = chosen.view && !chosen.view.gone ? chosen.view.tribe : -1;
  if (director.on || film.open || !worthPage(w, own)) return;
  warEnd.show(w, tribes, own);
}

/** Ce qui compte vraiment fait signe sur la petite carte. */
function callOnMap(e: ChronicleEvent, tribes: TribeView[], now: number) {
  const t = tribes[e.tribe], kind = kindOf(e);
  if (!t || t.population <= 0 || kind.weight < 6) return;
  minimap.ping(t.campX, t.campY, kind.tone === 'rude', now);
  // (La lunette ne se dérange que pour les grandes nouvelles, ou pour celles de notre peuple.)
  if (kind.weight >= (t.id === chosen.view?.tribe ? 6 : 8)) spyglass.lookout.hear(t, e.text, kind.weight, now);
}

function openTribe(id: number, tab?: Tab) {
  selectedVein = -1;
  if (tab) tribeTab = tab;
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
  if (e.buttons) letGo();
  if (e.buttons && following >= 0) {
    follow(-1);
    if (latest && selectedPerson >= 0) {
      const k = latest.people.id.indexOf(selectedPerson);
      if (k >= 0) showPerson(k);
    }
  }
};
canvas.addEventListener('pointermove', stopFollowing);
host3d.addEventListener('pointermove', stopFollowing);
for (const el of [canvas, host3d]) el.addEventListener('wheel', letGo, { passive: true });
function letGo() {
  flight.stop();
  watching = -1;
}

function newWorld(trial?: TrialDef) {
  leave(newId());
  loadingEl.textContent = 'Création du monde…';
  send({ type: 'init', seed: typeof trial?.place === 'number' ? trial.place : askedSeed || randomSeed(), trial: trial?.id });
  tempting = trial ?? null;
  send({ type: 'setAi', on: ai.on && !!ai.model });
  sagas.clear();
  aiJournal = [];
  councilQueue.length = 0;
  askedSeed = 0;
  arriving = null;
}

/** La planète toute prête vers laquelle on descend. */
let arriving: Start | null = null;
/** Le défi que l'on y vient tenter. */
let tempting: TrialDef | null = null;
/** Change à chaque planète demandée : un téléchargement trop long ne doit pas remplacer la suivante. */
let wish = 0;
async function takeOver(start: Start, trial?: TrialDef) {
  const mine = ++wish, before = loadingEl.hidden;
  loadingEl.hidden = false;
  loadingEl.textContent = `${start.title} : on s’approche…`;
  try {
    const bytes = await fetchStart(start, (part) => {
      if (mine === wish) loadingEl.textContent = `${start.title} : on s’approche… ${Math.round(part * 100)} %`;
    });
    if (mine === wish) resume(newId(), bytes, start, trial);
  } catch (e) {
    console.warn('Planète toute prête non reçue', e);
    if (mine !== wish) return;
    loadingEl.hidden = before;
    // Personne d'autre à montrer : on commence une planète neuve plutôt que de rester devant un écran vide.
    if (!latest) newWorld();
    planets.say('Cette planète n’a pas pu être téléchargée. Il faut du réseau la première fois ; ensuite elle reste sur l’appareil.');
    if (planetsEl.hidden) void planets.toggle(true);
  }
}
const welcome = new Welcome(document.querySelector<HTMLElement>('#welcome')!);
welcome.onChoose = (start) => (start ? void takeOver(start) : newWorld());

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
  send({ type: 'save', card, page: { chronicle: [all, major], history: history.pack(), camera: view, told, speed: cineSpeed ?? skipSpeed ?? latest.speed, paused: latest.paused, since: resumed?.since } });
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
  wish++;
  planets.current = id;
  loadingEl.hidden = false;
}

function resume(id: string, file?: Uint8Array<ArrayBuffer>, start?: Start, trial?: TrialDef) {
  leave(id);
  loadingEl.textContent = start ? 'Arrivée sur la planète…' : 'Retour sur la planète…';
  arriving = start ?? null;
  send({ type: 'resume', id, file, tried: !!start, trial: trial?.id });
  tempting = trial ?? null;
  send({ type: 'setAi', on: ai.on && !!ai.model });
  sagas.clear();
  aiJournal = [];
  councilQueue.length = 0;
}

planets.onNew = () => newWorld();
planets.onTrials = () => carnet.showTrials();
planets.onResume = (id) => resume(id);
planets.onStart = (start) => void takeOver(start);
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
  else if (askedSeed || !STARTS.length) newWorld();
  else (loadingEl.hidden = true), welcome.show();
  // Le navigateur ne doit pas faire de la place en jetant des planètes. (Firefox poserait la question : on ne l'embête pas.)
  if (!/firefox/i.test(navigator.userAgent)) void navigator.storage?.persist?.().catch(() => false);
}

function onTap(sx: number, sy: number) {
  if (!camera || !world) return;
  if (director.on) return stopCinema();
  if (powers.chosen) return act(sx, sy);
  if (tapVein(sx, sy) || tapFigure(sx, sy) || tapPost(sx, sy)) return;
  selectedVein = selectedPost = -1;
  touched = null;
  // Carte à thème : on touche d'abord le repère d'une tribu, sinon ses terres.
  if (mapMode !== 'normal' && latest) {
    const W = world.width;
    let best = -1, bestD = 22;
    for (const t of latest.people.tribes) {
      if (!t.population) continue;
      const x = t.campX - Math.round((t.campX - camera.cx) / W) * W;
      const at = mode3d && view3d && mapMode !== 'connu' ? view3d.screenOf(x, t.campY) : flat(camera)(x, t.campY);
      const d = at ? Math.hypot(at[0] - sx, at[1] - sy) : Infinity;
      if (d < bestD) (bestD = d), (best = t.id);
    }
    if (best >= 0) {
      setMapTribe(best);
      return;
    }
  }
  if (mapMode === 'connu') return setMapTribe(-1);
  if (mode3d && view3d) {
    const at = { cam: camera, people: latest?.people ?? null, x: motion.x, y: motion.y };
    // Quelqu'un juste sous le doigt, sinon le bâtiment, sinon qui passe à côté.
    const near = view3d.pick(sx, sy, at, 9);
    if (near?.kind !== 'person' && tapBuilding(sx, sy)) return;
    const hit = view3d.pick(sx, sy, at);
    if (hit?.kind === 'tile') {
      if (pickLand(hit.x, hit.y)) return;
      selectedTribe = -1;
      selectedPerson = -1;
      selectTile(hit.x, hit.y);
    } else if (hit) applyHit(hit);
    return;
  }
  const close = latest ? hitTest(camera, latest.people, motion.x, motion.y, world.width, sx, sy, 0.6) : null;
  if (close?.kind !== 'person' && tapBuilding(sx, sy)) return;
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
    openTribe(hit.id);
    focusTribe(hit.id, true);
    return;
  }
  selectedTribe = -1;
  if (!latest) return;
  selectedPerson = latest.people.id[hit.k];
  selected = null;
  showPerson(hit.k);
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
  flyBeside(t.campX, t.campY, zoomIn ? closeUp() : camera.zoom);
  if (zoomIn) watching = id;
}

/** Un camp remplit l'écran. */
const closeUp = (scale = 1) => Math.max(PEOPLE_ZOOM * 3, Math.min(camera!.viewW, camera!.viewH) / 1.3 / scale);

/** Le camp que l'on regardait est parti plus loin : la caméra le rejoint. */
function keepWatching(v: Snapshot) {
  const t = v.people.tribes[watching];
  if (!t?.population || !camera || !world || flight.active || following >= 0) return;
  const [lx, ly] = lean(camera.zoom), dx = Math.abs(t.campX + lx - camera.cx), away = Math.hypot(Math.min(dx, world.width - dx), t.campY + ly - camera.cy);
  if (away * camera.zoom < Math.min(camera.viewW, camera.viewH) * 0.3) return;
  flyBeside(t.campX, t.campY, camera.zoom);
  watching = t.id;
}

/** La caméra vole jusqu'ici. */
function fly(cx: number, cy: number, zoom: number, pace = 1) {
  if (!camera || !world) return;
  watching = -1;
  flight.go(camera, { cx, cy, zoom }, world.width, performance.now(), pace);
  dirty = true;
}

const phone = window.matchMedia('(max-width: 720px)');
/** Sur un téléphone, la fiche ouverte couvre le bas de l'écran : de combien viser à côté pour que le lieu paraisse au-dessus. */
function lean(zoom: number): [number, number] {
  if (!camera || inspectorEl.hidden || !phone.matches) return [0, 0];
  const px = 0.25 * camera.viewH;
  return mode3d && view3d ? view3d.below(zoom, px) : [0, px / zoom];
}
/** Vers un lieu dont la fiche est peut-être ouverte. */
function flyBeside(x: number, y: number, zoom: number) {
  const [dx, dy] = lean(zoom);
  fly(x + dx, y + dy, zoom);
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
  fly(o.campX + (x0 + x1) / 2, o.campY + (y0 + y1) / 2, target);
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
  fly(t.campX + (minX + maxX) / 2, t.campY + (minY + maxY) / 2, target);
}

/** Ce que la tribu possède, en petites icônes au trait (avec leur nom pour qui survole). */
function tribeHas(t: { modern: { open: boolean }; ageRank: number; population: number; campFire: number; store: number; field: number; herd: number; atWar: number[]; sick: number; blaze: number; hardship: string[]; plague: { ill: number; famine: boolean } }): string {
  if (!t.population) return '';
  const has: [string, string][] = [];
  if (t.campFire > 0 && !(t.modern.open && t.ageRank >= 11)) has.push(['flame', 'Feu au camp']);
  if (t.store / 0.3 >= t.population) has.push(['beef', 'Réserves de nourriture']);
  if (t.field > 0) has.push(['wheat', 'Champ semé']);
  if (t.herd >= 3) has.push(['paw-print', 'Troupeau']);
  // Ce qu'elle traverse : guerre, fièvre, sécheresse, grand froid (en couleur d'alerte).
  const trials: [string, string][] = [];
  if (t.atWar.length) trials.push(['swords', 'En guerre']);
  if (t.blaze > 0.2) trials.push(['flame', 'Incendie dans la ville']);
  if (t.sick) trials.push(['biohazard', 'Épidémie']);
  if (t.hardship.includes('secheresse')) trials.push(['thermometer-sun', 'Sécheresse']);
  if (t.hardship.includes('pluie')) trials.push(['cloud-rain', 'Pluies sans fin']);
  if (t.plague.ill) trials.push(['biohazard', `Peste : ${t.plague.ill}`]);
  if (t.plague.famine) trials.push(['wheat', 'Famine']);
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
  const own = chosen.view?.tribe ?? -1;
  const key = own + latest.people.tribes.map((t) => `${t.name}${t.city}${t.population}${t.campFire > 0}${t.store / 0.3 >= t.population}${t.field > 0}${t.herd >= 3}${t.atWar.length}${t.sick > 0}${t.blaze > 0.2}${t.hardship.join()}`).join('|');
  if (key === tribesKey) return;
  tribesKey = key;
  // Les plus peuplées d'abord (par l'ordre d'affichage : les boutons, eux, ne bougent pas).
  const rank = new Map([...latest.people.tribes].sort((a, b) => b.population - a.population).map((t, k) => [t.id, k]));
  // Bouton par bouton, sans les remplacer : un bouton qui reste en place garde son clic.
  latest.people.tribes.forEach((t, k) => {
    let b = tribesEl.children[k] as HTMLButtonElement | undefined;
    if (!b || b.dataset.tribe !== String(t.id)) {
      b = document.createElement('button');
      b.dataset.tribe = String(t.id);
      tribesEl.insertBefore(b, tribesEl.children[k] ?? null);
    }
    const html = `<span class="mark" style="background:rgb(${t.color.join(',')})"></span>${t.city || t.name}${t.id === own ? `<span class="own">${icon('flag', 14, 'Votre peuple')}</span>` : ''}${tribeHas(t)}<span class="n">${t.population || 'disparue'}</span>`;
    if (chipHtml.get(b) !== html) {
      b.innerHTML = html;
      chipHtml.set(b, html);
    }
    b.className = t.population ? '' : 'gone';
    b.style.order = String(rank.get(t.id));
    b.title = t.population ? t.city ? `Aller voir ${t.city}${shortName(t) === t.city ? '' : `, de la tribu ${t.name}`}` : `Aller voir la tribu ${t.name}` : `La tribu ${t.name} a disparu`;
  });
  tribesEl.classList.toggle('many', latest.people.tribes.length > 6);
  while (tribesEl.children.length > latest.people.tribes.length) tribesEl.lastElementChild!.remove();
}
tribesEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tribe]');
  if (!b) return;
  // Sur téléphone, la fiche cacherait la carte à thème : on la garde pour le bouton « Sa fiche ».
  if (mapMode !== 'normal' && phone.matches) setMapTribe(Number(b.dataset.tribe));
  else openTribe(Number(b.dataset.tribe));
  focusTribe(Number(b.dataset.tribe), true);
});

// Beaucoup de tribus : la molette fait défiler la barre.
tribesEl.addEventListener('wheel', (e) => {
  if (tribesEl.scrollWidth > tribesEl.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) tribesEl.scrollLeft += e.deltaY;
}, { passive: true });

// --- Les cartes à thème : paysage, territoires, diplomatie, âges, ressources. ---
const mapModesEl = document.querySelector<HTMLElement>('#map-modes')!;
const mapKeyEl = document.querySelector<HTMLElement>('#map-key')!;
mapModesEl.innerHTML = MAP_MODES.map((m) => `<button data-map="${m.id}">${icon(m.icon, 18)}<span>${m.label}</span></button>`).join('');
const mapBtn = document.querySelector<HTMLButtonElement>('#map-btn')!;
function openMapModes(open: boolean) {
  mapModesEl.hidden = !open;
  mapBtn.setAttribute('aria-expanded', String(open));
}
mapBtn.addEventListener('click', () => openMapModes(!!mapModesEl.hidden));
document.addEventListener('pointerdown', (e) => {
  if (!mapModesEl.hidden && !(e.target as HTMLElement).closest('#map-modes, #map-btn')) openMapModes(false);
});
/** Une carte n'apparaît que lorsqu'elle a quelque chose à montrer. */
let mapModesKey = '';
function updateMapModes() {
  if (!latest) return;
  const tribes = latest.people.tribes.filter((t) => t.population > 0);
  const useful: Partial<Record<MapMode, boolean>> = {
    monnaies: tribes.some((t) => t.money.weighed || t.money.coin >= 0),
    religions: faithZones(latest.people.tribes).length > 0,
    royaumes: tribes.some((t) => t.realm.vassals.length > 0),
    produits: tribes.some((t) => t.goods.made.length > 0),
    connu: atlases.length > 0,
  };
  const key = JSON.stringify(useful) + mapMode;
  if (key === mapModesKey) return;
  mapModesKey = key;
  for (const b of mapModesEl.querySelectorAll<HTMLElement>('[data-map]')) b.hidden = useful[b.dataset.map as MapMode] === false && b.dataset.map !== mapMode;
}
function setMapMode(m: MapMode) {
  mapMode = m;
  store('carte', m);
  const shown = MAP_MODES.find((x) => x.id === m)!;
  mapBtn.innerHTML = `${icon(shown.icon, 18)}<span>${shown.label}</span>${icon('chevron-up', 15)}`;
  mapBtn.title = 'Choisir une autre carte';
  for (const b of mapModesEl.querySelectorAll<HTMLElement>('[data-map]')) b.setAttribute('aria-pressed', String(b.dataset.map === m));
  updateMapKey(true);
  dirty = true;
}
let mapKeyHtml = '';
/** « Voir de près » : déplié sur grand écran, replié sur téléphone, puis comme on l'a laissé. */
let regionsOpen = !window.matchMedia('(max-width: 720px)').matches;
function updateMapKey(force = false) {
  if (pressing && !force) return;
  const html = latest ? renderMapKey(mapMode, latest.people.tribes, mapTribe, AGES, world?.width ?? 1, latest.people, atlases) : '';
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
  openMapModes(false);
  setMapMode(b.dataset.map as MapMode);
  // De trop loin (ou de trop près), une carte à thème ne dit rien : on cadre la région la plus proche.
  const all = mapMode === 'connu' && camera && world ? knownFrame(atlases, mapTribe, world.width) : null;
  if (all && camera) return fly(all.x, all.y, Math.max(camera.minZoom, Math.min(14, camera.viewW / (all.w + 16), camera.viewH / (all.h + 24))));
  if (before !== 'normal' || mapMode === 'normal' || !camera || !latest || !world || (camera.zoom > 14 && camera.zoom < 60)) return;
  follow(-1);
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
  else if (b.dataset.key === 'planet' && world) fly(world.width / 2, world.height / 2, 0);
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
    selectedVein = selectedPost = -1;
    selected = null;
    selectedPerson = -1;
    selectedTribe = -1;
    following = family.tracking ? (family.view?.head ?? -1) : -1;
    dirty = true;
    return;
  }
  const tab = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]')?.dataset.tab as Tab | undefined;
  if (tab && selectedTribe >= 0) {
    tribeTab = tab;
    showTribe(selectedTribe, true);
    inspectorEl.scrollTop = 0;
    return;
  }
  const page = (e.target as HTMLElement).closest<HTMLElement>('[data-lore]')?.dataset.lore;
  if (page && selectedTribe >= 0) return lore.openOn(selectedTribe, page as 'arbre' | 'economie');
  const lode = (e.target as HTMLElement).closest<HTMLElement>('[data-vein]');
  if (lode) return openVein(Number(lode.dataset.vein), true);
  const above = (e.target as HTMLElement).closest<HTMLElement>('[data-moon]');
  if (above) return moonScreen.open(Number(above.dataset.moon), Number(above.dataset.who ?? -1));
  const tower = (e.target as HTMLElement).closest<HTMLElement>('[data-post]');
  if (tower) return openPost(Number(tower.dataset.post), true);
  const home = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
  if (home) {
    openTribe(Number(home.dataset.goto));
    return;
  }
  // Un proche cliquable dans la fiche d'un habitant.
  const kin = (e.target as HTMLElement).closest<HTMLElement>('.person-link');
  if (kin && latest) {
    const k = latest.people.id.indexOf(Number(kin.dataset.person));
    if (k >= 0) {
      selectedPerson = latest.people.id[k];
      selectedTribe = -1;
      if (following >= 0) follow(selectedPerson);
      if (camera && motion.x.length > k) flyBeside(motion.x[k], motion.y[k], camera.zoom);
      showPerson(k);
      dirty = true;
    }
    return;
  }
  // Suivre la famille de cet habitant, ou en revoir l'arbre.
  const house = (e.target as HTMLElement).closest<HTMLElement>('.kin-btn');
  if (house) {
    const id = Number(house.dataset.house);
    if (!family.view?.living.includes(id)) send({ type: 'house', id });
    family.toggle(true);
    return;
  }
  // Suivre (ou ne plus suivre) un habitant avec la caméra.
  const locate = (e.target as HTMLElement).closest<HTMLElement>('.follow');
  if (locate && latest) {
    const id = Number(locate.dataset.follow);
    follow(following === id ? -1 : id);
    if (following >= 0) comeClose(following);
    const k = latest.people.id.indexOf(id);
    if (k >= 0) showPerson(k);
    dirty = true;
    return;
  }
  // Les boutons de la fiche de tribu : le camp, ses terres, suivre son chef.
  const act = (e.target as HTMLElement).closest<HTMLElement>('.act');
  if (act && latest && selectedTribe >= 0) {
    const id = selectedTribe;
    if (act.dataset.act === 'camp') {
      follow(-1);
      focusTribe(id, true);
    } else if (act.dataset.act === 'land') {
      follow(-1);
      showLand(id);
    } else if (act.dataset.act === 'spy') {
      spyglass.lookout.pinned = spyglass.lookout.pinned === id ? -1 : id;
    } else if (act.dataset.act === 'mine') {
      // Déjà le nôtre : on ouvre sa page. Sinon on le choisit, et l'on voit tout de suite ce qu'il pourrait vouloir.
      if (chosen.view?.tribe !== id) send({ type: 'choose', tribe: id });
      openMine();
      dirty = true;
      return;
    } else if (act.dataset.act === 'chief') {
      const chief = latest.people.leaders[id];
      follow(following === chief ? -1 : chief);
      if (following >= 0) comeClose(following);
    }
    showTribe(id, true);
    dirty = true;
    return;
  }
  // Depuis une fiche de tribu, on passe à une voisine.
  const link = (e.target as HTMLElement).closest<HTMLElement>('.tribe-link');
  if (link) {
    openTribe(Number(link.dataset.tribe));
    focusTribe(Number(link.dataset.tribe), false);
  }
});

/** Aller voir quelqu'un, et ouvrir sa fiche. */
function seePerson(id: number) {
  const k = latest?.people.id.indexOf(id) ?? -1;
  if (k < 0 || !camera) return;
  aiPanelOpen = false;
  follow(-1);
  watching = selectedTribe = selectedVein = selectedPost = -1;
  selected = null;
  selectedPerson = id;
  showPerson(k);
  inspectorEl.scrollTop = 0;
  comeClose(id);
  dirty = true;
}
/** Le médaillon d'une grande figure se touche plus facilement qu'elle. */
function tapFigure(sx: number, sy: number): boolean {
  if (!camera || !latest || mapMode !== 'normal') return false;
  const v3 = mode3d ? view3d : null, { figures, id } = latest.people, who = figureAt(v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.zoom, figures, id, motion.x, motion.y, sx, sy), k = who < 0 ? -1 : id.indexOf(who);
  if (k >= 0) applyHit({ kind: 'person', k });
  return k >= 0;
}
/** S'approche assez d'une personne pour la suivre des yeux. */
function comeClose(id: number) {
  // Quelqu'un qui vit sur la Lune ne se cherche pas sur la planète.
  const up = moonScreen.baseOf(id);
  if (up >= 0) return moonScreen.open(up, id);
  const k = latest?.people.id.indexOf(id) ?? -1;
  if (camera && k >= 0 && k < motion.x.length) flyBeside(motion.x[k], motion.y[k], Math.max(camera.zoom, PEOPLE_ZOOM * 3));
}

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
  showSettings();
}
send({ type: 'setBattles', on: slowForBattles });
battleBanner.onWatch = (b) => {
  if (!camera) return;
  send({ type: 'watchBattle', watch: true });
  follow(-1);
  if (mapMode !== 'normal') setMapMode('normal');
  // Assez près pour voir les deux lignes, et le village derrière.
  const target = Math.min(camera.maxZoom, Math.min(camera.viewW, camera.viewH) / 0.8);
  fly(b.x, b.y, target);
};
battleBanner.onSkip = () => send({ type: 'watchBattle', watch: false });
battleBanner.onNever = () => setSlowForBattles(false);

// Partager cette planète : un lien qui la rouvre telle qu'elle est née.
async function share(button: HTMLElement) {
  if (!latest) return;
  const url = `${location.origin}${location.pathname}?graine=${latest.seed}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Earth simulation', text: `Monde n°${latest.seed}`, url });
    else {
      await navigator.clipboard.writeText(url);
      button.querySelector('b')!.textContent = 'Lien copié';
      setTimeout(showSettings, 2500);
    }
  } catch {
    /* partage annulé */
  }
}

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

function openAi() {
  selected = null;
  selectedPerson = -1;
  selectedTribe = -1;
  showAiPanel();
  if (aiStatus.state === 'off') void testAi();
  dirty = true;
}
inspectorEl.addEventListener('change', (e) => {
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
  const events = chronicle.historyOf(id, t.name, 30, t.city).reverse().map((e) => e.text);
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
function showLegend() {
  selected = null;
  selectedPerson = -1;
  selectedTribe = -1;
  inspectorEl.innerHTML = renderLegend();
  inspectorEl.hidden = false;
  dirty = true;
}

chronicle.onPick = (id) => {
  openTribe(id);
  focusTribe(id, true);
};

const historyEl = document.querySelector<HTMLElement>('#history')!;
const history = new HistoryView(historyEl);
const loreEl = document.querySelector<HTMLElement>('#lore')!;
const lore = new LorePanel(loreEl);
lore.onPick = (id) => {
  openTribe(id);
  focusTribe(id, true);
};
lore.onPerson = (id) => seePerson(id);
chronicle.onFigure = moments.onFigure = (who) => lore.openFigure(who);

// --- La Lune : ceux qui vivent là-haut, avec notre planète dans leur ciel. ---
const moonScreen = new MoonScreen(document.querySelector<HTMLElement>('#moon')!, document.querySelector<HTMLButtonElement>('#moon-btn')!, {
  webgl: hasWebGL,
  look: () => ({ look, quality }),
  planet: () => ({
    map: mapView.terrain,
    cities: !world || !latest ? [] : latest.people.tribes.filter((t) => t.population > 0 && t.modern.open).map((t) => ({ u: t.campX / world!.width, v: t.campY / world!.height, size: Math.min(1, t.population / 2200) })),
  }),
});
chronicle.onMoon = moments.onMoon = (base, who) => moonScreen.open(base, who);
moonScreen.onPerson = (who) => {
  const k = latest?.people.id.indexOf(who) ?? -1;
  if (k < 0) return;
  selectedTribe = selectedVein = selectedPost = -1;
  selected = null;
  selectedPerson = who;
  showPerson(k);
  inspectorEl.scrollTop = 0;
};
moonScreen.onTown = (id) => {
  openTribe(id);
  focusTribe(id, true);
};
moonScreen.onToggle = (open) => {
  document.body.classList.toggle('on-moon', open);
  if (open) {
    for (const p of document.querySelectorAll<HTMLElement>('.panel:not([hidden]):not(#inspector)')) p.querySelector<HTMLButtonElement>('.close')?.click();
    if (powers.open) powers.toggle(false);
    captionEl.hidden = true;
    if (selectedPerson < 0 || moonScreen.baseOf(selectedPerson) < 0) inspectorEl.hidden = true;
  } else {
    // On ne suit pas du regard quelqu'un que l'on ne voit plus.
    if (selectedPerson >= 0 && (latest?.people.moon?.bases.some((b) => b.crew.some((c) => c.who === selectedPerson)))) (selectedPerson = following = -1), (inspectorEl.hidden = true);
    resize();
  }
  dirty = true;
};
const historyBtn = document.querySelector<HTMLButtonElement>('#history-btn')!;
historyBtn.innerHTML = `${icon('chart-line', 20)}<span class="label">Histoire</span>`;
historyBtn.addEventListener('click', () => history.toggle());
history.onFilm = () => send({ type: 'reel' });
history.onPick = (id) => {
  openTribe(id);
  focusTribe(id, true);
};
// --- Le carnet, les pouvoirs, et la barre du bas. ---
// --- La famille que l'on suit : son arbre, ses nouvelles, et la caméra qui passe d'une génération à l'autre. ---
family.onSee = (id) => {
  const k = latest?.people.id.indexOf(id) ?? -1;
  if (k < 0 || !camera || k >= motion.x.length) return;
  if (!family.tracking || id !== family.view?.head) follow(-1);
  watching = -1;
  selectedPerson = id;
  selectedTribe = -1;
  selected = null;
  comeClose(id);
  // Sur un téléphone, la fiche prendrait la place de l'arbre : on y va, l'arbre se referme.
  showPerson(k);
};
family.onTrack = (on) => {
  if (on && family.view && family.view.head >= 0) {
    family.tracking = true;
    follow(family.view.head);
    comeClose(following);
  } else follow(-1);
  family.render(true);
};
family.onDrop = () => {
  follow(-1);
  send({ type: 'house', id: -1 });
  family.toggle(false);
};
family.onPick = () => {
  if (!latest) return;
  // Un jeune adulte : il a des parents, et la vie devant lui.
  const { id, age } = latest.people, young = [...id.keys()].filter((k) => age[k] >= 14 && age[k] < 28), k = young[Math.floor(Math.random() * young.length)] ?? 0;
  send({ type: 'house', id: id[k] });
  comeClose(id[k]);
};
/** Les nouvelles déjà lues : celles d'une planète reprise ne reviennent pas en cartes. */
let houseRead = -1;
function hearHouse(v: HouseView | null, tick: number, people: PeopleView) {
  const old = family.view;
  if (v && old?.root === v.root) for (const n of v.news) if (n.tick > houseRead) moments.kin(n);
  houseRead = v ? Math.max(tick - 1, v.news[v.news.length - 1]?.tick ?? -1) : -1;
  const moved = family.tracking && !!v && v.head !== old?.head;
  family.update(v, people.tribes);
  if (moved && v.head >= 0) (follow(v.head), comeClose(v.head));
  else if (!v || v.head < 0) family.tracking = false;
  document.querySelector('#family-btn')!.classList.toggle('on', !!v && v.head >= 0);
}

const carnetEl = document.querySelector<HTMLElement>('#carnet')!;
const trials = new Trials(document.querySelector<HTMLElement>('#trial')!);
const chosen = new ChosenPanel(document.querySelector<HTMLElement>('#chosen')!);
const carnet = new CarnetPanel(carnetEl, trials, chosen);
const openMine = () => carnet.showChosen();
chosen.onOpen = openMine;
chosen.onChoose = (tribe) => {
  send({ type: 'choose', tribe });
  if (tribe >= 0) focusTribe(tribe, false);
};
chosen.onAim = (k) => send({ type: 'aim', k });
chosen.onWhisper = (advice) => send({ type: 'whisper', advice });
chosen.onDone = (title, won, breath, name) => {
  sound.cue(won ? 'joie' : 'nouvelle');
  if (!director.on && !film.open) caption(name, title, won ? `C’est fait. Votre peuple l’a voulu, et vous y gagnez ${breath} souffle${breath > 1 ? 's' : ''}.` : 'Le temps a passé, ou les choses ont tourné autrement. Il voudra autre chose.', 9000);
};
trials.onOpen = () => carnet.showTrials();
trials.onDrop = () => send({ type: 'dropTrial' });
trials.onStart = (d) => {
  carnetEl.hidden = true;
  const start = STARTS.find((s) => s.id === d.place);
  if (start) void takeOver(start, d);
  else newWorld(d);
};
trials.onEnd = (d, v, record) => {
  sound.cue(v.medal ? 'page' : 'nouvelle');
  const got = v.medal ? `Médaille ${v.medal === 1 ? 'de bronze' : `d’${MEDALS[v.medal]}`}` : 'Pas cette fois';
  if (!director.on && !film.open) caption(d.title, got, [v.why, v.medal ? `${scoreOf(d, v.score).replace(/^a/, 'A')}${record ? ', votre meilleur résultat' : ''}.` : 'La planète, elle, continue.'].filter(Boolean).join(' '), 10000);
};
trials.onDanger = (_, v) => {
  // Une saison passe en quelques secondes : on laisse le temps d'agir.
  send({ type: 'setPaused', paused: true });
  sound.cue('nouvelle');
  focusTribe(v.danger, true);
  if (!director.on && !film.open) caption('Le défi est en danger', `La guerre éclate entre ${latest?.people.tribes[v.danger]?.name ?? ''} et ${v.against}`, 'Tout est arrêté. Vous avez une saison pour qu’on repose les armes.', 12000);
};
carnet.onPick = (id) => {
  openTribe(id);
  focusTribe(id, true);
};
moments.onSee = (id) => {
  openTribe(id);
  focusTribe(id, true);
};
moments.onShow = (sign, tone) => {
  if (tone === 'page') sound.cue('page');
  else if (sign === 'swords') sound.cue('guerre');
  else if (sign === 'skull' || sign === 'biohazard') sound.cue('deuil');
  else if (tone !== 'rude') sound.cue(tone === 'doux' || sign === 'crown' || sign === 'landmark' ? 'joie' : 'nouvelle');
};
moments.onCarnet = () => {
  if (carnetEl.hidden) carnet.toggle();
};
const tool = (id: string, sign: string, label: string, title = '') => {
  const b = document.querySelector<HTMLButtonElement>(id)!;
  b.innerHTML = `${icon(sign, 20)}<span class="label">${label}</span>`;
  b.setAttribute('aria-label', label);
  if (title) b.title = title;
  return b;
};
tool('#chronicle-btn', 'book-open', 'Chronique', 'Ce qui est arrivé, année par année');
tool('#history-btn', 'chart-line', 'Histoire', 'Les courbes de chaque tribu');
tool('#lore-btn', 'library', 'Savoirs', 'L’arbre des techniques, l’encyclopédie, l’économie et les peuples côte à côte').addEventListener('click', () => lore.toggle());
tool('#family-btn', 'heart', 'Famille', 'Suivre une famille, de génération en génération').addEventListener('click', () => family.toggle());
tool('#carnet-btn', 'notebook-pen', 'Carnet', 'Tout ce qu’il y a à voir naître sur une planète').addEventListener('click', () => carnet.toggle());
tool('#new-world', 'globe', 'Planètes', 'Reprendre une planète, ou en commencer une autre').addEventListener('click', () => void planets.toggle());
tool('#settings-btn', 'settings', 'Réglages', 'La vue, son style, la légende').addEventListener('click', () => {
  settingsEl.hidden = !settingsEl.hidden;
  showSettings();
});
showSound();
document.querySelector('#sound-btn')!.addEventListener('click', () => setVolume(sound.level === 'coupe' ? louder : 'coupe'));
const cinemaBtn = tool('#cinema-btn', 'clapperboard', 'Cinéma', 'Laisser la caméra raconter cette planète');
const powersBtn = tool('#powers-btn', 'wind', 'Pouvoirs', 'Agir sur la nature');
powersBtn.insertAdjacentHTML('beforeend', '<i class="badge"></i>');
const powers = new PowersBar(document.querySelector<HTMLElement>('#powers')!, powersBtn);
powers.onChange = () => (dirty = true);
const toolsEl = document.querySelector<HTMLElement>('#tools')!;
const menuBtn = tool('#menu-btn', 'menu', 'Menu');
const openMenu = (open: boolean) => {
  toolsEl.classList.toggle('open', open);
  menuBtn.setAttribute('aria-expanded', String(open));
};
menuBtn.addEventListener('click', () => openMenu(!toolsEl.classList.contains('open')));
document.addEventListener('click', (e) => {
  if (!(e.target as HTMLElement).closest('#menu-btn')) openMenu(false);
});

// Jamais deux panneaux au même endroit : en ouvrir un ferme celui qu'il recouvrirait.
{
  const narrow = window.matchMedia('(max-width: 720px)');
  /** En dessous, la barre des pouvoirs recouvrirait les panneaux des côtés. */
  const tight = window.matchMedia('(max-width: 1640px)');
  const el = (id: string) => document.querySelector<HTMLElement>(id)!;
  const side: [HTMLElement, string][] = [
    [el('#chronicle'), 'gauche'], [carnetEl, 'gauche'], [el('#new-age'), 'gauche'], [el('#war-end'), 'gauche'], [el('#family'), 'gauche'], [historyEl, 'tout'], [loreEl, 'tout'],
    [planetsEl, 'droite'], [settingsEl, 'droite'], [inspectorEl, 'droite'],
  ];
  const close = (p: HTMLElement) => {
    if (p.hidden) return;
    // La fiche se ferme par son bouton, pour oublier aussi la case ou l'habitant suivi.
    if (p === inspectorEl) p.querySelector<HTMLButtonElement>('.close')?.click();
    p.hidden = true;
  };
  const buttons: [HTMLElement, string][] = [[el('#chronicle'), '#chronicle-btn'], [carnetEl, '#carnet-btn'], [el('#family'), '#family-btn'], [historyEl, '#history-btn'], [loreEl, '#lore-btn'], [planetsEl, '#new-world'], [settingsEl, '#settings-btn']];
  for (const [p, at] of side)
    new MutationObserver(() => {
      const b = buttons.find(([x]) => x === p);
      if (b) el(b[1]).classList.toggle('active', !p.hidden);
      if (p.hidden) return;
      // Le titre d'arrivée laisse la place à ce que l'on vient d'ouvrir.
      if (!director.on) captionEl.hidden = true;
      if (tight.matches && powers.open) powers.toggle(false);
      for (const [o, where] of side) if (o !== p && (narrow.matches || at === where || at === 'tout' || where === 'tout')) close(o);
    }).observe(p, { attributes: true, attributeFilter: ['hidden'] });
  powersBtn.addEventListener('click', () => {
    moonScreen.close();
    if (powers.open) for (const [p, at] of side) if (tight.matches || at === 'tout') close(p);
    if (powers.open && mapMode !== 'normal') setMapMode('normal');
  });
}

/** Le geste choisi tombe ici. */
function act(sx: number, sy: number) {
  if (!camera || !world || !powers.chosen) return;
  let x: number, y: number;
  const hit = mode3d && view3d ? view3d.pick(sx, sy, { cam: camera, people: latest?.people ?? null, x: motion.x, y: motion.y }) : null;
  if (hit?.kind === 'person') [x, y] = [motion.x[hit.k], motion.y[hit.k]];
  else if (hit?.kind === 'tribe') [x, y] = [latest!.people.tribes[hit.id].campX, latest!.people.tribes[hit.id].campY];
  else if (hit) [x, y] = [hit.x + 0.5, hit.y + 0.5];
  else if (mode3d) return;
  else [x, y] = camera.screenToWorld(sx, sy);
  if (y < 0 || y >= world.height) return;
  send({ type: 'power', power: powers.chosen, x: ((x % world.width) + world.width) % world.width, y });
}
/** Où se trouve la souris, pour montrer ce que le geste couvrira (un doigt, lui, n'annonce rien). */
let aim: [number, number] | null = null;
window.addEventListener('pointermove', (e) => {
  const over = e.target === canvas || host3d.contains(e.target as Node);
  aim = e.pointerType === 'mouse' && over ? [e.clientX, e.clientY] : null;
  if (powers.chosen) dirty = true;
});

// --- Le film : toute l'histoire de la planète en une minute. La planète attend pendant qu'on le regarde. ---
const film = new Film(document.querySelector<HTMLElement>('#film')!);
let filmPaused = false;
function showFilm(frames: Frame[]) {
  const terrain = mapView.terrain;
  if (!latest || !world || !terrain || film.open) return;
  const tribes = latest.people.tribes, t0 = frames[0].tick;
  const news: News[] = [
    // Les pages du carnet : ce qui arrive pour la première fois, même très ancien.
    ...latest.deeds.filter((d) => d.tick > t0).map((d) => ({ tick: d.tick, tribe: d.tribe, text: `${DEED.get(d.id)!.title}. ${DEED.get(d.id)!.hint}${d.name ? ` C’est chez les ${d.name}.` : ''}`, icon: DEED.get(d.id)!.icon, weight: 6.5 })),
    ...history.moments,
    ...chronicle.pack()[1],
  ];
  filmPaused = latest.paused;
  send({ type: 'setPaused', paused: true });
  historyEl.hidden = true;
  awake.keep(true);
  film.show({ seed: latest.seed, frames, tribes, news, world, terrain });
}
film.onClose = () => {
  awake.keep(false);
  send({ type: 'setPaused', paused: filmPaused });
};
film.onScene = (s) => sound.cue(s.icon === 'swords' ? 'guerre' : s.icon === 'skull' || s.icon === 'biohazard' ? 'deuil' : s.tone === 'doux' ? 'joie' : 'nouvelle');

// --- Le mode cinéma : la caméra raconte, l'interface s'efface. ---
const captionEl = document.querySelector<HTMLElement>('#caption')!;
const exitBtn = document.querySelector<HTMLButtonElement>('#cinema-exit')!;
let captionTimer = 0;
function caption(over: string, title: string, line: string, ms = 0) {
  clearTimeout(captionTimer);
  [...captionEl.children].forEach((c, k) => (c.textContent = [over, title, line][k]));
  captionEl.hidden = false;
  captionEl.style.animation = 'none';
  void captionEl.offsetWidth;
  captionEl.style.animation = '';
  if (ms) captionTimer = window.setTimeout(() => (captionEl.hidden = true), ms);
}
const director = new Director(playShot);
/** Vitesse d'avant le cinéma, rendue en sortant ; bataille déjà filmée. */
let cineSpeed: number | null = null;
let filmed = -1;
const dark = (x: number) => Math.abs(localHour(latest!.tick, x, world!.width) - 12) > 5.5;
function playShot(s: Shot) {
  if (!latest || !camera || !world) return;
  const date = formatDate(Math.floor(localTick(latest.tick, s.cx, world.width))).split(',')[0];
  caption(s.kind === 'ensemble' ? '' : date, s.title, s.line);
  send({ type: 'setSpeed', speed: s.slow ? SPEEDS[0].tps : SPEEDS[SPEEDS.length - 1].tps });
  follow(s.follow);
  brighten = dark(s.cx);
  fly(s.cx, s.cy, s.scale ? closeUp(s.scale) : Math.max(camera.minZoom * 1.7, camera.viewW / 46), s.slow ? 1.7 : 2.4);
}
/** Une bataille commence pendant le film : on y va. */
function filmBattle(v: Snapshot) {
  const b = v.people.battles.find((x) => x.id === v.battle);
  if (!b) return;
  filmed = v.battle;
  const name = (t: number) => shortName(v.people.tribes[t]);
  director.cut({ kind: 'événement', cx: b.x, cy: b.y, scale: 0.7, tribe: b.a, follow: -1, title: `${name(b.a)} contre ${name(b.b)}`, line: `${b.men[0]} contre ${b.men[1]}${b.kind === 'mer' ? ' navires' : ' combattants'}.`, slow: true, ms: 22000 }, performance.now());
  send({ type: 'watchBattle', watch: true });
}
function startCinema() {
  if (!latest) return;
  moonScreen.close();
  for (const p of document.querySelectorAll<HTMLElement>('.panel:not([hidden])')) p.querySelector<HTMLButtonElement>('.close')?.click();
  if (powers.open) powers.toggle(false);
  if (skipping) nextBtn.click();
  if (mapMode !== 'normal') setMapMode('normal');
  cineSpeed = latest.speed;
  filmed = -1;
  document.body.classList.add('cinema');
  awake.keep(true);
  exitBtn.hidden = false;
  send({ type: 'setPaused', paused: false });
  director.start();
}
function stopCinema() {
  if (!director.on) return;
  director.stop();
  document.body.classList.remove('cinema');
  awake.keep(false);
  exitBtn.hidden = true;
  captionEl.hidden = true;
  brighten = false;
  follow(-1);
  if (cineSpeed !== null) send({ type: 'setSpeed', speed: cineSpeed });
  cineSpeed = null;
}
cinemaBtn.addEventListener('click', startCinema);
exitBtn.addEventListener('click', stopCinema);

const biggest = (v: Snapshot) => v.people.tribes.reduce((a, b) => (b.population > a.population ? b : a));
/** On arrive sur une planète, neuve ou déjà vécue : on la voit entière, puis la caméra descend vers la plus grande tribu. */
function opening(v: Snapshot, start: Start | null) {
  if (!camera) return;
  const t = start ? biggest(v) : v.people.tribes[0], n = v.people.tribes.filter((x) => x.population > 0).length;
  camera.fit();
  camera.cx = t.campX;
  camera.panBy(0, 0);
  if (mapMode !== 'normal') return;
  if (tempting) caption('Un défi', tempting.title, tempting.about, 10000);
  else if (start) caption(`Monde n°${v.seed}, an ${start.year}`, start.title, start.arrival, 9000);
  else caption(`Monde n°${v.seed}`, 'Une nouvelle planète', `${v.people.id.length} personnes, ${n} tribus qui ne se connaissent pas. La suite leur appartient.`, 7500);
  // Le temps attend que la caméra arrive, puis reprend son pas.
  const pace = v.speed;
  brighten = dark(t.campX);
  send({ type: 'setSpeed', speed: SPEEDS[0].tps });
  setTimeout(() => {
    if (!director.on) brighten = false;
    if (latest?.seed === v.seed && latest.speed === SPEEDS[0].tps && !director.on) send({ type: 'setSpeed', speed: pace });
  }, 7500);
  fly(t.campX, t.campY, closeUp(1.3), 3.2);
  watching = t.id;
}

playBtn.addEventListener('click', () => {
  if (latest) send({ type: 'setPaused', paused: !latest.paused });
});
window.addEventListener('keydown', (e) => {
  if (album.opened) {
    if (e.key === 'Escape') album.close();
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') album.turn(e.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (film.open) {
    if (e.key === 'Escape') film.close();
    if (e.code === 'Space') (e.preventDefault(), film.toggle());
    return;
  }
  if ((e.target as HTMLElement).closest?.('input, select, textarea')) return;
  if (e.key === 'Escape') {
    if (director.on) stopCinema();
    else if (moonScreen.isOpen) moonScreen.close();
    else if (powers.chosen) powers.choose(null);
    else if (powers.open) powers.toggle(false);
  }
  if (e.code === 'Space') {
    e.preventDefault();
    playBtn.click();
  }
  if (e.key === 'm' || e.key === 'M') setVolume(sound.level === 'coupe' ? louder : 'coupe');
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
  infoEl.title = `Monde n°${latest.seed}`;
  infoEl.textContent = `${latest.people.id.length.toLocaleString('fr-FR')} habitants · ${council ? `le conseil de ${shortName(council) === council.name ? `la tribu ${council.name}` : shortName(council)} délibère…` : latest.paused ? 'en pause' : latest.battle >= 0 ? 'le temps ralentit pour une bataille' : rate}${latest.chill > 1.5 ? ' · âge de glace' : ''}`;
}

const sharpness = new Sharpness();
let drewLast = false;
function resize() {
  dpr = Math.max(0.6, Math.min(window.devicePixelRatio || 1, 2) * (mode3d ? 1 : sharpness.scale));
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
/** Ce qu'a duré l'image d'avant (ms). */
let lastTook = 16;
let lastDate = '';

/**
 * Dessin d'une image, couche par couche : terrain, détails du paysage, saisons, camps,
 * bêtes, habitants, fumées, nuit (avec la lumière des feux), flammes, étiquettes.
 */
function draw(now: number) {
  if (!camera) return;
  // (La carte à plat se cale sur un pixel entier, le temps du dessin seulement.)
  const { cx, cy } = camera;
  try {
    drawAll(camera, now);
  } finally {
    (camera.cx = cx), (camera.cy = cy);
  }
}
function drawAll(camera: Camera, now: number) {
  drawPlanet(now);
  const v3 = mode3d ? view3d : null;
  if (latest?.people && mapMode === 'normal') drawBanners(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.zoom, latest.people.tribes, visualTime);
  if (latest?.people && mapMode === 'normal') drawFigures(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.zoom, latest.people.figures, latest.people.id, motion.x, motion.y, canvas.clientWidth, canvas.clientHeight);
  if (family.view && latest && mapMode === 'normal') drawKin(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.zoom, family.view, latest.people.id, motion.x, motion.y);
  gestures.draw(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.zoom, now);
  parties.draw(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera, world?.width ?? 1, now);
  if (mapMode === 'normal') liftoffs.draw(ctx, v3 ? (x, y) => v3.screenOf(x, y) : flat(camera), camera, world?.width ?? 1, now);
  if (powers.chosen && aim) drawAim(ctx, aim[0], aim[1], powers.chosen, camera.zoom);
}

/** Ce qui ne bouge pas, gardé d'une image à l'autre. */
const still = new Still();
/** Compte les nouvelles du climat, des forêts et des terres : le sol est à repeindre. */
let weatherNews = 0;
/** Ce qui se voit au sol dans l'état du monde : ce qui est bâti tout de suite, ce qui pousse toutes les six heures. */
let builtOf: PeopleView | null = null, builtSum = 0;
function groundNews(v: PeopleView): number {
  if (v === builtOf) return builtSum;
  builtOf = v;
  builtSum = v.lines.length + 31 * v.bridges.length + 997 * v.posts.length + 7919 * v.blasts.length;
  for (const t of v.tribes) builtSum = (builtSum * 33 + t.homes + 131 * t.farms.length + 17 * t.modern.era + 1009 * Math.round(20 * (t.campX + 3 * t.campY))) % 1e9;
  return builtSum;
}

function drawPlanet(now: number) {
  if (!camera) return;
  const themed = mapMode !== 'normal';
  const tribes = latest?.people.tribes ?? [];
  const colors = landColors(mapMode, tribes, mapTribe, AGES);
  const tag = tribeTag(mapMode, tribes, mapTribe);
  const mark = themed ? mapTribe : -1;
  if (mapMode === 'connu' && world && latest) return chart.draw(ctx, camera, world, atlases, mapTribe, tribes, latest.people.lands, latest.people.voyages, visualTime);
  const lag = latest ? motion.tick - latest.tick : 0;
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
      lag,
      now,
      dt: frameDt,
      selected,
      selectedPerson,
      climate,
      fire: latest?.fire ?? null,
      war,
    };
    view3d.render(f);
    const written = [banner(canvas.clientWidth)];
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    if (mapMode === 'diplomatie' && latest && world) {
      const v3 = view3d;
      drawTies(ctx, (x, y) => v3.screenOf(x, y), camera, tribes, world.width, mapMode, mapTribe);
    }
    if ((!themed || mapMode === 'diplomatie') && world) {
      const v3 = view3d;
      drawDesigns(ctx, (x, y) => v3.screenOf(x, y), camera, tribes, world.width);
    }
    if (mapMode === 'produits' && world) {
      const v3 = view3d;
      drawTrade(ctx, (x, y) => v3.screenOf(x, y), camera, tribes, world.width, mapTribe);
    }
    if (mapMode === 'ressources' && world) {
      const v3 = view3d;
      drawOres(ctx, (x, y) => v3.screenOf(x, y), camera, world, seamsAsked(tribes), true);
    }
    if ((!themed || mapMode === 'ressources') && latest && world) {
      const v3 = view3d;
      drawVeins(ctx, (x, y) => v3.screenOf(x, y), camera, world, latest.people, visualTime, themed, mark, written);
    }
    if (showsPosts() && latest && world) {
      const v3 = view3d;
      drawPosts(ctx, (x, y) => v3.screenOf(x, y), camera, world.width, latest.people, visualTime, themed, mark, written);
    }
    if (!themed) ringTouched(ctx);
    if (!themed && latest && world) {
      const v3 = view3d;
      drawVoyages(ctx, (x, y) => v3.screenOf(x, y), camera, latest.people.voyages, latest.people.lands, tribes, world.width, lag);
      drawConvoys(ctx, (x, y) => v3.screenOf(x, y), camera, latest.people.convoys, tribes, world.width, lag);
    }
    view3d.drawLabels(ctx, f, tag, mark, themed);
    if (!themed && latest && world) {
      const v3 = view3d;
      drawQuarters(ctx, (x, y) => v3.screenOf(x, y), camera.zoom, tribes, latest.people.monuments, world.width, [canvas.clientWidth, canvas.clientHeight], tag, written);
    }
    if (world && (!themed || mapMode === 'diplomatie')) {
      const v3 = view3d;
      drawArmies(ctx, (x, y) => v3.screenOf(x, y), camera, war, tribes, world.width, visualTime);
    }
    if (northBtn.hidden === turned()) updateViewButtons();
    return;
  }
  if (land && world) {
    outlines = territoryOutlines(land, world.width, world.height);
    land = null;
  }
  if (range && world) {
    rangeOutlines = territoryOutlines(range, world.width, world.height);
    range = null;
  }
  const map2d = latest && world ? { cam: camera, v: latest.people, worldW: world.width, waters: waterways(world), time: visualTime, tick: motion.tick } : null;
  const scene: PeopleScene | null = map2d && motion.x.length === map2d.v.id.length ? { ...map2d, x: motion.x, y: motion.y, vx: motion.vx, vy: motion.vy, biomeAt: campBiome, snowAt: campSnow, selectedId: selectedPerson, things: [...war.camps(tribes, (x, y) => map2d.waters.inSea(x, y)), ...convoyFires(map2d.v.convoys)], now } : null;
  const strong = themed ? mapTribe : selectedTribe;
  const paint = {
    under: (ctx: CanvasRenderingContext2D, cam: Camera) => (drawUnder(ctx, cam, map2d, colors, strong), detail.pending),
    ground: scene && (!themed || camera.zoom >= 60) && (camera.zoom >= PEOPLE_ZOOM || scene.v.blasts.length) ? (ctx: CanvasRenderingContext2D, cam: Camera) => ((patience.late = false), drawScars(ctx, { ...scene, cam }, motion.tick), drawCampGrounds(ctx, { ...scene, cam }), patience.late) : null,
  };
  // (Les images réduites restent fines, celles du sol comme celles des bâtiments.)
  ctx.imageSmoothingQuality = 'high';
  if (themed || !world) still.drop(), paint.under(ctx, camera);
  else {
    // Le sol est peint d'avance ; tout le reste se dessine par-dessus, au même pixel que lui.
    Object.assign(camera, still.ready({ cam: camera, worldW: world.width, dpr, now, firm: [[...colors].join('|'), strong, outlines, rangeOutlines, !scene, !paint.ground], soft: [weatherNews, latest ? groundNews(latest.people) : 0, Math.floor(motion.tick / 6)] }, paint));
    still.draw(ctx, 'under');
  }
  if (latest && world && !themed) drawCaravans(ctx, camera, latest.people.tribes, world.width, herdTime, waterways(world), convoyPacks(latest.people.convoys, tribes, lag));
  if (latest && world) drawSea(ctx, camera, world, latest.people.tribes, herdTime, themed, themed ? [] : [...voyageShips(latest.people.voyages, tribes, herdTime, lag), ...convoyShips(latest.people.convoys, tribes, herdTime, lag), ...war.ships(tribes, herdTime), ...fleets(latest.people.seaFights, tribes, motion.tick, herdTime)]);
  if (world && !themed) drawAnomalies(ctx, camera, anomalies, world.width);
  let torches: ReturnType<typeof drawStanding> = [];
  if (scene && world) {
    // Sur une carte à thème, les gens et les bêtes n'apparaissent que de près.
    if (!themed || camera.zoom >= 60) {
      if (themed) paint.ground?.(ctx, camera);
      else still.draw(ctx, 'ground');
      drawAnimals(ctx, camera, world, climate, herdTime);
      if (map2d) drawTraffic(ctx, map2d);
      // (En arrivant sur une ville, ses bâtiments se préparent en quelques images, sans arrêter le mouvement.)
      const place = scene;
      if (!unhurried(buildTime(lastTook), () => (torches = drawStanding(ctx, place)))) dirty = true;
      drawSmoke(ctx, scene);
      if (map2d) drawWorksSmoke(ctx, map2d), drawFlights(ctx, map2d), drawWarSky(ctx, map2d, motion.tick);
    }
  }
  mapView.drawFireSmoke(ctx, camera, now);
  if (world && night.strength > 0) {
    night.update(motion.tick, world.width, world.height);
    const lights: Light[] = [];
    if (scene) peopleLights(scene, lights);
    mapView.fireLights(camera, lights);
    night.draw(ctx, camera, world.width, world.height, lights);
    if (map2d && !themed) drawCityLights(ctx, map2d, (x, y) => night.darknessAt(x, y));
  }
  if (!themed) mapView.drawFires(ctx, camera, latest?.fire ?? null, now);
  if (scene && !themed) drawGlows(ctx, scene, torches);
  mapView.drawSelection(ctx, camera, selected);
  if (latest && world) {
    if (!themed || mapMode === 'diplomatie') drawTies(ctx, flat(camera), camera, tribes, world.width, mapMode, mark);
    if (!themed || mapMode === 'diplomatie') drawDesigns(ctx, flat(camera), camera, tribes, world.width);
  }
  if (world && !themed) weather.draw(ctx, camera, world, climate, motion.tick, now, frameDt);
  if (world && mapMode === 'produits') drawTrade(ctx, flat(camera), camera, tribes, world.width, mapTribe);
  if (world && mapMode === 'ressources') drawOres(ctx, flat(camera), camera, world, seamsAsked(tribes), true);
  const written = [banner(canvas.clientWidth)];
  if (!themed) ringTouched(ctx);
  if (world && latest && (!themed || mapMode === 'ressources')) drawVeins(ctx, flat(camera), camera, world, latest.people, visualTime, themed, mark, written);
  if (world && latest && showsPosts()) drawPosts(ctx, flat(camera), camera, world.width, latest.people, visualTime, themed, mark, written);
  if (world && latest && !themed) drawVoyages(ctx, flat(camera), camera, latest.people.voyages, latest.people.lands, tribes, world.width, lag);
  if (world && latest && !themed) drawConvoys(ctx, flat(camera), camera, latest.people.convoys, tribes, world.width, lag);
  if (scene) drawLabels(ctx, scene, tag, mark, themed);
  if (world && latest && !themed) drawQuarters(ctx, flat(camera), camera.zoom, tribes, latest.people.monuments, world.width, [canvas.clientWidth, canvas.clientHeight], tag, written);
  if (world && (!themed || mapMode === 'diplomatie')) drawArmies(ctx, flat(camera), camera, war, tribes, world.width, visualTime);
}

/** Le terrain et tout ce qui y est tracé : ce que l'on peint une fois pour plusieurs images. */
function drawUnder(ctx: CanvasRenderingContext2D, cam: Camera, map: Map2D | null, colors: ReturnType<typeof landColors>, strong: number) {
  const themed = mapMode !== 'normal';
  mapView.drawTerrain(ctx, cam);
  detail.draw(ctx, cam, dpr);
  mapView.drawOverlay(ctx, cam);
  if (themed) {
    ctx.fillStyle = 'rgba(24,21,17,0.62)';
    ctx.fillRect(0, 0, cam.viewW, cam.viewH);
  }
  if (!map) return;
  const { v, worldW: W, waters } = map, here = { ...map, cam }, goods = mapMode === 'produits' || mapMode === 'ressources';
  const boost = !themed ? 1 : cam.zoom < 12 ? 1.6 : 2.4;
  drawTerritory(ctx, cam, rangeOutlines, colors, W, strong, true, boost);
  drawTerritory(ctx, cam, outlines, colors, W, strong, false, boost);
  if (!themed || goods || mapMode === 'diplomatie' || mapMode === 'monnaies') drawRoads(ctx, cam, v.tribes, W, waters);
  if (!themed) drawGroves(ctx, cam, v.tribes, W);
  if (!themed) drawAvenues(ctx, here);
  if (!themed || goods) drawTracks(ctx, here);
  if (!themed) drawBridges(ctx, cam, v.bridges, W);
}

const minimap = new MiniMap(document.querySelector<HTMLCanvasElement>('#minimap')!);
minimap.on = stored('petite-carte') !== 'non';
minimap.onGo = (x, y, drag) => {
  if (!camera) return;
  follow(-1);
  watching = -1;
  // Le doigt glisse : la vue le suit. Un toucher : elle y vole.
  if (drag) (flight.stop(), (camera.cx = x), (camera.cy = y), camera.panBy(0, 0), (dirty = true));
  else fly(x, y, camera.zoom);
};

const spyglass = new Spyglass(document.querySelector<HTMLElement>('#spyglass')!);
spyglass.on = stored('lunette') !== 'non';
spyglass.onGo = (s) => {
  follow(-1);
  fly(s.x, s.y, closeUp(0.62 * s.span));
};
let sideCam: Camera | null = null, sideWorld: World | null = null;
/**
 * Une autre caméra, la même planète, toujours à plat : ce que montrent la lunette et l'album. Renvoie vrai quand le paysage est au complet.
 * `dusk` : combien la nuit s'y voit (0 : toujours en plein jour) ; `lamps` : combien ses lumières brillent.
 */
function paintPlace(ctx: CanvasRenderingContext2D, at: { x: number; y: number }, zoom: number, w: number, h: number, dpr: number, dusk: number, lamps: number): boolean {
  if (!world || !latest || motion.x.length !== latest.people.id.length) return false;
  if (!sideCam || sideWorld !== world) (sideCam = new Camera(world.width, world.height)), (sideWorld = world);
  const cam = sideCam, v = latest.people, W = world.width, waters = waterways(world);
  cam.zoom = zoom;
  cam.setViewport(w, h);
  (cam.cx = at.x), (cam.cy = at.y), cam.panBy(0, 0);
  // Ce paysage ne doit pas faire oublier celui que la grande carte n'a pas fini de préparer.
  const waiting = detail.pending;
  mapView.drawTerrain(ctx, cam);
  detail.draw(ctx, cam, dpr);
  const ready = !detail.pending;
  detail.pending ||= waiting;
  mapView.drawOverlay(ctx, cam);
  const map: Map2D = { cam, v, worldW: W, waters, time: visualTime, tick: motion.tick };
  const scene: PeopleScene = { ...map, x: motion.x, y: motion.y, vx: motion.vx, vy: motion.vy, biomeAt: (x, y) => world!.biome[tileIndex(world!, x, y)] as Biome, snowAt: campSnow, selectedId: -1, things: [...war.camps(v.tribes, (x, y) => waters.inSea(x, y)), ...convoyFires(v.convoys)], now: performance.now(), tick: motion.tick };
  drawRoads(ctx, cam, v.tribes, W, waters);
  drawGroves(ctx, cam, v.tribes, W);
  drawAvenues(ctx, map);
  drawTracks(ctx, map);
  drawBridges(ctx, cam, v.bridges, W);
  const lag = motion.tick - latest.tick;
  drawPacks(ctx, cam, convoyPacks(v.convoys, v.tribes, lag), W);
  drawSea(ctx, cam, world, v.tribes, herdTime, false, [...voyageShips(v.voyages, v.tribes, herdTime, lag), ...convoyShips(v.convoys, v.tribes, herdTime, lag), ...war.ships(v.tribes, herdTime), ...fleets(v.seaFights, v.tribes, motion.tick, herdTime)]);
  drawScars(ctx, map, motion.tick);
  drawCampGrounds(ctx, scene);
  drawTraffic(ctx, map);
  let torches: ReturnType<typeof drawStanding> = [];
  const built = unhurried(10, () => (torches = drawStanding(ctx, scene)));
  drawSmoke(ctx, scene);
  drawWorksSmoke(ctx, map);
  drawFlights(ctx, map);
  drawWarSky(ctx, map, motion.tick);
  mapView.drawFireSmoke(ctx, cam, performance.now());
  // La nuit y tombe aussi, en plus clair : on veut voir.
  const dark = dusk ? night.darknessAt(at.x, at.y) : 0;
  if (dark > 0.05) {
    ctx.fillStyle = `rgba(14,18,46,${dusk * dark})`;
    ctx.fillRect(0, 0, w, h);
    drawCityLights(ctx, map, (x, y) => lamps * night.darknessAt(x, y));
  }
  mapView.drawFires(ctx, cam, latest.fire ?? null, performance.now());
  drawGlows(ctx, scene, lamps < 1 ? [] : torches);
  return ready && built;
}
// (Assez près, même sur un téléphone, pour voir des gens et non des points.)
spyglass.paint = (ctx, s, w, h) => void paintPlace(ctx, s, Math.max(FIGURE_ZOOM, Math.round(w / s.span)), w, h, Math.min(2, globalThis.devicePixelRatio || 1), 0.55, 1);

const album = new Album(document.querySelector<HTMLElement>('#print')!);
album.on = stored('album') !== 'non';
carnet.album = album;
album.paint = (ctx, s, w, h, night, anyway) => {
  // Celle que l'on prend soi-même, en relief : exactement ce que l'on a sous les yeux.
  const relief = s.mine && mode3d && seed3d === currentSeed && mapMode === 'normal' ? view3d?.canvas : null;
  if (relief) {
    draw(performance.now());
    const k = Math.min(relief.width / w, relief.height / h);
    ctx.drawImage(relief, (relief.width - w * k) / 2, (relief.height - h * k) / 2, w * k, h * k, 0, 0, w, h);
    return true;
  }
  // De tout près, la carte ne grossit plus : c'est l'image que l'on agrandit.
  const zoom = Math.min(480, w / s.span), k = w / s.span / zoom;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  return paintPlace(ctx, s, zoom, w / k, h / k, k, night ? 0.45 : 0, 0.3) || anyway;
};
album.view = () => {
  if (!camera || !latest || !world) return null;
  const W = world.width, { cx, cy } = camera, v = latest.people;
  let near: TribeView | null = null, least = 4, age = 0;
  for (const t of v.tribes) {
    if (t.population <= 0) continue;
    age = Math.max(age, t.ageRank);
    const dx = Math.abs(t.campX - cx), d = Math.hypot(Math.min(dx, W - dx), t.campY - cy);
    if (d < least) (least = d), (near = t);
  }
  // (Sur un téléphone tenu droit, l'image prend toute la largeur.)
  const span = Math.max(1.2, Math.min(14, Math.min(canvas.clientWidth, 1.5 * canvas.clientHeight) / camera.zoom));
  return { tick: latest.tick, tribe: near?.id ?? -1, x: cx, y: cy, span, place: near ? shortName(near) : 'Loin de tout', text: near ? 'Ce jour-là, vous passiez par ici, et vous avez voulu en garder une image.' : 'Personne ne vit ici. Vous avez trouvé l’endroit beau.', icon: 'telescope', weight: 0, age: near?.ageRank ?? age };
};
album.onGo = (l) => {
  carnetEl.hidden = true;
  follow(-1);
  watching = -1;
  fly(l.x, l.y, closeUp(0.62 * l.span));
};
album.onChange = () => carnet.refreshAlbum();
album.onLeaf = (l, fresh) => {
  if (fresh && !l.mine) moments.print(l, () => album.show(l.id));
};
let sights: Sight[] = [], sightsAt = -1;
function drawSpy(now: number) {
  if (!camera || !world || !latest) return;
  if (sightsAt !== latest.tick) (sights = sightsOf(latest.people, latest.tick, chosen.view?.tribe ?? -1)), (sightsAt = latest.tick);
  const v3 = mode3d ? view3d : null, project = v3 && mapMode !== 'connu' ? (x: number, y: number) => v3.screenOf(x, y) : flat(camera), w = canvas.clientWidth, h = canvas.clientHeight, W = world.width, cam = camera;
  // On le voit déjà : au milieu de l'écran, et d'assez près.
  const seen = (s: Sight) => {
    const p = project(s.x - Math.round((s.x - cam.cx) / W) * W, s.y);
    return !!p && p[0] > 0.04 * w && p[0] < 0.96 * w && p[1] > 0.08 * h && p[1] < 0.92 * h && cam.zoom * s.span > 150;
  };
  spyglass.update(sights, latest.people.tribes, seen, now);
}

let miniView = '';
function drawMini(now: number) {
  if (!camera || !world || !latest || seed3d !== currentSeed && mode3d) return;
  const v3 = mode3d ? view3d : null, at = `${camera.cx.toFixed(3)}/${camera.cy.toFixed(3)}/${camera.zoom.toFixed(3)}/${v3?.yaw ?? 0}/${v3?.tilt ?? 0}`, tribes = latest.people.tribes;
  const frame = cornersOf(v3 && mapMode !== 'connu' ? (x, y) => v3.screenOf(x, y) : flat(camera), camera.cx, camera.cy, camera.zoom, canvas.clientWidth, canvas.clientHeight);
  minimap.draw({ W: world.width, H: world.height, terrain: mapView.terrain, seasons: mapView.seasons, land: lastLand, colors: landColors(mapMode, tribes, mapTribe, AGES), tribes, armies: war.armies.values(), own: chosen.view?.tribe ?? -1, frame }, camera.cx, camera.cy, now, at !== miniView);
  miniView = at;
}

let drawFailed = false;
function render(now: number) {
  // Rappelé d'abord : une erreur de dessin ne doit jamais arrêter l'affichage (ni le zoom).
  requestAnimationFrame(render);
  if (frameRate.tick(now) && showFps) fpsEl.textContent = ` · ${frameRate.text}`;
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
  const realDt = now - lastFrame, dt = Math.min(100, realDt);
  lastTook = realDt;
  frameDt = dt;
  lastFrame = now;
  const paused = !latest || latest.paused;
  if (!paused) visualTime += dt;
  const moving = motion.frame(now);
  // La simulation place les gens à la case près : on ramène au bord ceux qui seraient au milieu d'un lac.
  if (world && latest) streets.spread(latest.people, motion, currentSeed, motion.tick, waterways(world), world.width, dt, selectedPerson);
  if (world) waterways(world).ashore(motion.ids, motion.x, motion.y);
  // La caméra suit l'habitant choisi.
  if (director.on && latest && camera && world && !latest.paused) director.update(now, latest.people, latest.tick, formatDate(latest.tick).split(',')[0], world.width);
  if (camera && flight.step(camera, now)) dirty = true;
  else if (following >= 0 && camera && latest && world) {
    const k = latest.people.id.indexOf(following);
    if (moonScreen.baseOf(following) >= 0) {
      // Celui que l'on suivait est arrivé sur la Lune : on y va avec lui.
      if (!moonScreen.isOpen) moonScreen.open(moonScreen.baseOf(following), following);
    } else if (k >= 0 && k < motion.x.length && motion.y[k] < 0.8) {
      // (Il est dans la fusée : la caméra attend sur la planète.)
    } else if (k >= 0 && k < motion.x.length) {
      // Sans à-coup : elle rattrape la personne au lieu de coller à ses pas.
      const W = world.width, [lx, ly] = lean(camera.zoom), dx = motion.x[k] + lx - camera.cx, ease = 1 - Math.exp(-dt / 220);
      camera.cx += (dx - Math.round(dx / W) * W) * ease;
      camera.cy += (motion.y[k] + ly - camera.cy) * ease;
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
  const daylight = !!latest && !brighten && mapMode === 'normal' && (latest.paused || latest.pace <= DAYLIGHT_MAX_TPS);
  daylightNow = daylight;
  const easing = night.ease(daylight ? 1 : 0, dt);
  if (camera && world) {
    // L'heure affichée est celle du lieu regardé (le soleil ne se lève pas partout en même temps).
    const date = formatDate(Math.floor(localTick(motion.tick, camera.cx, world.width)));
    if (date !== lastDate) {
      dateEl.textContent = lastDate = date;
      yearEl.style.left = `${((motion.tick % TICKS_PER_YEAR) / TICKS_PER_YEAR) * 100}%`;
    }
  }
  // On ne redessine que si quelque chose bouge (économise la batterie).
  if (moonScreen.isOpen) moonScreen.frame(now, motion.tick, paused);
  else if (camera && (dirty || moving || easing || !paused || detail.pending || still.waiting || mapView.glowing || blazing() || weather.active || gestures.active || parties.active || liftoffs.active || (mode3d && view3d?.animating))) {
    dirty = false;
    draw(now);
    drawMini(now);
    if (!director.on && !film.open) drawSpy(now);
    // (La vue en relief a sa propre qualité, dans les réglages.)
    if (!mode3d && drewLast && sharpness.frame(realDt)) resize();
    drewLast = true;
  } else {
    drewLast = false;
    if (minimap.busy) drawMini(now);
  }
  if (latest && !film.open) album.step(now, latest.people);
}
requestAnimationFrame(render);
void setMode(mode3d);
void start();
