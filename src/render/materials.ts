import type { Culture, Tradition } from '../society/culture';
import { hash } from '../core/hash';
import { Biome } from '../world/biomes';

/**
 * De quoi sont faits les bâtiments : les textures (chaume, terre crue, rondins, pierre…), peintes par le calcul,
 * et les couleurs que chaque pays donne aux matériaux. Partagé par la carte 2D et la vue en relief.
 */
export enum Mat {
  Plain,
  Thatch,
  Daub,
  Adobe,
  Logs,
  Planks,
  Stone,
  Turf,
  Leaf,
  Hide,
  Felt,
  Sticks,
  /** Ce que l'on fait à la chaîne : la brique cuite, la tôle ondulée, le béton coulé. */
  Brick,
  Sheet,
  Slab,
  /** Une façade percée de fenêtres (le canal alpha dit où est la vitre), un mur tout en verre, des panneaux solaires. */
  Facade,
  Curtain,
  Cells,
  /** Des tuiles ou des ardoises, rang sur rang : ce que devient le chaume dès qu'une ville en a les moyens. */
  Tiles,
  /** Motifs peints : le canal alpha dit où va le pigment. */
  Motif0,
  Motif1,
  Motif2,
  Motif3,
}
export const MAT_COUNT = 23;
/** Les fenêtres d'une façade, pour un carreau de texture : travées et étages. */
export const BAYS = 4, FLOORS = 3;
/** Côté d'une texture, en pixels ; elles se répètent sans raccord visible. */
export const TEX = 128;
/** Valeur de texture qui ne change pas la couleur du matériau (au-dessus : plus clair). */
export const TEX_ONE = 200;

/** Ce que l'on colore dans un bâtiment : chaque face prend une de ces teintes. */
export enum Tint {
  Wall,
  Roof,
  Wood,
  Stone,
  /** Le pigment de la tribu (motifs, portes, poteaux peints). */
  Trim,
  /** Tissus et bannières, à la couleur de la tribu sur la carte. */
  Cloth,
  /** Ouvertures sombres. */
  Dark,
  /** Os, chaux, corde claire. */
  Pale,
  /** Feuilles : la vigne et les jardins. */
  Green,
  /** L'eau dormante d'un fossé. */
  Water,
  /** Les matières des temps modernes, les mêmes partout ou presque. */
  Brick,
  Slate,
  Steel,
  Concrete,
  Glass,
  White,
  Red,
  Yellow,
  Asphalt,
  /** Le cuivre resté longtemps dehors. */
  Copper,
}
export const TINT_COUNT = 20;
export type RGB = [number, number, number];
export type Palette = RGB[];

/** Pigments naturels : ocre rouge, noir de charbon, chaux, ocre jaune, bleu de guède, vert de cuivre. */
export const PIGMENT_COLORS: RGB[] = [[172, 58, 36], [52, 42, 38], [238, 230, 212], [218, 158, 48], [54, 82, 128], [58, 116, 94]];
export const PIGMENT_NAMES = ['à l’ocre rouge', 'au charbon', 'à la chaux', 'à l’ocre jaune', 'au bleu de guède', 'au vert de cuivre'];
export const MOTIF_NAMES = ['chevrons', 'losanges', 'cercles', 'dents de scie'];

/** Terre des murs, paille ou feuilles des toits, bois et pierre de chaque pays. */
const LAND: Partial<Record<Biome, { wall: RGB; straw: RGB; wood: RGB; stone: RGB; grass: RGB }>> = {
  [Biome.Savanna]: { wall: [188, 116, 74], straw: [196, 144, 78], wood: [128, 92, 58], stone: [158, 124, 98], grass: [138, 128, 70] },
  [Biome.TropicalForest]: { wall: [182, 122, 82], straw: [172, 126, 68], wood: [118, 80, 50], stone: [146, 130, 112], grass: [98, 112, 58] },
  [Biome.Rainforest]: { wall: [162, 116, 82], straw: [138, 112, 62], wood: [112, 74, 48], stone: [126, 124, 112], grass: [80, 104, 54] },
  [Biome.TemperateForest]: { wall: [208, 184, 146], straw: [172, 126, 70], wood: [104, 74, 48], stone: [142, 138, 130], grass: [92, 110, 60] },
  [Biome.Grassland]: { wall: [194, 156, 110], straw: [190, 146, 84], wood: [122, 90, 58], stone: [150, 142, 128], grass: [116, 124, 70] },
  [Biome.Shrubland]: { wall: [214, 168, 118], straw: [180, 138, 82], wood: [124, 92, 62], stone: [178, 158, 130], grass: [126, 120, 76] },
  [Biome.Desert]: { wall: [222, 174, 120], straw: [188, 146, 92], wood: [140, 104, 68], stone: [200, 168, 126], grass: [146, 132, 86] },
  [Biome.Taiga]: { wall: [160, 136, 110], straw: [150, 118, 74], wood: [110, 80, 56], stone: [130, 130, 128], grass: [92, 104, 62] },
  [Biome.Tundra]: { wall: [156, 140, 120], straw: [152, 128, 88], wood: [118, 92, 68], stone: [138, 138, 136], grass: [122, 120, 80] },
  [Biome.Mountain]: { wall: [178, 160, 140], straw: [156, 126, 82], wood: [116, 86, 60], stone: [156, 148, 138], grass: [112, 114, 74] },
  [Biome.Beach]: { wall: [218, 190, 148], straw: [182, 142, 88], wood: [130, 98, 66], stone: [176, 164, 142], grass: [128, 128, 80] },
};

const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/**
 * Les couleurs des bâtiments d'une tribu : le pays donne la terre, le bois et la pierre ;
 * la tribu donne son pigment et la couleur de ses tissus.
 */
function palette(culture: Culture, color: RGB, biome: Biome, tiled: boolean): Palette {
  const land = LAND[biome] ?? LAND[Biome.Grassland]!;
  const hide: RGB = [176, 140, 98], felt: RGB = [214, 200, 174];
  const roof = culture.tradition === 'tertre' ? land.grass : culture.tradition === 'feutre' ? mix(felt, hide, 0.18) : culture.tradition === 'pilotis' ? mix(land.straw, land.grass, 0.35) : land.straw;
  const wall = culture.tradition === 'feutre' ? mix(felt, land.wall, 0.25) : culture.tradition === 'pilotis' || culture.tradition === 'tertre' ? mix(land.wood, land.wall, 0.45) : land.wall;
  let trim = PIGMENT_COLORS[culture.pigment];
  // Un pigment trop proche du mur ne se verrait pas : on l'éclaircit ou on l'assombrit.
  const far = Math.abs(trim[0] - wall[0]) + Math.abs(trim[1] - wall[1]) + Math.abs(trim[2] - wall[2]);
  if (far < 110) trim = mix(trim, [40, 30, 26], 0.5);
  const out: Palette = [];
  out[Tint.Wall] = wall;
  // La terre cuite garde la couleur du pays : rouge, plus ou moins brune. Au pays des tertres, on fend de l'ardoise.
  out[Tint.Roof] = !tiled ? roof : culture.tradition === 'tertre' ? mix([98, 104, 110], land.stone, 0.3) : mix([166, 82, 56], land.wall, 0.16);
  out[Tint.Wood] = land.wood;
  out[Tint.Stone] = land.stone;
  out[Tint.Trim] = trim;
  out[Tint.Cloth] = mix(color, [120, 100, 80], 0.15);
  for (const [t, c] of FIXED) out[t] = c;
  return out;
}

/** Les teintes qui ne changent pas d'un peuple à l'autre. */
export const FIXED: [Tint, RGB][] = [
  [Tint.Dark, [34, 24, 18]], [Tint.Pale, [228, 218, 196]], [Tint.Green, [92, 124, 54]], [Tint.Water, [66, 98, 112]],
  [Tint.Brick, [158, 82, 60]], [Tint.Slate, [86, 92, 100]], [Tint.Steel, [128, 134, 140]], [Tint.Concrete, [184, 180, 168]], [Tint.Glass, [84, 116, 134]],
  [Tint.White, [236, 234, 226]], [Tint.Red, [184, 58, 44]], [Tint.Yellow, [226, 176, 62]], [Tint.Asphalt, [74, 72, 72]], [Tint.Copper, [112, 160, 140]],
];

/** Les palettes des toits de tuiles : avec elles, la paille d'une forme devient de la tuile (voir building dans buildings.ts). */
const TILED = new WeakSet<Palette>();
export const isTiled = (p: Palette) => TILED.has(p);

const palettes = new Map<string, Palette>();
/** Les couleurs des bâtiments d'une tribu, gardées d'une image à l'autre ; `tiled` : ceux qui ont un toit de tuiles. */
export function tribePalette(t: { culture: Culture; color: RGB }, biome: Biome, tiled = false): Palette {
  const key = `${tiled ? 'tuiles/' : ''}${t.color.join()}/${t.culture.tradition}/${t.culture.pigment}/${biome}`;
  let c = palettes.get(key);
  if (!c) {
    palettes.set(key, (c = palette(t.culture, t.color, biome, tiled)));
    if (tiled) TILED.add(c);
    HOMELAND.set(c, t.culture.tradition);
  }
  return c;
}

/**
 * Pas deux maisons de la même couleur dans une ville renouvelée : la terre d'une autre fournée, un bois plus jeune, un mur repeint.
 * `tone` choisit la nuance (0 à 5 ; -1 : les couleurs d'origine), `age` ce que le temps a fait (0 : neuf, 1 : à l'abandon).
 */
interface Tone { tiled: RGB; straw: RGB; wall: RGB; much: number }
const ROOFS: Tone[] = [
  { tiled: [188, 90, 56], straw: [206, 162, 96], wall: [172, 130, 88], much: 0.66 },
  { tiled: [148, 72, 54], straw: [184, 138, 78], wall: [222, 202, 166], much: 0.8 },
  { tiled: [214, 134, 82], straw: [214, 176, 112], wall: [140, 102, 70], much: 0.66 },
  { tiled: [104, 82, 78], straw: [160, 126, 82], wall: [204, 158, 104], much: 0.74 },
  { tiled: [190, 142, 96], straw: [192, 156, 104], wall: [230, 216, 188], much: 0.82 },
  { tiled: [206, 104, 58], straw: [174, 128, 70], wall: [156, 114, 76], much: 0.66 },
];
export const TONES = ROOFS.length;
/** Chaque pays a ses nuances : la terre rouge des cases, la chaux et l'ocre des pans de bois, les blancs du désert, l'ardoise du nord. */
const LOCAL: Partial<Record<Tradition, { much: number; tones: Partial<Tone>[] }>> = {
  ronde: { much: 0.62, tones: [{ wall: [186, 108, 66] }, { wall: [212, 176, 132] }, { wall: [158, 92, 62] }, { wall: [204, 142, 88] }, { wall: [222, 196, 156] }, { wall: [174, 122, 82] }] },
  longue: { much: 0.76, tones: [{ wall: [232, 216, 180] }, { wall: [214, 176, 112] }, { wall: [240, 232, 212] }, { wall: [204, 146, 108] }, { wall: [226, 206, 160] }, { wall: [194, 190, 160] }] },
  terrasse: { much: 0.74, tones: [{ wall: [226, 188, 134] }, { wall: [242, 230, 204] }, { wall: [208, 160, 106] }, { wall: [236, 212, 170] }, { wall: [214, 172, 122] }, { wall: [246, 240, 224] }] },
  feutre: { much: 0.62, tones: [
    { wall: [206, 170, 124], straw: [226, 212, 184], tiled: [70, 128, 140] }, { wall: [224, 206, 172], straw: [206, 184, 146], tiled: [190, 104, 66] }, { wall: [192, 146, 102], straw: [236, 228, 208], tiled: [96, 142, 128] },
    { wall: [214, 188, 148], straw: [196, 164, 122], tiled: [206, 176, 122] }, { wall: [230, 216, 188], straw: [218, 198, 162], tiled: [58, 104, 142] }, { wall: [198, 158, 116], straw: [228, 206, 166], tiled: [172, 92, 62] },
  ] },
  tertre: { much: 0.6, tones: [
    { straw: [112, 128, 66], tiled: [92, 98, 106], wall: [150, 124, 96] }, { straw: [132, 136, 74], tiled: [112, 112, 112], wall: [186, 168, 138] }, { straw: [96, 118, 60], tiled: [78, 86, 98], wall: [128, 98, 72] },
    { straw: [146, 140, 82], tiled: [118, 104, 96], wall: [168, 146, 116] }, { straw: [106, 124, 70], tiled: [100, 108, 112], wall: [196, 180, 150] }, { straw: [122, 122, 62], tiled: [86, 92, 90], wall: [140, 112, 84] },
  ] },
};
/** Le pays d'où vient une palette. */
const HOMELAND = new WeakMap<Palette, Tradition>();
const shades = new WeakMap<Palette, Map<number, Palette>>();
export function shade(p: Palette, tone: number, age = 0): Palette {
  const step = Math.round(Math.max(0, Math.min(1, age)) * 4), key = tone * 5 + step;
  let known = shades.get(p);
  if (!known) shades.set(p, (known = new Map()));
  let out = known.get(key);
  if (out) return out;
  const old = step / 4;
  out = [...p];
  if (tone >= 0) {
    const local = LOCAL[HOMELAND.get(p) ?? 'pilotis'], { tiled, straw, wall, much } = { ...ROOFS[tone % TONES], ...local, ...local?.tones[tone % TONES] };
    out[Tint.Roof] = mix(p[Tint.Roof], TILED.has(p) ? tiled : straw, 0.8);
    out[Tint.Wall] = mix(p[Tint.Wall], wall, much);
    out[Tint.Wood] = mix(p[Tint.Wood], [138, 100, 64], 0.45);
  }
  // Le soleil et la pluie : tout tire vers le gris-brun, les tissus aussi.
  if (old) for (const t of [Tint.Roof, Tint.Wall, Tint.Wood, Tint.Stone, Tint.Cloth, Tint.Trim]) out[t] = mix(out[t], [104, 96, 82], 0.42 * old).map((c) => c * (1 - 0.14 * old)) as RGB;
  if (TILED.has(p)) TILED.add(out);
  known.set(key, out);
  return out;
}
/** Le toit d'un sanctuaire ou d'un palais : des tuiles vernissées, d'un vert profond, que l'on reconnaît de loin. */
const GLAZE: RGB = [46, 112, 92];
const glazes = new WeakMap<Palette, Palette>();
export function glazed(p: Palette): Palette {
  let out = glazes.get(p);
  if (out) return out;
  out = [...p];
  if (TILED.has(p)) TILED.add(out), (out[Tint.Roof] = mix(p[Tint.Roof], GLAZE, 0.9));
  glazes.set(p, out);
  return out;
}

// --- Neige ---
/** De la neige sur les toits : 0 (aucune), 1 (une couche qui laisse voir les tuiles), 2 (tout est blanc). `snow` : ce que dit le climat (0..255). */
export const snowLevel = (snow: number): number => (snow < 45 ? 0 : snow < 125 ? 1 : 2);
/** Combien de blanc sur un pan tourné vers le ciel, à chaque niveau. */
export const COVER = [0, 0.5, 0.88];
export const SNOW: RGB = [236, 240, 246];
const coats = new WeakMap<Palette, Palette[]>(), under = new WeakMap<Palette, { bare: Palette; level: number }>();
/** Les mêmes couleurs, sous la neige : la forme est la même, seuls les pans tournés vers le ciel blanchissent. */
export function clad(p: Palette, level: number): Palette {
  if (!level) return p;
  let known = coats.get(p);
  if (!known) coats.set(p, (known = []));
  if (!known[level]) {
    const out = (known[level] = [...p]);
    if (TILED.has(p)) TILED.add(out);
    under.set(out, { bare: p, level });
  }
  return known[level];
}
export const snowOf = (p: Palette): number => under.get(p)?.level ?? 0;
export const bareOf = (p: Palette): Palette => under.get(p)?.bare ?? p;

// --- Textures ---

const fract = (x: number) => x - Math.floor(x);
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Bruit lisse qui se répète tous les `n` pas. */
function noise(u: number, v: number, n: number, m: number, seed: number): number {
  const x = u * n, y = v * m, x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const h = (i: number, j: number) => hash((((i % n) + n) % n) + (((j % m) + m) % m) * 997, seed);
  const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const cloud = (u: number, v: number, seed: number) => noise(u, v, 4, 4, seed) * 0.55 + noise(u, v, 9, 9, seed + 1) * 0.3 + noise(u, v, 23, 23, seed + 2) * 0.15;

/** Une rangée de paille ou de feuilles qui recouvre celle du dessous : bord bas clair et irrégulier, haut dans l'ombre. */
function course(u: number, v: number, rows: number, strands: number, seed: number): number {
  const jag = (noise(u, 0.5, strands >> 1, 1, seed) - 0.5) * 0.35;
  const y = v * rows + jag;
  const row = ((Math.floor(y) % rows) + rows) % rows, f = fract(y);
  const strand = hash(Math.floor(u * strands) + row * 61, seed + 3);
  return 1.06 - 0.38 * smooth(0.45, 1, f) - 0.16 * smooth(0.12, 0, f) + (strand - 0.5) * 0.3;
}

/** Clarté (1 : couleur du matériau) et part de pigment d'un point de texture ; v va vers le haut. */
function texel(m: Mat, u: number, v: number): [number, number, number, number] {
  let l = 1, r = 0, b = 0, a = 0;
  const grain = noise(u, v, 64, 64, m * 31 + 5) - 0.5;
  switch (m) {
    case Mat.Plain:
      l = 1 + grain * 0.08;
      break;
    case Mat.Thatch:
      l = course(u, v, 5, 64, 11) + (noise(u, v, 5, 3, 12) - 0.5) * 0.2;
      break;
    case Mat.Leaf: {
      // Palmes : de larges feuilles aux nervures en biais.
      l = course(u, v, 4, 24, 21);
      const f = fract(u * 8 + 0.5 * hash(Math.floor(v * 4), 22));
      l *= 0.86 + 0.2 * Math.abs(f * 2 - 1) + 0.08 * Math.sin((v * 40 + Math.abs(f - 0.5) * 14) * Math.PI);
      r = (hash(Math.floor(u * 8) + Math.floor(v * 4) * 13, 23) - 0.5) * 0.12;
      break;
    }
    case Mat.Daub:
    case Mat.Motif0:
    case Mat.Motif1:
    case Mat.Motif2:
    case Mat.Motif3: {
      // Torchis lissé à la main : taches douces, brins de paille, fines craquelures.
      l = 0.94 + (cloud(u, v, 31) - 0.5) * 0.26 + grain * 0.1;
      if (hash(Math.floor(u * 32) + Math.floor(v * 64) * 37, 34) > 0.965) l *= 0.82;
      break;
    }
    case Mat.Adobe: {
      const rows = 8, y = v * rows, row = Math.floor(y), x = u * 4 + (row % 2) * 0.5;
      const e = Math.min(fract(x), 1 - fract(x)) * 4, g = Math.min(fract(y), 1 - fract(y)) * 2;
      const worn = smooth(0.42, 0.62, cloud(u, v, 41));
      const joint = 1 - Math.min(smooth(0, 0.14, e), smooth(0, 0.22, g));
      l = 1 + (hash((Math.floor(x) % 4) + row * 7, 42) - 0.5) * 0.14 * worn - 0.24 * joint * worn + (cloud(u, v, 43) - 0.5) * 0.18 + grain * 0.08;
      break;
    }
    case Mat.Logs: {
      const y = v * 5, f = fract(y), row = Math.floor(y);
      l = 0.55 + 0.55 * Math.sqrt(Math.max(0, 1 - (f * 2 - 1.1) ** 2)) + (noise(u, v, 6, 60, 51 + row) - 0.5) * 0.26;
      r = (hash(row, 52) - 0.5) * 0.1;
      break;
    }
    case Mat.Planks: {
      const x = u * 7, f = fract(x), k = Math.floor(x);
      l = 0.94 + (hash(k, 61) - 0.5) * 0.24 + (noise(u, v, 60, 5, 62) - 0.5) * 0.24 - 0.42 * smooth(0.1, 0, Math.min(f, 1 - f));
      break;
    }
    case Mat.Sticks: {
      const x = u * 11 + (noise(u, v, 4, 3, 71) - 0.5) * 0.9, f = fract(x), k = ((Math.floor(x) % 11) + 11) % 11;
      l = 0.5 + 0.6 * Math.sqrt(Math.max(0, 1 - (f * 2 - 0.9) ** 2)) + (hash(k, 72) - 0.5) * 0.3;
      if (fract(v * 3) < 0.07) l = 1.15;
      break;
    }
    case Mat.Stone: {
      // Moellons : des rangs de hauteurs voisines, des pierres de largeurs inégales, des joints sombres.
      const rows = 6, y = v * rows + (noise(u, v, 6, 6, 81) - 0.5) * 0.25, row = ((Math.floor(y) % rows) + rows) % rows, n = 3 + Math.floor(hash(row, 82) * 3);
      const x = u * n + hash(row, 83) + (noise(u, v, 7, 7, 84) - 0.5) * 0.22, k = ((Math.floor(x) % n) + n) % n;
      const e = (Math.min(fract(x), 1 - fract(x)) / n) * rows, g = Math.min(fract(y), 1 - fract(y));
      l = 0.96 + (hash(k + row * 17, 85) - 0.5) * 0.36 + grain * 0.12 + 0.12 * (fract(y) - 0.5) - 0.42 * smooth(0.13, 0.03, Math.min(e, g));
      break;
    }
    case Mat.Brick: {
      const rows = 16, y = v * rows, row = Math.floor(y), x = u * 8 + (row % 2) * 0.5;
      const e = Math.min(fract(x), 1 - fract(x)) * 2, g = Math.min(fract(y), 1 - fract(y));
      l = 0.98 + (hash((Math.floor(x) % 8) + row * 11, 131) - 0.5) * 0.26 + (cloud(u, v, 132) - 0.5) * 0.12;
      if (Math.min(e, g) < 0.09) l = 1.2;
      break;
    }
    case Mat.Sheet:
      l = 0.98 + 0.14 * Math.sin(u * 24 * Math.PI) + (noise(u, v, 40, 3, 141) - 0.5) * 0.14 - 0.24 * smooth(0.02, 0, Math.min(fract(v * 2), 1 - fract(v * 2)));
      r = 0.12 * smooth(0.6, 0.85, noise(u, v, 7, 4, 142));
      break;
    case Mat.Slab: {
      const e = Math.min(fract(u * 3), 1 - fract(u * 3), Math.min(fract(v * 3), 1 - fract(v * 3)));
      l = 1 + (cloud(u, v, 151) - 0.5) * 0.12 + (hash(Math.floor(u * 3) + Math.floor(v * 3) * 5, 152) - 0.5) * 0.06 - 0.24 * smooth(0.03, 0, e) + grain * 0.06;
      break;
    }
    case Mat.Facade: {
      // Des travées et des étages : un appui clair sous chaque vitre, un linteau au-dessus.
      const x = fract(u * BAYS), y = fract(v * FLOORS), rows = 18, w = v * rows, row = Math.floor(w);
      l = 1 + (hash((Math.floor(u * 12 + (row % 2) * 0.5) % 12) + row * 13, 161) - 0.5) * 0.12 + (cloud(u, v, 162) - 0.5) * 0.1;
      if (x > 0.27 && x < 0.73 && y > 0.24 && y < 0.8) {
        a = 1;
        l = 0.72 + 0.4 * y;
        if (Math.abs(x - 0.5) < 0.03 || Math.abs(y - 0.55) < 0.025) (a = 0), (l = 1.15);
      } else if (x > 0.2 && x < 0.8 && y > 0.16 && y < 0.86) l = 1.2;
      else if (y < 0.05) l = 0.8;
      break;
    }
    case Mat.Curtain: {
      const x = fract(u * BAYS * 1.5), y = fract(v * FLOORS);
      a = 1;
      l = 0.82 + 0.3 * fract(v * 1.0 + 0.4 * hash(Math.floor(u * BAYS * 1.5) + Math.floor(v * FLOORS) * 7, 171));
      if (x < 0.08 || y < 0.12) (a = 0), (l = 0.95);
      break;
    }
    case Mat.Cells: {
      const x = fract(u * 6), y = fract(v * 4);
      l = 0.86 + 0.24 * fract(u + v);
      if (Math.min(x, y) < 0.09) l = 1.7;
      break;
    }
    case Mat.Tiles: {
      // Des rangs qui se chevauchent : chaque tuile est bombée, claire en haut, dans l'ombre de celle d'au-dessus.
      const rows = 9, y = v * rows, row = Math.floor(y), x = u * 12 + (row % 2) * 0.5, f = fract(y), g = fract(x);
      l = 1.04 + (hash((Math.floor(x) % 12) + row * 17, 181) - 0.5) * 0.24 + (cloud(u, v, 182) - 0.5) * 0.12 + 0.1 * Math.sin(g * Math.PI) - 0.34 * smooth(0.78, 1, f) - 0.18 * smooth(0.14, 0, Math.min(g, 1 - g));
      break;
    }
    case Mat.Turf: {
      const blade = noise(u, v, 48, 14, 91);
      l = 0.7 + 0.5 * blade + (cloud(u, v, 92) - 0.5) * 0.35;
      const dry = smooth(0.55, 0.75, noise(u, v, 7, 7, 93));
      r = dry * 0.16;
      b = -dry * 0.08;
      break;
    }
    case Mat.Hide: {
      const px = u * 3 + (noise(u, v, 5, 5, 101) - 0.5) * 0.5, py = v * 2 + (noise(u, v, 5, 5, 102) - 0.5) * 0.4;
      const k = (((Math.floor(px) % 3) + 3) % 3) + (((Math.floor(py) % 2) + 2) % 2) * 5;
      const e = Math.min(fract(px), 1 - fract(px), Math.min(fract(py), 1 - fract(py)));
      l = 0.98 + (hash(k, 103) - 0.5) * 0.34 + (cloud(u, v, 104) - 0.5) * 0.22 - 0.3 * smooth(0.05, 0.01, e);
      break;
    }
    case Mat.Felt:
      l = 1.02 + (cloud(u, v, 111) - 0.5) * 0.14 - 0.12 * smooth(0.06, 0, Math.abs(fract(v * 2 + 0.03 * Math.sin(u * 12.566)) - 0.5)) + grain * 0.05;
      break;
  }
  // Les motifs couvrent toute la hauteur de la bande (v de 0 à 1), entre deux filets.
  if (m >= Mat.Motif0) {
    const line = v > 0.04 && v < 0.15 || v > 0.85 && v < 0.96;
    const y = (v - 0.22) / 0.56, x = fract(u * 2);
    let on = false;
    if (y > 0 && y < 1) {
      const c = Math.abs(x * 2 - 1);
      if (m === Mat.Motif0) on = fract(y * 1.5 + c * 1.1) < 0.45;
      else if (m === Mat.Motif1) on = Math.abs(Math.abs(y * 2 - 1) + c - 0.62) < 0.17 || Math.abs(y * 2 - 1) + c < 0.2;
      else if (m === Mat.Motif2) {
        const d = Math.hypot((x - 0.5) * 1.8, y - 0.5);
        on = (d > 0.3 && d < 0.46) || d < 0.14;
      } else on = y < 1 - Math.abs(fract(u * 4) * 2 - 1);
    }
    a = line || on ? 1 : 0;
    // La peinture s'écaille un peu.
    if (a && noise(u, v, 20, 20, 121) > 0.86) a = 0.35;
  }
  return [l * (1 + r), l, l * (1 + b), a];
}

/** Toutes les textures à la suite (TEX × TEX × 4 octets chacune, première ligne en bas). */
let cache: Uint8Array | null = null;
export function textures(): Uint8Array {
  if (cache) return cache;
  const out = new Uint8Array(TEX * TEX * 4 * MAT_COUNT);
  let k = 0;
  for (let m = 0; m < MAT_COUNT; m++)
    for (let y = 0; y < TEX; y++)
      for (let x = 0; x < TEX; x++, k += 4) {
        const [r, g, b, a] = texel(m as Mat, (x + 0.5) / TEX, (y + 0.5) / TEX);
        out[k] = Math.max(0, Math.min(255, r * TEX_ONE));
        out[k + 1] = Math.max(0, Math.min(255, g * TEX_ONE));
        out[k + 2] = Math.max(0, Math.min(255, b * TEX_ONE));
        out[k + 3] = a * 255;
      }
  return (cache = out);
}
