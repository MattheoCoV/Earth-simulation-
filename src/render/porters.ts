import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { Shop } from '../society/workshops';
import type { CityKind } from './city-shapes';
import { localHour } from '../climate/sun';
import type { VillagePlan } from './village';

/**
 * Ceux qui portent : de la cour des réserves aux ateliers qui travaillent, du port et des portes à la cour. Ils suivent les rues,
 * les bras pleins à l'aller et vides au retour. Décor seulement : ce qu'ils portent est ce dont l'atelier se sert vraiment,
 * mais les réserves de la partie ne bougent pas avec eux (voir society/goods.ts).
 */
export interface Porter {
  kind: CityKind;
  x: number;
  y: number;
  rot: number;
}
type Pt = [number, number];
interface Way { pts: Pt[]; at: number[]; long: number }

const LOADS: Record<Shop, CityKind> = { forge: 'porteurMetal', potier: 'porteurArgile', tannerie: 'porteurPeaux', armurerie: 'porteurMetal', fonderie: 'porteurMetal', tissage: 'porteurSacs', brasserie: 'porteurSacs' };
/** Vitesse d'un porteur, en cases par seconde de l'écran. */
const PACE = 0.035, SIZE = 0.05, JOIN = 0.05;
export const PORTER = SIZE;

const ways = new WeakMap<VillagePlan, Map<string, Way | null>>();
/** Le chemin le plus court par les rues, de `a` à `b`. */
function way(plan: VillagePlan, name: string, a: Pt, b: Pt): Way | null {
  let known = ways.get(plan);
  if (!known) ways.set(plan, (known = new Map()));
  const old = known.get(name);
  if (old !== undefined) return old;
  const nodes: Pt[] = [], next: number[][] = [], link = (i: number, j: number) => (next[i].push(j), next[j].push(i));
  for (const s of plan.town!.streets)
    s.pts.forEach((p, k) => {
      nodes.push(p), next.push([]);
      if (k) link(nodes.length - 2, nodes.length - 1);
      for (let j = 0; j < nodes.length - 1 - k; j++) if (Math.hypot(nodes[j][0] - p[0], nodes[j][1] - p[1]) < JOIN) link(j, nodes.length - 1);
    });
  const gap = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]), near = (p: Pt) => nodes.reduce((m, q, k) => (gap(q, p) < gap(nodes[m], p) ? k : m), 0);
  let out: Way | null = null;
  if (nodes.length) {
    const from = near(a), to = near(b), cost = nodes.map(() => Infinity), back = nodes.map(() => -1), open = new Set([from]);
    cost[from] = 0;
    while (open.size) {
      let at = -1;
      for (const k of open) if (at < 0 || cost[k] < cost[at]) at = k;
      open.delete(at);
      if (at === to) break;
      for (const k of next[at]) {
        const c = cost[at] + gap(nodes[at], nodes[k]);
        if (c < cost[k] - 1e-9) (cost[k] = c), (back[k] = at), open.add(k);
      }
    }
    if (cost[to] < Infinity && gap(nodes[from], a) < 0.2 && gap(nodes[to], b) < 0.2) {
      const pts: Pt[] = [b];
      for (let k = to; k >= 0; k = back[k]) pts.push(nodes[k]);
      pts.push(a), pts.reverse();
      const at = [0];
      for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + gap(pts[k - 1], pts[k]));
      if (at[at.length - 1] > 0.12) out = { pts, at, long: at[at.length - 1] };
    }
  }
  known.set(name, out);
  return out;
}

/** `time` : l'horloge de l'affichage, en millisecondes ; `tick` : l'heure de la partie (personne ne porte rien la nuit). */
export function porters(t: TribeView, plan: VillagePlan, time: number, tick: number, W: number): Porter[] {
  const town = plan.town, out: Porter[] = [];
  if (!town || t.besieged >= 0 || t.blaze > 0 || t.plague.shut) return out;
  const hour = localHour(tick, t.campX, W);
  if (hour < 6 || hour > 20) return out;
  const yard: Pt = [town.yard.x, town.yard.y + town.yard.r * 0.8], late = t.modern.era >= 13;
  const go = (name: string, a: Pt, b: Pt, full: CityKind, shift: number, half = true) => {
    const w = way(plan, name, a, b);
    if (!w) return;
    // Aller, une pause pour décharger, retour, une pause.
    const lap = 2 * w.long + 0.24, d = ((time / 1000) * PACE * (late ? 1.7 : 1) + shift * lap) % lap, back = d > w.long + 0.12, s = back ? Math.max(0, w.long - (d - w.long - 0.12)) : Math.min(w.long, d);
    let k = 1;
    while (k < w.at.length - 1 && w.at[k] < s) k++;
    const f = (s - w.at[k - 1]) / Math.max(1e-6, w.at[k] - w.at[k - 1]), [ax, ay] = w.pts[k - 1], [bx, by] = w.pts[k], e = back ? -1 : 1, l = Math.max(1e-6, Math.hypot(bx - ax, by - ay));
    // Chacun tient sa droite.
    const side = 0.006 * e, dx = (bx - ax) / l, dy = (by - ay) / l;
    out.push({ kind: late ? (back && half ? 'camionVide' : 'camionPlein') : back && half ? 'porteurVide' : full, x: ax + (bx - ax) * f - dy * side, y: ay + (by - ay) * f + dx * side, rot: Math.atan2(dx * e, dy * e) });
  };
  for (const [s, at] of Object.entries(town.shops) as [Shop, { x: number; y: number; rot: number } | null][])
    if (at && t.shops.state[s].why === 'actif') go(s, yard, [at.x + Math.sin(at.rot) * 0.06, at.y + Math.cos(at.rot) * 0.06], LOADS[s], hash(t.id * 7 + s.length, 111));
  // Les marchandises qui entrent en ville : par les portes quand il y a un marché, et par le quai quand des navires accostent.
  if (t.money.market > 0.15) town.gates.slice(0, 3).forEach((g, k) => go(`porte${k}`, [g.x, g.y], yard, k % 2 ? 'porteurSacs' : 'porteurJarres', hash(t.id * 7 + k, 112)));
  if (town.port && t.sea.port >= 0.5 && t.sea.ships) go('port', town.port.shore, yard, 'porteurCaisses', hash(t.id, 113));
  return out;
}
