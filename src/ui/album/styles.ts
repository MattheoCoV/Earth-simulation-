/**
 * Comment chaque époque garde une image : une paroi de grotte, une mosaïque, une gravure, une photographie.
 *
 * On part toujours de la même chose (un morceau de la carte, tel qu'on le voit), et chaque manière la refait point par point.
 * Rien ici ne touche à l'écran ni au monde : des nombres entrent, des nombres sortent (voir develop.worker.ts, qui fait ce travail à part).
 * Ajouter une manière : une fonction, et sa ligne dans STYLES et STYLE_OF.
 */
export interface Print {
  data: Uint8ClampedArray;
  w: number;
  h: number;
}
type Rgb = readonly [number, number, number];

// --- Outils ---

const hash = (x: number, y: number, s: number) => {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Un bruit doux, 0..1. */
function noise(x: number, y: number, s: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  return (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) + (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v;
}
const cloud = (x: number, y: number, s: number) => 0.55 * noise(x, y, s) + 0.3 * noise(2.1 * x, 2.1 * y, s + 1) + 0.15 * noise(4.3 * x, 4.3 * y, s + 2);
/** De fines fentes : là où un bruit passe par son milieu. */
const crack = (x: number, y: number, s: number) => Math.max(0, 1 - Math.abs(cloud(x, y, s) - 0.5) * 60);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lum = (d: Uint8ClampedArray, k: number) => 0.3 * d[k] + 0.59 * d[k + 1] + 0.11 * d[k + 2];

function luminance({ data, w, h }: Print): Float32Array {
  const out = new Float32Array(w * h);
  for (let n = 0; n < out.length; n++) out[n] = lum(data, n * 4);
  return out;
}
/** La moyenne autour de chaque point, dans un carré. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const mid = new Float32Array(w * h), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let x = -r; x <= r; x++) sum += src[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) (mid[y * w + x] = sum / (2 * r + 1)), (sum += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]);
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += mid[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) (out[y * w + x] = sum / (2 * r + 1)), (sum += mid[Math.min(h - 1, y + r + 1) * w + x] - mid[Math.max(0, y - r) * w + x]);
  }
  return out;
}
/** Le contour des choses. */
function edges(L: Float32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const n = y * w + x, gx = L[n + 1 - w] + 2 * L[n + 1] + L[n + 1 + w] - L[n - 1 - w] - 2 * L[n - 1] - L[n - 1 + w], gy = L[n + w - 1] + 2 * L[n + w] + L[n + w + 1] - L[n - w - 1] - 2 * L[n - w] - L[n - w + 1];
      out[n] = Math.abs(gx) + Math.abs(gy);
    }
  return out;
}
/** Des coups de pinceau : chaque point prend la couleur du plus calme des quatre carrés qui l'entourent. */
function brush(p: Print, r: number): void {
  const { data, w, h } = p, W = w + 1, sums = [0, 1, 2, 3, 4].map(() => new Float64Array(W * (h + 1)));
  for (let y = 0; y < h; y++) {
    const row = [0, 0, 0, 0, 0];
    for (let x = 0; x < w; x++) {
      const k = (y * w + x) * 4, l = lum(data, k), v = [data[k], data[k + 1], data[k + 2], l, l * l];
      for (let c = 0; c < 5; c++) (row[c] += v[c]), (sums[c][(y + 1) * W + x + 1] = sums[c][y * W + x + 1] + row[c]);
    }
  }
  const box = (c: number, x0: number, y0: number, x1: number, y1: number) => sums[c][y1 * W + x1] - sums[c][y0 * W + x1] - sums[c][y1 * W + x0] + sums[c][y0 * W + x0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let least = Infinity, bx = 0, by = 0, cx = 0, cy = 0;
      for (let q = 0; q < 4; q++) {
        const x0 = Math.max(0, q & 1 ? x : x - r), y0 = Math.max(0, q & 2 ? y : y - r), x1 = Math.min(w, (q & 1 ? x + r : x) + 1), y1 = Math.min(h, (q & 2 ? y + r : y) + 1), n = (x1 - x0) * (y1 - y0);
        const m = box(3, x0, y0, x1, y1) / n, spread = box(4, x0, y0, x1, y1) / n - m * m;
        if (spread < least) (least = spread), (bx = x0), (by = y0), (cx = x1), (cy = y1);
      }
      const n = (cx - bx) * (cy - by), k = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[k + c] = box(c, bx, by, cx, cy) / n;
    }
}
const mix = (d: Uint8ClampedArray, k: number, [r, g, b]: Rgb, a: number) => {
  d[k] += (r - d[k]) * a;
  d[k + 1] += (g - d[k + 1]) * a;
  d[k + 2] += (b - d[k + 2]) * a;
};
const put = (d: Uint8ClampedArray, k: number, c: Rgb, f = 1) => {
  d[k] = c[0] * f;
  d[k + 1] = c[1] * f;
  d[k + 2] = c[2] * f;
};
/** Plus ou moins de couleur (1 : pareil). */
function saturate(d: Uint8ClampedArray, k: number, by: number): void {
  const l = lum(d, k);
  for (let c = 0; c < 3; c++) d[k + c] = l + (d[k + c] - l) * by;
}
/** Distance au bord de l'image, en points. */
const rim = (x: number, y: number, w: number, h: number) => Math.min(x, y, w - 1 - x, h - 1 - y);
/** 0 au centre, 1 dans les coins. */
const corner = (x: number, y: number, w: number, h: number) => ((x / w - 0.5) ** 2 + (y / h - 0.5) ** 2) * 2;
/** Refait chaque point. */
function each(p: Print, f: (k: number, x: number, y: number, n: number) => void): void {
  for (let y = 0, n = 0; y < p.h; y++) for (let x = 0; x < p.w; x++, n++) f(n * 4, x, y, n);
}

// --- Les manières ---

/** Du charbon et de l'ocre sur la pierre : on ne peint que ce qui se détache. */
function cave(p: Print, s: number): void {
  const { data: d, w, h } = p, L = luminance(p), soft = blur(L, w, h, 2), wide = blur(L, w, h, 22), line = edges(soft, w, h);
  each(p, (k, x, y, n) => {
    const [r, g, b] = [d[k], d[k + 1], d[k + 2]], rock = 0.72 + 0.5 * cloud(x / 70, y / 55, s) + 0.1 * (hash(x, y, s) - 0.5);
    const worn = 0.45 + 0.75 * noise(x / 3, y / 3, s + 9) * (0.6 + 0.8 * noise(x / 40, y / 40, s + 5)), dark = soft[n] - wide[n];
    const leafy = g > r + 6;
    put(d, k, [204, 172, 132], rock);
    if (b > r + 12 && b > g) mix(d, k, [226, 214, 192], 0.4 * worn);
    else if (leafy) mix(d, k, [168, 104, 48], 0.42 * worn);
    if (dark < -10) mix(d, k, [58, 40, 32], clamp((-dark - 10) / 34) * (leafy ? 0.7 : 1) * worn);
    // (Le blanc de craie est rare : on le garde pour les gens et les maisons, jamais pour les arbres.)
    else if (dark > 10) mix(d, k, leafy ? [196, 134, 66] : r > b + 24 ? [162, 62, 34] : [238, 224, 198], clamp((dark - 10) / 34) * 0.85 * worn);
    mix(d, k, [40, 28, 24], clamp((line[n] - 34) / 90) * 0.8 * clamp(worn + 0.15));
    mix(d, k, [92, 70, 50], 0.6 * crack(x / 95, y / 60, s + 20));
    mix(d, k, [60, 44, 34], 0.55 * smooth(clamp(corner(x, y, w, h) * 1.25 - 0.2)));
  });
}

/** Le flanc d'une jarre : trois terres, et une frise que l'on trace en faisant tourner le tour. */
function pottery(p: Print, s: number): void {
  brush(p, 3);
  const { data: d, w, h } = p, L = luminance(p), wide = blur(L, w, h, 30), line = edges(blur(L, w, h, 1), w, h), band = Math.round(h * 0.085);
  each(p, (k, x, y, n) => {
    const v = L[n] - wide[n] + 10 * (noise(x / 5, y / 5, s) - 0.5), round = 1 - 0.55 * Math.abs(x / w - 0.5) ** 2 * 4;
    const clay: Rgb = v < -9 ? [54, 34, 28] : v > 11 ? [236, 214, 176] : [188, 100, 60];
    put(d, k, clay, (0.93 + 0.14 * noise(x / 26, y / 3, s + 3)) * round);
    mix(d, k, [44, 28, 24], clamp((line[n] - 60) / 60) * 0.75 * round);
    const edge = Math.min(y, h - 1 - y);
    if (edge < band) {
      const t = edge / band, zig = Math.abs(((x / band) % 1) - 0.5) * 2, on = t < 0.12 || t > 0.88 || (zig > t && t > 0.2 && t < 0.8);
      put(d, k, on ? [54, 34, 28] : [226, 196, 150], (0.94 + 0.1 * noise(x / 20, y / 3, s + 4)) * round);
    }
    mix(d, k, [60, 38, 28], 0.7 * crack(x / 120, y / 90, s + 7));
  });
}

/** Des couleurs de pierre broyée, posées sur le plâtre encore humide ; le temps en a fait tomber des morceaux. */
function fresco(p: Print, s: number): void {
  brush(p, 4);
  const { data: d, w, h } = p, line = edges(blur(luminance(p), w, h, 1), w, h);
  const EARTHS: Rgb[] = [[228, 208, 170], [180, 78, 46], [214, 160, 66], [58, 106, 142], [96, 132, 88], [62, 44, 36], [150, 108, 74]];
  each(p, (k, x, y, n) => {
    let best = EARTHS[0], least = Infinity;
    for (const c of EARTHS) {
      const far = (c[0] - d[k]) ** 2 + (c[1] - d[k + 1]) ** 2 + (c[2] - d[k + 2]) ** 2;
      if (far < least) (least = far), (best = c);
    }
    saturate(d, k, 1.25);
    mix(d, k, best, 0.55);
    mix(d, k, [70, 42, 32], clamp((line[n] - 40) / 80) * 0.7);
    mix(d, k, [230, 212, 180], 0.06 + 0.26 * cloud(x / 34, y / 34, s));
    const lost = cloud(x / 60, y / 46, s + 11) + 0.35 * corner(x, y, w, h);
    if (lost > 0.84) put(d, k, [206, 188, 156], 0.9 + 0.14 * noise(x / 4, y / 4, s + 2));
    else if (lost > 0.822) mix(d, k, [120, 92, 68], 0.6);
    mix(d, k, [126, 98, 74], 0.6 * crack(x / 110, y / 80, s + 7));
  });
}

/** De petits carreaux de pierre et de verre, jamais tout à fait droits. */
function mosaic(p: Print, s: number): void {
  const { data: d, w, h } = p, src = d.slice(), size = Math.max(5, Math.round(w / 105)), cols = Math.ceil(w / size), rows = Math.ceil(h / size);
  each(p, (k) => put(d, k, [112, 98, 80]));
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const x0 = i * size, y0 = j * size, sum = [0, 0, 0];
      let n = 0;
      for (let y = y0; y < Math.min(h, y0 + size); y++) for (let x = x0; x < Math.min(w, x0 + size); x++, n++) for (let c = 0; c < 3; c++) sum[c] += src[(y * w + x) * 4 + c];
      const ring = Math.min(i, j, cols - 1 - i, rows - 1 - j), tone = 0.88 + 0.24 * hash(i, j, s);
      let c: Rgb = [sum[0] / n, sum[1] / n, sum[2] / n];
      const l = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
      // (Peu de pierres différentes : les couleurs se rangent par marches.)
      c = c.map((v) => Math.round((l + (v - l) * 1.45 + 12) / 22) * 22) as unknown as Rgb;
      if (ring === 0) c = [232, 222, 200];
      else if (ring === 1) c = (i + j) % 4 < 2 ? [44, 40, 42] : [170, 66, 44];
      else if (ring === 2) c = [232, 222, 200];
      const ox = (hash(i, j, s + 1) - 0.5) * 1.2, oy = (hash(i, j, s + 2) - 0.5) * 1.2, turn = (hash(i, j, s + 3) - 0.5) * 0.35, half = size / 2 - 0.55;
      for (let y = Math.max(0, y0 - 1); y < Math.min(h, y0 + size + 1); y++)
        for (let x = Math.max(0, x0 - 1); x < Math.min(w, x0 + size + 1); x++) {
          const u = x - x0 - size / 2 + 0.5 - ox, v = y - y0 - size / 2 + 0.5 - oy, a = u + v * turn, b = v - u * turn;
          if (Math.abs(a) > half || Math.abs(b) > half) continue;
          put(d, (y * w + x) * 4, c, tone * (1 + 0.09 * (-a - b) / size) + 0.05 * (hash(x, y, s) - 0.5));
        }
    }
}

/** Une page de parchemin : des couleurs franches, un trait d'encre, et de l'or tout autour. */
function illumination(p: Print, s: number): void {
  brush(p, 3);
  const { data: d, w, h } = p, line = edges(blur(luminance(p), w, h, 1), w, h), band = Math.round(h * 0.075);
  each(p, (k, x, y, n) => {
    const edge = rim(x, y, w, h);
    if (edge < band) {
      const t = edge / band, vine = Math.sin((x + y) / 9) * 0.22 + 0.5, leaf = Math.hypot(((x + y) % 28) - 14, (t - 0.5) * band * 1.6) < 4.4;
      if (t < 0.1 || t > 0.9) put(d, k, [70, 40, 34]);
      else if (leaf) put(d, k, Math.floor((x + y) / 28) % 2 ? [168, 46, 44] : [46, 84, 150]);
      else if (Math.abs(t - vine) < 0.07) put(d, k, [96, 62, 24]);
      else put(d, k, [216, 172, 72], 0.86 + 0.3 * noise(x / 7, y / 7, s) + 0.12 * Math.sin((x - y) / 26));
      return;
    }
    saturate(d, k, 1.5);
    for (let c = 0; c < 3; c++) d[k + c] = Math.round((d[k + c] + 14) / 34) * 34;
    mix(d, k, [238, 222, 186], 0.16 + 0.12 * cloud(x / 40, y / 40, s));
    mix(d, k, [44, 28, 30], clamp((line[n] - 42) / 60) * 0.85);
  });
}

/** Une huile sur toile, son vernis jauni et ses craquelures. */
function oil(p: Print, s: number): void {
  brush(p, 3);
  const { data: d, w, h } = p;
  each(p, (k, x, y) => {
    saturate(d, k, 1.18);
    const l = lum(d, k) / 255, weave = 1 + 0.035 * (((x >> 1) + (y >> 1)) % 2 ? 1 : -1), stroke = 1 + 0.13 * (noise((x + y) / 9, (x - y) / 3, s) - 0.5);
    const shade = (1 + 0.32 * smooth(l)) * weave * stroke * (1 - 0.5 * smooth(clamp(corner(x, y, w, h) * 1.2 - 0.1)));
    put(d, k, [d[k] * 1.05 + 6, d[k + 1] * 0.98 + 2, d[k + 2] * 0.8], shade);
    mix(d, k, [52, 36, 24], 0.2 * crack(x / 44, y / 44, s + 7));
  });
}

/** Des traits de burin, plus serrés là où il fait sombre. En couleurs, un peu d'aquarelle par-dessus. */
function engraving(p: Print, s: number, tint = 0): void {
  const { data: d, w, h } = p, L = luminance(p), line = edges(L, w, h), wide = blur(L, w, h, 26), src = tint ? { data: d.slice(), w, h } : null;
  if (src) brush(src, 4);
  each(p, (k, x, y, n) => {
    const tone = clamp(0.62 + (L[n] - wide[n]) / 90 + (wide[n] - 110) / 420), wave = 0.7 * noise(x / 24, y / 24, s) * 3;
    const hatch = (u: number, gap: number, from: number) => clamp(((from - tone) / from) * 1.7 - Math.abs((((u + wave) / gap) % 1) - 0.5) * 2 + 0.25) * (tone < from ? 1 : 0);
    const ink = Math.max(hatch(x + y + 2 * h, 4.2, 0.72), hatch(x - y + 4 * h, 4.2, 0.46), hatch(y + 2 * h, 3, 0.26), clamp((line[n] - 74) / 110) * 0.9);
    put(d, k, [240, 229, 204], 0.95 + 0.08 * cloud(x / 50, y / 50, s));
    if (src) {
      saturate(src.data, k, 1.35);
      for (let c = 0; c < 3; c++) d[k + c] *= 1 - tint * (1 - src.data[k + c] / 235);
    }
    mix(d, k, [46, 34, 28], 0.88 * ink);
    const edge = rim(x, y, w, h);
    if (edge < 9) put(d, k, [240, 229, 204], 0.94 + 0.06 * cloud(x / 50, y / 50, s));
    else if (edge === 9 || edge === 12) mix(d, k, [46, 34, 28], 0.8);
  });
}

const grain = (x: number, y: number, s: number) => hash(x, y, s) + 0.5 * hash(x >> 1, y >> 1, s + 1) - 0.75;
/** Les premières photographies : il fallait rester sans bouger, et les bords n'ont jamais été nets. */
function sepia(p: Print, s: number): void {
  const { data: d, w, h } = p, L = luminance(p), soft = blur(L, w, h, 2);
  each(p, (k, x, y, n) => {
    const far = smooth(clamp(corner(x, y, w, h) * 1.6 - 0.12)), l = L[n] * (1 - far) + soft[n] * far, v = clamp(Math.max(0, (l - 26) / 190) ** 0.9 + 0.09 * grain(x, y, s)) * (1 - 0.62 * far);
    put(d, k, [58 + 186 * v, 38 + 178 * v, 24 + 148 * v]);
    mix(d, k, [236, 216, 178], 0.55 * smooth(clamp(cloud(x / 38, y / 38, s + 4) * 3.2 - 2.3)));
    // Une rayure ou deux dans le verre.
    for (let q = 0; q < 3; q++) if (Math.abs(x - w * hash(q, 1, s) - (y - h / 2) * 0.12 * (hash(q, 2, s) - 0.5) * 4) < 0.6 && noise(y / 20, q, s) > 0.42) mix(d, k, [240, 226, 196], 0.5);
    if (rim(x, y, w, h) < 10) put(d, k, [226, 208, 172], 0.95 + 0.08 * cloud(x / 30, y / 30, s));
  });
}
/** Le noir et blanc des journaux, dans son cadre de papier. */
function silver(p: Print, s: number): void {
  const { data: d, w, h } = p, L = luminance(p);
  each(p, (k, x, y, n) => {
    const v = clamp((L[n] - 22) / 200), t = smooth(v) * 0.75 + v * 0.25 + 0.12 * grain(x, y, s), l = 255 * clamp(t * (1 - 0.3 * smooth(clamp(corner(x, y, w, h) * 1.3 - 0.2))));
    put(d, k, [l * 0.98 + 4, l * 0.97 + 4, l * 0.94 + 6]);
    // (Le bord dentelé des tirages de poche.)
    const edge = rim(x, y, w, h), tooth = 2.2 + 1.6 * Math.sin((edge === x || edge === w - 1 - x ? y : x) * 0.9);
    if (edge < tooth) put(d, k, [38, 32, 26]);
    else if (edge < 13) put(d, k, [240, 236, 226]);
  });
}
/** Une pellicule en couleurs, qui a pris le soleil dans un tiroir. */
function film(p: Print, s: number): void {
  const { data: d, w, h } = p, foot = Math.round(h * 0.13);
  each(p, (k, x, y) => {
    saturate(d, k, 1.22);
    const leak = 0.34 * smooth(clamp(1 - Math.hypot(x - w * 0.98, y - h * (0.2 + 0.5 * hash(1, 1, s))) / (w * 0.34))), g = 9 * grain(x, y, s);
    put(d, k, [30 + d[k] * 0.93 + g, 22 + d[k + 1] * 0.87 + g, 30 + d[k + 2] * 0.74 + g], 1 - 0.22 * corner(x, y, w, h));
    mix(d, k, [255, 146, 62], leak);
    if (Math.min(x, y, w - 1 - x) < 12 || h - 1 - y < foot) put(d, k, [244, 240, 230], 0.985 + 0.02 * noise(x / 9, y / 9, s));
  });
}
/** Une image d'écran : nette, et un peu trop belle. */
function pixels(p: Print, _s: number): void {
  const { data: d, w, h } = p, src = d.slice();
  each(p, (k, x, y) => {
    if (x && y && x < w - 1 && y < h - 1) for (let c = 0; c < 3; c++) d[k + c] = src[k + c] * 1.9 - (src[k + c - 4] + src[k + c + 4] + src[k + c - 4 * w] + src[k + c + 4 * w]) * 0.225;
    saturate(d, k, 1.25);
    for (let c = 0; c < 3; c++) d[k + c] = 255 * smooth(clamp(d[k + c] / 255)) * 0.35 + d[k + c] * 0.68;
  });
}

export interface Style {
  /** « Peint sur une paroi, an 34 ». */
  name: string;
  /** Ce que l'on en dit la première fois. */
  how: string;
  make: (p: Print, seed: number) => void;
  /** Se regarde aussi de nuit (les autres manières attendent le jour). */
  night?: boolean;
}
export const STYLES = {
  paroi: { name: 'Peint sur une paroi', how: 'À l’ocre et au charbon, sur la pierre.', make: cave },
  jarre: { name: 'Peint sur une jarre', how: 'Le potier l’a peinte sur le flanc d’une jarre.', make: pottery },
  fresque: { name: 'Fresque', how: 'Peinte sur un mur encore humide.', make: fresco },
  mosaique: { name: 'Mosaïque', how: 'Des milliers de petits cubes de pierre, posés un par un.', make: mosaic },
  enluminure: { name: 'Enluminure', how: 'À la plume et à l’or, dans la marge d’un livre.', make: illumination },
  huile: { name: 'Huile sur toile', how: 'À l’huile, sur la toile, avec de vraies ombres.', make: oil },
  gravure: { name: 'Gravure', how: 'Gravée sur le cuivre, et tirée à cent exemplaires.', make: (p: Print, s: number) => engraving(p, s) },
  aquarelle: { name: 'Gravure coloriée', how: 'Une gravure, relevée de couleurs au pinceau.', make: (p: Print, s: number) => engraving(p, s, 0.85) },
  sepia: { name: 'Photographie sur verre', how: 'Personne ne l’a dessinée : la lumière s’est posée toute seule sur le verre.', make: sepia },
  argent: { name: 'Photographie', how: 'L’appareil tient dans la main, et la rue devient une image.', make: silver, night: true },
  couleur: { name: 'Photographie en couleurs', how: 'Pour la première fois, les couleurs y sont.', make: film, night: true },
  ecran: { name: 'Image numérique', how: 'Plus de papier : rien que des points de lumière.', make: pixels, night: true },
} satisfies Record<string, Style>;
export type StyleId = keyof typeof STYLES;

/** Une manière par âge, du premier campement à l'âge des étoiles. */
export const STYLE_OF: readonly StyleId[] = ['paroi', 'paroi', 'paroi', 'paroi', 'jarre', 'jarre', 'fresque', 'mosaique', 'enluminure', 'huile', 'gravure', 'aquarelle', 'sepia', 'argent', 'couleur', 'ecran', 'ecran'];
export const styleOf = (age: number): StyleId => STYLE_OF[Math.max(0, Math.min(STYLE_OF.length - 1, age))];
