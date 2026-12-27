import type { PeopleView, TribeView } from '../agents/people';
import type { Waterways } from '../world/waterways';
import { FLAT } from './village';

/**
 * Deux peuples dont les camps se touchent : le plus petit est montré à côté du plus grand, jamais dans ses rues.
 * Affichage seulement : on déplace la vue reçue (son camp et ceux qui y sont), la partie n'en sait rien.
 */
const ROOM = 0.06, HERE = 0.5;
/** Où chaque petit s'est mis, pour qu'il ne change pas de côté à chaque message. */
const chosen = new Map<string, number>();

export function apart(v: Pick<PeopleView, 'tribes' | 'tribe' | 'x' | 'y' | 'monuments'>, waters: Waterways): void {
  const W = waters.world.width, far = (x: number) => ((((x % W) + 1.5 * W) % W) - W / 2);
  const camps = v.tribes.map((t, k) => ({ t, k })).filter(({ t }) => t.population > 0 && t.village).sort((a, b) => b.t.population - a.t.population || a.t.id - b.t.id);
  const put: TribeView[] = [];
  for (const { t, k } of camps) {
    const near = put.filter((o) => Math.hypot(far(t.campX - o.campX), t.campY - o.campY) < o.reach + t.reach + 1.2);
    const host = near.find((o) => Math.hypot(far(t.campX - o.campX), (t.campY - o.campY) / FLAT) < o.reach + t.reach * 0.7);
    put.push(t);
    if (!host) continue;
    const dx = far(t.campX - host.campX), dy = t.campY - host.campY, r = host.reach + t.reach + ROOM, key = `${host.id}/${t.id}`;
    const spot = (a: number): [number, number] => [host.campX + Math.cos(a) * r, host.campY + Math.sin(a) * r * FLAT];
    const cost = (a: number) => {
      const [x, y] = spot(a);
      let c = 0;
      for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (waters.isWet(x + ox * t.reach * 0.7, y + oy * t.reach * 0.6, 0.03) || waters.inSea(x + ox * t.reach * 0.8, y + oy * t.reach * 0.7)) c += ox || oy ? 2 : 6;
      for (const o of near) if (o !== host) c += 6 * Math.max(0, o.reach + t.reach - Math.hypot(far(x - o.campX), (y - o.campY) / FLAT));
      for (const m of v.monuments) c += 3 * Math.max(0, t.reach + 0.12 - Math.hypot(far(x - m.x), y - m.y));
      return c;
    };
    let side = chosen.get(key);
    if (side === undefined || cost(side) > 4) {
      // Du côté où il était, s'il en avait un ; sinon là où il y a la place.
      const from = Math.hypot(dx, dy) > 0.05 ? Math.atan2(dy / FLAT, dx) : 0.6;
      let best = Infinity;
      for (let n = 0; n < 24; n++) {
        const turn = ((n % 2 ? 1 : -1) * Math.ceil(n / 2) * Math.PI) / 12, c = cost(from + turn) + 0.35 * Math.abs(turn);
        if (c < best) (best = c), (side = from + turn);
      }
      chosen.set(key, side!);
    }
    const [x, y] = spot(side!), mx = x - host.campX - dx, my = y - host.campY - dy, cx = t.campX, cy = t.campY;
    for (let i = 0; i < v.tribe.length; i++) if (v.tribe[i] === k && Math.hypot(far(v.x[i] - cx), v.y[i] - cy) < HERE) (v.x[i] += mx), (v.y[i] += my);
    t.campX += mx, t.campY += my;
  }
}
