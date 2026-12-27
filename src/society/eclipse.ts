import { dist, leaderOf, type People } from '../agents/people';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { witness } from './beliefs';
import { atWar, endWar, remember } from './diplomacy';
import { shake, title } from './polity';
import { honor } from './prestige';
import { foretells } from './scholars';
import { recall } from './war';
import { troops } from '../events/news';

/**
 * La nuit en plein jour.
 *
 * Lois du monde :
 * - deux fois par an environ, la Lune passe devant le Soleil, et son ombre trace une bande étroite quelque part sur la planète.
 *   Personne n'y peut rien : le calendrier des éclipses est écrit d'avance dans le ciel de chaque monde ;
 * - il a pourtant une règle. Après dix-huit ans environ, la même éclipse revient, un tiers de tour plus à l'ouest (le « saros » des
 *   astronomes de Babylone). Qui note tout pendant assez longtemps peut donc annoncer le jour ;
 * - qui ne s'y attend pas y voit un message. Selon Hérodote, une bataille entre Lydiens et Mèdes s'est arrêtée net quand le jour est devenu
 *   nuit, et les deux peuples ont fait la paix (on pense à l'éclipse de 585 av. J.-C.) ;
 * - qui l'avait annoncée passe pour quelqu'un à qui le ciel parle.
 */
const SEASON = 177;
/** Le même dessin revient toutes les 37 éclipses : 18 ans d'ici. */
export const SAROS = 37;
/** Demi-largeur de la bande où le jour devient nuit, et longueur de la bande, en part du tour du monde. */
const HALF = 2.2;
const LONG = 0.4;

export interface Eclipse {
  x: number;
  y: number;
  slope: number;
}

/** Chaque planète a son ciel. */
const skies = new WeakMap<World, number>();
function skyOf(world: World): number {
  let s = skies.get(world);
  if (s === undefined) {
    s = 0;
    for (let i = 0; i < world.elevation.length; i += 997) s = (s * 31 + Math.round(1000 * world.elevation[i])) | 0;
    skies.set(world, s);
  }
  return s;
}
function chance(a: number, b: number): number {
  let h = Math.imul(a ^ (b * 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

/** L'ombre de ce jour-là, s'il y en a une. */
export function eclipseOn(world: World, day: number): Eclipse | null {
  if (day <= 0 || day % SEASON) return null;
  const n = day / SEASON, k = n % SAROS, turn = Math.floor(n / SAROS), sky = skyOf(world);
  const W = world.width, H = world.height;
  const y = H * (0.18 + 0.64 * chance(sky, k * 3 + 1)) + 1.2 * turn * (k % 2 ? 1 : -1);
  return { x: (((chance(sky, k * 3) * W - (turn * W) / 3) % W) + W) % W, y, slope: 0.7 * (chance(sky, k * 3 + 2) - 0.5) };
}

/** Voit-on d'ici le soleil disparaître tout entier ? */
export function inShadow(e: Eclipse, x: number, y: number, W: number): boolean {
  let dx = x - e.x;
  dx -= W * Math.round(dx / W);
  return Math.abs(dx) < (LONG * W) / 2 && Math.abs(y - e.y - e.slope * dx) < HALF;
}

export function dailySky(p: People, world: World, chronicle: Chronicle, tick: number, day: number): void {
  const e = eclipseOn(world, day);
  if (!e) return;
  const W = world.width, under = p.tribes.filter((t) => t.population > 0 && inShadow(e, t.campX, t.campY, W));
  // Un seul récit par éclipse, sauf quand elle change le cours des choses.
  let told = halt(p, e, W, chronicle, tick);
  for (const t of under) {
    const seer = foretells(p, t);
    if (seer >= 0) {
      const chief = leaderOf(p, t);
      honor(p, seer, 0.8, 'a annoncé la nuit en plein jour');
      if (chief >= 0) honor(p, chief, 0.3);
      t.grudge *= 0.7;
      chronicle.add(tick, `${p.names[seer]} l'avait annoncé depuis des mois, ${t.age >= 9 ? 'calculs' : 'tablettes'} en main : ce jour-là, le soleil disparaîtrait. À ${t.city || `la tribu ${t.name}`}, tout le monde est monté sur les toits. Le ciel noircit à l'heure dite, puis la lumière revient, et l'on regarde ${p.names[seer]} autrement.`.replace('À la tribu', 'Dans la tribu'), t.id);
      told = true;
      continue;
    }
    const b = t.beliefs.reduce((m, x) => (x.strength > (m?.strength ?? 0) ? x : m), t.beliefs[0]);
    witness(t, b?.kind ?? 'ancetres', 1.2);
    // Quand on a déjà quelque chose à reprocher à celui qui commande, on sait vite à qui le ciel en veut.
    const blame = t.grudge > 0.3;
    if (blame) (t.grudge = Math.min(1, t.grudge + 0.12)), shake(t, 0.25);
    if (told && !blame) continue;
    told = true;
    const back = b ? `, et l'on remercie ${b.name}` : '';
    const scene = [
      `En plein midi, il fait nuit au-dessus de la tribu ${t.name}. Les bêtes se taisent, les gens crient et frappent sur des pots pour faire fuir ce qui mange le soleil. Il revient presque aussitôt${back}.`,
      `Une ombre arrive par l'ouest et couvre les champs de la tribu ${t.name}. On voit les étoiles, il fait froid, les oiseaux vont dormir. Puis un trait de lumière, et le jour est là${back}.`,
      `Quelque chose mord le soleil. Dans la tribu ${t.name}, on rentre les enfants, on se couvre la tête. Quand la lumière revient, plus personne n'a envie de travailler ce jour-là.`,
    ][(day / SEASON + t.id) % 3];
    chronicle.add(tick, `${scene}${blame ? ` Mais on murmure que le ciel en veut à ${title(p, t).replace(/^L/, 'l')}.` : ''}`, t.id);
  }
}

/** Deux armées que la nuit surprend face à face : personne ne veut continuer. */
function halt(p: People, e: Eclipse, W: number, chronicle: Chronicle, tick: number): boolean {
  let any = false;
  for (const a of [...p.armies]) {
    if (a.state === 'garnison' || a.state === 'retour' || a.lead !== a.id || !inShadow(e, a.x, a.y, W)) continue;
    const A = p.tribes[a.tribe], B = p.tribes[a.enemy];
    if (!atWar(A, B) || dist(a.x, a.y, B.campX, B.campY, W) > 2.5) continue;
    // Une armée dont les savants l'avaient dit reste en place : la peur n'est que d'un côté, et c'est l'autre qui cède.
    const wise = foretells(p, A) >= 0;
    endWar(A, B, tick);
    recall(p, a.id, tick);
    for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'ciel', 0.4, 'le ciel lui-même nous a séparés', tick, 0.6);
    chronicle.add(
      tick,
      wise
        ? `Les ${troops(A)} de la tribu ${A.name} savaient que le soleil s'éteindrait ce jour-là. Ceux de la tribu ${B.name}, non : ils jettent leurs armes et demandent la paix.`
        : `Les ${troops(A)} des tribus ${A.name} et ${B.name} se font face quand le jour devient nuit. Les armes tombent des mains. Personne ne veut se battre contre le ciel : on fait la paix sur place, et chacun rentre chez soi.`,
      A.id,
    );
    if (wise) B.silver *= 0.7;
    any = true;
  }
  return any;
}

/** Combien de jours avant la prochaine éclipse, ici ? (pour qui sait compter les saros) */
export function nextEclipse(world: World, x: number, y: number, tick: number): number {
  const today = Math.floor(tick / TICKS_PER_DAY);
  for (let day = Math.ceil((today + 1) / SEASON) * SEASON; day < today + 360 * 60; day += SEASON) if (inShadow(eclipseOn(world, day)!, x, y, world.width)) return day - today;
  return -1;
}
