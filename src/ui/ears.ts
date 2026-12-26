import type { TribeView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import type { World } from '../world/world';

/**
 * Ce que l'on entend d'où l'on regarde (voir sound.ts, qui le fait entendre) : la mer si elle est à l'écran,
 * les oiseaux d'une forêt au printemps, les grillons d'une nuit chaude, le feu et les voix d'un village tout proche.
 * Tout va de 0 (rien) à 1. Ne change rien à la simulation : on écoute, c'est tout.
 */
export interface Heard {
  sea: number;
  river: number;
  wind: number;
  birds: number;
  crickets: number;
  rain: number;
  fire: number;
  voices: number;
  herd: number;
  /** Des coups de marteau : un chantier, ou une forge. */
  hammer: number;
  metal: boolean;
  /** Les cloches d'un monastère. */
  bells: number;
  /** Le tambour d'une bataille que l'on regarde. */
  battle: number;
  /** Les machines d'une ville d'usines, les moteurs de ses rues, et de temps en temps un train. */
  engines: number;
  traffic: number;
  train: number;
  /** L'air que joue ce peuple, s'il connaît la musique. */
  tune: { tribe: number; style: Style; level: number } | null;
}
export type Style = 'flûte' | 'lyre' | 'vielle' | 'luth' | 'clavecin' | 'piano' | 'accordéon' | 'synthé';

export interface Ear {
  world: World;
  climate: ClimateView | null;
  tribes: TribeView[];
  /** Ce que la caméra regarde, en cases, et combien de pixels fait une case. */
  x: number;
  y: number;
  zoom: number;
  /** Largeur de la vue, en pixels (le plus petit côté). */
  view: number;
  /** Obscurité du lieu, 0..1 (0 si les jours défilent trop vite pour qu'on les voie). */
  night: number;
  /** Force de l'averse à l'écran, 0..1 (la neige, elle, ne fait pas de bruit). */
  rain: number;
  battle: boolean;
}

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const STYLES: [RegExp, Style][] = [[/numérique|étoiles/, 'synthé'], [/moteur|atomique/, 'accordéon'], [/industrielle/, 'piano'], [/sciences|Lumières/, 'clavecin'], [/Renaissance/, 'luth'], [/Moyen Âge/, 'vielle'], [/bronze|Antiquité/, 'lyre']];

/** L'instrument d'un peuple, selon son époque : flûte en os, puis lyre, puis vielle et son bourdon, puis luth à deux voix ; clavecin, piano, accordéon, et des machines qui chantent. */
export const styleOf = (age: string): Style => STYLES.find(([re]) => re.test(age))?.[1] ?? 'flûte';

const plays = (t: TribeView) => t.songs.length > 0 || t.skills.some((s) => s.thing.includes('flûtes'));

export function listen(e: Ear): Heard {
  const { world, climate } = e, W = world.width, H = world.height;
  /** Tout près du sol (1), ou haut dans le ciel (0). */
  const near = clamp((e.zoom - 24) / 130), high = clamp((26 - e.zoom) / 22);
  // On écoute une quarantaine de points de l'écran, sans dépasser une dizaine de cases à la ronde.
  const reach = Math.min(10, e.view / Math.max(1, e.zoom) / 2);
  let sea = 0, wood = 0, water = 0, green = 0, warmth = 0, tall = 0, n = 0, land = 0;
  for (let j = -3; j <= 3; j++)
    for (let k = -3; k <= 3; k++) {
      const y = Math.floor(e.y + (j / 3) * reach);
      if (y < 0 || y >= H) continue;
      const i = y * W + ((((Math.floor(e.x + (k / 3) * reach)) % W) + W) % W);
      n++;
      if (world.elevation[i] < 0) {
        if (!climate || climate.seaIce[i] < 128) sea++;
        continue;
      }
      land++;
      wood += world.wood[i] / 255;
      water += world.freshwater[i] / 255;
      green += climate ? climate.plants[i] / 255 : 0.5;
      warmth += climate ? climate.temperature[i] - 64 : world.temperature[i];
      tall += clamp((world.elevation[i] - 900) / 1800);
    }
  n = Math.max(1, n);
  const L = Math.max(1, land), temp = land ? warmth / L : 12, share = land / n;
  const mild = clamp((temp - 2) / 9);

  const heard: Heard = {
    sea: Math.sqrt(sea / n) * (0.35 + 0.65 * near) * (1 - 0.6 * high),
    river: clamp((water / L) * 1.6 - 0.35) * near * share * (temp > -1 ? 1 : 0.2),
    wind: clamp(0.16 + 0.5 * high + 0.35 * (tall / L) * share + 0.25 * clamp((3 - temp) / 14)),
    birds: clamp((0.25 + 0.75 * (wood / L)) * (0.3 + 0.7 * (green / L)) * 1.3) * mild * share * (1 - e.night) * (1 - high) * (1 - 0.8 * e.rain),
    crickets: clamp((temp - 13) / 8) * share * e.night * (1 - high) * (1 - e.rain),
    rain: e.rain,
    fire: 0,
    voices: 0,
    herd: 0,
    hammer: 0,
    metal: false,
    bells: 0,
    battle: e.battle ? Math.max(0.35, near) : 0,
    engines: 0,
    traffic: 0,
    train: 0,
    tune: null,
  };

  // Le peuple le plus proche du centre de l'écran, si l'on est assez bas pour l'entendre.
  let best: TribeView | null = null, close = 0;
  for (const t of e.tribes) {
    if (t.population <= 0) continue;
    let dx = Math.abs(t.campX - e.x);
    if (dx > W / 2) dx = W - dx;
    const c = 1 - (Math.hypot(dx, t.campY - e.y) - t.reach) / 1.6;
    if (c > close) (best = t), (close = c);
  }
  if (!best || near <= 0) return heard;
  const by = clamp(close) * near, day = 1 - 0.75 * e.night;
  heard.fire = best.campFire > 0 && !(best.modern.open && best.ageRank >= 11) ? by * (best.blaze > 0 ? 1 : 0.55) : best.blaze > 0 ? by : 0;
  heard.voices = by * day * clamp(Math.sqrt(best.population / 500));
  heard.herd = best.herd > 2 ? by * day * clamp(0.3 + best.herd / 80) : 0;
  heard.metal = /fer|bronze|cuivre/.test(best.metal);
  heard.hammer = by * (1 - e.night) * (best.site ? 0.9 : heard.metal ? 0.4 : 0);
  heard.bells = best.cloister.monks > 0 ? by : 0;
  const m = best.modern;
  if (m.open) {
    const shops = (['usine', 'filature', 'acierie', 'hautfourneau', 'usineauto', 'centrale'] as const).reduce((s, k) => s + (m.has[k] ?? 0), 0);
    heard.engines = by * (1 - 0.6 * e.night) * clamp(shops / 6);
    heard.traffic = by * (1 - 0.7 * e.night) * clamp(m.cars);
    heard.train = m.has.gare ? by * (m.steam ? 1 : 0.5) : 0;
    // On ne ferre plus de chevaux dans une ville de voitures.
    heard.hammer *= 1 - 0.7 * m.cars;
  }
  if (plays(best) && !e.battle) heard.tune = { tribe: best.id, style: styleOf(best.age), level: clamp(close) * clamp((e.zoom - 20) / 60) };
  return heard;
}

/** Les gammes : chaque peuple a la sienne, et la garde. */
const SCALES = [
  [0, 2, 4, 7, 9],
  [0, 3, 5, 7, 10],
  [0, 2, 5, 7, 9],
  [0, 2, 3, 7, 8],
  [0, 1, 5, 7, 8],
];

/** Une note : de combien de demi-tons elle s'écarte de la première, quand elle commence et combien elle dure (en temps). */
export interface Note {
  pitch: number;
  at: number;
  long: number;
}

/**
 * L'air d'un peuple : toujours le même pour lui, différent de celui de ses voisins.
 * Deux phrases qui se répondent : la seconde reprend la première et finit chez elle.
 */
export function tuneOf(seed: number, tribe: number): { root: number; notes: Note[]; beats: number } {
  let s = ((seed ^ 0x9e3779b9) + tribe * 2654435761) >>> 0;
  const rnd = () => ((s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
  for (let k = 0; k < 4; k++) rnd();
  const scale = SCALES[Math.floor(rnd() * SCALES.length)], root = 55 + Math.floor(rnd() * 8);
  const degree = (d: number) => scale[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);
  const phrase: { d: number; long: number }[] = [];
  let d = Math.floor(rnd() * 3), beats = 0;
  while (beats < 7) {
    const long = rnd() < 0.3 ? 2 : rnd() < 0.55 ? 1 : 0.5;
    phrase.push({ d, long });
    beats += long;
    // On marche plus souvent qu'on ne saute.
    d = Math.max(-2, Math.min(6, d + (rnd() < 0.75 ? (rnd() < 0.5 ? 1 : -1) : rnd() < 0.5 ? 2 : -2)));
  }
  const notes: Note[] = [];
  let at = 0;
  for (const last of [false, true]) {
    phrase.forEach(({ d: step, long }, k) => {
      const end = k === phrase.length - 1;
      notes.push({ pitch: degree(end ? (last ? 0 : 2) : last && k >= phrase.length - 3 ? step - 1 : step), at, long: end ? 3 : long });
      at += end ? 4 : long;
    });
  }
  return { root, notes, beats: at };
}
