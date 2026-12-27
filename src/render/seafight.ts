import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import type { SeaFightView } from '../society/piracy';
import type { Ship } from './ships';

/**
 * Un combat en mer, heure par heure : les deux flottes se font face, se jettent l'une sur l'autre, des navires se couchent et coulent,
 * et les battus s'en vont. La scène est la même en 2D et en relief (voir ships.ts et render3d/ships3d.ts).
 */

/** Une flotte se montre quelques heures avant le choc, et reste un moment après. */
const BEFORE = 3;
const AFTER = 9;
/** Un navire met trois heures à disparaître sous l'eau. */
const SINKING = 3;
const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Au temps de l'acier : les porte-avions derrière, les cuirassés devant ; et des vapeurs réquisitionnés pour porter une armée. */
const steel = (t: TribeView, k: number, army: boolean): Ship['rig'] => (!(t.modern?.navy.iron || t.modern?.navy.decks) ? ((t.modern?.known.bateauvapeur ?? 0) > 0.25 ? 'vapeur' : undefined) : army && k % 2 ? 'vapeur' : k < t.modern.navy.decks ? 'porteavions' : 'cuirassé');

/** @param tick l'heure qu'il est, en continu ; @param time pour que les coques bougent. */
export function fleets(fights: SeaFightView[], tribes: TribeView[], tick: number, time: number): Ship[] {
  const out: Ship[] = [];
  for (const f of fights) {
    if (tick < f.start - BEFORE || tick > f.end + AFTER) continue;
    const close = smooth((tick - f.start + BEFORE) / BEFORE), gone = smooth((tick - f.end) / AFTER) * AFTER * 0.09;
    const big = f.kind === 'bataille';
    for (const side of [0, 1] as const) {
      const n = side ? f.shipsB : f.shipsA, down = side ? f.downB : f.downA, tribe = tribes[side ? f.b : f.a], sail = side ? f.sailB : f.sailA;
      const s = side ? 1 : -1, flees = side ? f.won : !f.won;
      // L'ordre dans lequel ils coulent n'est pas celui de la ligne.
      const order = Array.from({ length: n }, (_, k) => k).sort((a, b) => hash(f.id, a + side * 50) - hash(f.id, b + side * 50));
      for (let k = 0; k < n; k++) {
        const j = hash(f.id * 3 + side, k), at = down[order.indexOf(k)] ?? Infinity;
        const sunk = (tick - at) / SINKING;
        if (sunk >= 1) continue;
        // Avant le choc, une ligne à peu près droite ; ensuite, chacun cherche le flanc d'un autre.
        const alive = Math.min(tick, at), wild = smooth((alive - f.start) / 2) * (big ? 1 : 0.5);
        const wide = (k - (n - 1) / 2) * (big ? 0.17 : 0.12) + (j - 0.5) * 0.06 + wild * 0.09 * Math.sin(alive * 0.55 + j * 9);
        const deep = s * (0.055 + 0.6 * (1 - close) + (big ? 0.05 : 0.02) * j + (tick < at ? gone * (flees ? 1.6 : -0.1) : 0)) + wild * 0.075 * Math.cos(alive * 0.45 + j * 7);
        const turn = wild * (0.9 * Math.sin(alive * 0.4 + j * 6)) + (flees && gone > 0.05 && tick < at ? Math.PI : 0);
        const hx = -s * f.dx, hy = -s * f.dy, c = Math.cos(turn), d = Math.sin(turn);
        out.push({
          x: f.x + f.dx * deep - f.dy * wide,
          y: f.y + f.dy * deep + f.dx * wide,
          dx: hx * c - hy * d,
          dy: hx * d + hy * c,
          color: tribe.color,
          sail: sail ? (big && tick >= f.start && tick <= f.end ? 'roulée' : 'hissée') : '',
          roll: Math.sin(time * 1.4 + j * 6) * 1.4,
          war: big ? j < 0.75 : !side || n > 1,
          rig: big ? steel(tribe, k, f.army >= 0 && !side) : undefined,
          down: Math.max(0, sunk),
        });
      }
    }
  }
  return out;
}
