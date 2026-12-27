import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { release, moveTo } from '../society/bondage';
import { isVillage } from '../society/cohesion';
import { AT_VILLAGE } from '../society/country';
import type { Farm } from '../society/farms';
import { convert, mainFaith } from '../society/faith';
import { addHomes, PER_HOME } from '../society/homes';
import { inherit } from '../society/pacts';
import { free, moveHome, topOf, vassalsOf } from '../society/realm';
import { borrowWord } from '../society/speech';
import { holdLand } from '../society/territory';
import type { World } from '../world/world';
import { bygone } from './state';
import { anew } from '../events/news';

/**
 * Les petits peuples qu'une ville rattrape.
 *
 * Loi du monde : une ville moderne s'étend, et ses rues finissent par toucher ceux qui vivaient à côté d'elle. Vingt personnes ne restent
 * pas un pays à elles seules entre deux réverbères : elles entrent dans la ville, avec leurs maisons, leurs bêtes et leur nom, qui devient
 * celui d'un quartier (ainsi Montmartre, Hampstead ou Charlottenbourg). Plus loin, un village qui parle déjà la langue de la ville
 * depuis des dizaines d'années finit par rejoindre son pays. Personne n'y est forcé : ceux qui ne l'aiment pas gardent leur feu.
 */

/** Au-delà de tant d'habitants, ou si la ville n'est pas bien plus grande, on reste un pays. */
const SMALL = 60, BIGGER = 8;
/** Les rues d'une ville vont jusque-là après ses dernières maisons, et son pays jusque-là autour d'elle (en cases). */
const STREETS = 1.6, COUNTRY = 4.6;
/** Chaque mois : la chance que l'on se décide, dans les rues de la ville (un an et demi), et dans la campagne (sept ans). */
const SOON = 0.055, SLOWLY = 0.012;
/** Plus près que cela, il n'y a pas la place d'un quartier à part : on vit dans la ville même. Et deux endroits si proches n'en font qu'un. */
const WITHIN = 0.7, SAME_PLACE = 0.7;

type Way = 'rues' | 'feu' | 'pays';

/** Une fois par mois : quelqu'un, à côté, veut-il devenir d'ici ? */
export function drawTogether(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!bygone(t) || !t.city || t.population < 200 || t.besieged >= 0 || t.plague || t.grain < 6 * t.population) return;
  for (const V of p.tribes) {
    const way = joins(p, t, V, world.width);
    if (!way || !rng.chance(way === 'pays' ? SLOWLY : SOON)) continue;
    welcome(p, world, t, V, way, rng, chronicle, tick);
    return;
  }
}

/** V peut-elle entrer dans la ville de `t`, et de quelle façon ? */
export function joins(p: People, t: Tribe, V: Tribe, W: number): Way | '' {
  if (V === t || V.population <= 0 || V.population > SMALL || V.city || BIGGER * V.population > t.population) return '';
  const far = dist(t.campX, t.campY, V.campX, V.campY, W);
  if (far > Math.max(COUNTRY, t.reach + STREETS)) return '';
  // Une vassale d'une autre ville n'est pas à prendre ; et l'on n'entre pas chez des gens que l'on n'aime pas.
  if (V.overlord >= 0 ? topOf(p, V) !== topOf(p, t) : (t.relations[V.id] ?? 0) < 0.25) return '';
  if (V.atWar.length || V.besieged >= 0 || V.plague || V.blaze || vassalsOf(p, V).length || (p.members[V.id] ?? []).some((i) => p.alive[i] && p.army[i] >= 0) || p.lodes.treks.some((k) => k.from === V.id)) return '';
  // On va vers la ville la plus proche.
  if (p.tribes.some((o) => o !== t && o.population >= 200 && o.city && bygone(o) && dist(o.campX, o.campY, V.campX, V.campY, W) < far)) return '';
  if (!isVillage(V)) return 'feu';
  if (far < t.reach + STREETS) return 'rues';
  return V.blend >= 1 || (V.overlord < 0 && t.relations[V.id] > 0.8) ? 'pays' : '';
}

function welcome(p: People, world: World, t: Tribe, V: Tribe, way: Way, rng: Rng, chronicle: Chronicle, tick: number): void {
  const n = V.population, chief = V.chief, one = V.blend >= 1;
  // Les otages rentrent chez eux ; les siens, au loin, n'ont plus de parole à garantir.
  for (const h of V.hostages) if (p.alive[h.who] && p.tribe[h.who] === V.id && p.tribes[h.from].population > 0) moveHome(p, h.who, V, p.tribes[h.from]);
  V.hostages = [];
  for (const o of p.tribes) o.hostages = o.hostages.filter((h) => h.from !== V.id);

  const place = settleAt(t, V, world), faith = mainFaith(V);
  for (const i of (p.members[V.id] ?? []).filter((k) => p.alive[k])) {
    const at = [p.x[i], p.y[i], p.targetX[i], p.targetY[i], p.waterX[i], p.waterY[i]];
    release(p, i);
    moveTo(p, i, t, false);
    // Personne ne déménage : c'est la ville qui est venue.
    if (place) [p.x[i], p.y[i], p.targetX[i], p.targetY[i], p.waterX[i], p.waterY[i]] = at;
    p.post[i] = place ? place.tile : AT_VILLAGE;
    p.origin[i] = one || p.origin[i] === t.id ? -1 : V.id;
    p.movedAt[i] = p.origin[i] >= 0 ? tick : -1;
    p.boundAt[i] = tick;
  }
  if (place) place.people += n;
  addHomes(t, V.homes);
  V.homes = 0;
  V.farms = [];
  inherit(p, t, V, tick);
  t.silver += V.silver;
  V.silver = 0;
  if (faith >= 0) convert(t, faith, (0.8 * n) / t.population);
  if (!one) borrowWord(V, t, rng);

  // Ses vieilles pierres, ses terres et ses mines sont à la ville.
  for (const m of p.monuments) if (m.tribe === V.id) m.tribe = t.id;
  for (const v of p.lodes.list) {
    if (v.owner === V.id) (v.owner = t.id), v.known.includes(t.id) || v.known.push(t.id);
    if (v.lord === V.id) v.lord = v.owner === t.id ? -1 : t.id;
  }
  p.lines = p.lines.filter((l) => l.a !== V.id && l.b !== V.id);
  if (p.land) {
    const { owner } = p.land;
    for (let k = 0; k < owner.length; k++) if (owner[k] === V.id) owner[k] = t.id;
    if (place) holdLand(p.land, world, t.id, place.tile);
  }
  free(V);
  V.chief = V.ruler = -1;
  V.into = t.id;
  chronicle.add(tick, tale(p, t, V, way, n, chief), t.id);
}

/** Un quartier, ou un village de plus, là où ils vivaient. (Rien si c'est au cœur de la ville.) */
function settleAt(t: Tribe, V: Tribe, world: World): Farm | null {
  const W = world.width, near = (o: { x: number; y: number }) => dist(o.x, o.y, V.campX, V.campY, W);
  if (dist(t.campX, t.campY, V.campX, V.campY, W) < WITHIN) return null;
  const homes = Math.max(1, Math.round(Math.min(V.homes, V.population / PER_HOME)));
  const old = t.farms.filter((f) => near(f) < SAME_PLACE).sort((a, b) => near(a) - near(b))[0];
  if (old) {
    old.homes += homes;
    if (!old.name) (old.name = V.name), (old.was = V.id);
    return old;
  }
  const tile = Math.floor(V.campY) * W + ((Math.floor(V.campX) + W) % W);
  if (t.farms.some((f) => f.tile === tile) || t.hamlets.some((h) => h.tile === tile)) return null;
  const f: Farm = { tile, x: V.campX, y: V.campY, homes, hands: 0, people: 0, name: V.name, was: V.id };
  t.farms.push(f);
  return f;
}

function tale(p: People, t: Tribe, V: Tribe, way: Way, n: number, chief: number): string {
  const C = t.city, v = V.name, who = n > 1 ? `ses ${n} habitants` : 'son dernier habitant';
  if (way === 'feu') {
    const ways = [
      `La tribu ${v} fait le tour de ${C} comme chaque année, et ne trouve plus un passage qui ne soit pas une rue. On pose les paquets pour de bon. L’endroit s’appellera ${v}.`,
      `À deux pas des dernières maisons de ${C}, on se serrait encore autour d’un feu. Cet hiver, la ville a prêté des toits. Au printemps, personne n’a su dire quand il fallait les rendre : les gens de la tribu ${v} sont d’ici.`,
      `Plus de gibier depuis longtemps, et le dernier chemin de la tribu ${v} traverse trois jardins. On cesse de marcher aux portes de ${C}. Les vieux montrent aux petits comment on allume un feu avec deux bouts de bois. Les petits demandent pourquoi.`,
    ];
    if (chief >= 0 && p.alive[chief]) {
      const he = p.sex[chief] === 1;
      ways.push(`${p.names[chief]}, qui guidait la tribu ${v}, avait juré de ne jamais dormir sous un toit. La première nuit à ${C}, on ${he ? 'le' : 'la'} trouve ${he ? 'couché' : 'couchée'} dans la cour. La deuxième, il pleut. Les siens restent.`);
    }
    return anew(p, 'rejoindre-feu', ways);
  }
  if (way === 'pays')
    return anew(p, 'rejoindre-pays', [
      `Le village de la tribu ${v} parlait comme ${C}, comptait comme ${C} et se mariait à ${C}. Il ne lui restait qu’un sceau, et personne ne savait plus dans quel tiroir. ${v} est maintenant un village de la ville.`,
      `Au dernier conseil de la tribu ${v}, ils étaient quatre, dont un qui s’était trompé de porte. On vote en dix minutes : ${v} rejoint le pays de ${C}, et garde son nom, sa fête et son puits.`,
      `${C} et la tribu ${v} tenaient chacune un registre des mêmes personnes. On garde le mieux écrit. ${v} devient un village de la ville, et le scribe qui perd sa place obtient l’auberge.`,
      `La borne qui séparait ${C} du village de la tribu ${v} servait depuis longtemps de banc. On vient l’enlever. Une vieille dame proteste, alors on enlève la frontière et on laisse le banc.`,
    ]);
  return anew(p, 'rejoindre-rues', [
    `Les rues de ${C} sont arrivées jusqu’aux maisons de la tribu ${v}. Un matin, le porteur de lettres cesse de demander où finit la ville. ${v} est maintenant un de ses quartiers, et ${who} y gardent leur four et leur fontaine.`.replace('dernier habitant y gardent leur four et leur', 'dernier habitant y garde son four et sa'),
    `Le village de la tribu ${v} avait ses champs, puis un seul pré, puis la vue sur un mur. Il demande lui-même à entrer dans ${C}, pourvu qu’on lui laisse son nom. On l’écrit au coin d’une rue.`,
    `Deux géomètres de ${C} cherchent la limite du village de la tribu ${v}, et ne la trouvent plus : quelqu’un a bâti dessus. On replie la carte. ${v} sera un quartier, celui où certains mots se prononcent encore autrement.`,
    `On ouvre à ${C} un registre neuf pour les gens de la tribu ${v}. Le plus vieux signe d’une croix, se fait relire la page, et demande une ligne de plus : ne jamais toucher au grand arbre. C’est accordé. ${v} est un quartier de la ville.`,
    `Les enfants de la tribu ${v} et ceux de ${C} jouent dans les mêmes rues, et l’on ne sait plus lesquels rentrent dîner où. Les parents finissent par faire pareil. ${v} devient un quartier de la ville.`,
  ]);
}
