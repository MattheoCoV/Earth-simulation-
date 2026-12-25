import { Rng } from '../core/rng';
import { DAYS_PER_YEAR } from '../core/time';
import { latitude, type World } from '../world/world';

/**
 * Les mauvaises années : de temps en temps, une région entière subit une grande sécheresse
 * (presque plus de pluie pendant une à deux saisons, la végétation se fane, le gibier part,
 * tout devient bon à brûler) ou un hiver terrible (une vague de froid de plusieurs semaines
 * qui gèle les champs et les plantes). Plus rarement, la pluie ne s'arrête plus pendant deux ans : l'herbe est belle,
 * mais le grain pourrit debout (la grande famine de 1315 a commencé comme cela).
 *
 * Ce sont des lois du monde, pas des punitions : ce que les tribus en font dépend d'elles
 * (réserves, feu, vêtements, entraide entre voisins, départ vers d'autres terres).
 */
export type AnomalyKind = 'secheresse' | 'froid' | 'pluie';

export interface Anomaly {
  id: number;
  kind: AnomalyKind;
  x: number;
  y: number;
  radius: number;
  /** Jours de début et de fin. */
  start: number;
  end: number;
  /** Force au centre, 0..1. */
  power: number;
}

/** Chaque endroit connaît en moyenne une grande sécheresse tous les ~12 ans et un hiver terrible tous les ~18 ans. */
const DROUGHT_EVERY_YEARS = 12;
const COLD_EVERY_YEARS = 18;
/** Et des années de pluie sans fin, une fois par siècle à peu près. */
const RAIN_EVERY_YEARS = 90;

export class Anomalies {
  list: Anomaly[] = [];
  /** Effet du moment, par case : pluie multipliée par rainMul, température augmentée de tempAdd. */
  readonly rainMul: Float32Array;
  readonly tempAdd: Float32Array;
  /** Nouvelles anomalies de cette semaine, pour la chronique. */
  started: Anomaly[] = [];
  private nextId = 1;
  private readonly rng: Rng;
  private readonly land: Int32Array;
  private readonly salt: number;

  constructor(
    private readonly world: World,
    seed: number,
  ) {
    const n = world.width * world.height;
    this.rainMul = new Float32Array(n).fill(1);
    this.tempAdd = new Float32Array(n);
    this.rng = new Rng(seed ^ 0x3c6ef372);
    this.salt = seed;
    const land: number[] = [];
    for (let i = 0; i < n; i++) if (world.elevation[i] >= 0) land.push(i);
    this.land = Int32Array.from(land);
  }

  /** Une semaine passe : de nouvelles anomalies peuvent naître, les anciennes finissent ; on recalcule l'effet par case. */
  weekly(day: number, weekDays: number): void {
    const { rng, world } = this;
    this.started = [];
    this.list = this.list.filter((a) => a.end > day);
    const landN = this.land.length;
    // Combien en faire naître pour que chaque endroit soit touché au rythme voulu (en moyenne).
    for (const kind of ['secheresse', 'froid'] as const) {
      const radius = kind === 'secheresse' ? 14 : 18;
      const length = kind === 'secheresse' ? 150 : 70; // jours
      const every = kind === 'secheresse' ? DROUGHT_EVERY_YEARS : COLD_EVERY_YEARS;
      const area = Math.PI * radius * radius * 0.6; // l'effet s'atténue vers les bords
      const rate = ((weekDays / (every * DAYS_PER_YEAR)) * landN) / area;
      let k = rate;
      while (k > 0) {
        if (k < 1 && !rng.chance(k)) break;
        k -= 1;
        const i = this.land[(rng.next() * landN) | 0];
        const x = i % world.width, y = (i / world.width) | 0;
        // Un hiver terrible ne commence qu'en automne ou en hiver (de l'hémisphère concerné).
        if (kind === 'froid' && !coldSeason(day, latitude(y, world.height))) continue;
        const a: Anomaly = {
          id: this.nextId++,
          kind,
          x,
          y,
          radius: radius * (0.7 + 0.6 * rng.next()),
          start: day,
          end: day + length * (0.7 + 0.6 * rng.next()),
          power: 0.6 + 0.4 * rng.next(),
        };
        this.list.push(a);
        this.started.push(a);
      }
    }
    this.rains(day, weekDays);
    this.apply(day);
  }

  /** Des étés sans soleil. Leur hasard est à part, pour ne pas déranger celui des sécheresses. */
  private rains(day: number, weekDays: number): void {
    const rng = new Rng((this.salt ^ Math.imul(day + 1, 0x9e3779b1)) | 0), radius = 20, n = this.land.length;
    if (!rng.chance(((weekDays / (RAIN_EVERY_YEARS * DAYS_PER_YEAR)) * n) / (Math.PI * radius * radius * 0.6))) return;
    const i = this.land[(rng.next() * n) | 0];
    const a: Anomaly = { id: this.nextId++, kind: 'pluie', x: i % this.world.width, y: (i / this.world.width) | 0, radius: radius * (0.7 + 0.6 * rng.next()), start: day, end: day + 620 * (0.7 + 0.6 * rng.next()), power: 0.7 + 0.3 * rng.next() };
    this.list.push(a);
    this.started.push(a);
  }

  /** Une mauvaise année voulue par la personne qui joue (voir society/powers.ts) : sans toucher au hasard. */
  summon(kind: AnomalyKind, x: number, y: number, day: number): void {
    const a: Anomaly = { id: this.nextId++, kind, x: Math.floor(x), y: Math.floor(y), radius: 14, start: day, end: day + (kind === 'secheresse' ? 150 : 70), power: 0.9 };
    this.list.push(a);
    this.started.push(a);
  }

  /** Abrège celles qui touchent cet endroit ; vrai s'il y en avait. */
  calm(x: number, y: number, r: number, day: number): boolean {
    const near = this.list.filter((a) => this.strengthAt(a, x, y, day) > 0.05 || this.gap(a, x, y) < r);
    for (const a of near) a.end = Math.min(a.end, day);
    return near.length > 0;
  }

  private gap(a: Anomaly, x: number, y: number): number {
    const W = this.world.width, dx = Math.abs(x - a.x);
    return Math.hypot(Math.min(dx, W - dx), y - a.y);
  }

  /** Force d'une anomalie sur une case : pleine au centre, nulle au bord ; monte et redescend dans le temps. */
  strengthAt(a: Anomaly, x: number, y: number, day: number): number {
    const W = this.world.width;
    let dx = Math.abs(x - a.x);
    if (dx > W / 2) dx = W - dx;
    const d = Math.hypot(dx, y - a.y) / a.radius;
    if (d >= 1) return 0;
    const space = 1 - d * d;
    const t = (day - a.start) / Math.max(1, a.end - a.start);
    const time = Math.min(1, t * 5, (1 - t) * 4);
    return Math.max(0, a.power * space * time);
  }

  private apply(day: number): void {
    const { world, rainMul, tempAdd } = this;
    rainMul.fill(1);
    tempAdd.fill(0);
    const W = world.width, H = world.height;
    for (const a of this.list) {
      const r = Math.ceil(a.radius);
      for (let yy = Math.max(0, a.y - r); yy <= Math.min(H - 1, a.y + r); yy++) {
        for (let xx = a.x - r; xx <= a.x + r; xx++) {
          const x = ((xx % W) + W) % W;
          const s = this.strengthAt(a, x, yy, day);
          if (s <= 0) continue;
          const i = yy * W + x;
          if (a.kind === 'secheresse') {
            rainMul[i] *= 1 - 0.9 * s;
            tempAdd[i] += 2.5 * s;
          } else if (a.kind === 'pluie') {
            rainMul[i] *= 1 + 0.9 * s;
            tempAdd[i] -= 2 * s;
          } else {
            tempAdd[i] -= 14 * s;
            rainMul[i] *= 1 - 0.3 * s;
          }
        }
      }
    }
  }

  /** À quel point les champs d'ici sont noyés, 0..1. */
  soaked(x: number, y: number, day: number): number {
    let s = 0;
    for (const a of this.list) if (a.kind === 'pluie') s = Math.max(s, this.strengthAt(a, x, y, day));
    return s;
  }

  /** L'anomalie la plus forte en ce moment sur une case (ou null). */
  at(x: number, y: number, day: number): { a: Anomaly; s: number } | null {
    let best: { a: Anomaly; s: number } | null = null;
    for (const a of this.list) {
      const s = this.strengthAt(a, x, y, day);
      if (s > 0.25 && (!best || s > best.s)) best = { a, s };
    }
    return best;
  }
}

/** Automne ou hiver à cette latitude. */
function coldSeason(day: number, lat: number): boolean {
  const season = Math.floor((day % DAYS_PER_YEAR) / (DAYS_PER_YEAR / 4)); // 0 printemps .. 3 hiver (nord)
  const north = season === 2 || season === 3;
  return lat >= 0 ? north : !north;
}
