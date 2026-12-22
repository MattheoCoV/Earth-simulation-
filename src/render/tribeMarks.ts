/** Un repère de tribu vu de loin : un point à sa couleur et une étiquette. */
export interface TribeMark {
  x: number;
  y: number;
  text: string;
  color: [number, number, number];
  /** Les plus lourdes (les plus peuplées) sont nommées d'abord. */
  weight: number;
  /** La tribu choisie : toujours nommée. */
  first?: boolean;
}

type Box = [number, number, number, number];
const hits = (a: Box, b: Box) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];

/**
 * Où écrire chaque nom pour qu'aucun n'en recouvre un autre : au-dessus du point, sinon dessous,
 * à droite ou à gauche ; sans place libre, pas de nom (il réapparaît en zoomant).
 * Renvoie, pour chaque repère, le coin haut gauche de son étiquette, ou null.
 */
export function placeMarks(marks: TribeMark[], width: (text: string) => number, h = 16): ([number, number] | null)[] {
  const taken: Box[] = marks.map((m) => [m.x - 8, m.y - 8, 16, 16]);
  const out: ([number, number] | null)[] = marks.map(() => null);
  const order = marks.map((_, k) => k).sort((a, b) => Number(!!marks[b].first) - Number(!!marks[a].first) || marks[b].weight - marks[a].weight);
  for (const k of order) {
    const m = marks[k];
    const w = width(m.text) + 6;
    const spots: Box[] = [
      [m.x - w / 2, m.y - 9 - h, w, h],
      [m.x - w / 2, m.y + 9, w, h],
      [m.x + 10, m.y - h / 2, w, h],
      [m.x - 10 - w, m.y - h / 2, w, h],
    ];
    const free = spots.find((s) => !taken.some((t) => hits(s, t))) ?? (m.first ? spots[0] : undefined);
    if (!free) continue;
    taken.push(free);
    out[k] = [free[0], free[1]];
  }
  return out;
}

export function drawTribeMarks(ctx: CanvasRenderingContext2D, marks: TribeMark[]): void {
  if (!marks.length) return;
  ctx.save();
  ctx.font = "600 13px 'Familjen Grotesk', system-ui, sans-serif";
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const m of marks) {
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.first ? 8 : 6, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${m.color.join(',')})`;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = m.first ? '#f1e8d8' : 'rgba(16,13,9,0.9)';
    ctx.stroke();
  }
  placeMarks(marks, (s) => ctx.measureText(s).width).forEach((at, k) => {
    if (!at) return;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(16,13,9,0.85)';
    ctx.strokeText(marks[k].text, at[0] + 3, at[1] + 8);
    ctx.fillStyle = '#f1e8d8';
    ctx.fillText(marks[k].text, at[0] + 3, at[1] + 8);
  });
  ctx.restore();
}
