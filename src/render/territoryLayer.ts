import type { Camera } from './camera';

/**
 * Les terres de chaque tribu : là où ses gens chassent et cueillent assez souvent pour s'y sentir chez eux
 * (voir society/territory.ts). On les dessine comme sur une carte d'explorateur : un aplat léger
 * de la couleur de la tribu et une frontière nette, aux coins adoucis, à tous les niveaux de zoom.
 */

export interface Outline {
  tribe: number;
  /** Boucles fermées, en coordonnées de cases (x, y, x, y…). */
  loops: Float32Array[];
}

/**
 * Les contours de chaque territoire, à partir de la tribu qui tient chaque case (-1 : personne).
 * Chaque bord entre une case de la tribu et une case qui n'en est pas est un segment ; on les relie
 * en boucles (l'intérieur à gauche), puis on adoucit les angles.
 */
export function territoryOutlines(owner: Int16Array, W: number, H: number): Outline[] {
  const edges = new Map<number, Map<number, number[]>>(); // tribu → (sommet de départ → sommets d'arrivée)
  const V = (x: number, y: number) => y * (W + 1) + x;
  const add = (t: number, a: number, b: number) => {
    let m = edges.get(t);
    if (!m) edges.set(t, (m = new Map()));
    const list = m.get(a);
    if (list) list.push(b);
    else m.set(a, [b]);
  };
  const at = (x: number, y: number) => (y < 0 || y >= H || x < 0 || x >= W ? -1 : owner[y * W + x]);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = owner[y * W + x];
      if (t < 0) continue;
      // Sens des aiguilles d'une montre autour de la case (y vers le bas).
      if (at(x, y - 1) !== t) add(t, V(x, y), V(x + 1, y));
      if (at(x + 1, y) !== t) add(t, V(x + 1, y), V(x + 1, y + 1));
      if (at(x, y + 1) !== t) add(t, V(x + 1, y + 1), V(x, y + 1));
      if (at(x - 1, y) !== t) add(t, V(x, y + 1), V(x, y));
    }
  }
  const out: Outline[] = [];
  for (const [tribe, m] of edges) {
    const loops: Float32Array[] = [];
    for (const [start] of m) {
      while (m.get(start)?.length) {
        const pts: number[] = [];
        let v = start;
        for (let guard = 0; guard < 100000; guard++) {
          pts.push(v % (W + 1), Math.floor(v / (W + 1)));
          const next = m.get(v);
          if (!next?.length) break;
          const n = next.pop()!;
          if (!next.length) m.delete(v);
          v = n;
          if (v === start) break;
        }
        if (pts.length >= 6) loops.push(smooth(simplify(pts), 2));
      }
    }
    out.push({ tribe, loops });
  }
  return out;
}

/** On ne garde que les coins (les points au milieu d'un bord droit n'apportent rien). */
function simplify(p: number[]): number[] {
  const n = p.length / 2;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i + n - 1) % n, c = (i + 1) % n;
    const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[i * 2], by = p[i * 2 + 1], cx = p[c * 2], cy = p[c * 2 + 1];
    if ((bx - ax) * (cy - by) - (by - ay) * (cx - bx) !== 0) out.push(bx, by);
  }
  return out.length >= 6 ? out : p;
}

/** Coins adoucis (algorithme de Chaikin) : une frontière vécue, pas un quadrillage. */
function smooth(p: number[], rounds: number): Float32Array {
  let pts = p;
  for (let r = 0; r < rounds; r++) {
    const n = pts.length / 2;
    const next: number[] = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const x0 = pts[i * 2], y0 = pts[i * 2 + 1], x1 = pts[j * 2], y1 = pts[j * 2 + 1];
      next.push(0.75 * x0 + 0.25 * x1, 0.75 * y0 + 0.25 * y1, 0.25 * x0 + 0.75 * x1, 0.25 * y0 + 0.75 * y1);
    }
    pts = next;
  }
  return Float32Array.from(pts);
}

/** Les territoires, par-dessus le terrain et sous les camps. */
export function drawTerritory(
  ctx: CanvasRenderingContext2D,
  cam: Camera,
  outlines: Outline[],
  colors: Map<number, [number, number, number]>,
  worldW: number,
  highlight = -1,
  /** Le pays parcouru : un voile plus léger et une limite en pointillés. */
  roaming = false,
  /** Force de l'aplat (les cartes à thème le veulent franc à tous les zooms). */
  boost = 1,
): void {
  if (!outlines.length) return;
  const z = cam.zoom;
  const left = cam.viewW / 2 - cam.cx * z;
  const top = cam.viewH / 2 - cam.cy * z;
  const span = worldW * z;
  // De loin, un aplat lisible ; de près, un voile léger qui laisse voir le paysage, et une frontière plus épaisse.
  const fill = (z < 12 ? 0.3 : z < 60 ? 0.16 : 0.12) * (roaming ? 0.4 : 1) * boost;
  const w = Math.min(4, Math.max(1.75, z / 40));
  ctx.save();
  ctx.lineJoin = 'round';
  for (let ox = left - Math.ceil(left / span) * span - span; ox < cam.viewW + span; ox += span) {
    for (const o of outlines) {
      const c = colors.get(o.tribe);
      if (!c) continue;
      ctx.beginPath();
      let visible = false;
      for (const loop of o.loops) {
        for (let k = 0; k < loop.length; k += 2) {
          const x = ox + loop[k] * z, y = top + loop[k + 1] * z;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          if (x > -50 && x < cam.viewW + 50 && y > -50 && y < cam.viewH + 50) visible = true;
        }
        ctx.closePath();
      }
      if (!visible && z < 60) continue;
      const strong = o.tribe === highlight;
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${Math.min(0.8, strong ? fill * 1.6 : fill)})`;
      ctx.fill('evenodd');
      if (roaming) {
        ctx.setLineDash([5 * w / 1.75, 5 * w / 1.75]);
        ctx.lineWidth = 1.25 * w / 1.75;
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.7)`;
        ctx.stroke();
        continue;
      }
      // Un liseré sombre sous la frontière pour qu'elle se lise sur tous les terrains.
      ctx.setLineDash([]);
      ctx.lineWidth = (strong ? 4.5 : 3.5) * w / 1.75;
      ctx.strokeStyle = 'rgba(20,17,13,0.45)';
      ctx.stroke();
      ctx.lineWidth = (strong ? 2.5 : 1.75) * w / 1.75;
      ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.95)`;
      ctx.stroke();
    }
  }
  ctx.restore();
}
