import '../style.css';
import './conquete.css';
import { randomSeed } from '../core/rng';
import { Camera } from '../render/camera';
import type { Frame3D, Look, Quality, View3D } from '../render3d/view3d';
import { icon } from '../ui/icons';
import { LOOKS } from '../ui/settings';
import { Battle, STEP, type Command } from './battle';
import { Captain, type Temper } from './captain';
import { Controls } from './controls';
import { FIELD, battlefield, type Field } from './field';
import { Meter } from './meter';
import { Noise } from './noise';
import type { Troops3D } from './troops3d';
import { AGES, KINDS, muster, type Age } from './units';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const host = $('#view3d'), scoreEl = $('#score'), hintEl = $('#hint'), ordersEl = $('#orders'), setupEl = $('#setup'), pauseEl = $('#pause'), outcomeEl = $('#outcome'), loadingEl = $('#loading');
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
const pickOf = <T extends string>(key: string, among: readonly T[], or: T): T => among.find((v) => v === (params.get(key) ?? stored(`conquete-${key}`))) ?? or;

const touch = window.matchMedia('(pointer: coarse)').matches;
// Les mêmes réglages d'image et de son que la planète.
const asked = params.get('qualite') ?? stored('qualite');
let quality: Quality = asked === 'haute' ? 'high' : asked === 'legere' ? 'low' : touch ? 'low' : 'high';
let look: Look = LOOKS.find((l) => l.key === (params.get('style') ?? stored('style')))?.id ?? '32';
const LOUD: Record<string, number> = { coupe: 0, doux: 0.35, fort: 0.8 };
let volume = stored('son') ?? 'doux';
let calm = (stored('conquete-secousses') ?? (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'non' : 'oui')) === 'non';

const SIZES = ['25', '50', '100'] as const;
let age: Age = pickOf('epoque', ['moyenage', 'poudre'] as const, 'moyenage');
let size = pickOf('taille', SIZES, '50');
let temper: Temper = pickOf('adversaire', ['attend', 'attaque'] as const, 'attaque');
let seed = Number(params.get('graine')) || randomSeed() % 100000;

let view: View3D, Troops: typeof Troops3D;
let field: Field, battle: Battle, troops: Troops3D, foe: Captain, cam: Camera;
let phase: 'setup' | 'fight' | 'pause' | 'over' = 'setup';
/** Se battre en route (sinon, on marche sans s'arrêter). */
let sweeping = true;
let late = 0, last = 0, ordered = false;
let roster: [number, number][] = [];
const selected = new Set<number>(), groups = new Map<string, number[]>();
const meter = new Meter(), noise = new Noise(LOUD[volume] ?? 0.35);
const none = new Float32Array(0);

/** Un champ, deux armées face à face. */
function prepare(fresh: boolean): void {
  if (fresh || !field) field = battlefield(seed);
  battle = new Battle(field.ground, seed);
  roster = muster(age, Number(size));
  const [mine, theirs] = field.start, toward = Math.atan2(theirs[1] - mine[1], theirs[0] - mine[0]);
  battle.deploy(0, roster, mine[0], mine[1], toward);
  battle.deploy(1, roster, theirs[0], theirs[1], toward + Math.PI);
  foe = new Captain(battle, 1, temper);
  selected.clear();
  groups.clear();
  troops = new Troops(battle, age, field);
  troops.selected = selected;
  troops.calm = calm;
  view.forget();
  view.plug(troops);
  view.setWorld(field.world);
  view.setClimate(field.climate);
  cam = new Camera(field.world.width, field.world.height);
  cam.maxZoom = 1100;
  cam.setViewport(host.clientWidth, host.clientHeight);
  cam.zoom = Math.max(230, Math.min(560, host.clientWidth / 1.7));
  [cam.cx, cam.cy] = mine;
  late = 0;
  ordered = false;
}

function command(c: Command): void {
  battle.command(c);
  ordered = true;
  hintEl.hidden = true;
}

/** Envoyer ceux qui sont choisis vers ce point de l'écran : sur un ennemi, on l'attaque. */
function send(sx: number, sy: number, reach: number): void {
  const ids = [...selected].filter((i) => battle.alive(i));
  if (!ids.length || phase !== 'fight') return;
  const enemy = under(sx, sy, 1, reach);
  if (enemy >= 0) {
    command({ kind: 'attack', ids, target: enemy });
    troops.mark(battle.x[enemy], battle.y[enemy], 'attack', 0.06);
    return;
  }
  const g = view.groundAt(sx, sy);
  if (!g) return;
  const [x, y] = field.ground.near(...g), kind = sweeping ? 'sweep' : 'move';
  command({ kind, ids, x, y });
  troops.mark(x, y, kind);
}

/** Le soldat de ce camp sous le doigt, ou -1. */
function under(sx: number, sy: number, side: number, reach: number): number {
  let best = -1, bestD = reach;
  for (let i = 0; i < battle.n; i++) {
    if (battle.side[i] !== side || !battle.alive(i)) continue;
    const big = battle.of(i).role === 'siege' ? 0.06 : 0.025, p = view.screenOf(battle.x[i], battle.y[i], big);
    const d = p ? Math.hypot(p[0] - sx, p[1] - sy) - (battle.of(i).role === 'siege' ? 0.03 * cam.zoom : 0) : Infinity;
    if (d < bestD) (bestD = d), (best = i);
  }
  return best;
}

function select(ids: Iterable<number>, more = false): void {
  if (!more) selected.clear();
  for (const i of ids) if (battle.side[i] === 0 && battle.alive(i)) selected.add(i);
  drawOrders();
}

const mine = () => Array.from({ length: battle.n }, (_, i) => i).filter((i) => battle.side[i] === 0 && battle.alive(i));
const onScreen = (i: number) => {
  const p = view.screenOf(battle.x[i], battle.y[i], 0.02);
  return !!p && p[0] >= 0 && p[1] >= 0 && p[0] <= cam.viewW && p[1] <= cam.viewH;
};

/** Au doigt, toucher un soldat prend toute sa troupe : ceux de la même arme, de proche en proche. */
function troopOf(i: number): number[] {
  const same = mine().filter((j) => battle.kind[j] === battle.kind[i]), out = [i];
  for (let k = 0; k < out.length; k++) for (const j of same) if (!out.includes(j) && Math.hypot(battle.x[j] - battle.x[out[k]], battle.y[j] - battle.y[out[k]]) < 0.13) out.push(j);
  return out;
}

const controls = new Controls(host, $('#lasso'), {
  tap(x, y, { touch, twice, more }) {
    noise.wake();
    if (phase !== 'fight') return;
    const own = under(x, y, 0, touch ? 20 : 14), enemy = under(x, y, 1, touch ? 24 : 14);
    if (own >= 0 && enemy < 0) {
      if (twice) select(mine().filter((i) => battle.kind[i] === battle.kind[own] && onScreen(i)), more);
      else if (more && selected.has(own)) selected.delete(own), drawOrders();
      else select(touch ? troopOf(own) : [own], more);
    } else if (touch) send(x, y, 26);
    else if (!more) select([]);
  },
  order(x, y) {
    noise.wake();
    send(x, y, 16);
  },
  box(x0, y0, x1, y1, more) {
    controls.framing = false;
    if (phase !== 'fight') return;
    select(mine().filter((i) => {
      const p = view.screenOf(battle.x[i], battle.y[i], 0.02);
      return !!p && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
    }), more);
  },
  pan(x0, y0, x1, y1) {
    const a = view.groundAt(x0, y0), b = view.groundAt(x1, y1);
    if (a && b) (cam.cx += a[0] - b[0]), (cam.cy += a[1] - b[1]);
    keepIn();
  },
  zoom(factor, x, y) {
    const g = view.groundAt(x, y), c = view.groundAt(cam.viewW / 2, cam.viewH / 2), before = cam.zoom;
    cam.zoom = Math.max(Math.max(cam.viewW, cam.viewH) / (FIELD * 1.5), Math.min(cam.maxZoom, cam.zoom * factor));
    const k = 1 - before / cam.zoom;
    if (g && c) (cam.cx += (g[0] - c[0]) * k), (cam.cy += (g[1] - c[1]) * k);
    keepIn();
  },
  key(e) {
    if (phase === 'setup' || phase === 'over' || e.repeat) return;
    const k = e.key.toLowerCase();
    if (e.key === ' ') e.preventDefault(), phase === 'pause' ? resume() : pause();
    if (phase !== 'fight') return;
    const digit = /^Digit([1-9])$/.exec(e.code)?.[1];
    if (digit && (e.ctrlKey || e.metaKey)) e.preventDefault(), groups.set(digit, [...selected]);
    else if (digit) select(groups.get(digit) ?? []);
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (e.key === 'Escape') select([]);
    else if (k === 'a') act('all');
    else if (k === 't') act('hold');
    else if (k === 's') act('stop');
    else if (k === 'r') act('back');
    else if (k === 'e') act('way');
  },
});

/** La caméra ne quitte pas le champ de bataille. */
function keepIn(): void {
  const r = FIELD / 2;
  cam.cx = Math.max(field.cx - r, Math.min(field.cx + r, cam.cx));
  cam.cy = Math.max(field.cy - r, Math.min(field.cy + r, cam.cy));
}

function act(what: string): void {
  const ids = [...selected].filter((i) => battle.alive(i));
  if (what === 'all') select(mine());
  else if (what === 'none') select([]);
  else if (what === 'way') sweeping = !sweeping;
  else if (what === 'frame') controls.framing = !controls.framing;
  else if (what === 'hold' || what === 'stop') command({ kind: what, ids });
  else if (what === 'back' && ids.length) {
    // On décroche vers son point de départ, le visage tourné vers l'ennemi.
    const [x, y] = field.start[0], [ex, ey] = field.start[1];
    command({ kind: 'move', ids, x, y, facing: Math.atan2(ey - y, ex - x) });
    troops.mark(x, y, 'move');
  }
  drawOrders();
}

// --- Ce qui s'affiche ---
let ordersKey = '';
function drawOrders(): void {
  const chips = roster.filter(([, n]) => n).map(([kind]) => {
    const all = mine().filter((i) => battle.kind[i] === kind), on = all.filter((i) => selected.has(i)).length;
    return { kind, all: all.length, on };
  });
  const any = selected.size > 0, key = JSON.stringify([chips, sweeping, controls.framing]);
  if (key === ordersKey) return;
  ordersKey = key;
  const button = (what: string, sign: string, text: string, title: string, on = false, off = false) => `<button data-act="${what}" title="${title}" aria-pressed="${on}"${off ? ' disabled' : ''}>${icon(sign, 21)}<span>${text}</span></button>`;
  ordersEl.innerHTML = `<div class="troops">${chips.map((c) => `<button data-kind="${c.kind}" title="${KINDS[c.kind].about}" aria-pressed="${c.on > 0}"${c.all ? '' : ' disabled'}><b>${c.on && c.on < c.all ? `${c.on}<i>/${c.all}</i>` : c.all}</b><span>${c.all === 1 ? KINDS[c.kind].name : KINDS[c.kind].plural}</span></button>`).join('')}</div>
    <div class="acts">${button('all', 'users', 'Tous', 'Toute l’armée (A)')}${touch ? button('frame', 'scan', 'Cadre', 'Entourer des soldats du doigt', controls.framing) : ''}${button('way', sweeping ? 'swords' : 'footprints', sweeping ? 'Combattre' : 'Marcher', sweeping ? 'En route, ils se battent contre ce qu’ils rencontrent (E)' : 'Ils vont droit au but, sans se battre en route (E)', !sweeping)}${button('hold', 'shield', 'Tenir', 'Tenir sa place sans bouger d’un pas (T)', false, !any)}${button('stop', 'pause', 'Arrêter', 'S’arrêter là (S)', false, !any)}${button('back', 'flag', 'Repli', 'Revenir au point de départ (R)', false, !any)}</div>`;
}

let scoreKey = '';
function drawScore(): void {
  const [a, b] = battle.count, s = Math.floor(battle.time), key = `${a} ${b} ${s} ${Math.round(meter.now)}`;
  if (key === scoreKey) return;
  scoreKey = key;
  if (!scoreEl.firstChild) scoreEl.innerHTML = `<div class="camp mine"><b></b><span>À vous</span></div><div class="mid"><div class="beam"><i></i></div><p></p></div><div class="camp theirs"><b></b><span>En face</span></div><button data-act="pause" aria-label="Pause">${icon('pause', 22)}</button>`;
  scoreEl.querySelector('.mine b')!.textContent = `${a}`;
  scoreEl.querySelector('.theirs b')!.textContent = `${b}`;
  scoreEl.querySelector<HTMLElement>('.beam i')!.style.width = `${(100 * a) / Math.max(1, a + b)}%`;
  scoreEl.querySelector('.mid p')!.textContent = `${clock(s)} · ${Math.round(meter.now)} images/s`;
}
const clock = (s: number) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`;

const seg = (name: string, now: string, list: readonly (readonly [string, string])[]) => `<div class="seg" role="group">${list.map(([v, t]) => `<button data-set="${name}" data-value="${v}" aria-pressed="${v === now}">${t}</button>`).join('')}</div>`;

function showSetup(): void {
  phase = 'setup';
  scoreEl.hidden = ordersEl.hidden = hintEl.hidden = pauseEl.hidden = outcomeEl.hidden = true;
  setupEl.innerHTML = `<h1>Conquête</h1><p>Première étape : la bataille seule. Deux armées égales, un vrai coin de planète, et vos ordres.</p>
    <div class="row"><span>Époque</span>${seg('epoque', age, [['moyenage', AGES.moyenage.name], ['poudre', AGES.poudre.name]])}</div>
    <div class="row"><span>Soldats par camp</span>${seg('taille', size, SIZES.map((v) => [v, v] as const))}</div>
    <div class="row"><span>L’adversaire</span>${seg('adversaire', temper, [['attaque', 'Il attaque'], ['attend', 'Il attend']])}</div>
    <p class="army">${roster.filter(([, n]) => n).map(([k, n]) => `${n} ${(n > 1 ? KINDS[k].plural : KINDS[k].name).toLowerCase()}`).join(', ')}</p>
    <button class="go" data-act="fight">${icon('swords', 20)}Livrer bataille</button>
    <div class="links"><button data-act="other">${icon('map', 18)}Un autre terrain</button><a href="./">${icon('arrow-left', 18)}Retour à la planète</a></div>`;
  setupEl.hidden = false;
}

function showPause(): void {
  pauseEl.innerHTML = `<h2>Pause</h2>
    <button class="go" data-act="resume">${icon('play', 20)}Reprendre</button>
    <div class="row"><span>Style</span>${seg('style', LOOKS.find((l) => l.id === look)!.key, LOOKS.map((l) => [l.key, l.name] as const))}</div>
    <div class="row"><span>Qualité</span>${seg('qualite', quality === 'high' ? 'haute' : 'legere', [['legere', 'Légère'], ['haute', 'Haute']])}</div>
    <div class="row"><span>Son</span>${seg('son', volume, [['coupe', 'Coupé'], ['doux', 'Doux'], ['fort', 'Fort']])}</div>
    <div class="row"><span>L’image tremble aux gros impacts</span>${seg('secousses', calm ? 'non' : 'oui', [['oui', 'Oui'], ['non', 'Non']])}</div>
    <p class="sub">${touch ? 'Un doigt déplace la vue, deux doigts zooment. Toucher un soldat choisit sa troupe, le toucher deux fois choisit toute l’arme. Toucher un ennemi l’attaque.' : 'Clic gauche ou cadre pour choisir, clic droit pour ordonner, molette pour zoomer, flèches ou bord de l’écran pour se déplacer. A : tous, E : combattre ou marcher, T : tenir, S : arrêter, R : repli. Ctrl et un chiffre gardent un groupe, le chiffre le rappelle.'}</p>
    <div class="links"><button data-act="again">${icon('rotate-ccw', 18)}Recommencer</button><button data-act="leave">${icon('arrow-left', 18)}Quitter la bataille</button></div>`;
  pauseEl.hidden = false;
}

const rate = (n: number) => `${Math.round(n)} images par seconde`;
/** Le relevé à recopier : l'appareil, les réglages, les chiffres. */
function report(): string {
  const r = meter.result();
  return `Conquête, ${AGES[age].name}, ${size} soldats par camp, style ${LOOKS.find((l) => l.id === look)!.name}, qualité ${quality === 'high' ? 'haute' : 'légère'}, écran ${innerWidth}×${innerHeight} (×${devicePixelRatio.toFixed(1)}) : ${r ? `${Math.round(r.mean)} images/s en moyenne, ${Math.round(r.worst)} dans les pires moments, ${r.most} soldats à l’écran au plus` : 'bataille trop courte pour mesurer'}`;
}

function showOutcome(): void {
  phase = 'over';
  ordersEl.hidden = hintEl.hidden = true;
  const won = battle.winner === 0, r = meter.result();
  const lost = (side: number) => roster.filter(([, n]) => n).map(([k, n]) => {
    let left = 0;
    for (let i = 0; i < battle.n; i++) if (battle.side[i] === side && battle.kind[i] === k && battle.alive(i)) left++;
    return `<td>${left}<i> sur ${n}</i></td>`;
  }).join('');
  outcomeEl.innerHTML = `<h2>${won ? 'Le champ est à vous' : battle.winner === 1 ? 'Votre armée est perdue' : 'Il ne reste personne'}</h2><p>En ${clock(Math.floor(battle.time))}. Voici qui tient encore debout.</p>
    <table><tr><th></th>${roster.filter(([, n]) => n).map(([k]) => `<th>${KINDS[k].plural}</th>`).join('')}</tr><tr><th>À vous</th>${lost(0)}</tr><tr><th>En face</th>${lost(1)}</tr></table>
    <h3>La fluidité sur cet appareil</h3><p>${r ? `${rate(r.mean)} en moyenne, ${rate(r.worst)} dans les pires moments, avec jusqu’à ${r.most} soldats à l’écran. ${r.worst >= 30 ? 'C’est assez pour ce jeu.' : 'En dessous de 30, l’image saccade.'}` : 'La bataille a été trop courte pour la mesurer.'}</p>
    <button class="go" data-act="again">${icon('swords', 20)}Prendre sa revanche</button>
    <div class="links"><button data-act="copy">${icon('notebook-pen', 18)}Copier le relevé</button><button data-act="setup">${icon('settings', 18)}Changer la bataille</button><a href="./">${icon('arrow-left', 18)}Retour à la planète</a></div>`;
  outcomeEl.hidden = false;
}

function fight(): void {
  phase = 'fight';
  setupEl.hidden = pauseEl.hidden = outcomeEl.hidden = true;
  scoreEl.hidden = ordersEl.hidden = false;
  ordersKey = scoreKey = '';
  scoreEl.innerHTML = '';
  meter.reset();
  drawOrders();
  drawScore();
  hintEl.textContent = touch ? 'Touchez une de vos troupes en bleu, puis l’endroit où l’envoyer.' : 'Choisissez vos troupes en bleu, puis clic droit là où les envoyer.';
  hintEl.hidden = ordered;
}
function pause(): void {
  if (phase !== 'fight') return;
  phase = 'pause';
  showPause();
}
function resume(): void {
  phase = 'fight';
  pauseEl.hidden = true;
}

async function set(name: string, value: string): Promise<void> {
  if (name === 'style' || name === 'qualite') {
    if (name === 'style') look = LOOKS.find((l) => l.key === value)!.id;
    else quality = value === 'haute' ? 'high' : 'low';
    store(name, value);
    view.setLook(quality, look);
    // (La fluidité d'avant ne dit rien du nouveau réglage.)
    meter.reset();
  } else if (name === 'son') {
    volume = value;
    store('son', value);
    noise.setLevel(LOUD[value]);
  } else if (name === 'secousses') {
    calm = troops.calm = value === 'non';
    store('conquete-secousses', value);
  } else {
    if (name === 'epoque') age = value as Age;
    else if (name === 'taille') size = value as typeof size;
    else temper = value as Temper;
    store(`conquete-${name}`, value);
    prepare(false);
  }
  if (phase === 'setup') showSetup();
  else showPause();
}

document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  noise.wake();
  const { act: what, set: name, value, kind } = b.dataset;
  // (Sinon la barre d'espace appuierait encore dessus.)
  b.blur();
  if (name) void set(name, value!);
  else if (kind !== undefined) {
    const all = mine().filter((i) => battle.kind[i] === Number(kind)), only = all.length === selected.size && all.every((i) => selected.has(i));
    select(only ? [] : all, e.shiftKey);
  } else if (what === 'fight') fight();
  else if (what === 'other') (seed = randomSeed() % 100000), prepare(true), showSetup();
  else if (what === 'pause') pause();
  else if (what === 'resume') resume();
  else if (what === 'again') prepare(false), fight();
  else if (what === 'setup' || what === 'leave') prepare(false), showSetup();
  else if (what === 'copy') void navigator.clipboard?.writeText(report()).then(() => (b.lastChild!.textContent = 'Relevé copié'), () => (b.lastChild!.textContent = report()));
  else if (what) act(what);
});
document.addEventListener('visibilitychange', () => {
  noise.hide(document.hidden);
  if (document.hidden) pause();
});
window.addEventListener('resize', () => {
  if (!cam) return;
  view.resize();
  cam.setViewport(host.clientWidth, host.clientHeight);
});

/** Un pas de la bataille, et tout ce qui en découle. */
function step(): void {
  battle.step();
  foe.update();
  troops.hear();
  noise.hear(battle.news, (i) => battle.x[i], (i) => battle.y[i], (x, y) => {
    const dx = ((x - cam.cx) * cam.zoom) / cam.viewW, dy = ((y - cam.cy) * cam.zoom) / cam.viewH, d = Math.hypot(dx, dy);
    return [dx * 1.4, Math.min(1, cam.zoom / 420) / (1 + 2.5 * d * d)];
  });
  battle.news = [];
}

let endAt = 0;
/** L'heure des animations : elle s'arrête avec la bataille. */
let moment = 0;
function frame(at: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(250, at - last);
  last = at;
  if (dt > 0) paint(at, dt);
}

function paint(at: number, dt: number): void {
  const running = phase === 'fight' || phase === 'over';
  if (running) {
    // Si l'appareil ne suit pas, la bataille ralentit plutôt que de sauter.
    late = Math.min(late + dt / 1000, STEP * 4);
    for (; late >= STEP; late -= STEP) step();
    for (const i of selected) if (!battle.alive(i)) selected.delete(i);
    if (phase === 'fight') {
      const [dx, dy] = controls.drift(dt);
      if (dx || dy) {
        const w = cam.viewW / 2, h = cam.viewH / 2, a = view.groundAt(w, h), b = view.groundAt(w + dx, h + dy);
        if (a && b) (cam.cx += b[0] - a[0]), (cam.cy += b[1] - a[1]), keepIn();
      }
      drawOrders();
      drawScore();
      if (battle.winner !== -1) {
        endAt ||= at + 2200;
        if (at > endAt) (endAt = 0), showOutcome();
      } else endAt = 0;
    }
  }
  troops.blend = late / STEP;
  const { cx, cy } = cam, shake = troops.calm ? 0 : troops.shake * Math.min(1, 420 / cam.zoom);
  cam.cx += Math.sin(at * 0.09) * shake;
  cam.cy += Math.cos(at * 0.113) * shake;
  const f: Frame3D = { cam, people: null, x: none, y: none, vx: none, vy: none, tick: field.tick, daylight: true, time: (moment += running || phase === 'setup' ? dt : 0), herdTime: 0, lag: 0, now: at, dt, selected: null, selectedPerson: -1, climate: field.climate, fire: null, war: null };
  view.render(f);
  (cam.cx = cx), (cam.cy = cy);
  meter.frame(at, troops.drawn, phase === 'fight' && battle.time > 1);
}

async function start(): Promise<void> {
  try {
    const [three, three2] = await Promise.all([import('../render3d/view3d'), import('./troops3d')]);
    Troops = three2.Troops3D;
    view = new three.View3D(host, quality, look);
    prepare(true);
  } catch (err) {
    console.error(err);
    loadingEl.innerHTML = 'Cet appareil ne sait pas afficher la vue en relief, dont le mode Conquête a besoin. <a href="./">Retour à la planète</a>';
    return;
  }
  loadingEl.hidden = true;
  showSetup();
  requestAnimationFrame(frame);
  // Pour les essais et les captures : avancer sans attendre, regarder l'état.
  (window as unknown as { conquete: object }).conquete = { get battle() { return battle; }, get cam() { return cam; }, get troops() { return troops; }, get view() { return view; }, get field() { return field; }, step, paint, select, send, fight, command, meter };
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
void start();
