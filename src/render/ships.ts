import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { seaOf } from '../world/sea';
import type { World } from '../world/world';
import type { Camera } from './camera';

/**
 * Ce qu'on voit de la mer : les pontons des ports et les navires qui font la route d'un rivage à l'autre.
 * La scène (positions, caps, voiles) est la même en 2D et en relief ; seul le dessin change (voir render3d/ships3d.ts).
 */

/** Un ponton : son point sur le rivage, la direction du large, et ce qui en est bâti (0..1). */
export interface Quay {
  tribe: TribeView;
  x: number;
  y: number;
  dx: number;
  dy: number;
  built: number;
}

export interface Ship {
  x: number;
  y: number;
  /** Cap (direction de la proue). */
  dx: number;
  dy: number;
  color: [number, number, number];
  /** Voile hissée, ou voile roulée (à quai) ; sans voile, c'est une pirogue. */
  sail: 'hissée' | 'roulée' | '';
  /** Tangage, pour que la mer ne soit pas figée. */
  roll: number;
  /** Navire de guerre : une coque basse, des rames, un éperon. */
  war?: boolean;
  /** Il coule : de 0 (à flot) à 1 (disparu). */
  down?: number;
}

export interface Lane {
  key: string;
  path: [number, number][];
  /** Longueur cumulée à chaque point. */
  along: number[];
  use: number;
  a: TribeView;
  b: TribeView;
  sail: boolean;
}

/** Longueur d'un navire à voile et d'une pirogue, en cases, et longueur du ponton. */
export const SHIP = 0.15;
export const CANOE = 0.085;
export const QUAY = 0.2;
/** Vitesse d'un navire, en cases par heure de jeu (ralentie en accéléré, comme les troupeaux). */
const SPEED = 0.11;

const paths = new WeakMap<World, Map<string, { path: [number, number][]; along: number[] }>>();

export function quays(world: World, tribes: TribeView[]): Quay[] {
  const out: Quay[] = [];
  for (const t of tribes) {
    if (!t.population || t.sea.port < 0.1 || t.sea.harbour < 0) continue;
    out.push({ tribe: t, ...seaOf(world).quay(t.campX, t.campY, t.sea.harbour), built: t.sea.port });
  }
  return out;
}

/** Les routes de mer, de ponton à ponton (un rivage sans port : de plage à plage). */
export function lanes(world: World, tribes: TribeView[]): Lane[] {
  const out: Lane[] = [];
  const known = paths.get(world) ?? new Map<string, { path: [number, number][]; along: number[] }>();
  paths.set(world, known);
  for (const a of tribes) {
    if (!a.population) continue;
    for (const [id, use] of a.sea.lanes) {
      const b = tribes[id];
      if (!b?.population || a.sea.harbour < 0 || b.sea.harbour < 0) continue;
      const sail = a.sea.sail || b.sea.sail;
      const key = `${a.campX},${a.campY},${b.campX},${b.campY},${sail}`;
      let p = known.get(key);
      if (!p) {
        const sea = seaOf(world);
        const path = sea.path(a.sea.harbour, b.sea.harbour, sail);
        if (path.length) {
          // De la case de mer au bout de chaque ponton.
          const W = world.width;
          for (const [t, first] of [[a, true], [b, false]] as const) {
            const q = sea.quay(t.campX, t.campY, t.sea.harbour);
            const near = path[first ? 0 : path.length - 1];
            const x = q.x + q.dx * QUAY, y = q.y + q.dy * QUAY;
            const end: [number, number] = [x - Math.round((x - near[0]) / W) * W, y];
            if (first) path.unshift(end);
            else path.push(end);
          }
        }
        const along = [0];
        for (let k = 1; k < path.length; k++) along.push(along[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
        known.set(key, (p = { path, along }));
      }
      if (p.path.length > 1) out.push({ key, ...p, use, a, b, sail });
    }
  }
  return out;
}

/** Le point et le cap à une certaine distance du départ. */
function pointAt(l: Lane, d: number): [number, number, number, number] {
  let k = 1;
  while (k < l.along.length - 1 && l.along[k] < d) k++;
  const [ax, ay] = l.path[k - 1], [bx, by] = l.path[k];
  const len = l.along[k] - l.along[k - 1] || 1, f = Math.max(0, Math.min(1, (d - l.along[k - 1]) / len));
  return [ax + (bx - ax) * f, ay + (by - ay) * f, (bx - ax) / len, (by - ay) / len];
}

/** Tous les navires visibles : ceux qui font la route, et les autres à quai. `time` : heures écoulées, comme pour les troupeaux. */
export function ships(world: World, tribes: TribeView[], time: number): Ship[] {
  const out: Ship[] = [];
  const away = new Map<number, number>();
  for (const l of lanes(world, tribes)) {
    const total = l.along[l.along.length - 1];
    const n = Math.max(1, Math.min(4, Math.round(l.use * 3 + total / 25)));
    for (let k = 0; k < n; k++) {
      // Chacun part d'un des deux ports, et fait escale quelques heures à chaque bout.
      const home = l.b.sea.ships < 1 || (l.a.sea.ships >= 1 && k % 2 === 0) ? l.a : l.b;
      const stop = 1.2, loop = 2 * (total + stop);
      const at = (time * SPEED + hash(l.a.id * 97 + l.b.id, k) * loop + (k / n) * loop) % loop;
      const back = at > total + stop;
      const d = back ? Math.max(0, loop - stop - at) : Math.min(total, at);
      const [x, y, dx, dy] = pointAt(l, d);
      const s = back ? -1 : 1;
      out.push({ x, y, dx: dx * s, dy: dy * s, color: home.color, sail: l.sail ? 'hissée' : '', roll: Math.sin(time * 0.9 + k * 2 + l.a.id) });
      away.set(home.id, (away.get(home.id) ?? 0) + 1);
    }
  }
  for (const q of quays(world, tribes)) {
    // Les navires à quai, de part et d'autre du ponton.
    const galleys = Math.min(4, q.tribe.piracy.galleys);
    const rest = Math.min(6 + galleys, Math.max(0, q.tribe.sea.ships - (away.get(q.tribe.id) ?? 0)) + galleys);
    for (let k = 0; k < rest; k++) {
      const side = k % 2 ? 1 : -1, f = QUAY * (0.95 - 0.32 * Math.floor(k / 2)), off = 0.035 + 0.02 * hash(q.tribe.id, k);
      out.push({
        x: q.x + q.dx * f - q.dy * off * side,
        y: q.y + q.dy * f + q.dx * off * side,
        dx: q.dx,
        dy: q.dy,
        color: q.tribe.color,
        sail: q.tribe.sea.sail ? 'roulée' : '',
        roll: Math.sin(time * 0.7 + k * 1.7 + q.tribe.id) * 0.5,
        war: k < galleys,
      });
    }
  }
  return out;
}

// --- Le dessin en 2D ---

const SHIP_ZOOM = 7;
const QUAY_ZOOM = 40;

/**
 * @param plain carte à thème : seulement les routes, sans navires ni pontons.
 * @param fleet les navires d'une armée en mer.
 */
export function drawSea(ctx: CanvasRenderingContext2D, cam: Camera, world: World, tribes: TribeView[], time: number, plain = false, fleet: Ship[] = []): void {
  if (!fleet.length && !tribes.some((t) => t.population && (t.sea.port > 0 || t.sea.lanes.length))) return;
  const z = cam.zoom, W = world.width;
  const sx = (x: number) => cam.viewW / 2 + (x - cam.cx - Math.round((x - cam.cx) / W) * W) * z;
  const sy = (y: number) => cam.viewH / 2 + (y - cam.cy) * z;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  if (z < 60 || plain) {
    for (const l of lanes(world, tribes)) {
      const ox = sx(l.path[0][0]) - l.path[0][0] * z, oy = cam.viewH / 2 - cam.cy * z;
      ctx.beginPath();
      l.path.forEach(([x, y], k) => (k ? ctx.lineTo(x * z + ox, y * z + oy) : ctx.moveTo(x * z + ox, y * z + oy)));
      ctx.setLineDash([1, 6]);
      ctx.lineWidth = plain ? 2.5 : 1.8;
      ctx.strokeStyle = `rgba(233,226,208,${(plain ? 0.35 : 0.2) + 0.45 * l.use})`;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  if (!plain && z >= QUAY_ZOOM) for (const q of quays(world, tribes)) drawQuay(ctx, sx(q.x), sy(q.y), z, q);
  if (!plain && z >= SHIP_ZOOM)
    for (const s of [...ships(world, tribes, time), ...fleet].sort((a, b) => a.y - b.y)) {
      const x = sx(s.x), y = sy(s.y);
      if (x > -50 && y > -50 && x < cam.viewW + 50 && y < cam.viewH + 50) drawShip(ctx, x, y, z, s);
    }
  ctx.restore();
}

function drawQuay(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, q: Quay): void {
  const L = QUAY * z * Math.min(1, q.built), w = 0.028 * z, start = -0.12 * z;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.atan2(q.dy, q.dx));
  ctx.fillStyle = 'rgba(10,20,30,0.28)';
  ctx.fillRect(start, -w / 2 + w * 0.25, L - start, w);
  ctx.fillStyle = 'rgb(134,102,64)';
  ctx.fillRect(start, -w / 2, L - start, w);
  if (q.built >= 1) ctx.fillRect(L - w * 0.9, -w * 1.6, w * 0.9, w * 3.2);
  ctx.strokeStyle = 'rgba(74,52,30,0.8)';
  ctx.lineWidth = Math.max(0.6, w * 0.07);
  ctx.beginPath();
  for (let p = start; p < L; p += w * 0.45) ctx.moveTo(p, -w / 2), ctx.lineTo(p, w / 2);
  ctx.stroke();
  ctx.fillStyle = 'rgb(82,58,34)';
  for (let p = w; p <= L; p += w * 1.8) for (const s of [-1, 1]) ctx.fillRect(p - w * 0.08, (s * w) / 2 - w * 0.08, w * 0.16, w * 0.16);
  ctx.restore();
}

/** Un navire vu de côté, comme les huttes et les gens : la proue du côté où il va. */
function drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, z: number, s: Ship): void {
  const L = Math.max(s.sail ? 9 : 6, (s.sail ? SHIP : CANOE) * z);
  const left = s.dx < 0 ? -1 : 1;
  // Vu de l'avant ou de l'arrière, il paraît plus court.
  const squash = 0.55 + 0.45 * Math.abs(s.dx);
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(225,238,245,0.4)';
  ctx.lineWidth = Math.max(0.7, L * 0.035);
  if (s.sail !== 'roulée' && L > 8) {
    // Le sillage.
    ctx.beginPath();
    ctx.moveTo(-s.dx * L * 0.4, L * 0.05 - s.dy * L * 0.3);
    ctx.lineTo(-s.dx * L * 1.3 - s.dy * L * 0.2, L * 0.05 - s.dy * L * 1.1 + s.dx * L * 0.12);
    ctx.moveTo(-s.dx * L * 0.4, L * 0.05 - s.dy * L * 0.3);
    ctx.lineTo(-s.dx * L * 1.3 + s.dy * L * 0.2, L * 0.05 - s.dy * L * 1.1 - s.dx * L * 0.12);
    ctx.stroke();
  }
  const down = s.down ?? 0;
  if (down > 0) {
    // Il se couche et s'enfonce : on ne voit plus que ce qui dépasse, au milieu de l'écume.
    ctx.strokeStyle = `rgba(230,240,245,${0.7 * (1 - down)})`;
    ctx.beginPath();
    ctx.ellipse(0, L * 0.06, L * (0.45 + 0.35 * down), L * (0.12 + 0.12 * down), 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(-L, -L * 1.2, 2 * L, L * 1.28);
    ctx.clip();
    ctx.translate(0, L * 0.45 * down);
    ctx.rotate(0.9 * down);
    ctx.globalAlpha = 1 - 0.5 * down;
  }
  ctx.scale(left * squash, 1);
  ctx.rotate(s.roll * 0.05);
  ctx.fillStyle = 'rgba(8,22,34,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, L * 0.05, L * 0.5, L * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  const [r, g, b] = s.color;
  if (s.sail) {
    ctx.strokeStyle = 'rgb(92,66,40)';
    ctx.lineWidth = Math.max(0.8, L * 0.035);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -L * 0.78);
    ctx.stroke();
    if (s.sail === 'hissée') {
      // Une voile carrée, gonflée vers l'avant, avec la bande de couleur de la tribu.
      const sail = () => {
        ctx.beginPath();
        ctx.moveTo(-L * 0.24, -L * 0.74);
        ctx.lineTo(L * 0.24, -L * 0.74);
        ctx.quadraticCurveTo(L * 0.42, -L * 0.45, L * 0.24, -L * 0.18);
        ctx.quadraticCurveTo(0, -L * 0.24, -L * 0.24, -L * 0.18);
        ctx.quadraticCurveTo(-L * 0.08, -L * 0.45, -L * 0.24, -L * 0.74);
      };
      ctx.fillStyle = 'rgb(232,220,192)';
      sail();
      ctx.fill();
      ctx.save();
      sail();
      ctx.clip();
      ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
      ctx.fillRect(-L * 0.4, -L * 0.54, L * 0.9, L * 0.15);
      ctx.restore();
    } else {
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(-L * 0.26, -L * 0.76, L * 0.52, L * 0.07);
    }
  }
  // La coque, relevée aux deux bouts.
  ctx.fillStyle = s.sail ? 'rgb(118,78,44)' : 'rgb(104,74,46)';
  ctx.beginPath();
  ctx.moveTo(-L * 0.5, -L * 0.13);
  ctx.quadraticCurveTo(-L * 0.36, L * 0.09, 0, L * 0.08);
  ctx.quadraticCurveTo(L * 0.36, L * 0.09, L * 0.52, -L * 0.17);
  ctx.quadraticCurveTo(L * 0.3, -L * 0.03, 0, -L * 0.03);
  ctx.quadraticCurveTo(-L * 0.3, -L * 0.03, -L * 0.5, -L * 0.13);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,36,18,0.8)';
  ctx.lineWidth = Math.max(0.5, L * 0.02);
  ctx.stroke();
  if (s.war) {
    // L'éperon au ras de l'eau, les rames, et les boucliers accrochés au bord.
    ctx.strokeStyle = 'rgb(196,150,74)';
    ctx.lineWidth = Math.max(1, L * 0.045);
    ctx.beginPath();
    ctx.moveTo(L * 0.44, L * 0.01);
    ctx.lineTo(L * 0.64, L * 0.03);
    ctx.stroke();
    ctx.strokeStyle = 'rgb(150,116,74)';
    ctx.lineWidth = Math.max(0.5, L * 0.014);
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const x = L * (-0.32 + k * 0.085);
      ctx.moveTo(x, L * 0.02);
      ctx.lineTo(x - L * (0.05 + 0.03 * s.roll), L * 0.14);
    }
    ctx.stroke();
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.arc(L * (-0.27 + k * 0.105), -L * 0.045, L * 0.034, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (!s.sail && !s.war) {
    // Deux rameurs.
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    for (const k of [-0.16, 0.12]) {
      ctx.beginPath();
      ctx.arc(L * k, -L * 0.1, L * 0.06, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
