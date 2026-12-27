import { lookout } from '../borders/state';
import { noteDeed } from '../society/annals';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { light } from '../society/cityfire';
import { allied, atWar, endWar, remember } from '../society/diplomacy';
import { addHomes } from '../society/homes';
import { shake, will } from '../society/polity';
import { canRule, sameRealm, submit } from '../society/realm';
import { wayTo } from '../society/seafaring';
import type { World } from '../world/world';
import { armedForDoom, entrenched, parkOf, type Park } from './army';
import { useOf } from './state';
import { REACH } from './worldwide';
import { wreck } from './yards';
import { anew } from '../events/news';

/**
 * Ce que la guerre devient quand elle vole.
 *
 * Lois du monde :
 * - on ne se bat plus seulement devant une ville, on la frappe chez elle, la nuit, sans la voir. Cela tue ceux qui dorment, casse
 *   des usines, et rend les gens plus têtus qu'avant ;
 * - la bombe ne sert qu'à ceux qui ne l'emploient pas : on n'attaque plus qui l'a. Elle ne tombe que si une ville seule à l'avoir
 *   perd une guerre, et que celui qui décide n'a peur de rien. Après, plus personne ne veut être le deuxième ;
 * - quand les morts se comptent par centaines, on finit par s'asseoir autour d'une table.
 */
const YEAR = 360 * 24;
export type RaidKind = 'bombes' | 'fusées' | 'drones';
/** Une attaque par le ciel, le temps que l'affichage la montre. */
export interface Raid {
  from: number;
  to: number;
  kind: RaidKind;
  tick: number;
  planes: number;
}
/** Là où la bombe est tombée. */
export interface Blast {
  x: number;
  y: number;
  tick: number;
  /** Celle qu'elle a frappée, et celle qui l'a lancée. */
  tribe: number;
  by: number;
  dead: number;
}
/** Durée d'un raid à l'écran, en heures ; et combien d'années une terre brûlée le reste. */
export const RAID_HOURS = 9;
export const SCAR_YEARS = 40;
/** Une ville frappée reste malade autant d'années. */
const FALLOUT = 15;

export const dailyWarfare = (p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void => {
  if (p.raids.length) p.raids = p.raids.filter((r) => tick - r.tick < RAID_HOURS);
  p.toll *= 0.9996;
  let doom = 0;
  for (const A of p.tribes) {
    if (A.population <= 0 || !A.modern.open) continue;
    if (armedForDoom(A)) doom++;
    if (!A.atWar.length) continue;
    raid(p, A, world.width, rng, chronicle, tick);
    if (day % 5 === A.id % 5) lastResort(p, A, world.width, rng, chronicle, tick);
  }
  if (day % 30 === 12) {
    if (doom > 1) standoff(p, chronicle, tick);
    if (doom > 1 || p.blasts.length) treaty(p, doom, rng, chronicle, tick);
    nations(p, rng, chronicle, tick);
  }
};

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Un mot que la planète n'entend qu'une fois. */
const once = (p: People, t: Tribe, k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (t.modern.told.push(k), true);

/** Ceux qui ne reverront pas le matin : au hasard, parmi ceux qui sont chez eux. */
function kill(p: People, V: Tribe, n: number, by: Tribe, rng: Rng, tick: number): number {
  const there = (p.members[V.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && p.health[i] > 0);
  let dead = 0;
  while (there.length && dead < n) {
    const [i] = there.splice(rng.int(there.length), 1);
    p.health[i] = 0;
    p.woundedAt[i] = tick;
    p.woundedBy[i] = by.id;
    dead++;
  }
  p.toll += dead;
  return dead;
}

/** De quoi frapper de loin : des fusées, des drones, ou des avions et leurs bombes. */
function wings(t: Tribe): { kind: RaidKind; park: Park } | null {
  const s = t.modern.stock, park = parkOf(t, 0.12 * t.population);
  if (s.armes < 3) return null;
  if (useOf(t, 'drones') > 0.35) return { kind: 'drones', park };
  if (useOf(t, 'fusee') > 0.35 && s.acier > 6) return { kind: 'fusées', park };
  return park.planes ? { kind: 'bombes', park } : null;
}

/** Une nuit d'alerte. */
function raid(p: People, A: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!rng.chance(0.03)) return;
  const by = wings(A);
  if (!by) return;
  const foes = A.atWar.map((id) => p.tribes[id]).filter((o) => o.population > 60 && wayTo(p, A, o, W) < (by.kind === 'fusées' ? 999 : A.modern.reach >= REACH.avion ? (useOf(A, 'reaction') > 0.3 ? 999 : 80) : 24));
  if (!foes.length) return;
  const B = foes[rng.int(foes.length)], s = A.modern.stock, their = parkOf(B, 0.12 * B.population);
  const load = by.kind === 'bombes' ? by.park.planes : by.kind === 'drones' ? by.park.drones : 2;
  s.armes = Math.max(0, s.armes - 0.6 * load);
  if (by.kind === 'fusées') s.acier -= 3;
  else s.carburant = Math.max(0, s.carburant - load);
  p.raids.push({ from: A.id, to: B.id, kind: by.kind, tick, planes: Math.max(1, load) });
  // Un écran rond qui les voit venir, et des avions en face.
  const seen = Math.min(0.75, 0.5 * useOf(B, 'radar') + (lookout(p, B, A, W)?.rank === 4 ? 0.15 : 0) + 0.08 * their.planes) * (by.kind === 'fusées' ? 0.3 : 1);
  let lost = 0;
  for (let k = 0; k < load; k++) if (rng.chance(0.08 + 0.35 * seen)) lost++;
  if (by.kind === 'bombes') s.avions = Math.max(0, s.avions - lost);
  const hit = Math.max(0, load - lost) * (1 - 0.6 * seen);
  const dead = kill(p, B, Math.round(hit * (0.6 + 1.6 * rng.next()) * Math.min(2, B.population / 400)), A, rng, tick);
  noteDeed(p, A, B, 'ciel', true, [0, 0], [0, dead], tick);
  const homes = Math.min(0.06 * B.homes, hit * (0.5 + rng.next()));
  addHomes(B, -homes);
  if (hit > 1.5 && B.blaze <= 0 && rng.chance(0.25)) light(B, 0.2 + 0.05 * hit, tick);
  remember(B, A, 'raid', -0.25, 'leurs avions ont frappé la ville endormie', tick, 1.2);
  // Le premier de tous, puis un seul récit par ennemi et par guerre : le reste se lit dans les rues.
  const first = once(p, A, 'raid'), key = `raid${B.id}:${A.warSince[B.id] ?? 0}`;
  if (!first && A.modern.told.includes(key)) return void (hit > 0.5 && wreck(p, B, 0.008 * hit, rng, chronicle, tick, 'sous les bombes'));
  A.modern.told = A.modern.told.filter((k) => !k.startsWith(`raid${B.id}:`));
  A.modern.told.push(key);
  const toll = dead ? `${dead > 1 ? `${dead} personnes ne se relèvent pas` : 'une personne ne se relève pas'}` : 'personne n’est mort, cette fois';
  const here = placeOf(A), there = placeOf(B);
  chronicle.add(tick, first
    ? `Une sirène, au milieu de la nuit. À ${placeOf(B)}, on descend dans les caves avec les enfants et le chat, et l’on compte les coups. ${cap(placeOf(A))} n’a pas envoyé d’armée : ${by.kind === 'fusées' ? 'des fusées ont fait le chemin toutes seules' : by.kind === 'drones' ? 'des machines grosses comme une table ont trouvé leur chemin toutes seules' : `${load > 1 ? `${load} avions sont passés` : 'un avion est passé'} par-dessus tout`}. Au matin, ${toll}. La guerre n’a plus de devant ni de derrière.`
    : by.kind === 'fusées' ? anew(p, 'nuit-fusees', [
      `Des fusées parties de ${here} tombent sur ${there}, plus vite que le bruit qu’elles font : ${toll}.`,
      `À ${here}, un technicien tourne une clef, puis va dîner. Onze minutes plus tard, une rue de ${there} n’a plus de numéros pairs : ${toll}.`,
      `Le ciel de ${there} s’éclaire tout d’un coup. On a le temps de lever la tête, pas celui de courir. Les fusées viennent de ${here} : ${toll}.`,
    ])
    : by.kind === 'drones' ? anew(p, 'nuit-drones', [
      `Un bourdonnement de tondeuse au-dessus des toits de ${there}, puis des vitres qui tombent. ${cap(here)} a envoyé ses drones : ${toll}.`,
      `Les enfants de ${there} reconnaissent maintenant les drones de ${here} au bruit, comme d’autres les oiseaux. Cette nuit, ${toll}.`,
    ])
    : anew(p, 'nuit-avions', [
      `Les avions de ${here} reviennent chaque nuit sans lune au-dessus de ${there}. La première fois, ${toll}. On peint les lampes en bleu, et l’on envoie les enfants à la campagne.`,
      `À ${there}, on dort tout habillé, une valise au pied du lit. Quand les avions de ${here} arrivent, les voisins d’une même cave se connaissent déjà par leurs prénoms. Au premier matin, ${toll}.`,
      `Les projecteurs de ${there} fouillent les nuages et trouvent les avions de ${here}, très haut, tout petits. Un gamin dit que c’est beau, et personne ne le gronde. Au jour, ${toll}.`,
      `La maison d’en face n’a plus de façade : on voit le papier peint, le lit, un cadre resté droit. ${cap(here)} bombarde ${there}, et ${toll}. Le facteur demande où déposer le courrier.`,
      `On compte les avions qui partent de ${here}, puis ceux qui reviennent, et l’on ne dit pas le deuxième chiffre aux familles. À ${there}, où ils ont vidé leurs soutes, ${toll}.`,
    ]), B.id);
  if (hit > 0.5) wreck(p, B, 0.008 * hit, rng, chronicle, tick, 'sous les bombes');
}

/** Un siège au temps des obus : chaque jour, la ville perd des toits, et quelques-uns de ceux qui étaient dessous. */
export function bombard(p: People, A: Tribe, B: Tribe, guns: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const s = A.modern.stock, fire = Math.min(guns, s.armes / 0.15);
  if (fire <= 0) return;
  s.armes = Math.max(0, s.armes - 0.15 * fire);
  addHomes(B, -Math.min(0.02 * B.homes, 0.18 * fire));
  if (rng.chance(0.1 * fire)) kill(p, B, 1 + rng.int(2), A, rng, tick);
  if (rng.chance(0.04 * fire)) wreck(p, B, 0.04, rng, chronicle, tick, 'sous les obus');
}

/**
 * Celle qui est seule à avoir la bombe, qui perd sa guerre, et que quelqu'un de téméraire gouverne.
 * Une ville qui l'a aussi, ou dont un ami l'a, est à l'abri. Et depuis que le monde a vu ce que c'est, on n'ose presque plus.
 */
function lastResort(p: People, A: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!armedForDoom(A) || A.modern.stock.uranium < 2) return;
  const chief = leaderOf(p, A);
  if (chief < 0) return;
  const bold = 1 - will(p, A).caution, soft = will(p, A).generosity;
  for (const id of A.atWar) {
    const B = p.tribes[id];
    if (B.population < 150 || shielded(p, B, A)) continue;
    const years = (tick - (A.warSince[id] ?? tick)) / YEAR;
    if (years < 0.5) continue;
    const pressed = (A.besieged >= 0 ? 0.6 : 0) + Math.max(0, -(A.tally[id] ?? 0)) * 0.2 + 0.15 * Math.min(4, years);
    if (!rng.chance((0.03 * pressed * bold * (1.2 - soft)) / (1 + 12 * p.blasts.length))) continue;
    return dropBomb(p, A, B, chief, W, rng, chronicle, tick);
  }
}

/** Quelqu'un de son côté a-t-il de quoi répondre ? */
const shielded = (p: People, B: Tribe, against: Tribe) => p.tribes.some((o) => o !== against && o.population > 0 && armedForDoom(o) && (o === B || allied(o, B) || sameRealm(p, o, B)));

/** Ce que pèse la bombe quand on songe à la guerre (0 : rien). */
export function dread(p: People, A: Tribe, B: Tribe): number {
  if (!p.tribes.some((o) => o.modern.open && armedForDoom(o)) || !shielded(p, B, A)) return 0;
  return armedForDoom(A) ? 2.6 : 1.8;
}

export function dropBomb(p: People, A: Tribe, B: Tribe, chief: number, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const before = B.population, first = !p.blasts.length;
  A.modern.stock.uranium = Math.max(0, A.modern.stock.uranium - 2);
  const dead = kill(p, B, Math.round((0.3 + 0.2 * rng.next()) * (p.members[B.id] ?? []).length), A, rng, tick);
  noteDeed(p, A, B, 'bombe', true, [0, 0], [0, dead], tick);
  addHomes(B, -0.65 * B.homes);
  B.wall = B.masonry = 0;
  B.field *= 0.3;
  B.grain *= 0.4;
  B.modern.flats *= 0.35;
  for (const m of p.monuments) {
    if (m.tribe !== B.id || m.ruin) continue;
    let dx = m.x - B.campX;
    dx -= Math.round(dx / W) * W;
    const d = Math.hypot(dx, m.y - B.campY);
    if (d < 0.45 || (d < 0.9 && rng.chance(0.5))) (m.ruin = true), m.works && (m.works.run = 0);
  }
  if (B.blaze <= 0) light(B, 0.7, tick);
  p.blasts.push({ x: B.campX, y: B.campY, tick, tribe: B.id, by: A.id, dead });
  shake(B, 0.8);
  shake(A, 0.2);
  for (const o of p.tribes) if (o !== A && o.population > 0) remember(o, A, 'bombe', o === B ? -1.5 : -0.5, 'ils ont effacé une ville', tick, 1.5);
  chronicle.add(tick, first
    ? `Un avion seul, très haut, par un matin clair. On ne descend même pas aux abris. Puis un deuxième soleil se lève au milieu de ${placeOf(B)}, et la ville n’est plus là. ${dead} personnes sur ${before}. Il reste des ombres sur les murs, et des montres arrêtées à la même minute. ${p.names[chief]} attendait la nouvelle à ${placeOf(A)}. On lui dit que c’est un succès.`
    : `Encore un deuxième soleil, cette fois au-dessus de ${placeOf(B)}. ${dead} personnes sur ${before}. Partout ailleurs, on regarde le ciel, puis ses enfants, et l’on sait très bien que l’on avait promis.`, B.id);
  for (const id of [...B.atWar]) endWar(B, p.tribes[id], tick);
  if (canRule(A) && !sameRealm(p, A, B)) submit(p, B, A, 'conquête', tick);
  chronicle.add(tick, `${cap(placeOf(B))} dépose les armes. Il n’y a pas de discours.`, A.id);
}

/** La santé et les champs d'une ville frappée, des années plus tard (0 : rien, 1 : au lendemain). */
export function fallout(p: People, t: Tribe, tick: number): number {
  let v = 0;
  for (const b of p.blasts) if (b.tribe === t.id) v = Math.max(v, 1 - (tick - b.tick) / (FALLOUT * YEAR));
  return Math.max(0, v);
}

/** Deux villes qui se détestent et ne peuvent plus se le permettre. */
function standoff(p: People, chronicle: Chronicle, tick: number): void {
  const armed = p.tribes.filter((t) => t.population > 0 && armedForDoom(t));
  for (const A of armed)
    for (const B of armed) {
      if (A.id >= B.id || sameRealm(p, A, B)) continue;
      if (atWar(A, B)) {
        endWar(A, B, tick);
        chronicle.add(tick, `${cap(placeOf(A))} et ${placeOf(B)} ont maintenant chacune de quoi effacer l’autre. Pendant une semaine, personne ne dort dans les deux capitales. Puis on rappelle les navires, sans bruit, et l’on pose entre les deux palais une ligne de téléphone qui ne sert qu’à cela.`, A.id);
      } else if (!allied(A, B) && (A.relations[B.id] ?? 0) < -0.12 && !A.modern.told.includes(`froid${B.id}`)) {
        A.modern.told.push(`froid${B.id}`);
        chronicle.add(tick, once(p, A, 'froid')
          ? `${cap(placeOf(A))} et ${placeOf(B)} ne s’aiment pas, et ne se battront pas : chacune sait ce qu’il en resterait. Alors on se bat autrement, à qui ira le plus haut, vivra le mieux, aura les meilleurs danseurs. On appelle cela la guerre froide, et tout le monde préfère celle-là.`
          : `Guerre froide entre ${placeOf(A)} et ${placeOf(B)} : des espions, des discours, et des fusées que l’on fait défiler bien lavées.`, A.id);
      }
    }
}

/** On s'assoit, on compte les bombes des autres, et l'on en rend quelques-unes. */
function treaty(p: People, doom: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (p.tribes.some((t) => t.modern.told.includes('traite'))) return;
  const armed = p.tribes.filter((t) => t.population > 0 && armedForDoom(t));
  if (!armed.length || !rng.chance(0.004 * doom + 0.02 * p.blasts.length)) return;
  const host = armed.reduce((a, b) => (a.modern.level > b.modern.level ? a : b));
  host.modern.told.push('traite');
  for (const A of armed)
    for (const B of armed) if (A !== B) remember(A, B, 'traite', 0.6, 'nous avons signé le même traité', tick, 1);
  chronicle.add(tick, `Quatre ans de réunions, trois cents pages, et une virgule qui a failli tout faire échouer. À ${placeOf(host)}, ${armed.length > 1 ? 'celles qui ont la bombe signent' : 'on signe'} : on n’en essaiera plus, on en démontera la moitié, et chacun pourra venir compter chez l’autre.`, host.id);
}

/** Une table ronde où tout le monde peut parler, même trop longtemps : cela évite des guerres, pas toutes. */
function nations(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (p.nations >= 0) return;
  const heard = p.tribes.filter((t) => t.population > 80 && t.modern.open && t.modern.fx.nouvelles > 0.45);
  if (heard.length < 4 || (!p.blasts.length && p.toll < 120) || heard.some((t) => t.atWar.length > 1) || !rng.chance(0.06)) return;
  p.nations = tick;
  const host = heard.reduce((a, b) => (a.atWar.length < b.atWar.length || (a.atWar.length === b.atWar.length && a.population > b.population) ? a : b));
  for (const A of heard) for (const B of heard) if (A !== B) remember(A, B, 'nations', 0.2, 'nous siégeons à la même table', tick, 0.6);
  chronicle.add(tick, `« Plus jamais ça », cette fois par écrit. ${heard.length} peuples envoient quelqu’un à ${placeOf(host)}, dans une grande salle ronde avec des écouteurs où l’on entend chacun dans sa langue. Les discours sont trop longs. Pendant qu’on les écoute, on ne se bat pas : c’est le Conseil des nations.`, host.id);
}
/** Ce que pèse le Conseil des nations quand on songe à la guerre. */
export const talksFirst = (p: People, A: Tribe, B: Tribe) => (p.nations >= 0 && A.modern.open && B.modern.open ? 0.35 * Math.min(1, A.modern.fx.nouvelles + 0.3) : 0);

/** Ce que l'on creuse devant une ville ouverte. */
export const digs = (B: Tribe, A: Tribe): number => (entrenched(B, A) >= 0.35 ? entrenched(B, A) : 0);
