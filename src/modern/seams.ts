import type { Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { World } from '../world/world';
import { SEAMS, type Seam } from './stuff';

/**
 * Le charbon, le pétrole et l'uranium.
 *
 * Lois du monde :
 * - le charbon est une forêt noyée il y a trois cents millions d'années : on le trouve sous les plaines humides et au pied des collines ;
 * - le pétrole est une mer morte : sous les terres basses, près des côtes et des déserts ;
 * - l'uranium est rare, dans les vieilles roches.
 * Aucune ville ne l'a choisi. Celle qui dort sur le charbon sera riche une fois, celle qui n'a rien l'achètera, ou ira le prendre.
 */
const maps = new WeakMap<World, Uint8Array>();

/** 0 (rien), ou le rang du gisement dans SEAMS, plus un. Ne dépend que de la planète. */
export function seamMap(world: World): Uint8Array {
  const done = maps.get(world);
  if (done) return done;
  const { width: W, height: H, elevation, stone, moisture, coastDistance } = world;
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (elevation[i] < 0) continue;
      const basin = (x >> 3) + (y >> 3) * 1024;
      let seam: Seam | '' = '';
      if (stone[i] > 120 && elevation[i] > 500 && hash(basin, 191) < 0.3 && hash(i, 192) < 0.14) seam = 'uranium';
      else if (elevation[i] < 500 && (moisture[i] < 0.4 || coastDistance[i] <= 2) && hash(basin, 193) < 0.3 && hash(i, 194) < 0.3) seam = 'petrole';
      else if (elevation[i] < 1100 && moisture[i] > 0.35 && hash(basin, 195) < 0.6 && hash(i, 196) < 0.24) seam = 'charbon';
      if (seam) out[i] = SEAMS.indexOf(seam) + 1;
    }
  maps.set(world, out);
  return out;
}

export const seamAt = (world: World, tile: number): Seam | '' => SEAMS[seamMap(world)[tile] - 1] ?? '';

/** Jusqu'où l'on va creuser : on y vit la semaine, et l'on rentre le dimanche. */
export const SEAM_REACH = 5;

/** Avec un train ou des navires, on va le chercher bien plus loin : une concession, un puits au bout du désert. */
export const seamReach = (t: Pick<Tribe, 'modern' | 'harbour'>) => Math.round(SEAM_REACH + 5 * Math.min(1, t.modern.fx.transport) + (t.harbour >= 0 ? 5 * Math.min(1, t.modern.fx.mer) : 0));
/** Pour le pétrole, on ira au bout du monde : des ingénieurs, un derrick, une concession signée avec qui voudra bien. */
const CONCESSION = 14;

const near = new WeakMap<World, Map<string, { seam: Seam; x: number; y: number; far: number }[]>>();
/** Les gisements à portée, du plus proche au plus lointain, avec la case où ils se trouvent. */
export function seamsNear(world: World, t: Pick<Tribe, 'campX' | 'campY' | 'modern' | 'harbour'>): { seam: Seam; x: number; y: number; far: number }[] {
  const W = world.width, map = seamMap(world), cx = Math.floor(t.campX), cy = Math.floor(t.campY), oil = (t.modern.known.moteur ?? 0) > 0.15 ? CONCESSION : 0, reach = seamReach(t), R = reach + oil, key = `${cx},${cy},${reach},${oil}`;
  let seen = near.get(world);
  if (!seen) near.set(world, (seen = new Map()));
  const done = seen.get(key);
  if (done) return done;
  if (seen.size > 400) seen.clear();
  const out: { seam: Seam; x: number; y: number; far: number }[] = [];
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const y = cy + dy, far = Math.hypot(dx, dy);
      if (y < 0 || y >= world.height || far > R) continue;
      const k = map[y * W + ((cx + dx + W) % W)];
      if (k && (far <= reach || SEAMS[k - 1] === 'petrole')) out.push({ seam: SEAMS[k - 1], x: (cx + dx + W) % W + 0.5, y: y + 0.5, far });
    }
  out.sort((a, b) => a.far - b.far);
  seen.set(key, out);
  return out;
}
