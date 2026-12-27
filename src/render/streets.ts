import { Action, type PeopleView, type TribeView } from '../agents/people';
import { localHour } from '../climate/sun';
import { hash } from '../core/hash';
import { Gear } from '../society/war';
import type { Waterways } from '../world/waterways';
import { FLAT, SQUARE, hasSquare, villagePlan } from './village';

/**
 * Où l'on voit les gens d'une ville.
 *
 * La simulation range au centre tous ceux qui sont « au village » : à trente autour d'un feu, c'est vrai ; à deux mille, c'est une foule en
 * boule au milieu d'une ville vide. Ici, chacun a sa maison (la même pour toute la famille), y rentre à la nuit et y dort derrière sa porte.
 * Le jour, on se croise devant chez soi, chez les voisins et dans les rues, un sur dix est à la place ; le soir, un sur trois y revient.
 * Rien de tout cela ne change la partie : c'est une affaire d'affichage.
 */
const CITY = 120;
/** Jusqu'où « au village » veut dire au centre, et où l'on est vraiment ailleurs (en cases). */
const HEART = 0.36, AWAY = 0.62;
/** Ceux-là restent où ils sont : on se bat, on fuit, on se rassemble. */
const STAY: ReadonlySet<number> = new Set([Action.Assemble, Action.Fight, Action.Defend, Action.Flee, Action.Fallen, Action.March, Action.Besiege, Action.Explore]);

interface Town {
  doors: [number, number][];
  /** Les trois portes les plus proches de chaque porte. */
  near: [number, number][][];
  /** Les grandes rues d'une ville renouvelée : on s'y promène aussi, pas seulement sur la place. */
  walks: [number, number][];
  hour: number;
  /** Tout le monde au centre : on est assiégé, la ville brûle ou se bat. */
  crowd: boolean;
  /** Une grande ville a des pièces chauffées et des bureaux : on y passe une partie du jour. */
  indoor: number;
}

/** À quelle porte l'on frappe : quand la ville grandit, seuls les habitants de la maison neuve déménagent (« jump consistent hash »). */
export function doorOf(key: number, doors: number): number {
  let b = -1, j = 0, seed = key + 1;
  while (j < doors) {
    b = j;
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    j = Math.floor((b + 1) / ((((seed >>> 8) & 0xffff) + 1) / 65537));
  }
  return b;
}

const smooth = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** On s'assoit au bord de la fontaine, on ne marche pas dedans. */
function roundPool(m: { x: Float32Array; y: Float32Array }, k: number, t: TribeView, W: number): void {
  let dx = m.x[k] - t.campX;
  dx -= Math.round(dx / W) * W;
  const dy = m.y[k] - t.campY, r = Math.hypot(dx, dy), edge = SQUARE * 0.96;
  if (r >= edge) return;
  const a = r > 1e-4 ? Math.atan2(dy, dx) : k;
  m.x[k] += Math.cos(a) * edge - dx;
  m.y[k] += Math.sin(a) * edge - dy;
}

export class Streets {
  /** Par habitant : son écart au centre maintenant, et celui vers lequel il marche. */
  private ox = new Float32Array(0);
  private oy = new Float32Array(0);
  private tx = new Float32Array(0);
  private ty = new Float32Array(0);
  /** 1 : il rentre pour de bon, et l'on ne le voit plus une fois la porte passée. */
  private home = new Uint8Array(0);
  /** Un plan ne change que quand la ville bâtit : ses portes et leurs voisines aussi. */
  private known = new WeakMap<object, Pick<Town, 'doors' | 'near' | 'walks'>>();
  private seen: PeopleView | null = null;
  private seed = -1;
  private moved: Float32Array | null = null;
  private still: [Float32Array, Float32Array] = [new Float32Array(0), new Float32Array(0)];

  private aim(v: PeopleView, tick: number, waters: Waterways, W: number): void {
    const most = v.id.reduce((a, b) => Math.max(a, b), 0) + 1;
    if (this.ox.length < most) {
      const grow = (a: Float32Array) => { const b = new Float32Array(most + 512); b.set(a); return b; };
      this.ox = grow(this.ox), this.oy = grow(this.oy), this.tx = grow(this.tx), this.ty = grow(this.ty);
      const h = new Uint8Array(most + 512);
      h.set(this.home);
      this.home = h;
    }
    const towns: (Town | null)[] = v.tribes.map((t) => this.townOf(t, tick, waters, W));
    for (let k = 0; k < v.id.length; k++) {
      const i = v.id[k], town = towns[v.tribe[k]];
      this.home[i] = 0;
      this.tx[i] = this.ty[i] = 0;
      if (!town || town.crowd || v.gear[k] & Gear.Armed || STAY.has(v.action[k])) continue;
      // Chacun son heure : la ville ne se couche pas d'un coup.
      const own = hash(i, 301), up = town.hour >= 5.2 + 2.2 * own && town.hour < 20.2 + 3 * own, late = town.hour >= 17.5 && town.hour < 23;
      const at = doorOf(v.hearth[k], town.doors.length), door = town.doors[at];
      // (Qui dort déjà dort dans son lit, pas devant sa porte.)
      if (!up || v.action[k] === Action.Sleep) {
        [this.tx[i], this.ty[i]] = door;
        this.home[i] = v.torch[k] ? 0 : 1;
        continue;
      }
      // Toutes les six heures, on change d'idée.
      const mood = hash(i * 31 + Math.floor((tick + 6 * own) / 6), 302);
      if (mood < (late ? 0.3 : 0.1)) {
        const own2 = hash(i * 7 + Math.floor(tick / 6), 307), p = town.walks[Math.floor(own2 * town.walks.length * 1.35)];
        if (p) (this.tx[i] = p[0] + 0.02 * (hash(i, 308) - 0.5)), (this.ty[i] = p[1] + 0.02 * (hash(i, 309) - 0.5));
        continue;
      }
      if (mood > 1 - town.indoor) this.home[i] = 1;
      // On ne va pas loin sans raison : au coin de la rue, chez un voisin.
      const next = this.home[i] ? door : town.near[at][Math.floor(3 * hash(i + Math.floor(tick / 6), 306))] ?? door;
      const stroll = this.home[i] ? 0 : 0.7 * hash(i + Math.floor(tick / 6), 303) ** 1.4, a = hash(i, 304) * 6.283, r = this.home[i] ? 0 : 0.05 + 0.05 * hash(i, 305);
      this.tx[i] = door[0] + (next[0] - door[0]) * stroll + Math.cos(a) * r;
      this.ty[i] = door[1] + (next[1] - door[1]) * stroll + Math.sin(a) * r * FLAT;
    }
  }

  private townOf(t: TribeView, tick: number, waters: Waterways, W: number): Town | null {
    if (t.population < CITY || !t.village) return null;
    const plan = villagePlan(t, waters);
    if (plan.homes.length < 12) return null;
    // Devant la porte, pas dans le mur.
    let known = this.known.get(plan);
    if (!known) {
      const doors = plan.homes.map((h): [number, number] => [h.x + Math.sin(h.rot) * 0.055, h.y + Math.cos(h.rot) * 0.05]);
      const way = (a: [number, number], b: [number, number]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
      this.known.set(plan, (known = { doors, walks: (plan.town?.streets ?? []).filter((s) => s.w[0] >= 0.0205).flatMap((s) => s.pts.filter(([x, y]) => Math.hypot(x, y / FLAT) < plan.radius)), near: doors.map((d) => doors.filter((o) => o !== d).sort((a, b) => way(a, d) - way(b, d)).slice(0, 3)) }));
    }
    return {
      ...known,
      hour: localHour(tick, t.campX, W),
      crowd: t.besieged >= 0 || !!t.factions.riot || t.blaze > 0,
      indoor: t.plague.shut ? 0.95 : t.population > 1200 ? 0.5 : t.population > 500 ? 0.3 : 0.12,
    };
  }

  /** À chaque image : écarte du centre ceux qui y sont, et cache ceux qui sont chez eux (sauf la personne que l'on regarde). */
  spread(v: PeopleView, m: { x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array }, seed: number, tick: number, waters: Waterways, W: number, dt: number, selected: number): void {
    if (m.x.length !== v.id.length) return;
    const fresh = seed !== this.seed;
    if (fresh || v !== this.seen) {
      if (fresh) this.ox.fill(0), this.oy.fill(0);
      this.seed = seed;
      this.seen = v;
      this.aim(v, tick, waters, W);
      if (fresh) this.ox.set(this.tx), this.oy.set(this.ty);
    }
    if (this.moved !== m.vx) (this.moved = m.vx), (this.still = [m.vx.slice(), m.vy.slice()]);
    const pool = v.tribes.map(hasSquare);
    const g = 1 - Math.exp(-dt / 900), pace = dt > 0 ? 1000 / dt : 0, [vx, vy] = this.still;
    for (let k = 0; k < v.id.length; k++) {
      const i = v.id[k];
      let { [i]: ox } = this.ox, { [i]: oy } = this.oy;
      const gx = this.tx[i] - ox, gy = this.ty[i] - oy;
      v.gear[k] &= ~Gear.Indoors;
      if (!ox && !oy && !gx && !gy) {
        if (pool[v.tribe[k]]) roundPool(m, k, v.tribes[v.tribe[k]], W);
        continue;
      }
      // Un pas tranquille, jamais une glissade à travers la ville.
      const far = Math.hypot(gx, gy), go = far < 0.004 ? 1 : g;
      this.ox[i] = ox += gx * go;
      this.oy[i] = oy += gy * go;
      const t = v.tribes[v.tribe[k]];
      let dx = m.x[k] - t.campX;
      dx -= Math.round(dx / W) * W;
      const w = 1 - smooth(HEART, AWAY, Math.hypot(dx, m.y[k] - t.campY));
      if (w <= 0) continue;
      m.x[k] += ox * w;
      m.y[k] += oy * w;
      if (pool[v.tribe[k]]) roundPool(m, k, t, W);
      m.vx[k] = vx[k] + gx * go * w * pace * 0.4;
      m.vy[k] = vy[k] + gy * go * w * pace * 0.4;
      if (this.home[i] && w > 0.5 && far < 0.05 && i !== selected) v.gear[k] |= Gear.Indoors;
    }
  }
}
