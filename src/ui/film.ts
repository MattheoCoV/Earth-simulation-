import type { TribeView } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { AGES } from '../mind/inventions';
import { iceShade } from '../climate/iceage';
import { territoryOutlines } from '../render/territoryLayer';
import { FOLK, type Frame, unpackRuns } from '../society/reel';
import type { World } from '../world/world';
import { iconPath, icon } from './icons';
import { momentKind } from './moments';

/** Le film de la planète : toute son histoire en une minute, vue du ciel, à partir de la pellicule (society/reel.ts). */

/** Ce qui s'écrit au bas de l'image, et quand. */
export interface Scene {
  tick: number;
  text: string;
  icon: string;
  tone: string;
  tribe: number;
}
export type News = Pick<ChronicleEvent, 'tick' | 'text' | 'tribe'> & { icon?: string; weight?: number };

const INTRO = 2.6, OUTRO = 5;
/** Le temps de lire une phrase. */
const READ = 4.6;
/** Entre vingt secondes et un peu plus d'une minute, selon ce que la planète a vécu. */
export const lengthOf = (years: number) => Math.min(72, Math.max(20, years * 0.42));

/**
 * Ce que le film raconte : les plus grands moments d'abord, jamais deux à la fois,
 * et de moins en moins volontiers une chose déjà montrée (la dixième bataille compte moins que le premier village).
 */
export function storyboard(news: News[], t0: number, t1: number, seconds = lengthOf((t1 - t0) / TICKS_PER_YEAR)): Scene[] {
  const gap = (READ / seconds) * (t1 - t0);
  // Rien de neuf dans les dernières secondes : la caméra n'aurait pas le temps d'y aller.
  const left = news.filter((n) => n.tick >= t0 && n.tick <= t1 - gap * 0.7).map((n) => ({ n, kind: momentKind(n.text), taken: false }));
  const seen = new Map<string, number>(), out: Scene[] = [];
  for (;;) {
    let best: (typeof left)[number] | null = null, top = 2.5;
    for (const c of left) {
      if (c.taken) continue;
      const score = (c.n.weight ?? c.kind.weight) - 1.6 * (seen.get(c.n.icon ?? c.kind.icon) ?? 0);
      if (score > top) (best = c), (top = score);
    }
    if (!best) break;
    const { n, kind } = best, sign = n.icon ?? kind.icon;
    out.push({ tick: n.tick, text: n.text, icon: sign, tone: kind.tone, tribe: n.tribe });
    seen.set(sign, (seen.get(sign) ?? 0) + 1);
    best.taken = true;
    for (const c of left) if (Math.abs(c.n.tick - n.tick) < gap) c.taken = true;
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Ce que la caméra regarde : un point de la planète (l'est peut dépasser le bord) et l'échelle, en pixels par case. */
export interface View {
  x: number;
  y: number;
  z: number;
}
/** Les voisins que l'on montre ensemble, en cases ; et une vue de la caméra tous les dixièmes de seconde. */
const AROUND = 62, STEPS = 10;

/**
 * Le chemin de la caméra, calculé d'avance : elle va voir le peuple dont on parle, avec tous ses voisins,
 * et prend de la hauteur pour passer d'un continent à l'autre.
 */
export function flightPath(frames: Frame[], scenes: Scene[], seconds: number, size: { W: number; H: number }, world: { width: number; height: number }): View[] {
  const t0 = frames[0].tick, t1 = Math.max(t0 + 1, frames[frames.length - 1].tick), rate = (t1 - t0) / seconds;
  const out: View[] = [];
  let at: View | null = null, about = -1, k = 0;
  for (let n = 0; n <= Math.ceil(seconds * STEPS); n++) {
    const tick = t0 + (n / STEPS) * rate;
    while (k < frames.length - 1 && frames[k + 1].tick <= tick) k++;
    const { folk } = frames[k];
    // On part un peu avant que la phrase s'écrive.
    for (const s of scenes) if (s.tick <= tick + rate * 1.5 && s.tribe >= 0) about = s.tribe;
    let hero = -1, big = -1;
    for (let q = 0; q < folk.length; q += FOLK) {
      if (folk[q] === about) hero = q;
      if (big < 0 || folk[q + 3] > folk[big + 3]) big = q;
    }
    if (hero < 0) hero = big;
    let goal: View = at ?? { x: world.width / 2, y: world.height / 2, z: size.W / world.width };
    if (hero >= 0) {
      const hx = folk[hero + 1], hy = folk[hero + 2];
      let x0 = 0, x1 = 0, y0 = hy, y1 = hy;
      for (let q = 0; q < folk.length; q += FOLK) {
        const dx = unwrap(folk[q + 1] - hx, world.width), dy = folk[q + 2] - hy;
        if (Math.hypot(dx, dy) > AROUND) continue;
        (x0 = Math.min(x0, dx)), (x1 = Math.max(x1, dx)), (y0 = Math.min(y0, hy + dy)), (y1 = Math.max(y1, hy + dy));
      }
      const x = hx + (x0 + x1) / 2;
      goal = { x: at ? at.x + unwrap(x - at.x, world.width) : x, y: (y0 + y1) / 2, z: Math.min(size.W / (x1 - x0 + 34), size.H / (y1 - y0 + 26)) };
    }
    if (!at) at = { ...goal };
    const far = Math.hypot(goal.x - at.x, goal.y - at.y) * goal.z / Math.min(size.W, size.H);
    const pull = 1 - Math.exp(-1.9 / STEPS);
    at.x += (goal.x - at.x) * pull;
    at.y += (goal.y - at.y) * pull;
    at.z = Math.exp(Math.log(at.z) + (Math.log(goal.z / (1 + 0.7 * Math.max(0, far - 0.25))) - Math.log(at.z)) * pull);
    out.push({ ...at });
  }
  return out;
}
/** Le plus court chemin autour de la planète. */
const unwrap = (d: number, W: number) => d - Math.round(d / W) * W;

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const number = (n: number) => Math.round(n).toLocaleString('fr-FR');
const many = (n: number, one: string, more = `${one}s`) => `${number(n)} ${n > 1 ? more : one}`;
const yearOf = (tick: number) => Math.floor(tick / TICKS_PER_YEAR) + 1;
const FONT = "'Familjen Grotesk', system-ui, sans-serif";

export interface Reel {
  seed: number;
  frames: Frame[];
  tribes: TribeView[];
  news: News[];
  world: World;
  terrain: HTMLCanvasElement;
}

interface Place {
  id: number;
  x: number;
  y: number;
  n: number;
  kind: number;
  a: number;
}

/** L'écran du film : la carte qui se peuple, l'année, ce qui arrive, et toute la population en bas. */
export class Film {
  private reel: Reel | null = null;
  private scenes: Scene[] = [];
  private path: View[] = [];
  /** Où l'on en est, en secondes, et la durée de l'histoire (sans le titre ni la fin). */
  private at = 0;
  private body = 20;
  private playing = false;
  private last = 0;
  private raf = 0;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly bar: HTMLInputElement;
  private readonly outlines = new Map<number, Map<number, Path2D>>();
  private readonly ice = new Map<number, HTMLCanvasElement>();
  private ribbon: HTMLCanvasElement | null = null;
  private recorder: MediaRecorder | null = null;
  onClose: (() => void) | null = null;
  /** Une phrase apparaît : de quoi l'accompagner d'un son. */
  onScene: ((s: Scene) => void) | null = null;
  private told: Scene | null = null;

  constructor(private readonly el: HTMLElement) {
    el.innerHTML = `<canvas></canvas><button class="close" aria-label="Fermer le film">${icon('x', 22)}</button><p class="note" role="status" hidden></p>
      <div class="keys"><button data-do="play" class="main"></button><input type="range" min="0" max="1000" step="1" value="0" aria-label="Avancer ou reculer dans le film"><button data-do="keep">${icon('download', 18)}<span>Garder la vidéo</span></button></div>`;
    this.canvas = el.querySelector('canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.bar = el.querySelector('input')!;
    this.bar.addEventListener('input', () => {
      if (this.recorder) return;
      this.at = (Number(this.bar.value) / 1000) * this.total;
      this.playing = false;
      this.told = null;
      this.keys();
      this.draw();
    });
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, go = t.closest<HTMLElement>('[data-do]')?.dataset.do;
      if (t.closest('.close')) this.close();
      else if (go === 'keep') this.record();
      else if (go === 'play' || t === this.canvas) this.toggle();
    });
    window.addEventListener('resize', () => !el.hidden && !this.recorder && (this.resize(), this.draw()));
    // La page passe derrière une autre : la vidéo attend, sinon elle garderait un long arrêt sur image.
    document.addEventListener('visibilitychange', () => {
      if (el.hidden) return;
      if (document.hidden) this.recorder?.state === 'recording' && this.recorder.pause();
      else this.recorder?.state === 'paused' && this.recorder.resume();
      this.last = 0;
    });
  }

  get open(): boolean {
    return !this.el.hidden;
  }
  private get total(): number {
    return INTRO + this.body + OUTRO;
  }

  show(reel: Reel): void {
    const { frames } = reel, t0 = frames[0].tick, t1 = frames[frames.length - 1].tick;
    this.reel = reel;
    this.body = lengthOf((t1 - t0) / TICKS_PER_YEAR);
    this.scenes = storyboard(reel.news, t0, t1, this.body);
    this.outlines.clear();
    this.ice.clear();
    this.ribbon = null;
    this.at = 0;
    this.told = null;
    this.say('');
    this.el.hidden = false;
    const keep = this.el.querySelector<HTMLElement>('[data-do=keep]')!;
    keep.hidden = typeof MediaRecorder === 'undefined' || !this.canvas.captureStream;
    this.resize();
    this.play(true);
  }

  close(): void {
    if (this.el.hidden) return;
    this.recorder && ((this.recorder.onstop = null), this.recorder.stop(), (this.recorder = null));
    this.play(false);
    this.el.hidden = true;
    this.el.classList.remove('recording');
    this.reel = null;
    this.outlines.clear();
    this.ice.clear();
    this.onClose?.();
  }

  toggle(): void {
    if (this.recorder) return;
    if (!this.playing && this.at >= this.total) this.at = 0;
    this.play(!this.playing);
  }

  private play(on: boolean): void {
    this.playing = on;
    this.last = 0;
    this.keys();
    cancelAnimationFrame(this.raf);
    if (on) this.raf = requestAnimationFrame((t) => this.step(t));
  }

  private keys(): void {
    const b = this.el.querySelector<HTMLElement>('[data-do=play]')!, over = this.at >= this.total;
    b.innerHTML = icon(this.playing ? 'pause' : over ? 'rotate-ccw' : 'play', 20);
    b.setAttribute('aria-label', this.playing ? 'Pause' : over ? 'Revoir' : 'Lecture');
  }

  private say(text: string): void {
    const p = this.el.querySelector<HTMLElement>('.note')!;
    p.textContent = text;
    p.hidden = !text;
  }

  private step(now: number): void {
    if (!this.playing || !this.reel) return;
    if (this.last) this.at = Math.min(this.total, this.at + Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.draw();
    if (this.at >= this.total) {
      this.play(false);
      if (this.recorder) this.recorder.stop();
      return;
    }
    this.raf = requestAnimationFrame((t) => this.step(t));
  }

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Des nombres pairs : certains enregistreurs vidéo n'en acceptent pas d'autres.
    this.canvas.width = Math.round((this.canvas.clientWidth * dpr) / 2) * 2;
    this.canvas.height = Math.round((this.canvas.clientHeight * dpr) / 2) * 2;
    this.ribbon = null;
    this.path = [];
  }

  /** Rejoue le film depuis le début en l'enregistrant, puis donne le fichier. */
  private record(): void {
    if (!this.reel || this.recorder) return;
    const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    try {
      const stream = this.canvas.captureStream(30);
      const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 4_500_000 });
      const parts: Blob[] = [], { seed, frames } = this.reel;
      rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
      rec.onerror = () => this.recorded(null, '');
      rec.onstop = () => this.recorded(new Blob(parts, { type: rec.mimeType }), `monde-${seed}-an-${yearOf(frames[frames.length - 1].tick)}.${rec.mimeType.includes('mp4') ? 'mp4' : 'webm'}`);
      this.recorder = rec;
      this.el.classList.add('recording');
      this.say(`On filme : encore ${Math.round(this.total)} secondes. Gardez cette page ouverte.`);
      this.at = 0;
      this.told = null;
      this.draw();
      rec.start(1000);
      this.play(true);
    } catch (e) {
      console.warn('Vidéo impossible', e);
      this.recorded(null, '');
    }
  }

  private recorded(film: Blob | null, name: string): void {
    this.recorder = null;
    this.el.classList.remove('recording');
    this.keys();
    this.draw();
    if (!film?.size) return this.say('Ce navigateur n’a pas pu enregistrer la vidéo.');
    const url = URL.createObjectURL(film), a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    this.say(`La vidéo est dans vos téléchargements : ${name}`);
  }

  // --- Le dessin ---

  private draw(): void {
    const reel = this.reel;
    if (!reel) return;
    const { ctx, canvas } = this, dpr = canvas.width / Math.max(1, canvas.clientWidth);
    const W = canvas.width / dpr, H = canvas.height / dpr;
    const { frames, world } = reel, t0 = frames[0].tick, t1 = frames[frames.length - 1].tick;
    const part = Math.min(1, Math.max(0, (this.at - INTRO) / this.body));
    const tick = t0 + (t1 - t0) * part;
    this.bar.value = String(Math.round((this.at / this.total) * 1000));

    // Entre quelles images sommes-nous ?
    let k = frames.length - 1;
    while (k > 0 && frames[k].tick > tick) k--;
    const j = Math.min(frames.length - 1, k + 1);
    const f = j > k ? Math.min(1, Math.max(0, (tick - frames[k].tick) / (frames[j].tick - frames[k].tick))) : 0;

    // La caméra : la planète entière au titre, puis là où sont les gens, et on recule un peu à la fin.
    const foot = this.recorder ? 92 : 148, head = 96;
    if (!this.path.length) this.path = flightPath(frames, this.scenes, this.body, { W, H: H - foot - head }, world);
    const wide = Math.max(W / world.width, (H * 0.5) / world.height), fin = this.at - INTRO - this.body;
    const step = part * this.body * STEPS, a = this.path[Math.floor(step)], b = this.path[Math.min(this.path.length - 1, Math.floor(step) + 1)], g = step % 1;
    const near = Math.max(wide, Math.min(mix(a.z, b.z, g), Math.max(W, H) / 84));
    const z = Math.exp(mix(Math.log(wide), Math.log(near), smooth(this.at / (INTRO + 2.4)) * (1 - 0.7 * smooth(fin / OUTRO))));
    const cx = mix(a.x, b.x, g);
    // Ni le pôle nord ni le pôle sud ne laissent voir le vide, si l'écran est assez proche.
    const midY = head + (H - foot - head) / 2;
    let cy = mix(a.y, b.y, g);
    if (z * world.height > H) cy = Math.min(world.height - (H - midY) / z, Math.max(midY / z, cy));
    else cy = mix(cy, world.height / 2, 0.85);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    const span = world.width * z, top = midY - cy * z;
    let left = W / 2 - cx * z;
    left -= Math.ceil(left / span) * span;
    const copies: number[] = [];
    for (let x = left; x < W; x += span) copies.push(x);
    const chill = mix(frames[k].chill ?? 0, frames[j].chill ?? 0, f), snow = chill > 0.2 ? this.iceAt(chill) : null;
    for (const x of copies) {
      ctx.drawImage(reel.terrain, x, top, span, world.height * z);
      if (snow) ctx.drawImage(snow, x, top, span, world.height * z);
    }
    // Un paysage un peu éteint, pour que les peuples se détachent.
    ctx.fillStyle = 'rgba(18, 15, 11, 0.3)';
    ctx.fillRect(0, 0, W, H);

    // Les terres, d'une année à l'autre.
    for (const x of copies) {
      this.lands(k, x, top, z, j === k ? 1 : 1 - f, dpr);
      if (j > k) this.lands(j, x, top, z, f, dpr);
    }

    const scene = this.sceneAt(tick);
    if (scene && scene !== this.told && this.playing && this.at > INTRO) this.onScene?.(scene);
    this.told = scene;
    const shown = smooth((this.at - INTRO * 0.55) / 1.2);
    this.places(this.crowd(k, j, f), scene, tick, copies, top, z, W, shown);

    // Le haut et le bas, assombris pour lire.
    this.shade(0, 0, W, 150, true);
    this.shade(0, H - foot - 130, W, foot + 130, false);
    this.heading(tick, k, W, shown * (1 - smooth(fin / 0.8)));
    this.strip(part, tick, t0, t1, W, H - foot + 18, shown);
    if (scene && fin <= 0) this.words(scene, tick, W, H - foot - 6);
    if (this.at < INTRO) this.title(W, H, `Monde n°${reel.seed}`, `${many(yearOf(t1) - yearOf(t0), 'an')} d’histoire`, [], 1 - smooth((this.at - INTRO + 0.7) / 0.7));
    if (fin > 0) {
      const last = frames[frames.length - 1], n = last.folk.length / FOLK;
      let folk = 0, cities = 0;
      for (let q = 0; q < last.folk.length; q += FOLK) (folk += last.folk[q + 3]), (cities += last.folk[q + 4] === 2 ? 1 : 0);
      const gone = new Set(frames.flatMap((fr) => ids(fr))).size - n;
      this.title(W, H, `An ${yearOf(t1)}`, folk ? `${many(folk, 'habitant')}, ${many(n, 'peuple')}${cities ? `, ${many(cities, 'cité')}` : ''}.` : 'Plus personne n’y vit.', [gone > 0 ? `${many(gone, 'peuple a', 'peuples ont')} disparu en chemin.` : '', `Monde n°${reel.seed}`].filter(Boolean), smooth(fin / 0.9));
    }
  }

  /** La phrase à l'écran à cette date. */
  private sceneAt(tick: number): Scene | null {
    const { frames } = this.reel!, perSecond = (frames[frames.length - 1].tick - frames[0].tick) / this.body;
    let now: Scene | null = null;
    for (const s of this.scenes) if (s.tick <= tick + perSecond * 0.3) now = s;
    return now && tick - now.tick < perSecond * (READ + 1.4) ? now : null;
  }

  /** Les peuples de cet instant : ceux qui étaient là glissent, les nouveaux apparaissent, les disparus s'effacent. */
  private crowd(k: number, j: number, f: number): Place[] {
    const A = this.reel!.frames[k].folk, B = this.reel!.frames[j].folk, W = this.reel!.world.width;
    const next = new Map<number, number>(), out: Place[] = [];
    for (let q = 0; q < B.length; q += FOLK) next.set(B[q], q);
    for (let q = 0; q < A.length; q += FOLK) {
      const r = next.get(A[q]);
      next.delete(A[q]);
      if (r === undefined) out.push({ id: A[q], x: A[q + 1], y: A[q + 2], n: A[q + 3], kind: A[q + 4], a: 1 - f });
      else out.push({ id: A[q], x: A[q + 1] + unwrap(B[r + 1] - A[q + 1], W) * f, y: mix(A[q + 2], B[r + 2], f), n: mix(A[q + 3], B[r + 3], f), kind: f < 0.5 ? A[q + 4] : B[r + 4], a: 1 });
    }
    for (const [id, r] of next) out.push({ id, x: B[r + 1], y: B[r + 2], n: B[r + 3], kind: B[r + 4], a: f });
    return out.sort((p, q) => q.n - p.n);
  }

  private color(id: number): string {
    return (this.reel!.tribes[id]?.color ?? [200, 190, 170]).join(',');
  }

  /** Les contours d'une image, gardés tant qu'elle est proche. */
  private lands(k: number, left: number, top: number, z: number, a: number, dpr: number): void {
    if (a <= 0.01) return;
    const { frames, world } = this.reel!, { ctx } = this;
    let paths = this.outlines.get(k);
    if (!paths) {
      const owner = unpackRuns(frames[k].land, new Int16Array(world.width * world.height).fill(-1));
      paths = new Map();
      for (const o of territoryOutlines(owner, world.width, world.height)) {
        const path = new Path2D();
        for (const l of o.loops) {
          path.moveTo(l[0], l[1]);
          for (let q = 2; q < l.length; q += 2) path.lineTo(l[q], l[q + 1]);
          path.closePath();
        }
        paths.set(o.tribe, path);
      }
      this.outlines.set(k, paths);
      if (this.outlines.size > 6) this.outlines.delete(this.outlines.keys().next().value!);
    }
    ctx.save();
    ctx.setTransform(z * dpr, 0, 0, z * dpr, left * dpr, top * dpr);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 1.6 / z;
    for (const [id, path] of paths) {
      ctx.fillStyle = `rgba(${this.color(id)},${0.42 * a})`;
      ctx.fill(path, 'evenodd');
      ctx.strokeStyle = `rgba(${this.color(id)},${0.95 * a})`;
      ctx.stroke(path);
    }
    ctx.restore();
  }

  /** La neige et la banquise qui descendent pendant un âge de glace. */
  private iceAt(chill: number): HTMLCanvasElement {
    const key = Math.round(chill * 2);
    const known = this.ice.get(key);
    if (known) return known;
    const { world } = this.reel!, c = document.createElement('canvas');
    (c.width = world.width), (c.height = world.height);
    const img = new ImageData(world.width, world.height);
    for (let i = 0; i < world.width * world.height; i++) {
      const s = iceShade(world, i, key / 2) - iceShade(world, i, 0), sea = world.elevation[i] < 0;
      img.data.set(sea ? [206, 222, 234, s * 215] : [240, 244, 248, s * 225], i * 4);
    }
    c.getContext('2d')!.putImageData(img, 0, 0);
    this.ice.set(key, c);
    return c;
  }

  private places(list: Place[], scene: Scene | null, tick: number, copies: number[], top: number, z: number, W: number, shown: number): void {
    if (shown <= 0) return;
    const { ctx } = this, { world, tribes, frames } = this.reel!, taken: number[][] = [];
    const perSecond = (frames[frames.length - 1].tick - frames[0].tick) / this.body;
    const small = W < 600, most = small ? 5 : 9;
    let named = 0;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const p of list) {
      const sx = copies.map((x) => x + (((p.x % world.width) + world.width) % world.width) * z).find((x) => x > -20 && x < W + 20);
      if (sx === undefined) continue;
      const sy = top + p.y * z, r = Math.min(15, 2 + Math.sqrt(p.n) * 0.34), c = this.color(p.id), a = p.a * shown;
      if (scene?.tribe === p.id) {
        const t = Math.max(0, (tick - scene.tick) / perSecond);
        for (const lag of [0, 0.5]) {
          const w = (t - lag) / 1.5;
          if (w <= 0 || w >= 1) continue;
          ctx.strokeStyle = scene.tone === 'rude' ? `rgba(240,120,84,${(1 - w) * a})` : `rgba(255,236,190,${(1 - w) * a})`;
          ctx.lineWidth = 2.5;
          circle(ctx, sx, sy, r + 6 + 34 * smooth(w));
          ctx.stroke();
        }
      }
      ctx.fillStyle = `rgba(20,16,12,${0.85 * a})`;
      circle(ctx, sx, sy, r + 2);
      ctx.fill();
      ctx.fillStyle = `rgba(${c},${a})`;
      circle(ctx, sx, sy, r);
      ctx.fill();
      // Un village a son cercle clair, une cité en a deux.
      for (let q = 0; q < p.kind; q++) {
        ctx.strokeStyle = `rgba(255,246,226,${0.95 * a})`;
        ctx.lineWidth = q ? 1.5 : 1.75;
        circle(ctx, sx, sy, r + q * 3.5);
        ctx.stroke();
      }
      const told = scene?.tribe === p.id;
      if ((named >= most && !told) || (p.n < 25 && !told) || !tribes[p.id]) continue;
      const size = Math.min(17, 12 + p.n / 160);
      ctx.font = `600 ${size}px ${FONT}`;
      const name = tribes[p.id].city && p.n >= 150 ? tribes[p.id].city : tribes[p.id].name, w = ctx.measureText(name).width / 2 + 3, y = sy - r - 7, box = [sx - w, y - size, sx + w, y + 3];
      if (!told && taken.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1])) continue;
      taken.push(box);
      named++;
      ctx.strokeStyle = `rgba(16,13,9,${0.8 * a})`;
      ctx.lineWidth = 3.5;
      ctx.strokeText(name, sx, y);
      ctx.fillStyle = `rgba(250,242,226,${a})`;
      ctx.fillText(name, sx, y);
    }
    ctx.textAlign = 'left';
  }

  private shade(x: number, y: number, w: number, h: number, down: boolean): void {
    const g = this.ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(down ? 0 : 1, 'rgba(16,13,9,0.9)');
    g.addColorStop(down ? 1 : 0, 'rgba(16,13,9,0)');
    if (!down) g.addColorStop(0.55, 'rgba(16,13,9,0.82)');
    this.ctx.fillStyle = g;
    this.ctx.fillRect(x, y, w, h);
  }

  /** L'année, combien ils sont, et l'âge des plus avancés. */
  private heading(tick: number, k: number, W: number, a: number): void {
    if (a <= 0) return;
    const { ctx } = this, { folk, chill } = this.reel!.frames[k];
    let n = 0, age = -1;
    for (let q = 0; q < folk.length; q += FOLK) (n += folk[q + 3]), (age = Math.max(age, folk[q + 5]));
    const pad = W < 600 ? 20 : 32;
    ctx.globalAlpha = a;
    ctx.fillStyle = '#f1e8d8';
    ctx.font = `700 ${W < 600 ? 38 : 46}px ${FONT}`;
    ctx.fillText(`An ${yearOf(tick)}`, pad, W < 600 ? 52 : 62);
    ctx.font = `500 15px ${FONT}`;
    ctx.fillStyle = 'rgba(241,232,216,0.8)';
    const line = `${many(n, 'habitant')}, ${many(folk.length / FOLK, 'peuple')}`;
    ctx.fillText(line, pad, W < 600 ? 76 : 88);
    const cold = (chill ?? 0) > 1.5;
    if (AGES[age] || cold) {
      ctx.fillStyle = cold ? '#b9d8ee' : '#e2a64b';
      ctx.font = `600 15px ${FONT}`;
      ctx.fillText(cold ? 'Âge de glace' : AGES[age], pad, W < 600 ? 97 : 110);
    }
    ctx.globalAlpha = 1;
  }

  /** Toute la population au fil du temps, chaque peuple dans sa couleur : le passé est plein, l'avenir est pâle. */
  private strip(part: number, tick: number, t0: number, t1: number, W: number, y: number, a: number): void {
    const pad = W < 600 ? 20 : 32, w = W - pad * 2, h = 40, { ctx } = this;
    if (a <= 0) return;
    this.ribbon ??= this.chart(Math.round(w * 2), h * 2);
    const x = pad + w * part;
    ctx.globalAlpha = 0.28 * a;
    ctx.drawImage(this.ribbon, pad, y, w, h);
    ctx.globalAlpha = a;
    if (part > 0.001) ctx.drawImage(this.ribbon, 0, 0, this.ribbon.width * part, h * 2, pad, y, w * part, h);
    for (const s of this.scenes) {
      const sx = pad + (w * (s.tick - t0)) / Math.max(1, t1 - t0);
      ctx.fillStyle = s.tick <= tick ? '#e2a64b' : 'rgba(241,232,216,0.35)';
      circle(ctx, sx, y - 5, 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f1e8d8';
    ctx.fillRect(x - 0.75, y - 8, 1.5, h + 8);
    ctx.globalAlpha = 1;
  }

  private chart(w: number, h: number): HTMLCanvasElement {
    const { frames } = this.reel!, c = document.createElement('canvas');
    (c.width = w), (c.height = h);
    const g = c.getContext('2d')!, all = [...new Set(frames.flatMap(ids))].sort((p, q) => p - q);
    const t0 = frames[0].tick, t1 = Math.max(t0 + 1, frames[frames.length - 1].tick);
    const pops = frames.map((f) => new Map(ids(f).map((id, k) => [id, f.folk[k * FOLK + 3]])));
    const most = Math.max(1, ...pops.map((m) => [...m.values()].reduce((s, v) => s + v, 0)));
    const x = frames.map((f) => ((f.tick - t0) / (t1 - t0)) * w), base = frames.map(() => 0);
    for (const id of all) {
      const upper = base.map((v, k) => v + (pops[k].get(id) ?? 0));
      g.beginPath();
      g.moveTo(x[0], h - (base[0] / most) * h);
      upper.forEach((v, k) => g.lineTo(x[k], h - (v / most) * h));
      for (let k = base.length - 1; k >= 0; k--) g.lineTo(x[k], h - (base[k] / most) * h);
      g.closePath();
      g.fillStyle = `rgb(${this.color(id)})`;
      g.fill();
      upper.forEach((v, k) => (base[k] = v));
    }
    return c;
  }

  /** Ce qui arrive, au-dessus de la population. */
  private words(s: Scene, tick: number, W: number, bottom: number): void {
    const { ctx } = this, { frames } = this.reel!, perSecond = (frames[frames.length - 1].tick - frames[0].tick) / this.body;
    const t = (tick - s.tick) / perSecond + 0.3, a = Math.min(smooth(t / 0.35), 1 - smooth((t - READ - 0.9) / 0.6));
    if (a <= 0) return;
    const pad = W < 600 ? 20 : 32, size = W < 600 ? 16.5 : 19, wide = Math.min(W - pad * 2 - 38, 760);
    ctx.font = `500 ${size}px ${FONT}`;
    const lines: string[] = [];
    let line = '';
    for (const word of s.text.split(' ')) {
      if (line && ctx.measureText(`${line} ${word}`).width > wide) lines.push(line), (line = word);
      else line = line ? `${line} ${word}` : word;
    }
    lines.push(line);
    if (lines.length > 4) lines.splice(3, lines.length, `${lines[3]}…`);
    const lh = size * 1.32, y = bottom - lines.length * lh;
    ctx.globalAlpha = a;
    ctx.save();
    ctx.translate(pad, y - lh * 0.2 + (1 - a) * 6);
    ctx.strokeStyle = s.tone === 'rude' ? '#ec8468' : s.tone === 'doux' ? '#a9cc82' : '#e2a64b';
    ctx.lineWidth = 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.stroke(iconPath(s.icon));
    ctx.restore();
    ctx.fillStyle = '#f1e8d8';
    lines.forEach((l, k) => ctx.fillText(l, pad + 38, y + (k + 0.62) * lh + (1 - a) * 6));
    ctx.globalAlpha = 1;
  }

  private title(W: number, H: number, over: string, big: string, rest: string[], a: number): void {
    if (a <= 0) return;
    const { ctx } = this, size = Math.min(44, W / 13);
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(16,13,9,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e2a64b';
    ctx.font = `600 ${Math.max(17, size * 0.5)}px ${FONT}`;
    ctx.fillText(over, W / 2, H * 0.42);
    ctx.fillStyle = '#f1e8d8';
    // Une longue phrase se resserre plutôt que de sortir de l'écran.
    let s = size;
    do ctx.font = `700 ${s}px ${FONT}`;
    while (ctx.measureText(big).width > W - 40 && (s -= 1) > 14);
    ctx.fillText(big, W / 2, H * 0.42 + size * 1.2);
    ctx.font = `500 ${Math.max(15, size * 0.42)}px ${FONT}`;
    ctx.fillStyle = 'rgba(241,232,216,0.8)';
    rest.forEach((r, k) => ctx.fillText(r, W / 2, H * 0.42 + size * 1.2 + 34 + k * 26));
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}
function ids(f: Frame): number[] {
  const out: number[] = [];
  for (let q = 0; q < f.folk.length; q += FOLK) out.push(f.folk[q]);
  return out;
}
