/**
 * Petites images dessinées une seule fois (arbres vus du ciel, buissons, touffes d'herbe, rochers),
 * puis recopiées des milliers de fois sur la carte : bien plus rapide que de tout redessiner.
 * La lumière vient du nord-ouest, comme pour l'ombrage du relief.
 */
export interface Sprite {
  img: HTMLCanvasElement;
  /** Point d'ancrage (centre de la couronne, pied de la touffe…) et rayon de référence, en pixels de l'image. */
  ax: number;
  ay: number;
  unit: number;
}

export type SpriteKind = 'broadleaf' | 'rainforest' | 'dryforest' | 'conifer' | 'acacia' | 'bush' | 'tundra' | 'grass' | 'drygrass' | 'rock';

const SIZE = 64;
type RGB = [number, number, number];

const PALETTE: Record<SpriteKind, RGB[]> = {
  broadleaf: [[62, 104, 52], [74, 116, 56], [54, 94, 48], [86, 122, 60]],
  rainforest: [[32, 86, 40], [42, 100, 44], [28, 76, 36], [52, 108, 46]],
  dryforest: [[92, 116, 54], [104, 122, 60], [84, 106, 50]],
  conifer: [[38, 70, 50], [32, 62, 44], [46, 78, 54]],
  acacia: [[100, 116, 58], [110, 122, 62], [92, 108, 54]],
  bush: [[104, 108, 68], [94, 102, 62], [118, 114, 74]],
  tundra: [[118, 116, 86], [106, 110, 80], [128, 122, 92]],
  grass: [[132, 156, 82], [118, 146, 74], [150, 164, 92]],
  drygrass: [[176, 160, 98], [160, 146, 88], [190, 172, 110]],
  rock: [[132, 126, 118], [114, 110, 104], [148, 142, 132], [102, 98, 94]],
};

const css = (c: RGB, d = 0, a = 1) => `rgba(${clamp(c[0] + d)},${clamp(c[1] + d)},${clamp(c[2] + d)},${a})`;
const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function canvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return [c, c.getContext('2d')!];
}

/** Petit générateur pseudo-aléatoire pour varier les formes. */
function rand(seed: number) {
  let s = seed * 9301 + 49297;
  return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
}

function highlight(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number) {
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x - r * 0.2, y - r * 0.2, r * 1.05);
  g.addColorStop(0, `rgba(255,255,215,${a})`);
  g.addColorStop(0.6, 'rgba(255,255,215,0)');
  g.addColorStop(1, `rgba(0,0,0,${a * 0.6})`);
  c.fillStyle = g;
}

/** Couronne d'arbre feuillu : un amas de boules de feuillage. */
function crown(base: RGB, seed: number, rx = 24, ry = 24, shadow = 6): Sprite {
  const [img, c] = canvas();
  const r = rand(seed);
  const cx = 30, cy = 30;
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.beginPath();
  c.ellipse(cx + shadow, cy + shadow + 1, rx, ry * 0.92, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = css(base, -16);
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  const lumps = 7;
  for (let k = 0; k < lumps; k++) {
    const a = (k / lumps) * Math.PI * 2 + r();
    const d = 0.45 + r() * 0.12;
    c.fillStyle = css(base, (r() - 0.5) * 18);
    c.beginPath();
    c.ellipse(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, rx * (0.46 + r() * 0.12), ry * (0.46 + r() * 0.12), 0, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = css(base, 6);
  c.beginPath();
  c.ellipse(cx - 2, cy - 2, rx * 0.45, ry * 0.45, 0, 0, Math.PI * 2);
  c.fill();
  highlight(c, cx, cy, Math.max(rx, ry), 0.32);
  c.beginPath();
  c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
  return { img, ax: cx, ay: cy, unit: Math.max(rx, ry) };
}

/** Conifère vu du dessus : une étoile sombre aux branches pointues. */
function conifer(base: RGB, seed: number): Sprite {
  const [img, c] = canvas();
  const r = rand(seed);
  const cx = 30, cy = 30, R = 22;
  const star = (ox: number, oy: number, outer: number, inner: number, points: number) => {
    c.beginPath();
    for (let k = 0; k < points * 2; k++) {
      const a = (k / (points * 2)) * Math.PI * 2 + 0.2;
      const rr = k % 2 ? inner : outer * (0.85 + r() * 0.15);
      c.lineTo(ox + Math.cos(a) * rr, oy + Math.sin(a) * rr);
    }
    c.closePath();
  };
  c.fillStyle = 'rgba(0,0,0,0.32)';
  star(cx + 6, cy + 7, R, R * 0.6, 9);
  c.fill();
  c.fillStyle = css(base, -10);
  star(cx, cy, R, R * 0.62, 9);
  c.fill();
  c.fillStyle = css(base, 8);
  star(cx - 1, cy - 1, R * 0.62, R * 0.38, 7);
  c.fill();
  highlight(c, cx, cy, R, 0.28);
  star(cx, cy, R, R * 0.62, 9);
  c.fill();
  return { img, ax: cx, ay: cy, unit: R };
}

/** Touffe d'herbe : quelques brins en éventail. */
function tuft(base: RGB, seed: number): Sprite {
  const [img, c] = canvas();
  const r = rand(seed);
  const x = 32, y = 46;
  c.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k - 3) * 0.22 + (r() - 0.5) * 0.2;
    const len = 14 + r() * 10;
    c.strokeStyle = css(base, (r() - 0.4) * 30);
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x + (k - 3) * 1.5, y);
    c.quadraticCurveTo(x + Math.cos(a) * len * 0.5, y + Math.sin(a) * len * 0.6, x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.stroke();
  }
  return { img, ax: x, ay: y - 8, unit: 12 };
}

/** Rocher : un bloc irrégulier, éclairé en haut à gauche. */
function rock(base: RGB, seed: number): Sprite {
  const [img, c] = canvas();
  const r = rand(seed);
  const cx = 30, cy = 30, R = 18;
  const pts: [number, number][] = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r() * 0.5;
    const rr = R * (0.7 + r() * 0.3);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]);
  }
  const poly = (ox: number, oy: number, k = 1) => {
    c.beginPath();
    for (const [px, py] of pts) c.lineTo(cx + (px - cx) * k + ox, cy + (py - cy) * k + oy);
    c.closePath();
  };
  c.fillStyle = 'rgba(0,0,0,0.3)';
  poly(4, 5);
  c.fill();
  c.fillStyle = css(base, -14);
  poly(0, 0);
  c.fill();
  c.fillStyle = css(base, 10);
  poly(-3, -3, 0.7);
  c.fill();
  c.fillStyle = css(base, 26);
  poly(-5, -5, 0.35);
  c.fill();
  return { img, ax: cx, ay: cy, unit: R };
}

/** Toutes les images, en plusieurs variantes de couleur et de forme. */
export function makeSprites(): Record<SpriteKind, Sprite[]> {
  const out = {} as Record<SpriteKind, Sprite[]>;
  let seed = 1;
  for (const kind of Object.keys(PALETTE) as SpriteKind[]) {
    out[kind] = PALETTE[kind].map((c) => {
      seed++;
      switch (kind) {
        case 'conifer':
          return conifer(c, seed);
        case 'acacia':
          return crown(c, seed, 26, 17, 8);
        case 'grass':
        case 'drygrass':
          return tuft(c, seed);
        case 'rock':
          return rock(c, seed);
        default:
          return crown(c, seed);
      }
    });
  }
  return out;
}
