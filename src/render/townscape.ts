import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { raising } from '../society/homes';
import { SHOPS, type Shop } from '../society/workshops';
import type { Kind } from './buildings';
import { hasTiles } from './cityfire';
import { FIRES, type CityKind } from './city-shapes';
import { TONES, glazed, shade, type Palette } from './materials';
import { grainLevel, reserves, type Store } from './reserves';
import { homeKind } from './town-shapes';
import type { TownPlan } from './townplan';
import { FLAT, STATUES, hallLook, type Home, type VillagePlan } from './village';

/**
 * Tout ce qui se dresse dans une ville renouvelée, une seule fois pour la carte 2D et la vue en relief : quel dessin, où, de quelle couleur.
 * Chaque bâtiment vient de la simulation ; ses réserves et ses ateliers montrent les vrais chiffres (voir reserves.ts et society/shopstate.ts).
 * Seuls les objets marqués `decor` sont là pour l'ambiance.
 */
export interface Thing {
  kind: Kind;
  x: number;
  y: number;
  size: number;
  rot: number;
  look: Palette;
  /** Un peu plus haut ou plus bas que son voisin. */
  tall: number;
  light: number;
  /** Ce que l'on ouvre en le touchant ('' : rien, c'est un petit objet). */
  about: About | '';
  decor?: boolean;
  /** Posé à plat : on marche dessus. */
  low?: boolean;
  /** Au-dessus de l'eau : à la hauteur du quai, pas du fond. */
  afloat?: boolean;
  /** La maison du plan (pour les incendies). */
  home?: Home;
  /** Un petit objet que l'on ne montre que de près. */
  small?: boolean;
}
export type About = 'maison' | 'chantier' | 'centre' | 'grenier' | 'entrepot' | 'port' | 'puits' | 'marche' | 'enclos' | `atelier:${Shop}` | `reserve:${Store}`;
/** Un feu ou une fumée, en cases par rapport au centre de la ville ; `h` : la hauteur. */
export interface Hearth {
  x: number;
  y: number;
  h: number;
  size: number;
}
export interface Townscape {
  key: string;
  things: Thing[];
  /** Les foyers des ateliers où l'on travaille, et leurs fumées. */
  fires: Hearth[];
  smokes: Hearth[];
  /** Les lanternes et les fenêtres, la nuit : x, y, rayon. */
  lights: [number, number, number][];
  /** Où paît le troupeau. */
  herd: { x: number; y: number; r: number };
}

/** Largeur d'une maison ordinaire, d'un atelier, du sanctuaire, du grenier, de l'entrepôt, d'un tas, d'un étal, en cases. */
const HOUSE = 0.096, WORKSHOP = 0.112, HALL = 0.2, SILO = 0.115, STORE = 0.088, PILE = 0.041, STALL = 0.062;
/** Pas de deux maisons voisines pareilles. */
const HOUSES: CityKind[] = ['petite', 'galerie', 'jumelle', 'equerre'];

const known = new WeakMap<VillagePlan, { key: string; colors: Palette; scape: Townscape }>();

/** `colors` : les couleurs de la tribu, `tiles` : les mêmes avec un toit de tuiles. */
export function townscape(t: TribeView, plan: VillagePlan, colors: Palette, tiles: Palette): Townscape | null {
  if (!plan.town) return null;
  const stocks = reserves(t), comfort = Math.round(Math.min(1, t.goods.comfort) * 5) / 5, rise = plan.next && raising(t) ? 1 + Math.floor((t.homes % 1) * 4) : 0;
  const key = [
    stocks.map((r) => r.bays.map((b) => b.kind).join()).join(), grainLevel(t), Math.round(t.hall * 20), Math.round(t.granary * 20), t.hallKind, t.site, comfort, rise, Math.round(t.tiles * 50), t.better.storeys, t.better.solid, t.better.mansions,
    SHOPS.map((s) => t.shops.state[s].why + Math.round(t.shops.built[s] * 5)).join(), Math.round(t.sea.port * 10), Math.round(t.money.market * 8), t.town.fair, t.well, t.patrons.statues, t.besieged >= 0,
  ].join('/');
  const old = known.get(plan);
  if (old && old.key === key && old.colors === colors) return old.scape;
  const scape = lay(t, plan, plan.town, colors, tiles, stocks, comfort, rise, key);
  known.set(plan, { key, colors, scape });
  return scape;
}

function lay(t: TribeView, plan: VillagePlan, town: TownPlan, colors: Palette, tiles: Palette, stocks: ReturnType<typeof reserves>, comfort: number, rise: number, key: string): Townscape {
  const things: Thing[] = [], fires: Hearth[] = [], smokes: Hearth[] = [], lights: Townscape['lights'] = [], id = t.id + 1;
  const u = (n: number, salt: number) => hash(id * 131 + n, salt);
  const put = (kind: Kind, x: number, y: number, size: number, rot: number, about: Thing['about'], more: Partial<Thing> = {}): Thing => {
    const one: Thing = { kind, x, y, size, rot, look: colors, tall: 1, light: 1, about, ...more };
    things.push(one);
    return one;
  };
  const decor = (kind: CityKind, x: number, y: number, size: number, rot: number, more: Partial<Thing> = {}) => put(kind, x, y, size, rot, '', { decor: true, small: true, ...more });
  /** Un point donné dans le repère d'un bâtiment (x à droite de la porte, z devant). */
  const local = (o: { x: number; y: number; rot: number }, x: number, z: number): [number, number] => [o.x + x * Math.cos(o.rot) + z * Math.sin(o.rot), o.y + z * Math.cos(o.rot) - x * Math.sin(o.rot)];
  const roofed = t.tiles > 0 ? tiles : colors;

  // --- Les maisons ---
  const kinds: CityKind[] = [];
  plan.homes.forEach((h, n) => {
    const rank = homeKind(t, n), rich = rank === 'etage' || rank === 'hotel';
    let pick = Math.floor(u(n, 61) * HOUSES.length), near = -1, best = 0.17;
    // On regarde le voisin le plus proche déjà posé : à côté d'une maison, une autre façon de bâtir.
    for (let k = 0; k < n; k++) {
      const d = Math.hypot(plan.homes[k].x - h.x, plan.homes[k].y - h.y);
      if (d < best) (best = d), (near = k);
    }
    if (near >= 0 && kinds[near] === HOUSES[pick]) pick = (pick + 1 + Math.floor(u(n, 62) * (HOUSES.length - 1))) % HOUSES.length;
    const kind = rich ? 'etagee' : rank === 'village' && pick > 1 ? HOUSES[pick - 2] : HOUSES[pick];
    kinds.push(kind);
    // Le temps marque davantage les maisons quand la ville est pauvre.
    const age = Math.max(0, u(n, 63) * 1.1 - 0.25 - 0.65 * comfort) * (rich ? 0.3 : 1);
    put(kind, h.x, h.y, HOUSE * h.size * (rich ? 1.05 : 1), h.rot, 'maison', { look: shade(hasTiles(t, n) ? tiles : colors, Math.floor(u(n, 64) * TONES), age), tall: 0.92 + 0.2 * u(n, 65), light: 0.94 + 0.14 * u(n, 66), home: h });
    if (u(n, 67) < 0.5) lights.push([...local(h, 0, 0.055), 0.05]);
  });
  // La maison que l'on bâtit, par étapes.
  if (plan.next && rise) {
    const h = plan.next, size = HOUSE * h.size;
    if (rise === 1) put('fondations', h.x, h.y, size, h.rot, 'chantier');
    else if (rise === 2) put('charpente', h.x, h.y, size, h.rot, 'chantier');
    else {
      put(rise === 3 ? 'charpente' : 'petite', h.x, h.y, size, h.rot, 'chantier', { look: shade(tiles, 0) });
      put('echafaudage', ...local(h, 0, 0.056 * h.size), size * 0.9, h.rot, 'chantier');
    }
    decor('buches', ...local(h, 0.06, 0.02), 0.03, h.rot + 1.2);
  }

  // --- Le pouvoir et la foi ---
  const [hx, hy] = plan.hall;
  if (t.hall > 0.02) {
    const first = !t.stood.hall, busy = t.site === t.hallKind && t.hall < 1, worn = Math.max(0, Math.min(1, (0.9 - t.hall) / 0.75));
    const fine = t.tiles > 0.2 ? glazed(tiles) : colors;
    if (first && t.hall < 0.22) put('fondations', hx, hy, HALL * 1.1, 0, 'centre');
    else if (first && t.hall < 0.5) put('charpente', hx, hy, HALL * 1.1, 0, 'centre');
    else if (t.hallKind === 'temple') put(!first && t.hall < 0.75 ? 'sanctuaireUse' : 'sanctuaire', hx, hy, HALL, 0, 'centre', { look: first ? fine : weathered(fine, worn), tall: first ? 0.45 + 0.55 * t.hall : 1 });
    else put(hallLook(t)[0], hx, hy, HALL * 0.95, 0, 'centre', { look: weathered(roofed, first ? 0 : worn) });
    if (busy) for (const e of [-1, 1]) put('echafaudage', hx + e * 0.11, hy + 0.05, 0.11, e * 0.5, 'centre');
    lights.push([hx - 0.07, hy + 0.13, 0.07], [hx + 0.07, hy + 0.13, 0.07]);
    decor('lanterne', hx - 0.09, hy + 0.155, 0.05, 0, { small: false }), decor('lanterne', hx + 0.105, hy + 0.15, 0.05, 0, { small: false });
  }

  // --- La cour des réserves : le grenier, l'entrepôt, et devant eux chaque matière à sa place ---
  const { x: yx, y: yy } = town.yard;
  if (t.granary > 0.02) {
    const first = !t.stood.granary, worn = Math.max(0, Math.min(1, (0.9 - t.granary) / 0.75)), gx = yx - 0.066, gy = yy - 0.062;
    if (first && t.granary < 0.3) put('fondations', gx, gy, SILO, 0.06, 'grenier');
    else if (first && t.granary < 0.7) put('charpente', gx, gy, SILO, 0.06, 'grenier');
    else put(`silo${grainLevel(t)}` as CityKind, gx, gy, SILO, 0.06, 'grenier', { look: weathered(roofed, first ? 0 : worn) });
    if (t.site === 'grenier') put('echafaudage', gx - 0.02, gy + 0.05, 0.08, 0, 'grenier');
  }
  put('entrepot', yx + 0.067, yy - 0.068, STORE, -0.07, 'entrepot', { look: shade(roofed, 4) });
  const bays = stocks.flatMap((r) => r.bays), row = Math.max(5, Math.ceil(bays.length / 3));
  bays.forEach((b, k) => {
    const line = Math.floor(k / row), n = Math.min(row, bays.length - line * row), at = k % row;
    put(b.kind, yx + (at - (n - 1) / 2) * (PILE * 1.1) + 0.004 * (u(k, 68) - 0.5), yy + 0.006 + line * PILE * 1.13 + 0.005 * (u(k, 69) - 0.5), PILE, 0.08 * (u(k, 70) - 0.5), `reserve:${b.store}`);
  });
  decor('charretteBois', yx + 0.128, yy + 0.03, 0.036, 0.7), decor('charrette', yx - 0.128, yy + 0.045, 0.036, -0.5);

  // --- Le quartier des artisans ---
  for (const s of SHOPS) {
    const at = town.shops[s], { why } = t.shops.state[s], built = t.shops.built[s];
    if (!at || why === 'absent') continue;
    const about = `atelier:${s}` as const, on = why === 'actif';
    if (why === 'chantier') {
      put(built < 0.3 ? 'fondations' : 'charpente', at.x, at.y, WORKSHOP, at.rot, about);
      if (built >= 0.6) put('echafaudage', ...local(at, 0, 0.06), WORKSHOP * 0.9, at.rot, about);
      continue;
    }
    if (why === 'ruine') {
      put('charpente', at.x, at.y, WORKSHOP, at.rot, about, { look: weathered(colors, 1), tall: 0.7 });
      continue;
    }
    put(`${s}${on ? 'Actif' : 'Clos'}` as CityKind, at.x, at.y, WORKSHOP, at.rot, about, { look: shade(roofed, SHOPS.indexOf(s)), light: 1.02 });
    const f = FIRES[`${s}Actif` as CityKind];
    if (!f || !on) continue;
    const spot = (x: number, h: number, z: number, size: number): Hearth => {
      const [px, py] = local(at, x * WORKSHOP, z * WORKSHOP);
      return { x: px, y: py, h: h * WORKSHOP, size };
    };
    if (f.fire) fires.push(spot(f.fire[0], f.fire[1], f.fire[2], f.fire[3] * WORKSHOP)), lights.push([fires[fires.length - 1].x, fires[fires.length - 1].y, 0.07]);
    smokes.push(spot(...f.flue, WORKSHOP));
  }

  // --- La place : le marché, le puits, les statues ---
  const rays = town.streets.filter((s) => Math.hypot(...s.pts[0]) < 0.16).map((s) => Math.atan2(s.pts[1][1], s.pts[1][0]));
  const n = t.money.market < 0.08 ? 0 : t.town.fair ? 8 : 1 + Math.floor(t.money.market * 7), cloths: CityKind[] = ['etalFruits', 'etalPots', 'etalGrain', 'etalDraps'];
  for (let k = 0, set = 0; k < 24 && set < n; k++) {
    // D'un côté puis de l'autre, en laissant passer les rues et la façade du temple.
    const a = 0.35 + (k % 2 ? Math.PI - 0.7 : 0) + (k % 2 ? 1 : -1) * Math.floor(k / 2) * 0.27, x = Math.cos(a) * 0.112, y = Math.sin(a) * 0.112;
    if (rays.some((r) => Math.abs(Math.atan2(Math.sin(r - a), Math.cos(r - a))) < 0.24) || Math.sin(a) < -0.72) continue;
    if (things.some((o) => o.about === 'marche' && Math.hypot(o.x - x, o.y - y) < 0.062) || (t.well && Math.hypot(plan.well[0] - x, plan.well[1] - y) < 0.045)) continue;
    put(cloths[(set + t.id) % 4], x, y, STALL, Math.cos(a) * -0.45, 'marche', { light: 1.05 });
    set++;
  }
  if (t.well) put('puits', ...plan.well, 0.05, 0.3, 'puits', { look: shade(roofed, 3) });
  for (const [bx, by] of STATUES.slice(0, t.patrons.statues)) if (plan.dry(bx, by, 0.02)) put('statue', bx, by, 0.045, -0.3, '');

  // --- Le port : un quai le long du rivage, le ponton jusqu'aux navires, la grue ---
  if (town.port && t.sea.port > 0.1) {
    const { shore: [px, py], berth: [bx, by], rot } = town.port, dx = Math.sin(rot), dy = Math.cos(rot), done = Math.min(1, t.sea.port);
    const long = Math.hypot(bx - px, by - py), ax = (bx - px) / (long || 1), ay = (by - py) / (long || 1), along = Math.atan2(ax, ay);
    // La carte 2D raccourcit ce qui fuit vers le fond : les tronçons du ponton s'y chevauchent pour ne jamais laisser de trou.
    const step = 0.062 * (1 - 0.4 * Math.abs(ay)), many = Math.max(0, Math.floor((long - 0.03) / step));
    for (let k = -2; k <= 2; k++) if (k === 0 || done > 0.3) put('quai', px + dy * k * 0.072 + dx * 0.012, py - dx * k * 0.072 + dy * 0.012 + 0.004 * (k % 2), 0.072, rot, 'port', { low: true, afloat: true });
    for (let k = 0; k < Math.round(many * done); k++) put('ponton', px + ax * (0.05 + k * step), py + ay * (0.05 + k * step), 0.063, along, 'port', { low: true, afloat: true, tall: k % 2 ? 1 : 0.97 });
    if (done > 0.5) put('grue', px + dy * 0.1, py - dx * 0.1, 0.07, rot, 'port', { afloat: true });
    decor('caisses', px - dy * 0.075, py + dx * 0.075, 0.042, rot + 0.4, { afloat: true, small: false }), decor('tonneaux', px + dy * 0.045 - dx * 0.008, py - dx * 0.045 - dy * 0.008, 0.036, rot, { afloat: true });
    decor('filets', px - dy * 0.15, py + dx * 0.15 - 0.012, 0.055, rot, { afloat: true, small: false });
    if (plan.dry(px - 0.2, py - 0.03, 0.02)) decor('barque', px - 0.2, py - 0.03, 0.06, 1.1, { small: false });
    lights.push([px, py, 0.08]);
  }

  // --- Les ponts, l'enclos ---
  for (const b of town.bridges) put('passerelle', b.x, b.y, b.long, b.rot, '', { low: true, afloat: true });
  const herd = town.pen ? { x: town.pen.x, y: town.pen.y, r: town.pen.r } : { x: -0.12, y: 0.25, r: 0.07 };

  // --- Ce qui traîne aux abords ---
  const rich = comfort > 0.45;
  town.corners.forEach((c, k) => {
    const v = u(k, 71), w = u(k, 72);
    if (c.r > 0.05) {
      if (v < 0.55) decor(w < 0.5 ? 'potagerA' : 'potagerB', c.x, c.y, Math.min(0.095, c.r * 1.35), (w - 0.5) * 1.2, { small: false });
      else decor('arbreA', c.x, c.y, 0.085 + 0.02 * w, w * 6, { small: false });
      if (c.r > 0.07) decor(v < 0.55 ? 'arbreC' : 'linge', c.x + c.r * 0.62, c.y - c.r * 0.45, v < 0.55 ? 0.08 : 0.06, w * 2, { small: false });
    } else if (c.r > 0.034) {
      if (v < 0.42) decor((['arbreA', 'arbreB', 'arbreC'] as const)[Math.floor(w * 3)], c.x, c.y, 0.07 + 0.02 * w, w * 6, { small: false });
      else if (v < 0.6) decor('linge', c.x, c.y, 0.058, (w - 0.5) * 1.4);
      else if (v < 0.76) decor('potagerB', c.x, c.y, c.r * 1.4, (w - 0.5) * 2);
      else decor('buches', c.x, c.y, 0.05, (w - 0.5) * 2.4);
    } else if (v < 0.3) decor('arbreB', c.x, c.y, 0.056, w * 6, { small: false });
    else decor((rich ? ['tonneaux', 'caisses', 'charretteVide', 'buches', 'linge'] as const : ['buches', 'tonneaux', 'linge', 'buches', 'charretteVide'] as const)[Math.floor(w * 5)], c.x, c.y, 0.036, (v - 0.5) * 3);
  });
  // Des arbres et des buissons partout où il reste de l'ombre à faire : une ville basse est aussi un jardin.
  const taken: [number, number, number][] = [
    ...plan.homes.map((h): [number, number, number] => [h.x, h.y, 0.05 * h.size]), ...Object.values(town.shops).flatMap((h): [number, number, number][] => (h ? [[h.x, h.y, 0.07]] : [])),
    [town.square.x, town.square.y, town.square.r + 0.01], [hx, hy, 0.13], [yx, yy, town.yard.r + 0.02], ...(town.pen ? [[town.pen.x, town.pen.y, town.pen.r + 0.02] as [number, number, number]] : []), ...(plan.next ? [[plan.next.x, plan.next.y, 0.05] as [number, number, number]] : []),
    ...town.corners.map((c): [number, number, number] => [c.x, c.y, Math.min(0.05, c.r)]), ...town.streets.flatMap((s) => s.pts.map(([x, y]): [number, number, number] => [x, y, s.w[0] / 2 + 0.004])),
  ];
  for (let k = 0, set = 0; k < 420 && set < 34; k++) {
    const a = u(k, 74) * 6.283, d = plan.radius * 0.95 * Math.sqrt(u(k, 75)), x = Math.cos(a) * d, y = Math.sin(a) * d, big = set < 14;
    if (!plan.dry(x, y, 0.02) || taken.some(([ox, oy, r]) => Math.hypot(ox - x, oy - y) < r + (big ? 0.022 : 0.012))) continue;
    taken.push([x, y, 0.03]), set++;
    decor(big ? (['arbreA', 'arbreC', 'palmier'] as const)[Math.floor(u(k, 76) * 3)] : 'arbreB', x, y, big ? 0.066 + 0.03 * u(k, 77) : 0.04 + 0.016 * u(k, 77), u(k, 78) * 6, { small: false, light: 0.94 + 0.14 * u(k, 79) });
  }
  // Une lanterne de loin en loin, dans les grandes rues.
  town.streets.forEach((s, n) => {
    if (s.w[0] < 0.03) return;
    for (let k = 5; k < s.pts.length - 1; k += 8) {
      const [ax, ay] = s.pts[k - 1], [bx, by] = s.pts[k], l = Math.hypot(bx - ax, by - ay) || 1, side = (k + n) % 2 ? 1 : -1, x = bx - ((by - ay) / l) * side * (s.w[0] / 2 + 0.006), y = by + ((bx - ax) / l) * side * (s.w[0] / 2 + 0.006);
      if (!plan.dry(x, y, 0.01) || plan.homes.some((h) => Math.hypot(h.x - x, h.y - y) < 0.05 * h.size) || Object.values(town.shops).some((h) => h && Math.hypot(h.x - x, h.y - y) < 0.058)) continue;
      decor('lanterne', x, y, 0.036, 0), lights.push([x, y, 0.055]);
    }
  });
  if (t.money.market > 0.3) {
    const [x, y] = [-0.035, 0.1];
    if (rays.every((r) => Math.abs(Math.atan2(Math.sin(r - Math.atan2(y, x)), Math.cos(r - Math.atan2(y, x)))) > 0.25)) decor('charrette', x, y, 0.036, 2.2);
  }
  return { key, things, fires, smokes, lights, herd };
}
/** L'usure d'un grand bâtiment, sans changer ses couleurs d'origine. */
const weathered = (p: Palette, age: number): Palette => (age <= 0 ? p : shade(p, -1, age));

/** Où paît la bête numéro `b` du troupeau. */
export const grazing = (scape: Townscape, id: number, b: number): [number, number] => {
  const { x, y, r } = scape.herd, a = hash(id * 97 + b, 0) * 6.283, d = r * 0.8 * Math.sqrt(hash(id * 97 + b, 1));
  return [x + Math.cos(a) * d, y + Math.sin(a) * d * FLAT];
};
