import { Rng } from '../core/rng';
import { DAYS_PER_YEAR } from '../core/time';
import { Biome } from '../world/biomes';
import { latitude, type World } from '../world/world';
import type { Climate } from './climate';

/** Le feu avance par pas de 6 heures de jeu. */
export const FIRE_STEP_HOURS = 6;
/** Au-delà, les nouveaux départs de feu sont ignorés (garde-fou pour la vitesse). */
const MAX_ACTIVE = 3000;

/**
 * Le feu naturel : la foudre des orages tombe sur une végétation plus ou moins sèche,
 * le feu se propage selon le vent, la sécheresse et ce qu'il y a à brûler, puis s'éteint
 * (pluie, plus rien à brûler) en laissant des braises, des cendres et parfois des bêtes tuées.
 *
 * Rien n'est scripté pour les habitants : ce sont seulement les lois du monde.
 */
export class Fire {
  /** Sécheresse de la végétation, 0 (gorgée d'eau) .. 1 (très sèche). Suit la pluie avec du retard. */
  readonly dryness: Float32Array;
  /** Flammes, 0..1. */
  readonly flame: Float32Array;
  /** Braises encore chaudes après les flammes, 0..1 (quelques jours). */
  readonly ember: Float32Array;
  /** Brûlis : 1 juste après le feu, revient à 0 quand la végétation a repoussé. */
  readonly burnt: Float32Array;
  /** Bêtes tuées par le feu, qu'on peut ramasser (déjà cuites), 0..1. Pourrit en une dizaine de jours. */
  readonly carcass: Float32Array;
  /** Cases où il y a des flammes ou des braises. */
  active: number[] = [];
  /** Présence de feu par bloc de 4×4 cases, 1 pour des braises, 2 pour des flammes (pour que les habitants vérifient vite s'il y a du feu près d'eux). */
  readonly blocks: Uint8Array;
  readonly blocksW: number;
  /** Les mêmes blocs et leurs voisins : une seule lecture suffit pour dire « pas de feu par ici ». */
  private readonly around: Uint8Array;
  /** Direction du vent (radians, 0 = vers l'est), par bande de latitude. */
  private readonly windAngle: Float32Array;
  private readonly rowLatitude: Float32Array;
  private readonly landTiles: Int32Array;
  private readonly isActive: Uint8Array;
  private readonly rng: Rng;
  /** Départs de feu depuis le début (pour les statistiques). */
  ignitions = 0;
  /** Nouveaux feux de ce pas, pour la chronique : case de départ. */
  newFires: number[] = [];

  constructor(
    private readonly world: World,
    private readonly climate: Climate,
    seed: number,
  ) {
    const n = world.width * world.height;
    this.dryness = new Float32Array(n);
    this.flame = new Float32Array(n);
    this.ember = new Float32Array(n);
    this.burnt = new Float32Array(n);
    this.carcass = new Float32Array(n);
    this.isActive = new Uint8Array(n);
    this.blocksW = Math.ceil(world.width / 4);
    this.blocks = new Uint8Array(this.blocksW * Math.ceil(world.height / 4));
    this.around = new Uint8Array(this.blocks.length);
    this.windAngle = new Float32Array(world.height);
    this.rowLatitude = Float32Array.from({ length: world.height }, (_, y) => latitude(y, world.height));
    const land: number[] = [];
    for (let i = 0; i < n; i++) if (world.elevation[i] >= 0) land.push(i);
    this.landTiles = Int32Array.from(land);
    this.rng = new Rng(seed ^ 0x7f4a7c15);
    for (const i of this.landTiles) this.dryness[i] = 1 - world.moisture[i];
  }

  /** Ce qu'il y a à brûler sur une case : herbe et feuillage du moment, bois, moins ce qui a déjà brûlé. */
  fuel(i: number): number {
    const { world, climate } = this;
    const b = world.biome[i] as Biome;
    if (b === Biome.Ice || b === Biome.Snow || climate.snow[i] > 0.15) return 0;
    const grass = climate.plants[i] * (world.plants[i] / 255);
    const wood = world.wood[i] / 255;
    return Math.min(1, grass * 0.9 + wood * 0.6) * (1 - 0.9 * this.burnt[i]);
  }

  /** Mise à jour lente (chaque semaine, après le climat) : sécheresse, vents, repousse. */
  weekly(day: number): void {
    const { world, climate } = this;
    for (const i of this.landTiles) {
      // La végétation sèche quand il fait chaud sans pleuvoir, et se regorge d'eau sous la pluie.
      const t = climate.temperature[i], r = climate.rain[i];
      const evaporation = Math.max(0, Math.min(1, (t - 5) / 25));
      // Les forêts très humides (équatoriales) ne sèchent presque jamais assez pour brûler.
      const humid = 1 - Math.max(0, world.moisture[i] - 0.6) * 2;
      const target = Math.max(0, Math.min(1, ((0.2 + evaporation) * (1.2 - r * 2) - world.moisture[i] * 0.35) * humid));
      this.dryness[i] += (target - this.dryness[i]) * (target > this.dryness[i] ? 0.25 : 0.6);
      // Repousse : l'herbe revient en une saison, la forêt en quelques années.
      if (this.burnt[i] > 0) {
        const regrow = 0.02 + 0.06 * (1 - world.wood[i] / 255);
        this.burnt[i] = Math.max(0, this.burnt[i] - regrow * Math.min(1, r * 3 + 0.2));
      }
    }
    // Vents dominants : alizés d'est sous les tropiques, vents d'ouest aux latitudes moyennes, avec des sautes.
    const phase = (day % DAYS_PER_YEAR) / DAYS_PER_YEAR;
    for (let y = 0; y < world.height; y++) {
      const lat = Math.abs(this.rowLatitude[y]);
      const base = lat < 30 || lat > 60 ? Math.PI : 0;
      this.windAngle[y] = base + Math.sin(day * 0.37 + y * 0.05 + phase * 6) * 0.9;
    }
  }

  /**
   * Un pas de 6 heures : orages et foudre, propagation, extinction.
   * @param hourOfDay heure du jour (la foudre tombe surtout l'après-midi)
   */
  step(hourOfDay: number): void {
    const { world, climate, rng } = this;
    const W = world.width, H = world.height;
    this.newFires.length = 0;

    // --- Foudre : on tire quelques points au hasard ; un orage y éclate s'il fait chaud et humide ---
    // Les éclairs sont surtout l'après-midi.
    const strikes = hourOfDay >= 12 && hourOfDay < 20 ? 180 : 45;
    const n = this.landTiles.length;
    for (let k = 0; k < strikes; k++) {
      const i = this.landTiles[(rng.next() * n) | 0];
      const t = climate.temperature[i], r = climate.rain[i];
      const storm = Math.max(0, Math.min(1, (t - 12) / 16)) * Math.min(1, r * 4) * (r > 0.65 ? 0.4 : 1);
      if (!rng.chance(storm * 0.25)) continue;
      // La pluie de l'orage éteint souvent l'éclair : il ne prend que sur une végétation déjà sèche.
      const d = this.dryness[i];
      if (rng.chance(this.fuel(i) * d * d * d * 0.9)) this.ignite(i, true);
    }

    // --- Propagation et extinction ---
    const list = this.active;
    this.active = [];
    for (const i of list) {
      let f = this.flame[i];
      if (f > 0) {
        const x = i % W, y = (i / W) | 0;
        const wind = this.windAngle[y];
        for (let k = 0; k < 9; k++) {
          const dx = (k % 3) - 1, dy = ((k / 3) | 0) - 1;
          if (dx === 0 && dy === 0) continue;
          const yy = y + dy;
          if (yy < 0 || yy >= H) continue;
          const j = yy * W + ((x + dx + W) % W);
          if (this.flame[j] > 0 || world.elevation[j] < 0) continue;
          // Le vent pousse le feu ; un feu à contre-vent avance à peine.
          const along = Math.cos(Math.atan2(dy, dx) - wind);
          const push = 0.35 + 0.65 * Math.max(0, along) + (along < -0.5 ? -0.25 : 0);
          const dj = this.dryness[j];
          const p = 0.36 * f * this.fuel(j) * dj * Math.sqrt(dj) * push * (dx !== 0 && dy !== 0 ? 0.7 : 1);
          if (p > 0 && rng.chance(p)) this.ignite(j, false);
        }
        // Le feu consume ce qu'il y a à brûler ; la pluie l'éteint.
        f -= 0.025 + climate.rain[i] * 0.2 + (1 - this.dryness[i]) * 0.04;
        if (f <= 0) {
          f = 0;
          this.ember[i] = Math.max(this.ember[i], 0.8 + world.wood[i] / 255 * 0.2);
        }
        this.flame[i] = f;
      } else if (this.ember[i] > 0) {
        this.ember[i] = Math.max(0, this.ember[i] - 0.05 - climate.rain[i] * 0.3);
      }
      if (this.carcass[i] > 0) this.carcass[i] = Math.max(0, this.carcass[i] - 0.025);
      if (this.flame[i] > 0 || this.ember[i] > 0 || this.carcass[i] > 0) this.active.push(i);
      else this.isActive[i] = 0;
    }
    this.blocks.fill(0);
    this.around.fill(0);
    for (const i of this.active) this.markBlock(i);
  }

  private markBlock(i: number): void {
    const W = this.world.width, BW = this.blocksW;
    const bx = ((i % W) / 4) | 0, by = (i / W / 4) | 0, hot = this.flame[i] > 0 ? 2 : 1;
    if (this.blocks[by * BW + bx] >= hot) return;
    this.blocks[by * BW + bx] = hot;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const k = (by + dy) * BW + ((bx + dx + BW) % BW);
        if (this.around[k] < hot) this.around[k] = hot;
      }
  }

  /** Allume une case : la végétation brûle, le gibier fuit (et une partie périt dans les flammes). */
  ignite(i: number, lightning: boolean): void {
    if (this.flame[i] > 0 || this.world.elevation[i] < 0) return;
    if (this.active.length >= MAX_ACTIVE && !this.isActive[i]) return;
    const { climate } = this;
    this.flame[i] = 0.5 + 0.5 * Math.min(1, this.fuel(i) * 1.5);
    this.burnt[i] = 1;
    climate.plants[i] = Math.min(climate.plants[i], 0.08);
    // Le gibier s'enfuit ; les bêtes prises au piège restent, cuites, sur la case.
    const g = climate.game[i];
    this.carcass[i] = Math.min(1, this.carcass[i] + g * 1.5);
    climate.game[i] = g * 0.3;
    this.markBlock(i);
    if (!this.isActive[i]) {
      this.isActive[i] = 1;
      this.active.push(i);
    }
    if (lightning) {
      this.ignitions++;
      this.newFires.push(i);
    }
  }

  /** Une bonne pluie : plus de flammes ici, et l'herbe est trop mouillée pour reprendre. */
  douse(i: number): void {
    this.flame[i] = 0;
    this.ember[i] *= 0.2;
    this.dryness[i] *= 0.1;
  }

  /** Chaleur ressentie à un endroit (0..1) : flammes ou braises sur la case et autour. */
  heatAt(i: number): number {
    if (!this.isActive[i] && !this.nearActive(i)) return 0;
    const W = this.world.width;
    const x = i % W, y = (i / W) | 0;
    let h = this.flame[i] + this.ember[i] * 0.6;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= this.world.height) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const j = yy * W + ((x + dx + W) % W);
        h = Math.max(h, this.flame[j] * 0.5);
      }
    }
    return Math.min(1, h);
  }

  /** Y a-t-il peut-être du feu (ou seulement des flammes) à moins de 2 cases de ce point ? (test rapide par blocs) */
  maybeNear(x: number, y: number, flamesOnly = false): boolean {
    const BW = this.blocksW, least = flamesOnly ? 2 : 1;
    if (!(this.around[((y / 4) | 0) * BW + ((x / 4) | 0)] >= least)) return false;
    const bx0 = Math.floor((x - 2.5) / 4), bx1 = Math.floor((x + 2.5) / 4);
    const by0 = Math.max(0, Math.floor((y - 2.5) / 4)), by1 = Math.min(this.blocks.length / BW - 1, Math.floor((y + 2.5) / 4));
    for (let by = by0; by <= by1; by++)
      for (let bx = bx0; bx <= bx1; bx++) if (this.blocks[by * BW + ((bx + BW) % BW)] >= least) return true;
    return false;
  }

  /** Du feu (ou seulement des flammes) à deux cases au plus, pour de bon : ce que l'on voit de chez soi. */
  inSight(x: number, y: number, flamesOnly = false): boolean {
    if (!this.maybeNear(x, y, flamesOnly)) return false;
    const W = this.world.width, x0 = Math.floor(x), y0 = Math.floor(y);
    for (let yy = Math.max(0, y0 - 2); yy <= Math.min(this.world.height - 1, y0 + 2); yy++)
      for (let dx = -2; dx <= 2; dx++) {
        const j = yy * W + ((x0 + dx + W) % W);
        if (flamesOnly ? this.flame[j] > 0 : this.isActive[j]) return true;
      }
    return false;
  }

  /** Y a-t-il des flammes ou des braises sur une case voisine ? */
  nearActive(i: number): boolean {
    const W = this.world.width;
    const x = i % W, y = (i / W) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= this.world.height) continue;
      for (let dx = -1; dx <= 1; dx++) if (this.isActive[yy * W + ((x + dx + W) % W)]) return true;
    }
    return false;
  }

  /** Les flammes les plus proches dans un rayon donné (en cases), ou null. */
  nearestFlame(x: number, y: number, radius: number): [number, number, number] | null {
    const W = this.world.width;
    let best: [number, number, number] | null = null;
    let bestD = radius;
    for (const i of this.active) {
      if (this.flame[i] <= 0) continue;
      const fx = (i % W) + 0.5, fy = ((i / W) | 0) + 0.5;
      let dx = Math.abs(fx - x);
      dx = Math.min(dx, W - dx);
      const d = Math.hypot(dx, fy - y);
      if (d < bestD) (bestD = d), (best = [fx, fy, d]);
    }
    return best;
  }
}

/** Version compacte du feu pour l'affichage : seulement les cases actives. */
export interface FireView {
  tiles: Int32Array;
  /** Flammes 0..255. */
  flame: Uint8Array;
  /** Braises 0..255. */
  ember: Uint8Array;
}

export function packFire(f: Fire): FireView {
  const n = f.active.length;
  const v: FireView = { tiles: new Int32Array(n), flame: new Uint8Array(n), ember: new Uint8Array(n) };
  let k = 0;
  for (const i of f.active) {
    if (f.flame[i] <= 0 && f.ember[i] <= 0) continue;
    v.tiles[k] = i;
    v.flame[k] = f.flame[i] * 255;
    v.ember[k] = f.ember[i] * 255;
    k++;
  }
  return { tiles: v.tiles.slice(0, k), flame: v.flame.slice(0, k), ember: v.ember.slice(0, k) };
}
