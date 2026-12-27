import type { PeopleView, TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { streets } from '../society/factions';
import { Gear, facingOf, type ArmyView, type BattleView } from '../society/war';
import { iconPath } from '../ui/icons';
import type { Camera } from './camera';
import type { Project } from './politics';
import { drawWarThing } from './modern-war';
import { rigOf, type Ship } from './ships';

/**
 * Ce qu'on voit de la guerre : le chemin des armées, les camps de siège, les batailles.
 * En accéléré, une campagne ne dure qu'une fraction de seconde : le chemin et les batailles restent donc
 * à l'écran quelques secondes après la fin, puis s'effacent.
 */

/** Temps réel (ms) pendant lequel on voit encore le chemin d'une armée, et le lieu d'une bataille. */
const ROUTE_LINGER = 3500;
const BATTLE_LINGER = 9000;
const FADE = 1200;
/** Une bataille s'efface de la carte en un an de jeu (comme dans society/war.ts). */
const BATTLE_MEMORY = 8640;
/** Au-delà de ce zoom (pixels par case), on voit les gens : plus besoin de repères. */
const CLOSE = 110;

export interface ShownArmy {
  view: ArmyView;
  /** Position fluide. */
  x: number;
  y: number;
  /** Ses navires, positions fluides (même forme que ArmyView.fleet). */
  fleet: number[];
  route: number[];
  born: number;
  /** Quand elle a disparu (0 : elle est là). */
  left: number;
  alpha: number;
}

export interface ShownBattle {
  view: BattleView;
  born: number;
  alpha: number;
  live: boolean;
}

/** Une tente, un feu ou un bélier d'un camp de siège. */
export interface CampThing {
  kind: 'tente' | 'feu' | 'bélier' | 'trébuchet' | 'canon' | 'barricade' | 'tranchée' | 'obusier' | 'char' | 'barbelés';
  x: number;
  y: number;
  /** Où il est tourné (angle sur la carte). */
  angle: number;
  tribe: number;
  seed: number;
}

/** Au temps des usines : deux lignes de tranchées face à face et du fil de fer entre elles, les canons derrière, les chars devant. */
function modernCamp(out: CampThing[], a: ArmyView, T: TribeView, toward: number): void {
  const cos = Math.cos(toward), sin = Math.sin(toward);
  const put = (kind: CampThing['kind'], r: number, side: number, angle: number, seed: number, tribe = a.tribe) => out.push({ kind, x: T.campX - cos * r - sin * side, y: T.campY - sin * r + cos * side, angle, tribe, seed: a.id * 97 + seed });
  const front = T.reach + 0.42;
  if (a.dug) {
    // Des lignes brisées : une balle n'enfile jamais plus de dix pas de fossé.
    const wide = Math.min(8, 3 + Math.floor(a.men / 14));
    for (const [r, tribe] of [[front, a.tribe], [T.reach + 0.16, T.id]] as const)
      for (let k = -wide; k <= wide; k++) put('tranchée', r + (k % 2 ? 0.024 : -0.024), k * 0.068, toward + Math.PI / 2 + (k % 2 ? 0.5 : -0.5), 200 + k + (r === front ? 0 : 40), tribe);
    for (let k = -wide; k <= wide; k++) for (const r of [front - 0.09, T.reach + 0.24]) put('barbelés', r + 0.012 * Math.sin(k * 2.3), k * 0.072, toward + Math.PI / 2, 300 + k);
  }
  for (let k = 0; k < a.park.guns; k++) put('obusier', front + 0.24 + 0.05 * (k % 2), (k - (a.park.guns - 1) / 2) * 0.15, toward + 0.1 * (hash(a.id, k) - 0.5), k);
  for (let k = 0; k < a.park.tanks; k++) put('char', front - (a.dug ? -0.12 : 0.1), (k - (a.park.tanks - 1) / 2) * 0.19 + 0.06, toward + 0.3 * (hash(a.id, k + 9) - 0.5), 20 + k);
}

/** Suit les armées d'un état à l'autre, pour un affichage fluide et qui dure assez pour être vu. */
export class ArmyTracker {
  readonly armies = new Map<number, ShownArmy>();
  readonly battles = new Map<number, ShownBattle>();
  private seed = -1;

  /** @param perSecond vitesse du jeu, en heures par seconde. */
  update(v: PeopleView, seed: number, tick: number, now: number, dt: number, worldW: number, perSecond: number): void {
    if (seed !== this.seed) {
      this.armies.clear();
      this.battles.clear();
      this.seed = seed;
    }
    const near = (x: number, to: number) => x - Math.round((x - to) / worldW) * worldW;
    // On rattrape la vraie position en une heure de jeu environ.
    const glide = 1 - Math.exp(-dt / Math.max(40, Math.min(500, 500 / Math.max(0.1, perSecond))));
    const here = new Set<number>();
    for (const a of v.armies) {
      if (a.state === 'garnison') continue;
      here.add(a.id);
      let s = this.armies.get(a.id);
      if (!s) {
        const out = a.state !== 'retour' && a.ahead.length ? [a.x, a.y, ...a.ahead] : [];
        for (let k = 2; k < out.length; k += 2) out[k] = near(out[k], out[k - 2]);
        this.armies.set(a.id, (s = { view: a, x: a.x, y: a.y, fleet: a.fleet.slice(), route: out, born: now, left: 0, alpha: 1 }));
      }
      s.view = a;
      s.x += (near(a.x, s.x) - s.x) * glide;
      s.y += (a.y - s.y) * glide;
      if (s.fleet.length !== a.fleet.length) s.fleet = a.fleet.slice();
      else for (let k = 0; k < s.fleet.length; k++) s.fleet[k] += ((k % 4 ? a.fleet[k] : near(a.fleet[k], s.fleet[k])) - s.fleet[k]) * glide;
    }
    for (const [id, s] of this.armies) {
      if (here.has(id)) continue;
      s.left ||= now;
      const over = now - Math.max(s.left, s.born + ROUTE_LINGER);
      s.alpha = Math.max(0, Math.min(1, 1 - over / FADE));
      if (s.alpha <= 0) this.armies.delete(id);
    }
    const fought = new Map(v.battles.map((b) => [b.id, b]));
    for (const b of v.battles) if (!this.battles.has(b.id)) this.battles.set(b.id, { view: b, born: now, alpha: 1, live: true });
    for (const [id, s] of this.battles) {
      s.view = fought.get(id) ?? s.view;
      s.live = s.view.end < 0 && fought.has(id);
      const recent = 1 - (now - s.born - BATTLE_LINGER) / FADE;
      const year = fought.has(id) ? 1 - (tick - s.view.end) / BATTLE_MEMORY : 0;
      s.alpha = s.live ? 1 : Math.max(0, Math.min(1, Math.max(Math.min(1, recent), 0.75 * year)));
      if (s.alpha <= 0) this.battles.delete(id);
    }
  }

  get empty(): boolean {
    return !this.armies.size && !this.battles.size;
  }

  /** Les navires des armées en mer, à dessiner comme les autres. */
  ships(tribes: TribeView[], time: number): Ship[] {
    const out: Ship[] = [];
    for (const { view, fleet, left } of this.armies.values()) {
      if (left) continue;
      for (let k = 0; k < fleet.length; k += 4) out.push({ x: fleet[k], y: fleet[k + 1], dx: fleet[k + 2], dy: fleet[k + 3], color: tribes[view.tribe].color, sail: view.sail || view.steam ? 'hissée' : '', roll: Math.sin(time * 0.9 + k + view.id), rig: view.steam ? 'cuirassé' : view.sail ? rigOf(tribes[view.tribe], k / 4) : undefined });
    }
    return out;
  }

  /** Les tentes, les feux et les béliers des armées qui campent devant un village. */
  /** @param sea vrai là où il y a de l'eau : on n'y creuse pas, et un canon n'y tient pas. */
  camps(tribes: TribeView[], sea?: (x: number, y: number) => boolean): CampThing[] {
    const out: CampThing[] = [];
    for (const { view: a, left } of this.armies.values()) {
      // Les tentes restent debout pendant que l'on se bat (mais une garnison, elle, est chez elle).
      if (left || (a.state !== 'siège' && a.state !== 'attente' && (a.state !== 'bataille' || a.target === a.tribe))) continue;
      const T = tribes[a.target];
      const toward = Math.atan2(T.campY - a.y, T.campX - a.x);
      const n = Math.max(2, Math.min(14, Math.ceil(a.men / 5)));
      const from = out.length;
      // Débarquée d'un navire, une armée plante ses tentes sur la plage, pas sur les vagues : on cherche plus loin la place qui manque.
      for (let k = 0, up = 0; up < n && k < 5 * n; k++) {
        const r = 0.058 * Math.sqrt(k + 0.6), ang = k * 2.4 + a.id;
        if (sea?.(a.x + Math.cos(ang) * r * 1.15, a.y + Math.sin(ang) * r)) continue;
        up++;
        out.push({ kind: 'tente', x: a.x + Math.cos(ang) * r * 1.15, y: a.y + Math.sin(ang) * r, angle: toward + (hash(a.id, k) - 0.5) * 0.6, tribe: a.tribe, seed: a.id * 31 + k });
        if (k % 4 === 1) out.push({ kind: 'feu', x: a.x + Math.cos(ang + 1) * r * 1.15, y: a.y + Math.sin(ang + 1) * r, angle: 0, tribe: a.tribe, seed: a.id * 17 + k });
      }
      modernCamp(out, a, T, toward);
      const assault = a.state === 'bataille' && [...this.battles.values()].some((b) => b.live && b.view.kind === 'assaut' && b.view.a === a.tribe);
      if (a.state === 'siège' && a.guns && !a.dug && T.better?.bastions) {
        // Devant un fort en étoile, on creuse : un zigzag qui avance de quelques pas chaque nuit, et une parallèle à chaque étape.
        const far = T.reach + 0.66, near = T.reach + 0.36, steps = Math.min(12, 1 + Math.floor(a.days / 4)), step = (far - near) / 12;
        const put = (r: number, side: number, angle: number, k: number) => out.push({ kind: 'tranchée', x: T.campX - Math.cos(toward) * r - Math.sin(toward) * side, y: T.campY - Math.sin(toward) * r + Math.cos(toward) * side, angle, tribe: a.tribe, seed: a.id * 5 + k });
        for (const lane of [-0.16, 0.14]) for (let k = 0; k < steps; k++) put(far - step * (k + 0.5), lane + (k % 2 ? 0.022 : -0.022), toward + (k % 2 ? 1.15 : -1.15), k);
        for (let p = 0; p < 3; p++) if (steps > p * 4 + 3) for (let k = -4; k <= 4; k++) put(far - step * (p * 4 + 4), k * 0.062, toward + Math.PI / 2, 40 + p * 9 + k);
      }
      if (a.guns && !a.dress && (a.state === 'siège' || assault)) {
        // En batterie : côte à côte, la gueule vers le rempart.
        const r = T.reach + (T.better?.bastions ? 0.46 : 0.24), n = Math.min(5, a.guns);
        for (let k = 0; k < n; k++) {
          const side = 0.17 + k * 0.1;
          out.push({ kind: 'canon', x: T.campX - Math.cos(toward) * r - Math.sin(toward) * side, y: T.campY - Math.sin(toward) * r + Math.cos(toward) * side, angle: toward - (side * 0.8) / r, tribe: a.tribe, seed: a.id * 7 + k });
        }
      } else if (a.engine && !a.dress && (a.state === 'siège' || assault)) {
        // Entre les tentes et le rempart, un peu de côté.
        const r = T.reach + 0.26, side = 0.24;
        out.push({ kind: 'trébuchet', x: T.campX - Math.cos(toward) * r - Math.sin(toward) * side, y: T.campY - Math.sin(toward) * r + Math.cos(toward) * side, angle: toward - side / r, tribe: a.tribe, seed: a.id });
      }
      if (a.ram && !a.dress && (a.state === 'siège' || assault)) out.push({ kind: 'bélier', x: T.campX - Math.cos(toward) * (T.reach + 0.1), y: T.campY - Math.sin(toward) * (T.reach + 0.1), angle: toward, tribe: a.tribe, seed: a.id });
      if (sea) for (let k = out.length - 1; k >= from; k--) if (sea(out[k].x, out[k].y)) out.splice(k, 1);
    }
    // Une ville où l'on se bat entre soi : des charrettes renversées en travers de trois rues.
    for (const t of tribes)
      if (t.population && t.factions.riot)
        streets(t).forEach(({ ang, out: r }, g) => {
          for (const k of [-1, 0, 1]) {
            const side = k * 0.06 + 0.014 * (hash(t.id + g, k + 7) - 0.5), deep = 0.012 * (hash(t.id + g, k + 11) - 0.5);
            out.push({ kind: 'barricade', x: t.campX + Math.cos(ang) * (r + deep) - Math.sin(ang) * side, y: t.campY + Math.sin(ang) * (r * 0.9 + deep) + Math.cos(ang) * side, angle: ang + Math.PI / 2 + 0.7 * (hash(t.id + g, k + 3) - 0.5), tribe: t.id, seed: t.id * 13 + g * 3 + k });
          }
        });
    return out;
  }
}

// --- De loin : le chemin, un repère par armée, des épées croisées là où l'on se bat ---

const icons = new Map<string, Path2D>();
const iconOf = (name: string) => icons.get(name) ?? icons.set(name, iconPath(name)).get(name)!;

function stamp(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, size: number, color: string, width = 2): void {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.setLineDash([]);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke(iconOf(name));
  ctx.restore();
}

export function drawArmies(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, tracker: ArmyTracker, tribes: TribeView[], worldW: number, now: number): void {
  if (tracker.empty) return;
  const z = cam.zoom;
  const wrap = (x: number) => x - Math.round((x - cam.cx) / worldW) * worldW;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  if (z < 260)
    for (const s of tracker.armies.values()) {
      if (s.route.length < 4) continue;
      const shift = wrap(s.route[0]) - s.route[0];
      const pts: [number, number][] = [];
      for (let k = 0; k < s.route.length; k += 2) {
        const q = project(s.route[k] + shift, s.route[k + 1]);
        if (q) pts.push(q);
      }
      if (pts.length < 2) continue;
      const color = tribes[s.view.tribe].color.join(',');
      const line = () => {
        ctx.beginPath();
        pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      };
      const al = 0.9 * s.alpha;
      ctx.setLineDash([]);
      ctx.lineWidth = 5;
      ctx.strokeStyle = `rgba(20,17,13,${al * 0.45})`;
      line();
      ctx.setLineDash([1, 6]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = `rgba(${color},${al})`;
      line();
      // La pointe, là où elle va.
      const [ex, ey] = pts[pts.length - 1];
      let k = pts.length - 2;
      while (k > 0 && Math.hypot(ex - pts[k][0], ey - pts[k][1]) < 6) k--;
      const len = Math.hypot(ex - pts[k][0], ey - pts[k][1]) || 1, ux = (ex - pts[k][0]) / len, uy = (ey - pts[k][1]) / len;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(ex + ux * 6, ey + uy * 6);
      ctx.lineTo(ex - ux * 4 - uy * 6, ey - uy * 4 + ux * 6);
      ctx.lineTo(ex - ux * 4 + uy * 6, ey - uy * 4 - ux * 6);
      ctx.closePath();
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(20,17,13,${al * 0.8})`;
      ctx.stroke();
      ctx.fillStyle = `rgba(${color},${al})`;
      ctx.fill();
    }

  for (const s of tracker.battles.values()) {
    const at = project(wrap(s.view.x), s.view.y);
    if (!at || (s.live && z >= CLOSE)) continue;
    const [x, y] = at;
    const pulse = s.live ? 0.5 + 0.5 * Math.sin(now / 160) : 0;
    const R = 12 + pulse * 2;
    ctx.globalAlpha = s.alpha;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(x, y, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(24,19,14,0.88)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(217,105,74,${s.live ? 0.7 + 0.3 * pulse : 0.9})`;
    ctx.stroke();
    stamp(ctx, 'swords', x, y, 15, 'rgb(241,230,210)');
    if (z >= 9 && (s.live || s.alpha > 0.6)) caption(ctx, `${s.view.men[0]} contre ${s.view.men[1]}`, x, y + R + 11);
    ctx.globalAlpha = 1;
  }

  if (z < CLOSE)
    for (const s of tracker.armies.values()) {
      if (s.left || s.view.state === 'bataille' || ((s.view.fleet.length || s.view.air) && z >= 7)) continue;
      const at = project(wrap(s.x), s.y);
      if (!at) continue;
      const [r, g, b] = tribes[s.view.tribe].color;
      const text = String(s.view.men);
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      const w = ctx.measureText(text).width + 27, h = 18;
      const x = at[0] - w / 2, y = at[1] - h - 5;
      ctx.beginPath();
      ctx.moveTo(at[0] - 4, y + h - 1);
      ctx.lineTo(at[0], y + h + 5);
      ctx.lineTo(at[0] + 4, y + h - 1);
      ctx.roundRect(x, y, w, h, 5);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(20,17,13,0.85)';
      ctx.stroke();
      // Lisible sur toutes les couleurs de tribu.
      const ink = 0.3 * r + 0.59 * g + 0.11 * b > 130 ? 'rgb(24,19,14)' : 'rgb(250,244,232)';
      stamp(ctx, s.view.state === 'siège' || s.view.state === 'attente' ? 'tent' : s.view.state === 'retour' ? 'rotate-ccw' : 'swords', x + 11, y + h / 2, 12, ink, 2.4);
      ctx.fillStyle = ink;
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + 20, y + h / 2 + 0.5);
      ctx.textBaseline = 'alphabetic';
    }
  ctx.restore();
}

function caption(ctx: CanvasRenderingContext2D, text: string, x: number, y: number): void {
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(20,17,13,0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = 'rgb(241,230,210)';
  ctx.fillText(text, x, y);
}

/**
 * Le tir d'un trébuchet : la caisse tombe, le bras se lève, la pierre part ; puis on le redescend au treuil.
 * `arm` : 0 couché, 1 dressé vers l'avant. `stone` : où en est la pierre en vol (0..1), -1 si elle ne vole pas.
 */
export function slinging(time: number, seed: number): { arm: number; stone: number } {
  const u = (time / 9000 + hash(seed, 5)) % 1;
  if (u < 0.5) return { arm: 0, stone: -1 };
  const f = Math.min(1, (u - 0.5) / 0.07);
  const sway = u > 0.57 ? Math.exp(-(u - 0.57) * 30) * Math.sin((u - 0.57) * 160) * 0.12 : 0;
  const down = u > 0.75 ? (u - 0.75) / 0.25 : 0;
  return { arm: f * f * (1 - down) + sway, stone: u > 0.56 && u < 0.74 ? (u - 0.56) / 0.18 : -1 };
}
/** Jusqu'où vole la pierre, en cases : dans le rempart. */
export const THROW = 0.3;

/**
 * Le tir d'un canon : la flamme, le recul, puis la fumée qui s'en va ; on le remet en place et l'on recharge longtemps.
 * `flash` et `smoke` 0..1 (-1 : pas de fumée), `back` : le recul.
 */
export function cannonade(time: number, seed: number): { flash: number; smoke: number; back: number; ball: number } {
  const u = ((time / 11000 + hash(seed, 9)) % 1) * 11;
  return { flash: u < 0.14 ? 1 - u / 0.14 : 0, smoke: u < 3.2 ? u / 3.2 : -1, back: u < 0.12 ? u / 0.12 : Math.max(0, 1 - (u - 0.12) / 2.5), ball: u < 0.3 ? u / 0.3 : -1 };
}

function drawCannon(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: CampThing, time: number): void {
  const H = 0.062 * z, c = Math.cos(t.angle), s = Math.sin(t.angle), { flash, smoke, back, ball } = cannonade(time, t.seed);
  const at = (along: number, up: number, side = 0): [number, number] => [x + (c * along - s * side) * H, y + (s * along + c * side) * H * 0.75 - up * H];
  const line = (a: [number, number], b: [number, number], w: number, col: string) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = Math.max(1, w * H);
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  };
  const k = -0.28 * back;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, H * 0.75, H * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  const wheel = (side: number) => {
    const [wx, wy] = at(k + 0.05, 0.24, side);
    ctx.strokeStyle = 'rgb(96,68,40)';
    ctx.lineWidth = Math.max(1, H * 0.08);
    ctx.beginPath();
    ctx.ellipse(wx, wy, H * 0.24 * (0.35 + 0.65 * Math.abs(c)), H * 0.25, 0, 0, Math.PI * 2);
    ctx.stroke();
  };
  // Une roue, l'affût, le tube, l'autre roue ; devant, deux paniers pleins de terre.
  wheel(s > 0 ? 0.24 : -0.24);
  line(at(k - 0.75, 0.05), at(k + 0.15, 0.3), 0.14, 'rgb(112,80,48)');
  line(at(k - 0.4, 0.34), at(k + 0.62, 0.48), 0.24, 'rgb(64,60,58)');
  line(at(k - 0.4, 0.38), at(k + 0.55, 0.52), 0.07, 'rgb(132,124,112)');
  line(at(k + 0.6, 0.47), at(k + 0.68, 0.49), 0.3, 'rgb(48,45,44)');
  wheel(s > 0 ? -0.24 : 0.24);
  for (const side of [-0.52, 0.52]) {
    const [gx, gy] = at(0.55, 0, side);
    ctx.fillStyle = 'rgb(150,116,72)';
    ctx.fillRect(gx - H * 0.17, gy - H * 0.42, H * 0.34, H * 0.42);
    ctx.strokeStyle = 'rgba(70,50,30,0.8)';
    ctx.lineWidth = Math.max(0.6, H * 0.03);
    for (const h of [0.12, 0.26]) line([gx - H * 0.17, gy - H * h], [gx + H * 0.17, gy - H * h], 0.03, 'rgba(84,60,36,0.9)');
    ctx.fillStyle = 'rgb(92,70,48)';
    ctx.beginPath();
    ctx.ellipse(gx, gy - H * 0.42, H * 0.17, H * 0.07, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (smoke >= 0)
    for (let i = 0; i < 6; i++) {
      const [px, py] = at(0.8 + (0.35 * i + 0.8 * Math.sqrt(smoke)) * (0.6 + 0.4 * hash(t.seed, i)), 0.5 + smoke * 0.9 + 0.1 * (i % 3), (hash(t.seed + i, 2) - 0.5) * smoke * 1.4);
      ctx.fillStyle = `rgba(226,222,214,${0.62 * (1 - smoke) ** 1.3})`;
      ctx.beginPath();
      ctx.arc(px, py, H * (0.14 + 0.42 * Math.sqrt(smoke)), 0, Math.PI * 2);
      ctx.fill();
    }
  if (flash > 0) {
    const [fx, fy] = at(0.95, 0.52);
    ctx.fillStyle = `rgba(255,214,120,${flash})`;
    ctx.beginPath();
    ctx.arc(fx, fy, H * 0.34 * flash, 0, Math.PI * 2);
    ctx.fill();
  }
  if (ball >= 0) {
    ctx.fillStyle = 'rgb(40,38,38)';
    ctx.beginPath();
    ctx.arc(x + (c * ball * 0.24) * z, y + s * ball * 0.24 * z - H * 0.5, H * 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTrebuchet(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: CampThing, time: number): void {
  const H = 0.13 * z, d = Math.cos(t.angle) < 0 ? -1 : 1, { arm, stone } = slinging(time, t.seed);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, H * 0.62, H * 0.13, 0, 0, Math.PI * 2);
  ctx.fill();
  const line = (pts: number[], w: number, c: string) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = Math.max(1, w * H);
    ctx.beginPath();
    for (let k = 0; k < pts.length; k += 2) k ? ctx.lineTo(x + d * pts[k] * H, y - pts[k + 1] * H) : ctx.moveTo(x + d * pts[k] * H, y - pts[k + 1] * H);
    ctx.stroke();
  };
  const dark = 'rgb(84,60,36)', wood = 'rgb(126,92,56)', light = 'rgb(158,120,76)';
  // Le châssis du fond, les poutres au sol, le bras, puis le châssis de devant.
  line([-0.34, 0.07, 0.02, 0.8, 0.4, 0.07], 0.05, dark);
  line([-0.6, 0.02, 0.5, 0.02], 0.07, dark);
  const a = Math.PI * (1.17 - 0.75 * arm), px = 0, py = 0.78, ux = Math.cos(a), uy = Math.sin(a);
  const tip = [px + ux * 0.86, py + uy * 0.86], tail = [px - ux * 0.24, py - uy * 0.24];
  line([...tail, ...tip], 0.05, light);
  // La caisse pleine de terre, toujours d'aplomb sous le bout court.
  ctx.fillStyle = 'rgb(112,82,50)';
  ctx.strokeStyle = 'rgb(58,42,28)';
  ctx.lineWidth = Math.max(0.8, H * 0.025);
  const bx = x + d * tail[0] * H, by = y - tail[1] * H;
  ctx.beginPath();
  ctx.moveTo(bx - H * 0.13, by + H * 0.04);
  ctx.lineTo(bx + H * 0.13, by + H * 0.04);
  ctx.lineTo(bx + H * 0.1, by + H * 0.3);
  ctx.lineTo(bx - H * 0.1, by + H * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // La fronde et sa pierre.
  if (stone < 0 && arm < 0.6) {
    const sx = tip[0] + 0.3, sy = Math.max(0.05, tip[1] - 0.12 + arm);
    line([...tip, sx, sy], 0.016, 'rgb(214,200,166)');
    ctx.fillStyle = 'rgb(150,146,140)';
    ctx.beginPath();
    ctx.arc(x + d * sx * H, y - sy * H, H * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }
  line([-0.4, 0, 0, 0.82, 0.36, 0], 0.055, wood);
  line([-0.2, 0.4, 0.19, 0.4], 0.04, wood);
  if (stone >= 0) {
    const far = stone * THROW * z, up = 4 * stone * (1 - stone) * 0.16 * z + (1 - stone) * 1.5 * H;
    ctx.fillStyle = 'rgb(120,116,110)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(t.angle) * far, y + Math.sin(t.angle) * far - up, H * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- De près, sur la carte 2D : les tentes, et ce que porte un soldat ---

export function drawCampThing(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, t: CampThing, tribes: TribeView[], time: number): void {
  const [r, g, b] = tribes[t.tribe].color;
  if (t.kind === 'obusier' || t.kind === 'char' || t.kind === 'barbelés') return drawWarThing(ctx, x, y, z, t, tribes[t.tribe].color, time);
  if (t.kind === 'tranchée') {
    // De la terre rejetée du côté de l'ennemi, et l'ombre du trou.
    const L = 0.036 * z, dx = Math.cos(t.angle) * L, dy = Math.sin(t.angle) * L;
    ctx.lineCap = 'round';
    for (const [w, c, up] of [[0.026, 'rgb(146,116,78)', 0.006], [0.013, 'rgb(62,44,30)', 0]] as const) {
      ctx.strokeStyle = c;
      ctx.lineWidth = Math.max(1, w * z);
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy - up * z);
      ctx.lineTo(x + dx, y + dy - up * z);
      ctx.stroke();
    }
    return;
  }
  if (t.kind === 'tente') {
    const w = 0.075 * z, h = 0.05 * z, side = Math.cos(t.angle) < 0 ? -1 : 1;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.6, w * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    // Une toile sur une perche : un pignon ouvert, un long pan.
    ctx.fillStyle = 'rgb(196,180,146)';
    ctx.beginPath();
    ctx.moveTo(x + side * w * 0.1, y);
    ctx.lineTo(x - side * w * 0.12, y - h);
    ctx.lineTo(x - side * w * 0.42, y - h * 0.94);
    ctx.lineTo(x - side * w * 0.55, y - h * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgb(222,208,176)';
    ctx.beginPath();
    ctx.moveTo(x + side * w * 0.45, y);
    ctx.lineTo(x + side * w * 0.12, y - h);
    ctx.lineTo(x - side * w * 0.18, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgb(58,44,32)';
    ctx.beginPath();
    ctx.moveTo(x + side * w * 0.24, y);
    ctx.lineTo(x + side * w * 0.12, y - h * 0.7);
    ctx.lineTo(x + side * w * 0.02, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgb(${r},${g},${b})`;
    ctx.lineWidth = Math.max(1, w * 0.06);
    ctx.beginPath();
    ctx.moveTo(x + side * w * 0.12, y - h);
    ctx.lineTo(x - side * w * 0.42, y - h * 0.94);
    ctx.stroke();
  } else if (t.kind === 'feu') {
    const s = 0.018 * z, f = 0.8 + 0.2 * Math.sin(time * 0.02 + t.seed);
    ctx.fillStyle = 'rgb(48,36,28)';
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [c, k] of [['rgba(240,110,30,0.9)', 1], ['rgba(255,214,110,0.95)', 0.55]] as const) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(x - s * 0.6 * k, y);
      ctx.quadraticCurveTo(x - s * 0.4 * k, y - s * k, x, y - s * 2 * k * f);
      ctx.quadraticCurveTo(x + s * 0.4 * k, y - s * k, x + s * 0.6 * k, y);
      ctx.fill();
    }
  } else if (t.kind === 'canon') drawCannon(ctx, x, y, z, t, time);
  else if (t.kind === 'trébuchet') drawTrebuchet(ctx, x, y, z, t, time);
  else if (t.kind === 'barricade') {
    // Une charrette couchée sur le flanc, une roue en l'air, des planches et des sacs contre elle.
    const L = 0.08 * z, h = 0.038 * z, lean = 0.35 * Math.sin(t.angle);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.6, L * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.transform(Math.max(0.45, Math.abs(Math.cos(t.angle))), lean * 0.4, 0, 1, 0, 0);
    ctx.fillStyle = 'rgb(112,80,48)';
    ctx.fillRect(-L / 2, -h, L, h);
    ctx.strokeStyle = 'rgb(66,46,28)';
    ctx.lineWidth = Math.max(0.6, L * 0.035);
    ctx.beginPath();
    for (const k of [0.33, 0.66]) ctx.moveTo(-L / 2, -h * k), ctx.lineTo(L / 2, -h * k);
    // Le timon et des planches dressées.
    ctx.moveTo(L * 0.42, -h * 0.4);
    ctx.lineTo(L * 0.72, -h * 1.5);
    ctx.moveTo(-L * 0.3, 0);
    ctx.lineTo(-L * 0.46, -h * 1.45);
    ctx.stroke();
    const w = h * 0.62, wx = (t.seed % 2 ? 1 : -1) * L * 0.16;
    ctx.strokeStyle = 'rgb(58,40,26)';
    ctx.fillStyle = 'rgb(142,106,66)';
    ctx.lineWidth = Math.max(0.8, w * 0.2);
    ctx.beginPath();
    ctx.arc(wx, -h * 1.02, w, 0, Math.PI * 2);
    ctx.fill();
    ctx.moveTo(wx - w, -h * 1.02);
    ctx.lineTo(wx + w, -h * 1.02);
    ctx.stroke();
    ctx.fillStyle = 'rgb(188,164,118)';
    ctx.beginPath();
    ctx.ellipse(-wx * 1.3, -h * 0.18, L * 0.13, h * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // Le bélier : un tronc ferré, pendu sous un toit de peaux.
    const L = 0.11 * z, h = 0.05 * z, d = Math.cos(t.angle) < 0 ? -1 : 1;
    const swing = Math.sin(time * 0.003) * L * 0.1;
    ctx.strokeStyle = 'rgb(84,60,36)';
    ctx.lineWidth = Math.max(1, L * 0.05);
    ctx.beginPath();
    for (const k of [-0.36, 0.36]) {
      ctx.moveTo(x + k * L, y);
      ctx.lineTo(x + k * L * 0.8, y - h);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgb(120,86,52)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, L * 0.12);
    ctx.beginPath();
    ctx.moveTo(x - d * L * 0.5 + swing, y - h * 0.45);
    ctx.lineTo(x + d * L * 0.6 + swing, y - h * 0.45);
    ctx.stroke();
    ctx.strokeStyle = 'rgb(168,160,150)';
    ctx.beginPath();
    ctx.moveTo(x + d * L * 0.58 + swing, y - h * 0.45);
    ctx.lineTo(x + d * L * 0.64 + swing, y - h * 0.45);
    ctx.stroke();
    ctx.fillStyle = 'rgb(134,104,72)';
    ctx.beginPath();
    ctx.moveTo(x - L * 0.46, y - h * 0.9);
    ctx.lineTo(x - L * 0.3, y - h * 1.35);
    ctx.lineTo(x + L * 0.3, y - h * 1.35);
    ctx.lineTo(x + L * 0.46, y - h * 0.9);
    ctx.closePath();
    ctx.fill();
  }
}

/** Gauche ou droite, là où un soldat fait face (0 : il regarde où il marche). */
export function sideOf(gear: number): number {
  const a = facingOf(gear);
  return a === null ? 0 : Math.cos(a) < 0 ? -1 : 1;
}

/** Un cheval de profil, sous son cavalier. H : taille d'un adulte. */
export function drawHorse(ctx: CanvasRenderingContext2D, x: number, y: number, H: number, facing: number, moving: boolean, time: number, id: number, cloth: [number, number, number] | null = null): void {
  const coat = ['rgb(112,74,46)', 'rgb(78,54,38)', 'rgb(150,112,74)', 'rgb(176,164,146)'][Math.floor(hash(id, 41) * 4)];
  const f = facing, L = H * 1.05;
  ctx.strokeStyle = coat;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.4, H * 0.1);
  ctx.beginPath();
  for (const [k, lx] of [-0.4, -0.3, 0.3, 0.4].entries()) {
    const step = moving ? Math.sin(time * 0.018 + k * 1.7 + id) * H * 0.14 : 0;
    ctx.moveTo(x + lx * L, y - H * 0.42);
    ctx.lineTo(x + lx * L + step, y);
  }
  ctx.stroke();
  ctx.fillStyle = coat;
  ctx.beginPath();
  ctx.ellipse(x, y - H * 0.5, L * 0.52, H * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();
  // Encolure, tête, crinière et queue.
  ctx.beginPath();
  ctx.moveTo(x + f * L * 0.28, y - H * 0.6);
  ctx.lineTo(x + f * L * 0.56, y - H * 1.0);
  ctx.lineTo(x + f * L * 0.86, y - H * 0.84);
  ctx.lineTo(x + f * L * 0.82, y - H * 0.74);
  ctx.lineTo(x + f * L * 0.62, y - H * 0.8);
  ctx.lineTo(x + f * L * 0.5, y - H * 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgb(44,32,24)';
  ctx.lineWidth = Math.max(1, H * 0.06);
  ctx.beginPath();
  ctx.moveTo(x + f * L * 0.3, y - H * 0.66);
  ctx.lineTo(x + f * L * 0.55, y - H * 1.01);
  ctx.moveTo(x - f * L * 0.5, y - H * 0.56);
  ctx.quadraticCurveTo(x - f * L * 0.68, y - H * 0.44, x - f * L * 0.64, y - H * 0.18);
  ctx.stroke();
  if (!cloth) return;
  // La housse du cheval d'un chevalier, aux couleurs de son seigneur, bordée de clair.
  const flap = moving ? Math.sin(time * 0.018 + id) * H * 0.04 : 0, hem = y - H * 0.16;
  ctx.fillStyle = `rgb(${cloth.join(',')})`;
  ctx.strokeStyle = 'rgba(20,14,10,0.65)';
  ctx.lineWidth = Math.max(0.8, H * 0.03);
  ctx.beginPath();
  ctx.moveTo(x - f * L * 0.5, y - H * 0.6);
  ctx.quadraticCurveTo(x, y - H * 0.74, x + f * L * 0.36, y - H * 0.72);
  ctx.lineTo(x + f * L * 0.6, y - H * 0.98);
  ctx.lineTo(x + f * L * 0.7, y - H * 0.8);
  ctx.lineTo(x + f * L * 0.52, y - H * 0.5);
  ctx.lineTo(x + f * L * 0.5 + flap, hem);
  ctx.lineTo(x + f * L * 0.1, hem + H * 0.02);
  ctx.lineTo(x + f * L * 0.06, y - H * 0.34);
  ctx.lineTo(x - f * L * 0.06, y - H * 0.34);
  ctx.lineTo(x - f * L * 0.1, hem + H * 0.02);
  ctx.lineTo(x - f * L * 0.54 + flap, hem);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgb(240,230,208)';
  ctx.lineWidth = Math.max(1, H * 0.045);
  ctx.beginPath();
  ctx.moveTo(x + f * L * 0.48 + flap, hem - H * 0.04);
  ctx.lineTo(x + f * L * 0.12, hem - H * 0.02);
  ctx.moveTo(x - f * L * 0.12, hem - H * 0.02);
  ctx.lineTo(x - f * L * 0.51 + flap, hem - H * 0.04);
  ctx.stroke();
}

/** Le geste de celui qui se bat (-1 : ramassé derrière son bouclier, 1 : fendu en avant). */
export const thrustOf = (id: number, time: number) => Math.sin(time * 0.012 + hash(id, 9) * 6);

/** Un char : deux chevaux, une caisse légère et ses roues à rayons. (x, y) : le sol sous celui qui se tient dessus. */
export function drawChariot(ctx: CanvasRenderingContext2D, x: number, y: number, H: number, facing: number, moving: boolean, color: [number, number, number], time: number, id: number): void {
  const f = facing;
  drawHorse(ctx, x + f * H * 1.25, y - H * 0.08, H * 0.92, f, moving, time, id + 7);
  drawHorse(ctx, x + f * H * 1.15, y + H * 0.05, H * 0.92, f, moving, time, id);
  ctx.strokeStyle = 'rgb(92,66,40)';
  ctx.lineWidth = Math.max(1, H * 0.06);
  ctx.beginPath();
  ctx.moveTo(x, y - H * 0.34);
  ctx.lineTo(x + f * H * 1.2, y - H * 0.46);
  ctx.stroke();
  ctx.fillStyle = `rgb(${color.map((c) => Math.round(c * 0.75 + 30)).join(',')})`;
  ctx.strokeStyle = 'rgb(60,42,28)';
  ctx.lineWidth = Math.max(1, H * 0.04);
  ctx.beginPath();
  ctx.moveTo(x - f * H * 0.3, y - H * 0.3);
  ctx.lineTo(x + f * H * 0.28, y - H * 0.3);
  ctx.quadraticCurveTo(x + f * H * 0.42, y - H * 0.6, x + f * H * 0.26, y - H * 0.74);
  ctx.lineTo(x + f * H * 0.16, y - H * 0.4);
  ctx.lineTo(x - f * H * 0.3, y - H * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const r = H * 0.27, turn = moving ? time * 0.01 * f : 0;
  ctx.lineWidth = Math.max(1, H * 0.05);
  ctx.beginPath();
  ctx.arc(x, y - r, r, 0, Math.PI * 2);
  for (let k = 0; k < 4; k++) {
    const a = turn + (k * Math.PI) / 4;
    ctx.moveTo(x - Math.cos(a) * r, y - r - Math.sin(a) * r);
    ctx.lineTo(x + Math.cos(a) * r, y - r + Math.sin(a) * r);
  }
  ctx.stroke();
}

/** Un arc tenu devant soi, bandé quand on se bat. */
function drawBow(ctx: CanvasRenderingContext2D, sx: number, sy: number, H: number, facing: number, fighting: boolean, time: number, id: number): void {
  const hx = sx + facing * H * 0.34, hy = sy + H * 0.12, pull = fighting ? (0.5 + 0.5 * thrustOf(id, time)) * H * 0.22 : 0;
  ctx.strokeStyle = 'rgb(122,84,46)';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, H * 0.055);
  ctx.beginPath();
  ctx.moveTo(hx - facing * H * 0.1, hy - H * 0.42);
  ctx.quadraticCurveTo(hx + facing * H * 0.16, hy, hx - facing * H * 0.1, hy + H * 0.42);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(236,226,204,0.9)';
  ctx.lineWidth = Math.max(0.6, H * 0.02);
  ctx.beginPath();
  ctx.moveTo(hx - facing * H * 0.1, hy - H * 0.42);
  ctx.lineTo(hx - facing * (H * 0.1 + pull), hy);
  ctx.lineTo(hx - facing * H * 0.1, hy + H * 0.42);
  if (fighting) {
    ctx.moveTo(hx - facing * (H * 0.1 + pull), hy);
    ctx.lineTo(hx + facing * H * 0.22, hy);
  }
  ctx.stroke();
}

/** Une arbalète : un arc court et dur couché sur son fût, tenu à l'épaule pour tirer, la tête en bas pour la tendre. */
function drawCrossbow(ctx: CanvasRenderingContext2D, sx: number, sy: number, H: number, facing: number, fighting: boolean, time: number, id: number): void {
  const load = fighting && thrustOf(id, time * 0.35) < 0;
  ctx.save();
  ctx.translate(sx + facing * H * (load ? 0.26 : 0.12), sy + H * (load ? 0.28 : fighting ? 0 : 0.2));
  ctx.scale(facing, 1);
  ctx.rotate(load ? Math.PI / 2 : fighting ? -0.04 : 0.5);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(112,78,44)';
  ctx.lineWidth = Math.max(1.2, H * 0.075);
  ctx.beginPath();
  ctx.moveTo(-H * 0.06, 0);
  ctx.lineTo(H * 0.42, 0);
  ctx.stroke();
  // L'arc est à plat : on ne le voit que de trois quarts.
  ctx.strokeStyle = 'rgb(150,150,154)';
  ctx.lineWidth = Math.max(1, H * 0.05);
  ctx.beginPath();
  ctx.moveTo(H * 0.27, -H * 0.19);
  ctx.quadraticCurveTo(H * 0.5, 0, H * 0.27, H * 0.19);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(236,226,204,0.9)';
  ctx.lineWidth = Math.max(0.6, H * 0.02);
  ctx.beginPath();
  ctx.moveTo(H * 0.27, -H * 0.19);
  ctx.lineTo(H * (load ? 0.25 : 0.08), 0);
  ctx.lineTo(H * 0.27, H * 0.19);
  ctx.stroke();
  ctx.restore();
}

/** Une arquebuse a une crosse ; un mousquet est plus long, et repose sur une fourche plantée en terre (`long`). */
/** Un bâton à feu : un tube de fer au bout d'une perche, que l'on tient sous le bras ; une flamme, puis un nuage. */
function drawGun(ctx: CanvasRenderingContext2D, sx: number, sy: number, H: number, facing: number, fighting: boolean, time: number, id: number, stock = false, long = false, light = false): void {
  const u = fighting ? (time / 5200 + hash(id, 17)) % 1 : 0.5, y = sy + H * (fighting ? 0.1 : 0.22), tip = sx + facing * H * (long ? 0.92 : 0.72), ty = y - H * (fighting ? 0.04 : 0.32);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(118,84,50)';
  ctx.lineWidth = Math.max(1, H * 0.06);
  ctx.beginPath();
  ctx.moveTo(sx - facing * H * 0.34, y + H * (fighting ? 0.06 : 0.3));
  ctx.lineTo(tip, ty);
  ctx.stroke();
  ctx.strokeStyle = 'rgb(70,68,70)';
  ctx.lineWidth = Math.max(1.4, H * 0.1);
  ctx.beginPath();
  ctx.moveTo(sx + facing * H * 0.36, y + (ty - y) * 0.6);
  ctx.lineTo(tip, ty);
  ctx.stroke();
  if (stock) {
    ctx.strokeStyle = 'rgb(104,66,38)';
    ctx.lineWidth = Math.max(2, H * 0.13);
    ctx.beginPath();
    ctx.moveTo(sx - facing * H * 0.24, y + H * (fighting ? 0.09 : 0.32));
    ctx.lineTo(sx - facing * H * 0.02, y + H * (fighting ? 0.03 : 0.16));
    ctx.stroke();
  }
  if (long && !light && fighting) {
    ctx.strokeStyle = 'rgb(96,72,46)';
    ctx.lineWidth = Math.max(1, H * 0.045);
    ctx.beginPath();
    ctx.moveTo(sx + facing * H * 0.5, sy + H * 0.72);
    ctx.lineTo(sx + facing * H * 0.46, ty + H * 0.03);
    ctx.stroke();
  }
  if (!fighting || u > 0.3) return;
  const s = u / 0.3;
  ctx.fillStyle = `rgba(228,224,216,${0.7 * (1 - s)})`;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(tip + facing * H * (0.15 + 0.3 * s + 0.16 * k), ty - H * 0.25 * s * (1 + 0.3 * k), H * (0.08 + 0.22 * s), 0, Math.PI * 2);
    ctx.fill();
  }
  if (s < 0.12) {
    ctx.fillStyle = 'rgb(255,206,110)';
    ctx.beginPath();
    ctx.arc(tip + facing * H * 0.1, ty, H * 0.13, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Un pistolet tenu à bout de bras : il ne tire qu'une fois, puis on tourne bride pour en prendre un autre. */
function drawPistol(ctx: CanvasRenderingContext2D, sx: number, sy: number, H: number, facing: number, fighting: boolean, time: number, id: number): void {
  const u = fighting ? (time / 4200 + hash(id, 18)) % 1 : 0.6, x = sx + facing * H * 0.3, y = sy + H * (fighting ? 0.04 : 0.26), tip = x + facing * H * 0.26;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgb(104,66,38)';
  ctx.lineWidth = Math.max(1.4, H * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - facing * H * 0.04, y + H * 0.1);
  ctx.lineTo(x + facing * H * 0.04, y);
  ctx.stroke();
  ctx.strokeStyle = 'rgb(82,80,84)';
  ctx.beginPath();
  ctx.moveTo(x + facing * H * 0.04, y);
  ctx.lineTo(tip, y - H * 0.02);
  ctx.stroke();
  if (!fighting || u > 0.24) return;
  const s = u / 0.24;
  ctx.fillStyle = s < 0.15 ? 'rgb(255,206,110)' : `rgba(228,224,216,${0.65 * (1 - s)})`;
  ctx.beginPath();
  ctx.arc(tip + facing * H * (0.1 + 0.3 * s), y - H * 0.2 * s, H * (0.08 + 0.18 * s), 0, Math.PI * 2);
  ctx.fill();
}

/** Lance ou arc, bouclier aux couleurs de la tribu, et l'enseigne de celui qui mène. (sx, sy) : l'épaule. */
export function drawArms(ctx: CanvasRenderingContext2D, sx: number, sy: number, H: number, facing: number, fighting: boolean, color: [number, number, number], gear: number, time: number, id: number): void {
  // Au temps des régiments, celui qui mène porte le drapeau ; dans la boue, il porte un fusil comme les autres.
  const dressed = (gear & (Gear.Habit | Gear.Capote | Gear.Treillis)) > 0, flag = (gear & Gear.Captain) > 0 && (gear & (Gear.Habit | Gear.Capote)) > 0;
  if (gear & Gear.Gun && !flag) return drawGun(ctx, sx, sy, H, facing, fighting, time, id, (gear & Gear.Morion) > 0 || (gear & Gear.Musket) > 0, (gear & Gear.Musket) > 0, dressed);
  if (gear & Gear.Pistol) return drawPistol(ctx, sx, sy, H, facing, fighting, time, id);
  if (gear & Gear.Crossbow) return drawCrossbow(ctx, sx, sy, H, facing, fighting, time, id);
  if (gear & Gear.Bow) return drawBow(ctx, sx, sy, H, facing, fighting, time, id);
  const thrust = fighting ? thrustOf(id, time) * H * 0.16 : 0;
  const metal = gear & Gear.Helmet ? 'rgb(206,190,150)' : 'rgb(150,146,140)';
  // Une pique fait trois fois la hauteur d'un homme : tenue basse face aux chevaux, droite comme un arbre sinon.
  const pike = (gear & Gear.Pike) > 0, brace = facingOf(gear) !== null && pike;
  const [ax, ay, bx, by] = brace
    ? [sx - facing * H * 0.5 + facing * thrust * 0.4, sy + H * 0.55, sx + facing * H * 1.75 + facing * thrust * 0.4, sy - H * (0.3 + 0.35 * hash(id, 12))]
    : pike
    ? [sx - facing * H * 0.2, sy + H * 0.74, sx - facing * H * 0.1, sy - H * 1.7]
    : fighting
    ? [sx - facing * H * 0.35 + facing * thrust, sy + H * 0.2, sx + facing * H * 0.85 + facing * thrust, sy + H * 0.02]
    : [sx - facing * H * 0.2, sy + H * 0.74, sx - facing * H * 0.14, sy - H * 0.55];
  ctx.strokeStyle = 'rgb(110,80,46)';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, H * 0.05);
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.stroke();
  const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(bx + ux * H * 0.16, by + uy * H * 0.16);
  ctx.lineTo(bx - uy * H * 0.05, by + ux * H * 0.05);
  ctx.lineTo(bx + uy * H * 0.05, by - ux * H * 0.05);
  ctx.closePath();
  ctx.fill();
  if (gear & Gear.Captain) {
    // L'enseigne : une étoffe qui claque, plus haut que les lances.
    const px = sx - facing * H * 0.28, top = sy - H * 1.25, wave = Math.sin(time * 0.006 + id) * H * 0.06;
    ctx.strokeStyle = 'rgb(84,60,36)';
    ctx.lineWidth = Math.max(1, H * 0.06);
    ctx.beginPath();
    ctx.moveTo(px, sy + H * 0.7);
    ctx.lineTo(px, top);
    ctx.stroke();
    ctx.fillStyle = `rgb(${color.join(',')})`;
    ctx.strokeStyle = 'rgba(20,14,10,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, top);
    ctx.quadraticCurveTo(px - facing * H * 0.3, top + wave, px - facing * H * 0.62, top + H * 0.06 - wave);
    ctx.lineTo(px - facing * H * 0.5, top + H * 0.2);
    ctx.lineTo(px - facing * H * 0.62, top + H * 0.36 - wave);
    ctx.quadraticCurveTo(px - facing * H * 0.3, top + H * 0.38 + wave, px, top + H * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (!(gear & Gear.Shield)) return;
  const cx = sx + facing * H * 0.16, cy = sy + H * 0.2;
  if (gear & Gear.Knight) {
    // Un long écu en pointe, avec une bande ou un chevron clair.
    const w = H * 0.15, top = cy - H * 0.2;
    ctx.beginPath();
    ctx.moveTo(cx - w, top);
    ctx.quadraticCurveTo(cx, top - H * 0.06, cx + w, top);
    ctx.quadraticCurveTo(cx + w, cy + H * 0.1, cx, cy + H * 0.32);
    ctx.quadraticCurveTo(cx - w, cy + H * 0.1, cx - w, top);
    ctx.closePath();
    ctx.fillStyle = `rgb(${color.join(',')})`;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgb(244,236,216)';
    ctx.lineWidth = H * 0.1;
    ctx.beginPath();
    if (id % 2) ctx.moveTo(cx - w, top), ctx.lineTo(cx + w, cy + H * 0.16);
    else ctx.moveTo(cx - w * 1.2, cy + H * 0.14), ctx.lineTo(cx, cy - H * 0.06), ctx.lineTo(cx + w * 1.2, cy + H * 0.14);
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = `rgb(${color.join(',')})`;
  ctx.beginPath();
  ctx.ellipse(cx, cy, H * 0.15, H * 0.19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = gear & Gear.Helmet ? 'rgb(170,140,84)' : 'rgb(92,66,40)';
  ctx.lineWidth = Math.max(1, H * 0.045);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.arc(cx, cy, H * 0.045, 0, Math.PI * 2);
  ctx.fill();
}

/** Un casque de métal, avec son cimier. */
export function drawHelmet(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, facing: number, captain: boolean): void {
  ctx.fillStyle = 'rgb(182,150,92)';
  ctx.beginPath();
  ctx.arc(x, y - r * 0.12, r * 1.12, Math.PI, 0);
  ctx.lineTo(x + facing * r * 0.5, y + r * 0.35);
  ctx.lineTo(x - facing * r * 1.1, y + r * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = captain ? 'rgb(176,52,40)' : 'rgb(74,54,36)';
  ctx.lineWidth = Math.max(1, r * 0.45);
  ctx.beginPath();
  ctx.arc(x, y - r * 0.1, r * 1.35, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
}

/** Un morion : une calotte d'acier à crête, au bord relevé devant et derrière comme une barque. */
export function drawMorion(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, plume: string): void {
  ctx.strokeStyle = plume;
  ctx.lineWidth = Math.max(1, r * 0.4);
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.2);
  ctx.quadraticCurveTo(x - r * 0.9, y - r * 1.9, x - r * 1.5, y - r * 0.9);
  ctx.stroke();
  ctx.fillStyle = 'rgb(158,160,166)';
  ctx.beginPath();
  ctx.arc(x, y - r * 0.3, r * 1.02, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - r * 1.7, y - r * 0.85);
  ctx.quadraticCurveTo(x, y + r * 0.35, x + r * 1.7, y - r * 0.85);
  ctx.quadraticCurveTo(x, y - r * 0.2, x - r * 1.7, y - r * 0.85);
  ctx.fill();
  ctx.fillRect(x - r * 0.12, y - r * 1.6, r * 0.24, r * 0.5);
}

/** Le heaume d'un chevalier : un seau d'acier, une fente pour les yeux. */
export function drawGreatHelm(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, facing: number): void {
  ctx.fillStyle = 'rgb(172,174,178)';
  ctx.strokeStyle = 'rgb(52,52,56)';
  ctx.lineWidth = Math.max(0.8, r * 0.2);
  ctx.beginPath();
  ctx.moveTo(x - r * 1.05, y + r * 1.15);
  ctx.lineTo(x - r * 1.0, y - r * 0.95);
  ctx.quadraticCurveTo(x, y - r * 1.35, x + r * 1.0, y - r * 0.95);
  ctx.lineTo(x + r * 1.05, y + r * 1.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = Math.max(1, r * 0.32);
  ctx.beginPath();
  ctx.moveTo(x - facing * r * 0.1, y - r * 0.1);
  ctx.lineTo(x + facing * r * 1.0, y - r * 0.1);
  ctx.stroke();
}
