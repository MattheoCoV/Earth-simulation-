import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { asphalt, groundOf, slabOf, urban } from './ages';
import { Tint, type Palette, type RGB } from './materials';
import { gardens, type Park } from './pavement';
import { Biome } from '../world/biomes';
import type { TownPlan } from './townplan';
import { FLAT, moat, type Lane, type VillagePlan } from './village';

/**
 * Le sol d'une ville renouvelée, peint une seule fois sur une toile : la terre foulée, les rues et leurs ornières, la place pavée,
 * la cour des réserves, les jardins. La carte 2D recopie cette toile ; la vue en relief la pose sur le terrain (render3d/camp3d.ts).
 */
export interface Ground {
  canvas: HTMLCanvasElement;
  /** Demi-côté de la toile, en cases, autour du centre de la ville. */
  half: number;
  key: string;
}
/** Finesse de la toile, en pixels par côté. */
const FINE = 1280, COARSE = 896;
const grounds = new WeakMap<VillagePlan, Map<string, Ground>>();
let made = 0;

const css = ([r, g, b]: RGB | number[], a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
const toward = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** De la terre battue du village aux pavés de l'Antiquité, puis aux dalles bien d'équerre de la Renaissance. */
type Paving = 'terre' | 'pavés' | 'dalles';
/** Le sol d'une ville moderne : la couleur de ses pavés, à quel point elle en a, du goudron dans les rues, et ses jardins. */
interface Modern { slab: RGB; soil: RGB; much: number; tar: boolean; parks: Park[]; lawn: boolean }
const pavingOf = (t: TribeView): Paving => (t.ageRank < 6 || (t.ageRank === 6 && !t.city) ? 'terre' : t.ageRank < 9 ? 'pavés' : 'dalles');
/** L'herbe de chaque pays : trois verts, du plus frais au plus sec. */
type Greens = [RGB, RGB, RGB];
const LUSH: Greens = [[104, 126, 60], [122, 138, 70], [138, 134, 78]], DRY: Greens = [[142, 134, 76], [158, 144, 86], [170, 148, 96]], COLD: Greens = [[92, 112, 72], [108, 120, 82], [126, 124, 94]], SAND: Greens = [[176, 156, 108], [188, 166, 118], [150, 146, 92]];
const GREENS: Partial<Record<Biome, Greens>> = { [Biome.Savanna]: DRY, [Biome.Shrubland]: DRY, [Biome.Desert]: SAND, [Biome.Tundra]: COLD, [Biome.Taiga]: COLD, [Biome.Mountain]: COLD, [Biome.Snow]: COLD, [Biome.Ice]: COLD };

export function townGround(t: TribeView, plan: VillagePlan, land: Biome, look: Palette, sharp: boolean, snow = 0): Ground | null {
  if (!plan.town) return null;
  let known = grounds.get(plan);
  if (!known) grounds.set(plan, (known = new Map()));
  const size = sharp ? FINE : COARSE, paving = pavingOf(t), green = gardens(t, plan), ditch = moat(t, plan), modern: Modern | null = t.modern.era >= 11 ? { slab: slabOf(t), soil: groundOf(t), much: urban(t), tar: asphalt(t), parks: green.parks, lawn: t.hall <= 0.02 } : null;
  const kept = `${ditch.length ? `${ditch.length}:${ditch.reduce((n, r) => n + r.length, 0)}` : ''}/${size}/${paving}/${modern ? `${modern.slab[0]}/${modern.much}/${modern.tar}/${green.key}/${modern.lawn}` : ''}`, old = known.get(kept);
  if (old) return whitened(old, plan.town, snow);
  const half = plan.radius + (ditch.length ? 0.37 : 0.13), ground = { canvas: paint(t.id + 1, plan, plan.town, GREENS[land] ?? LUSH, paving, modern, ditch, look, half, ditch.length ? Math.round(size * 1.25) : size), half, key: `${++made}` };
  if (known.size > 3) known.delete(known.keys().next().value!);
  known.set(kept, ground);
  return whitened(ground, plan.town, snow);
}
const winters = new WeakMap<Ground, Ground[]>();
/** Le même sol sous la neige, plus mince dans les rues où l'on marche et sur la place. */
function whitened(ground: Ground, town: TownPlan, snow: number): Ground {
  if (!snow) return ground;
  let known = winters.get(ground);
  if (!known) winters.set(ground, (known = []));
  if (known[snow]) return known[snow];
  const { half } = ground, size = ground.canvas.width, canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, k = size / (2 * half);
  canvas.width = canvas.height = size;
  c.drawImage(ground.canvas, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.setTransform(k, 0, 0, k, size / 2, size / 2);
  (c.fillStyle = `rgba(232,237,244,${snow > 1 ? 0.66 : 0.3})`), c.fillRect(-half, -half, 2 * half, 2 * half);
  for (let n = 0; n < 260; n++) {
    const x = (hash(n, 51) - 0.5) * 2 * half, y = (hash(n, 52) - 0.5) * 2 * half, r = 0.03 + 0.05 * hash(n, 53), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(242,245,250,${snow > 1 ? 0.6 : 0.4})`), g.addColorStop(1, 'rgba(242,245,250,0)'), (c.fillStyle = g), c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // Les pas ont fait de la boue au milieu des rues.
  c.lineCap = c.lineJoin = 'round', (c.strokeStyle = `rgba(122,112,100,${snow > 1 ? 0.42 : 0.3})`);
  for (const s of town.streets) c.beginPath(), s.pts.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))), (c.lineWidth = s.w[0] * 0.62), c.stroke();
  c.beginPath(), c.arc(town.square.x, town.square.y, town.square.r * 0.7, 0, Math.PI * 2), (c.fillStyle = `rgba(122,112,100,0.26)`), c.fill();
  return (known[snow] = { canvas, half, key: `${ground.key}n${snow}` });
}

function paint(seed: number, plan: VillagePlan, town: TownPlan, greens: Greens, paving: Paving, modern: Modern | null, ditch: [number, number][][], look: Palette, half: number, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!, k = size / (2 * half);
  canvas.width = canvas.height = size;
  c.setTransform(k, 0, 0, k, size / 2, size / 2);
  c.lineCap = c.lineJoin = 'round';
  const u = (n: number, salt: number) => hash(seed * 211 + n, salt);
  // (Des dalles claires : de loin, une grande ville se détache de la campagne, et ses maisons de leur sol.)
  const floor = modern ? toward(modern.slab, [214, 204, 186], 0.45 * modern.much) : [0, 0, 0] as RGB;
  const earth = toward([150, 122, 84], look[Tint.Wall], 0.3), dirt = modern ? toward(earth, modern.slab, 0.35 + 0.65 * modern.much) : earth, trodden = modern ? toward(toward(earth, modern.soil, 0.7), toward(floor, [118, 104, 86], 0.16), 0.9 * modern.much) : toward(dirt, [112, 104, 66], 0.35);
  const stone = modern ? toward(modern.slab, [214, 208, 194], 0.35) : toward(look[Tint.Stone], [196, 184, 160], 0.45);
  const soft = (x: number, y: number, r: number, rgb: RGB, a: number, flat = 0.92) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, css(rgb, a)), g.addColorStop(0.55, css(rgb, a * 0.72)), g.addColorStop(1, css(rgb, 0));
    c.save(), c.translate(x, y), c.scale(1, flat), (c.fillStyle = g), c.beginPath(), c.arc(0, 0, r, 0, Math.PI * 2), c.fill(), c.restore();
  };
  const run = (l: Lane) => {
    // Une courbe par le milieu de chaque pas : aucun angle ne se voit.
    c.beginPath(), c.moveTo(...l.pts[0]);
    for (let n = 1; n + 1 < l.pts.length; n++) c.quadraticCurveTo(...l.pts[n], (l.pts[n][0] + l.pts[n + 1][0]) / 2, (l.pts[n][1] + l.pts[n + 1][1]) / 2);
    c.lineTo(...l.pts[l.pts.length - 1]);
  };

  // L'herbe d'abord, par taches plus ou moins vertes : elle reste partout où personne ne passe.
  for (let n = 0; n < 190; n++) {
    const a = u(n, 20) * 6.283, d = plan.radius * 0.98 * Math.sqrt(u(n, 21)), v = u(n, 22);
    soft(Math.cos(a) * d, Math.sin(a) * d, 0.05 + 0.06 * u(n, 23), greens[v < 0.4 ? 0 : v < 0.75 ? 1 : 2], 0.42, 0.7);
  }
  // Une grande ville est pavée d'un mur à l'autre ; l'herbe n'y pousse plus que dans les jardins.
  if (modern && modern.much > 0.3) {
    for (const h of plan.homes) soft(h.x, h.y, 0.14, floor, 0.96 * modern.much);
    for (const s of town.streets) for (let n = 0; n < s.pts.length; n += 2) soft(...s.pts[n], 0.085, floor, 0.8 * modern.much);
  }
  // La terre foulée autour de ce qui est bâti.
  for (const [n, h] of plan.homes.entries()) soft(h.x, h.y + 0.012, 0.066 + 0.02 * u(n, 1), trodden, 0.8);
  for (const s of town.streets) for (let n = 0; n < s.pts.length; n += 2) soft(...s.pts[n], 0.03 + s.w[0], trodden, 0.4);
  for (const h of Object.values(town.shops)) if (h) soft(h.x, h.y, 0.13, toward(trodden, [92, 82, 66], 0.4), 0.8);
  soft(town.square.x, town.square.y, town.square.r * 1.55, dirt, 0.95), soft(...plan.hall, 0.2 * town.scale, dirt, 0.9);
  // Les dalles, posées en rond autour de la place, un peu plus claires ou plus sombres l'une que l'autre.
  if (modern && modern.much > 0.3) for (const [n, h] of plan.homes.entries()) for (let j = 0; j < 16; j++) {
    const a = u(n * 16 + j, 44) * 6.283, d = 0.03 + 0.075 * Math.sqrt(u(n * 16 + j, 45)), x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d * FLAT, v = u(n * 16 + j, 46);
    block(x, y, 0.012, 0.0085, Math.atan2(y, x) + Math.PI / 2, toward(floor, v < 0.5 ? [112, 100, 84] : [232, 224, 208], 0.34 * Math.abs(v - 0.5) * 2 * modern.much));
  }
  // Le pied du rempart, où l'on patrouille.
  for (const [x, y] of plan.wall) soft(x * 0.975, y * 0.975, 0.055, trodden, 0.5);
  // Des touffes plus vertes dans les coins où personne ne passe.
  for (const [n, z] of town.corners.entries()) soft(z.x, z.y, z.r * 1.25, greens[u(n, 2) < 0.5 ? 0 : 1], 0.6);
  if (town.pen) soft(town.pen.x, town.pen.y, town.pen.r * 1.35, [122, 104, 70], 0.95);

  if (modern) {
    for (const p of modern.parks) park(p);
    if (modern.lawn) park({ x: plan.hall[0], y: plan.hall[1], r: 0.125 * town.scale, pond: false, turns: [Math.PI / 2, 0] });
  }
  // Les rues : un bord sombre, la terre claire au milieu, et les ornières des charrettes.
  const lanes = plan.lanes.slice(town.streets.length), wide = town.streets.filter((s) => s.w[0] >= 0.0205);
  for (const l of lanes) run(l), (c.lineWidth = 0.013), (c.strokeStyle = css(dirt, 0.85)), c.stroke();
  if (modern) avenue();
  else for (const s of town.streets) run(s), (c.lineWidth = s.w[0] + 0.011), (c.strokeStyle = css(toward(dirt, [60, 48, 30], 0.42), 0.75)), c.stroke();
  if (!modern) for (const s of town.streets) run(s), (c.lineWidth = s.w[0]), (c.strokeStyle = css(toward(dirt, [226, 200, 150], s.w[0] >= 0.0205 ? 0.34 : 0.2))), c.stroke();
  if (!modern) for (const s of wide) {
    run(s), (c.lineWidth = s.w[0] * 0.56), (c.strokeStyle = css(toward(dirt, [60, 48, 30], 0.3), 0.55)), c.stroke();
    run(s), (c.lineWidth = s.w[0] * 0.4), (c.strokeStyle = css(toward(dirt, [226, 200, 150], 0.34))), c.stroke();
  }
  // Des dalles posées au bord des grandes rues : là où l'on marche quand il pleut.
  if (paving !== 'terre' && !modern) for (const [n, s] of wide.entries())
    for (let j = 1; j < s.pts.length; j++) {
      const [ax, ay] = s.pts[j - 1], [bx, by] = s.pts[j], a = Math.atan2(by - ay, bx - ax);
      for (const side of [-1, 1]) for (const f of [0.2, 0.7]) {
        if (u(n * 97 + j * 5 + side, 3 + f * 10) < 0.25) continue;
        const x = ax + (bx - ax) * f - Math.sin(a) * side * s.w[0] * 0.44, y = ay + (by - ay) * f + Math.cos(a) * side * s.w[0] * 0.44;
        block(x, y, 0.0065, 0.0045, a, toward(stone, [90, 84, 74], 0.35 * u(n * 31 + j + side, 4)));
      }
    }
  /** Un jardin public : sa haie, sa pelouse, ses allées de gravier, parfois un bassin. */
  function park({ x, y, r, pond, turns }: Park): void {
    const oval = (q: number) => (c.beginPath(), c.ellipse(x, y, q, q * FLAT, 0, 0, Math.PI * 2));
    oval(r), (c.fillStyle = css([66, 88, 42])), c.fill(), oval(r - 0.006), (c.fillStyle = css(greens[0])), c.fill();
    c.save(), oval(r - 0.006), c.clip();
    for (let n = 0; n < 26; n++) soft(x + (u(n, 40) - 0.5) * 2 * r, y + (u(n, 41) - 0.5) * 2 * r, 0.02, greens[n % 2 ? 1 : 0], 0.5);
    c.restore();
    for (const b of turns) {
      c.beginPath(), c.moveTo(x - Math.cos(b) * r, y - Math.sin(b) * r * FLAT), c.quadraticCurveTo(x + 0.014, y - 0.01, x + Math.cos(b) * r, y + Math.sin(b) * r * FLAT);
      (c.lineWidth = 0.014), (c.strokeStyle = css([150, 134, 100])), c.stroke(), (c.lineWidth = 0.0105), (c.strokeStyle = css([208, 194, 160])), c.stroke();
    }
    if (pond) c.beginPath(), c.ellipse(x + 0.18 * r, y + 0.1 * r, 0.4 * r, 0.28 * r, 0, 0, Math.PI * 2), (c.lineWidth = 0.006), (c.strokeStyle = css([196, 188, 168])), c.stroke(), (c.fillStyle = css([72, 122, 146])), c.fill();
  }
  /** Les rues d'une ville moderne : un trottoir clair de chaque côté, et entre les deux des pavés, puis du goudron. */
  function avenue(): void {
    const { tar, slab } = modern!, walk = toward(slab, [226, 220, 206], 0.55), road: RGB = tar ? [82, 82, 87] : toward(slab, [96, 84, 70], 0.55), big = (s: Lane) => s.w[0] >= 0.0205;
    c.lineCap = 'butt';
    for (const s of town.streets) run(s), (c.lineWidth = s.w[0] + (big(s) ? 0.022 : 0.014)), (c.strokeStyle = css(toward(walk, [70, 64, 56], 0.55), 0.9)), c.stroke();
    for (const s of town.streets) run(s), (c.lineWidth = s.w[0] + (big(s) ? 0.0185 : 0.011)), (c.strokeStyle = css(walk)), c.stroke();
    c.lineCap = 'round';
    for (const s of town.streets) run(s), (c.lineWidth = s.w[0] + 0.0015), (c.strokeStyle = css(toward(road, [40, 38, 38], 0.35))), c.stroke();
    for (const s of town.streets) run(s), (c.lineWidth = s.w[0] - 0.0015), (c.strokeStyle = css(road)), c.stroke();
    if (tar) {
      c.setLineDash([0.018, 0.02]), (c.lineCap = 'butt'), (c.lineWidth = 0.0028), (c.strokeStyle = css([226, 218, 196], 0.85));
      for (const s of town.streets) if (big(s)) run(s), c.stroke();
      c.setLineDash([]), (c.lineCap = 'round');
      return;
    }
    // Des pavés en rangs, d'un trottoir à l'autre.
    for (const [n, s] of town.streets.entries())
      for (let j = 1; j < s.pts.length; j++) {
        const [ax, ay] = s.pts[j - 1], [bx, by] = s.pts[j], l = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), across = Math.max(2, Math.round(s.w[0] / 0.0062)), along = Math.round(l / 0.0078);
        for (let i = 0; i < along; i++) for (let q = 0; q < across; q++) {
          const f = (i + (q % 2) * 0.5) / along, off = ((q + 0.5) / across - 0.5) * s.w[0] * 0.96, v = u(n * 977 + j * 61 + i * 7 + q, 42);
          (c.fillStyle = css(toward(road, v < 0.5 ? [190, 180, 160] : [78, 70, 62], 0.28 * Math.abs(v - 0.5) * 2))), c.save(), c.translate(ax + (bx - ax) * f - Math.sin(a) * off, ay + (by - ay) * f + Math.cos(a) * off), c.rotate(a), c.fillRect(-0.0033, -0.0025, 0.0066, 0.005), c.restore();
        }
      }
  }
  function block(x: number, y: number, w: number, h: number, a: number, rgb: RGB): void {
    c.save(), c.translate(x, y), c.rotate(a);
    (c.fillStyle = css(toward(rgb, [40, 34, 26], 0.55), 0.8)), c.fillRect(-w - 0.0007, -h - 0.0003, 2 * w + 0.0014, 2 * h + 0.0016);
    (c.fillStyle = css(rgb)), c.fillRect(-w, -h, 2 * w, 2 * h - 0.0006);
    c.restore();
  }

  const [hx, hy] = plan.hall, R0 = town.square.r;
  if (paving === 'terre') {
    // Une aire battue par les pas, plus claire au milieu ; le foyer dans son cercle de pierres, et le sentier jusqu'au lieu des ancêtres.
    const light = toward(dirt, [222, 196, 148], 0.5);
    for (let n = 0; n < 5; n++) soft((hx * n) / 5, (hy * n) / 5, 0.045, light, 0.5);
    soft(0, 0, R0 * 1.2, light, 0.85), soft(0, 0, R0 * 0.5, [92, 78, 62], 0.5);
    for (let n = 0; n < 60; n++) {
      const a = u(n, 30) * 6.283, d = R0 * (0.35 + 0.75 * u(n, 31));
      (c.strokeStyle = css(toward(dirt, [70, 54, 34], 0.5), 0.35)), (c.lineWidth = 0.0016), c.beginPath(), c.arc(0, 0, d, a, a + 0.25 + 0.4 * u(n, 32)), c.stroke();
    }
    for (let n = 0; n < 11; n++) block(Math.cos(n * 0.571) * 0.034, Math.sin(n * 0.571) * 0.031, 0.0062, 0.005, n * 0.571, toward(stone, [96, 88, 76], 0.5 * u(n, 33)));
  } else if (paving === 'pavés') {
    // Le parvis du temple, puis la place : des pavés en cercles autour du foyer, comme on les pose quand on part du milieu.
    const steps = Math.round((Math.abs(hy) - town.square.r * 0.8) / 0.016);
    for (let j = 0; j < steps; j++)
      for (let i = -3; i <= 3; i++) {
        const f = j / Math.max(1, steps - 1);
        block(hx * f + i * 0.0172 + (j % 2) * 0.004, hy * f * 0.98 - (1 - f) * town.square.r * 0.78, 0.0079, 0.0072, 0, toward(stone, u(j * 9 + i, 5) < 0.5 ? [224, 214, 192] : [132, 124, 110], 0.34 * u(j * 9 + i, 6)));
      }
    const edge = (a: number) => town.square.r * (0.94 + 0.045 * Math.sin(3 * a + seed) + 0.03 * Math.sin(5 * a + seed * 2));
    c.beginPath();
    for (let n = 0; n <= 60; n++) c.lineTo(Math.cos((n / 60) * Math.PI * 2) * (edge((n / 60) * Math.PI * 2) + 0.004), Math.sin((n / 60) * Math.PI * 2) * (edge((n / 60) * Math.PI * 2) + 0.004));
    (c.fillStyle = css(toward(stone, [58, 48, 34], 0.62))), c.fill();
    for (let r = 0.03, ring = 0; r < town.square.r * 1.02; r += 0.0098, ring++) {
      const n = Math.max(6, Math.round((Math.PI * 2 * r) / 0.0145)), turn = u(ring, 7) * 6.28;
      for (let j = 0; j < n; j++) {
        const a = turn + (j / n) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (r > edge(a) - 0.003) continue;
        const v = u(ring * 131 + j, 8), rgb = toward(stone, v < 0.5 ? [226, 214, 190] : [116, 108, 96], 0.42 * Math.abs(v - 0.5) * 2);
        block(x, y, (Math.PI * r) / n - 0.0009, 0.0041, a + Math.PI / 2, ring % 4 === 3 ? toward(rgb, [150, 96, 66], 0.32) : rgb);
      }
    }
  } else {
    // Des dalles d'équerre, deux tons en damier, un bord de pierre blanche et des rayons vers les grandes rues : on dessine la place avant de la bâtir.
    const s = 0.0135, white = toward(stone, [236, 226, 204], 0.62), grey = toward(stone, [122, 112, 100], 0.5), lean = 0.12 * (u(0, 34) - 0.5), cos = Math.cos(lean), sin = Math.sin(lean);
    const walk = Math.max(1, Math.round((Math.abs(hy) - R0 * 0.8) / s));
    for (let j = 0; j < walk; j++) for (let i = -4; i <= 4; i++) block(hx * (j / walk) + i * s, -(R0 * 0.8 + j * s), s * 0.46, s * 0.46, 0, Math.abs(i) === 4 ? white : (i + j) % 2 ? grey : toward(stone, white, 0.4 * u(j * 9 + i, 6)));
    c.beginPath(), c.arc(0, 0, R0 * 1.05, 0, Math.PI * 2), (c.fillStyle = css(toward(stone, [58, 48, 34], 0.55))), c.fill();
    const many = Math.ceil(R0 / s);
    for (let j = -many; j <= many; j++)
      for (let i = -many; i <= many; i++) {
        const x = (i * cos - j * sin) * s, y = (i * sin + j * cos) * s, d = Math.hypot(x, y);
        if (d > R0 * 0.97) continue;
        const band = Math.abs(d - R0 * 0.62) < s * 0.55, cross = i === 0 || j === 0;
        block(x, y, s * 0.465, s * 0.465, lean, band || cross ? white : toward((i + j) % 2 ? stone : grey, [90, 82, 72], 0.25 * u(j * 71 + i, 8)));
      }
    for (let n = 0, all = Math.round((Math.PI * 2 * R0) / 0.017); n < all; n++) block(Math.cos((n / all) * 6.283) * R0, Math.sin((n / all) * 6.283) * R0, 0.0072, 0.0046, (n / all) * 6.283 + Math.PI / 2, white);
  }

  // Le fossé en étoile : le talus d'herbe, la berge de pierre, l'eau sombre au bord et claire au milieu.
  const water = toward([72, 122, 146], greens[0], 0.12);
  c.lineJoin = 'miter', c.lineCap = 'butt';
  for (const [w, rgb, a] of [[0.118, greens[0], 0.85], [0.1, toward(greens[0], [50, 60, 30], 0.35), 0.9], [0.078, toward(stone, [78, 70, 58], 0.4), 1], [0.066, toward(water, [26, 44, 58], 0.5), 1], [0.052, water, 1], [0.014, toward(water, [190, 214, 216], 0.35), 0.5]] as const)
    for (const r of ditch) c.beginPath(), r.forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y))), (c.lineWidth = w), (c.strokeStyle = css(rgb, a)), c.stroke();
  c.lineJoin = c.lineCap = 'round';

  // La cour des réserves : gravier et paille, un bord de pierres plates, et les planches où roulent les brouettes.
  const { x: yx, y: yy, r: yr } = town.yard;
  c.save(), c.translate(yx, yy), c.beginPath(), c.roundRect(-yr * 1.08, -yr * 0.9, yr * 2.16, yr * 1.98, 0.03);
  (c.fillStyle = css(toward(dirt, [188, 172, 138], 0.42))), c.fill(), (c.lineWidth = 0.007), (c.strokeStyle = css(toward(stone, [70, 60, 44], 0.35), 0.9)), c.stroke(), c.clip();
  for (let n = 0; n < 420; n++) {
    const x = (u(n, 9) - 0.5) * yr * 2.2, y = (u(n, 10) - 0.45) * yr * 2.1, v = u(n, 11);
    if (v < 0.75) (c.fillStyle = css(v < 0.4 ? [112, 98, 74] : [206, 194, 166], 0.55)), c.fillRect(x, y, 0.0026, 0.002);
    else (c.strokeStyle = css([222, 184, 96], 0.7)), (c.lineWidth = 0.0012), c.beginPath(), c.moveTo(x, y), c.lineTo(x + 0.008 * Math.cos(v * 40), y + 0.008 * Math.sin(v * 40)), c.stroke();
  }
  c.restore();

  // La suie devant les feux, l'eau devant les cuves.
  for (const s of ['forge', 'fonderie', 'potier'] as const) if (town.shops[s]) soft(town.shops[s]!.x + 0.03 * Math.sin(town.shops[s]!.rot), town.shops[s]!.y + 0.04 * Math.cos(town.shops[s]!.rot), 0.06, [52, 44, 36], 0.55);
  if (town.shops.tannerie) soft(town.shops.tannerie.x, town.shops.tannerie.y + 0.02, 0.05, [84, 68, 52], 0.6);
  // Des cailloux et de l'herbe un peu partout : rien n'est jamais tout à fait net.
  for (let n = 0; n < 2600; n++) {
    const a = u(n, 12) * 6.283, d = plan.radius * Math.sqrt(u(n, 13)), x = Math.cos(a) * d, y = Math.sin(a) * d * FLAT, v = u(n, 14);
    if (Math.hypot(x, y) < town.square.r) continue;
    c.fillStyle = v < 0.45 ? css([86, 74, 50], 0.28) : v < 0.8 ? css([206, 186, 144], 0.3) : css([92, 116, 52], 0.5);
    c.fillRect(x, y, 0.0022 + 0.002 * v, 0.0018 + 0.001 * v);
  }
  // Un ruisseau garde ses berges : de l'herbe et de la boue au village, un quai de pierre dans une ville pavée.
  const bank = (extra: number, rgb: RGB, a: number) => { for (const r of town.stream) for (let j = 1; j < r.pts.length; j++) c.beginPath(), c.moveTo(...r.pts[j - 1]), c.lineTo(...r.pts[j]), (c.lineWidth = r.w[j] + extra), (c.strokeStyle = css(rgb, a)), c.stroke(); };
  if (paving === 'terre') bank(0.03, greens[0], 0.8), bank(0.012, [96, 82, 56], 0.8);
  else bank(0.026, toward(stone, [70, 62, 48], 0.6), 0.85), bank(0.02, toward(stone, [226, 218, 196], 0.35), 1), bank(0.004, [60, 54, 46], 0.8);
  // La mer et les ruisseaux restent nets.
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = 'rgb(0,0,0)';
  bank(0, [0, 0, 0], 1);
  // (Un petit masque agrandi : le bord se fond dans la plage au lieu d'être coupé net.)
  const many = Math.ceil((2 * half) / 0.016), wet = document.createElement('canvas'), w = wet.getContext('2d')!;
  wet.width = wet.height = many;
  for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) if (!plan.dry(((i + 0.5) / many - 0.5) * 2 * half, ((j + 0.5) / many - 0.5) * 2 * half, 0.006)) w.fillRect(i, j, 1, 1);
  c.imageSmoothingQuality = 'high';
  c.drawImage(wet, -half, -half, 2 * half, 2 * half);
  return canvas;
}
