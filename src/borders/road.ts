import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, troops } from '../events/news';
import { bygone } from '../modern/state';
import { atWar, remember } from '../society/diplomacy';
import { gain } from '../society/pacts';
import { honor } from '../society/prestige';
import type { Army } from '../society/war';
import { atPost, nameOf, ofPost, RANKS } from './ranks';
import { abandon, awake, crewOf, note, type Post } from './state';

/**
 * Une armée passe devant une tour.
 *
 * De là-haut on la voit d'abord, on compte ses feux, et l'on allume le sien : en ville, on a plusieurs jours pour rentrer les bêtes et
 * appeler à l'aide. Ensuite, il faut bien que quelqu'un décide : laisser derrière soi des gens qui verront passer chaque chariot de pain, ou
 * s'arrêter pour les déloger. Une tour ne gagne pas la guerre. Elle vend des jours, et elle les vend cher.
 */
const DAY = TICKS_PER_DAY;
/** À quelle distance du chemin elle gêne ceux qui passent. */
const BARS = 1.05;

const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
const partyOf = (p: People, a: Army) => p.armies.filter((o) => o.lead === a.lead && o.state !== 'garnison' && o.state !== 'retour').reduce((s, o) => s + o.men.length, 0);

/** Une heure de marche sous les yeux des tours : rien de neuf, on vient de la voir, ou elle est arrêtée devant l'une d'elles. */
export function crossing(p: People, a: Army, A: Tribe, T: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): '' | 'vue' | 'arretee' {
  if (a.stall) return standing(p, a, A, T, rng, chronicle, tick) ? 'arretee' : '';
  if (!T.posted.length) return '';
  let news: '' | 'vue' = '';
  for (const o of p.borders.list) {
    if (o.tribe !== T.id || !awake(o)) continue;
    const d = dist(o.x, o.y, a.x, a.y, W), R = RANKS[o.rank];
    // Un avion, seule une antenne le voit.
    if (a.seen === undefined && d < R.sight && (!a.air || o.rank === 4)) {
      a.seen = o.id;
      news = 'vue';
      sighted(p, a, A, T, o, chronicle, tick);
    }
    if (a.lead !== a.id || a.air || !R.holds || d > 0.75 || a.barred?.includes(o.id) || o.foe >= 0) continue;
    // Est-elle vraiment sur leur chemin ?
    if (!a.path.some((s) => dist(s.x, s.y, o.x, o.y, W) < BARS && !s.sea)) continue;
    (a.barred ??= []).push(o.id);
    if (arrive(p, a, A, T, o, chronicle, tick)) return 'arretee';
  }
  return news;
}

function sighted(p: People, a: Army, A: Tribe, T: Tribe, o: Post, chronicle: Chronicle, tick: number): void {
  const n = partyOf(p, a), who = p.names[o.men[0]], e = p.sex[o.men[0]] ? '' : 'e', of = `${n} ${troops(A)}`;
  o.lit = tick + 3 * DAY;
  T.attackedAt = tick;
  note(o, 'vu', tick, A.id, n);
  honor(p, o.men[0], 0.15, `a vu venir l’armée ennemie ${atPost(o)}`);
  chronicle.add(tick, a.air || o.rank === 4 ? anew(p, 'tour-voit-ecran', [
    `Trois points verts, puis neuf, et ce ne sont pas des canards. ${cap(atPost(o))}, ${who} décroche un téléphone et dit quatre mots. ${cap(the(T))} éteint toutes ses lampes. L’armée de ${the(A)} arrive.`,
    `« Refais un tour, pour voir », demande ${who} à l’écran ${ofPost(o)}. L’écran refait un tour. C’est bien l’armée de ${the(A)}, et ${the(T)} l’apprend avant que le café refroidisse.`,
  ]) : o.rank === 3 ? anew(p, 'tour-voit-tard', [
    `Le téléphone ${ofPost(o)} n’avait jamais servi qu’à demander l’heure. « Ils sont là », dit ${who}. L’armée de ${the(A)} remplit toute la route, et ${the(T)} ferme les écoles.`,
    `${who} compte ${of} de ${the(A)} par la fente ${ofPost(o)}, puis recommence, parce que le premier chiffre ne lui plaisait pas. À l’arrière, ${the(T)} vide déjà les gares.`,
  ]) : anew(p, 'tour-voit', [
    `${cap(atPost(o))}, ${who} a compté les feux deux fois : ${of} de ${the(A)}. Une braise, du bois sec, et la nuit s’allume. Chez ${the(T)}, on rentre les bêtes avant d’avoir compris.`,
    `De la poussière sur la route. ${who} espère une foire, puis voit briller les lances. Le feu ${ofPost(o)} monte plus haut que les arbres, et ${the(T)} sait que l’armée de ${the(A)} arrive.`,
    `Un feu ${atPost(o)}, au milieu de l’après-midi : ce n’est pas pour la soupe. ${who}, tout${e ? 'e' : ''} noir${e} de fumée, montre du doigt l’armée de ${the(A)}. ${cap(the(T))} a quelques jours devant elle.`,
  ]), T.id);
}

/** L'armée est au pied des murs. S'arrête-t-elle ? */
function arrive(p: People, a: Army, A: Tribe, T: Tribe, o: Post, chronicle: Chronicle, tick: number): boolean {
  const n = partyOf(p, a), m = o.men.length, R = RANKS[o.rank], tools = a.guns || a.engine ? 0.55 : 1;
  o.lit = tick + 5 * DAY;
  // Trop peu nombreux pour s'attarder : on passe de nuit, au large.
  if (n < 2.2 * m) {
    note(o, 'vu', tick, A.id, n);
    return false;
  }
  const days = Math.max(1, Math.round(R.holds * (0.5 + 0.5 * crewOf(o)) * Math.min(1.4, Math.max(0.5, (4 * m * (1 + 0.4 * (o.rank - 1))) / n)) * tools));
  a.stall = { post: o.id, until: tick + days * DAY, since: tick };
  o.foe = a.id;
  chronicle.add(tick, bygone(A) || o.rank >= 3 ? anew(p, 'tour-arret-tard', [
    `L’armée de ${the(A)} devait passer ${atPost(o)} avant midi. À midi, elle creuse des trous pour s’y mettre à l’abri. ${plural(m, 'personne')} de ${the(T)} l’ont priée d’attendre.`,
    `${cap(nameOf(o))} ne figurait pas sur la carte de ${the(A)}, ou bien quelqu’un avait posé son verre dessus. Toute l’armée s’arrête devant ${plural(m, 'défenseur')}.`,
  ]) : anew(p, 'tour-arret', [
    `${cap(atPost(o))}, on a remonté l’échelle. ${plural(m, 'garde')} de ${the(T)} regardent ${n} ${troops(A)} de ${the(A)} chercher la porte, et leur souhaitent le bonjour à coups de pierres.`,
    `L’armée de ${the(A)} pourrait passer à côté ${ofPost(o)}. Mais derrière, il y aurait ${plural(m, 'paire')} d’yeux sur chaque chariot de pain. Elle s’arrête, et l’on coupe des arbres.`,
    `« Ouvrez, ou nous brûlons tout. » Une longue discussion, là-haut, ${atPost(o)}. Puis un seau d’eau tombe sur le messager de ${the(A)}. ${cap(the(T))} a choisi.`,
  ]), T.id);
  return true;
}

/** Jour après jour, devant ses murs. Vrai tant que l'armée n'avance pas. */
function standing(p: People, a: Army, A: Tribe, T: Tribe, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const s = a.stall!, o = p.borders.list.find((x) => x.id === s.post);
  if (!o || o.foe !== a.id || o.fallen >= 0 || !o.men.length || !atWar(A, T)) {
    if (o && o.foe === a.id) o.foe = -1;
    a.stall = undefined;
    return false;
  }
  if (tick < s.until) return true;
  a.stall = undefined;
  o.foe = -1;
  const n = partyOf(p, a), m = o.men.length, days = Math.max(1, Math.round((tick - s.since) / DAY)), lead = o.men[0], who = p.names[lead], il = p.sex[lead] ? 'il' : 'elle', name = nameOf(o), she = name.startsWith('la');
  const falls = rng.chance(Math.min(0.94, 0.3 + (0.09 * n) / m + (a.guns ? 0.25 : 0) - 0.06 * o.rank));
  const deadA = strike(p, a.men, Math.round(m * (0.25 + 0.4 * rng.next())), 0.35, T, rng, tick, 4);
  honor(p, lead, 0.35 + 0.05 * days, `a tenu ${name} ${plural(days, 'jour')} contre une armée`);
  if (!falls) {
    note(o, 'tenu', tick, A.id, days);
    gain(p, T, A, 0.3);
    remember(A, T, 'repousse', -0.1, `ils nous ont retenus ${days > 1 ? `${days} jours` : 'un jour'} ${atPost(o)}`, tick, 0.6);
    chronicle.add(tick, anew(p, 'tour-tient', [
      `Au bout de ${plural(days, 'jour')}, l’armée de ${the(A)} passe au large ${ofPost(o)}, sans l’avoir ${she ? 'prise' : 'pris'}. ${who} la salue du chapeau, et compte ce qu’il reste de pain : assez pour demain. ${cap(the(T))} l’apprend en dansant.`,
      `${plural(days, 'jour')} de coups de bélier, deux échelles brûlées, et toujours ${who} qui chante faux, là-haut. L’armée de ${the(A)} finit par contourner ${name}. ${cap(the(T))} en fera une chanson, et la chantera faux.`,
    ]), T.id);
    return false;
  }
  // On les a laissés seuls trop longtemps. Quelques-uns passent par la fenêtre de derrière.
  const men = o.men.slice(), deadB = strike(p, men, Math.round(m * (0.3 + 0.4 * rng.next())), 0.5, A, rng, tick, 0), left = men.filter((i) => p.health[i] > 0).length;
  for (const i of men) if (p.health[i] > 0) (p.provisions[i] = 1), (p.reason[i] = `rentre à pied ${ofPost(o)}`);
  abandon(p, o, tick);
  note(o, 'tombe', tick, A.id, days);
  gain(p, A, T, 0.25);
  const toll = deadA + deadB ? plural(deadA + deadB, 'mort') : 'pas un mort';
  chronicle.add(tick, bygone(A) || o.rank >= 3 ? anew(p, 'tour-tombe-tard', [
    `Un drap blanc au bout d’un fusil sort ${ofPost(o)}. ${plural(days, 'jour')}, ${toll}, et ${left ? `${plural(left, 'personne')} grise${left > 1 ? 's' : ''} de poussière que ${the(A)} regarde passer sans un mot` : 'plus personne pour répondre'}. L’armée peut avancer.`,
    `${cap(name)} s’est ${she ? 'tue' : 'tu'} un matin. L’armée de ${the(A)} attend encore une heure, par prudence, puis entre : ${toll}, une horloge qui marche, et une lettre pour ${the(T)}, pas finie. Elle a perdu ${plural(days, 'jour')}.`,
  ]) : anew(p, 'tour-tombe', [
    `Le feu gagne l’escalier ${ofPost(o)}. ${who} et les siens ont tenu ${plural(days, 'jour')} contre ${the(A)} : ${toll}. En ville, pendant ce temps, ${the(T)} a tout rentré, jusqu’aux poules.`,
    `L’armée de ${the(A)} emporte ${name} au bout de ${plural(days, 'jour')}, ${toll}. ${left > 1 ? `${left} gardes rentrent chez ${the(T)} sans chaussures, et l’on se lève à leur passage.` : left ? `Un seul garde rentre chez ${the(T)}, et l’on se lève à son passage.` : `Chez ${the(T)}, on lit leurs noms à voix haute.`}`,
    `${who} avait promis trois jours. ${cap(name)} en a tenu ${days}${days > 3 ? ', et l’on ne lui avait rien demandé de plus' : `, ${days === 3 ? 'pas un de moins' : 'et ' + il + ' s’en est excusé' + (p.sex[lead] ? '' : 'e')}`}. ${cap(toll)}. L’armée de ${the(A)} reprend la route de ${the(T)}, de mauvaise humeur.`,
  ]), A.id);
  return false;
}

/** Ceux qui tombent, parmi ceux-là. */
function strike(p: People, men: number[], hits: number, deadly: number, by: Tribe, rng: Rng, tick: number, spare: number): number {
  const up = men.filter((i) => p.alive[i] && p.health[i] > 0.3);
  let dead = 0;
  for (; hits > 0 && up.length > spare; hits--) {
    const [i] = up.splice(rng.int(up.length), 1);
    p.health[i] = rng.chance(deadly) ? 0 : 0.35;
    p.woundedAt[i] = tick;
    p.woundedBy[i] = by.id;
    if (p.health[i] <= 0) dead++;
  }
  return dead;
}

/** Des pillards approchent, et quelqu'un les a vus : ce que la chronique ajoute au récit (ou rien). */
export function warned(o: Post | null, B: Tribe, tick: number, A: Tribe): string {
  if (!o) return '';
  o.lit = tick + DAY;
  note(o, 'raid', tick, A.id);
  return ` ${cap(atPost(o))}, on les avait vus venir de loin, et ${the(B)} les attendait.`;
}
