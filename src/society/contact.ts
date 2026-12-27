import { bygone, eraSeen } from '../modern/state';
import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { chain, worthTelling } from '../events/news';
import { KNOWS, SKILLS, skillTables, type Skill } from '../mind/learning';
import { INVENTIONS } from '../mind/inventions';
import { SKILL_CONCEPT, borrowWord, understanding } from './speech';
import { GUILD } from '../mind/invention-ids';
import { isApart } from './roamers';
import { isVillage } from './cohesion';
import { knowsArt } from './scholars';
import { guardian, sameRealm } from './realm';
import { trespass } from './territory';
import { catchDisease } from './disease';
import { wayTo } from './seafaring';
import { TICKS_PER_DAY } from '../core/time';
import { barter, remember as rememberTribe, traded } from './diplomacy';

/**
 * Rencontres entre tribus. Rien n'est décidé d'avance : quand deux personnes de tribus
 * différentes se croisent, leur caractère (sociable, généreux, prudent…), leur faim et ce qui
 * s'est déjà passé entre les deux tribus font pencher la relation vers l'amitié ou l'hostilité.
 * Entre amis, on apprend les uns des autres et on se marie ; entre ennemis, on se bat.
 */

/** Distance (en cases) à laquelle deux groupes se remarquent. */
const SIGHT = 0.8;

/** Relation d'une tribu envers une autre (-1 hostile .. 1 amicale), undefined = jamais rencontrée. */
export function relation(a: Tribe, b: Tribe): number | undefined {
  return a.relations[b.id];
}

function setRelation(a: Tribe, b: Tribe, v: number) {
  const r = Math.max(-1, Math.min(1, v));
  a.relations[b.id] = r;
  b.relations[a.id] = r;
}

const VERB: Partial<Record<Skill, string>> = {
  carry: 'transporter le feu',
  feed: 'entretenir le feu',
  make: 'allumer le feu',
  knap: 'tailler la pierre',
  wear: 'se vêtir de peaux',
  build: 'bâtir des abris',
  ...Object.fromEntries(INVENTIONS.map((d) => [d.id, d.verb])),
};

/** Les dernières personnes étrangères croisées (pour les mariages entre tribus). */
function remember(p: People, i: number, j: number, tick: number) {
  p.lastForeign[i] = j;
  p.lastForeignTick[i] = tick;
}

/** Jusqu'où l'on va voir un peuple dont on a entendu parler. */
const HEARSAY = 14;
/**
 * Les nouvelles vont de proche en proche : un ami commun parle d'un autre peuple, et des marcheurs finissent par aller voir.
 * C'est ainsi que l'obsidienne et l'étain faisaient des milliers de kilomètres, de voisin en voisin.
 */
export function travelTales(p: People, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const day = Math.floor(tick / TICKS_PER_DAY);
  for (const A of alive) {
    if ((day + A.id * 7) % 30) continue;
    for (const C of alive) {
      if (C === A || (A.relations[C.id] ?? 0) < 0.1) continue;
      const B = alive.find((o) => o !== A && o !== C && A.relations[o.id] === undefined && (C.relations[o.id] ?? -1) > 0 && wayTo(p, A, o, W) < HEARSAY);
      if (!B || !rng.chance(knowsArt(A, 'terre', 1) ? 0.25 : 0.08)) continue;
      const alone = alive.filter((o) => A.relations[o.id] !== undefined).length < 3;
      setRelation(A, B, 0.05);
      // Un voisin de plus quand on en a déjà beaucoup n'est pas une nouvelle.
      if (alone) chronicle.add(tick, `Des gens de la tribu ${C.name} racontent qu'ailleurs vit un autre peuple, la tribu ${B.name}. Quelques marcheurs de la tribu ${A.name} vont voir, et reviennent en parler.`, A.id);
      break;
    }
  }
}

/** Un carreau vide, ou un carreau où passent des gens de plusieurs tribus. Sinon, on y lit le rang de la tribu qui y passe. */
const EMPTY = -1, MIXED = -2;
/** Des carreaux de plus tout autour de la carte : on regarde toujours les voisins d'un carreau sans se demander s'il est au bord. */
const EDGE = 6;
/** La grille des carreaux, gardée d'une fois sur l'autre pour ne pas la refaire huit fois par jour. Elle est vide entre deux appels. */
const grid = { owner: new Int32Array(0), wide: 0, high: 0, at: new Int32Array(0) };

/** Toutes les trois heures : qui croise qui, entre tribus voisines ? */
export function encounters(p: People, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const tribes = p.tribes.filter((t) => t.population > 0);
  // Une grille large comme la vue : chaque carreau dit de quelle tribu on y trouve du monde.
  // Presque tout le monde n'a autour de soi que les siens : on écarte d'un coup des carreaux entiers.
  const wide = Math.ceil(W / SIGHT) + 2 * EDGE, high = wide;
  if (grid.wide !== wide) (grid.wide = wide), (grid.high = high), (grid.owner = new Int32Array(wide * high).fill(EMPTY));
  if (grid.at.length < p.capacity) grid.at = new Int32Array(p.capacity);
  const { owner, at } = grid, used: number[] = [], busy = new Uint8Array(tribes.length);
  const inside = (v: number, n: number) => (v < 1 ? 1 : v > n - 2 ? n - 2 : v);
  tribes.forEach((t, a) => {
    // Un luth ou un bâton de marche : on laisse passer ceux qui voyagent (voir roamers.ts).
    // Des soldats en campagne ne se promènent pas : leurs rencontres sont dans war.ts.
    const some = t.expeditions.length + t.convoys.length + t.roamers.length + t.lepers.length > 0;
    for (const k of p.members[t.id] ?? []) {
      at[k] = -1;
      if (p.age[k] < 8 || p.army[k] >= 0 || (some && isApart(t, k))) continue;
      const c = inside(Math.floor(p.y[k] / SIGHT) + EDGE, high) * wide + inside(Math.floor(p.x[k] / SIGHT) + EDGE, wide), was = owner[c];
      at[k] = c;
      if (was === a) continue;
      if (was === EMPTY) used.push(c), (owner[c] = a);
      else {
        if (was !== MIXED) (busy[was] = 1), (owner[c] = MIXED);
        busy[a] = 1;
      }
    }
  });
  const around9 = [-wide - 1, -wide, -wide + 1, -1, 0, 1, wide - 1, wide, wide + 1];
  /** Voit-on, de ce carreau, des gens d'une autre tribu ? */
  const crossed = (c: number) => {
    const mine = owner[c];
    return mine === MIXED || around9.some((d) => owner[c + d] !== EMPTY && owner[c + d] !== mine);
  };
  const open = new Set<number>();
  for (const c of used)
    if (crossed(c)) {
      open.add(c);
      if (owner[c] !== MIXED) busy[owner[c]] = 1;
    }
  for (const c of used) owner[c] = EMPTY;
  if (!open.size) return;
  const near = tribes.map((t, a) => {
    const some = { folk: [] as number[], at: [] as number[], cells: new Map<number, number[]>(), x0: wide, x1: 0, y0: high, y1: 0 };
    if (busy[a])
      for (const k of p.members[t.id] ?? []) {
        const c = at[k];
        if (c < 0 || !open.has(c)) continue;
        some.folk.push(k);
        some.at.push(c);
        const same = some.cells.get(c);
        if (same) same.push(k);
        else {
          some.cells.set(c, [k]);
          const x = c % wide, y = (c / wide) | 0;
          if (x < some.x0) some.x0 = x;
          if (x > some.x1) some.x1 = x;
          if (y < some.y0) some.y0 = y;
          if (y > some.y1) some.y1 = y;
        }
      }
    return some;
  });
  /** Ceux de l'autre tribu qui sont dans ce carreau ou juste à côté, dans l'ordre où on les a comptés. */
  const around = (there: Map<number, number[]>, c: number): number[] => {
    const out: number[] = [];
    for (const d of around9) {
      const some = there.get(c + d);
      if (some) out.push(...some);
    }
    return out.sort((a, b) => a - b);
  };
  for (let a = 0; a < tribes.length; a++) {
    if (!near[a].folk.length) continue;
    for (let b = a + 1; b < tribes.length; b++) {
      if (!near[b].folk.length) continue;
      const A = tribes[a], B = tribes[b], here = near[a], there = near[b];
      // Leurs gens ne se touchent nulle part : inutile de regarder carreau par carreau.
      if (here.x0 > there.x1 + 1 || there.x0 > here.x1 + 1 || here.y0 > there.y1 + 1 || there.y0 > here.y1 + 1) continue;
      if (dist(A.campX, A.campY, B.campX, B.campY, W) > 9) continue;
      // Les carreaux de A d'où l'on aperçoit des gens de B : le plus souvent aucun, et l'on passe au peuple suivant sans compter les habitants.
      const facing = new Map<number, number[]>();
      for (const c of near[a].cells.keys()) {
        const others = around(near[b].cells, c);
        if (others.length) facing.set(c, others);
      }
      if (!facing.size) continue;
      let meetings = 0;
      for (let n = 0; n < near[a].folk.length && meetings < 4; n++) {
        const i = near[a].folk[n], others = facing.get(near[a].at[n]);
        if (!others) continue;
        for (const j of others) {
          // On se voit de loin dans la plaine (une case fait des dizaines de km : c'est « dans les parages »).
          if (Math.abs(p.x[j] - p.x[i]) > SIGHT || Math.abs(p.y[j] - p.y[i]) > SIGHT) continue;
          meet(p, i, j, A, B, rng, chronicle, tick, W);
          meetings++;
          break;
        }
      }
    }
  }
}

function friendliness(p: People, i: number): number {
  // Les sociables et les généreux vont vers l'autre ; les prudents se méfient ; la faim rend égoïste.
  return 0.6 * p.sociability[i] + 0.4 * p.generosity[i] - 0.35 * p.caution[i] - 0.4 * p.hunger[i] * (1 - p.generosity[i]) - 0.3;
}

function meet(p: People, i: number, j: number, A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number) {
  const first = relation(A, B) === undefined;
  const u = understanding(A, B);
  const r = relation(A, B) ?? (A.language === B.language ? 0.1 + 0.3 * u : 0);
  remember(p, i, j, tick);
  remember(p, j, i, tick);
  // Deux villages cousins qui se croisent : la chronique le dit les deux premières fois, ensuite cela va de soi.
  const met = (t: Tribe) => Object.keys(t.relations).length;
  if (first && (A.language !== B.language || u <= 0.3 || Math.min(met(A), met(B)) < 2)) {
    chronicle.add(
      tick,
      A.language === B.language
        ? `Des gens des tribus ${A.name} et ${B.name}, issues des mêmes ancêtres, se retrouvent : ${u > 0.7 ? 'ils parlent presque la même langue' : u > 0.3 ? 'ils ne se comprennent plus qu’à moitié' : 'leurs mots ont tant changé qu’ils ne se comprennent plus'}.`
        : `Pour la première fois, ${p.names[i]} (${A.name}) croise des inconnus : des gens de la tribu ${B.name}, qui parlent une autre langue.`,
      A.id,
    );
  }
  // Deux camps trop proches se disputent la nourriture quand elle manque.
  const crowded = dist(A.campX, A.campY, B.campX, B.campY, W) < 1.5 ? (p.hunger[i] + p.hunger[j]) * 0.4 : 0;
  // Croiser des étrangers sur ses terres de chasse, ça ne plaît pas.
  const tile = Math.floor(p.y[i]) * W + (((Math.floor(p.x[i]) % W) + W) % W);
  const [home, intrusion] = sameRealm(p, A, B) ? [null, 0] : trespass(p.land, tile, A, B, r); // sous la même couronne, on chasse les uns chez les autres
  if (home && intrusion > 0.2) rememberTribe(home, home === A ? B : A, 'terres', -0.03 * intrusion, 'ils chassent sur nos terres', tick, 0.8);
  catchDisease(A, B, rng, chronicle, tick, p);
  const mood = friendliness(p, i) + friendliness(p, j) + r * 0.3 - crowded - intrusion * 0.3;
  let next = r + mood * 0.02;
  // Une bonne rencontre laisse un bon souvenir, une mauvaise un mauvais.
  if (mood > 0.25) {
    rememberTribe(A, B, 'entente', 0.015, 'nous nous entendons bien', tick, 0.6);
    rememberTribe(B, A, 'entente', 0.015, 'nous nous entendons bien', tick, 0.6);
  }

  // Hostiles et affamés, deux téméraires peuvent en venir aux mains.
  // Là où l'un des deux a des douaniers, des gendarmes et un hôpital, on se bat moins, et à coups de poing : on n'en meurt pas.
  const bold = (1 - p.caution[i]) * (1 - p.caution[j]), policed = [A, B].some((t) => bygone(t) || guardian(p, t));
  if (next < -0.25 && rng.chance((policed ? 0.045 : 0.15) * bold * (0.3 + Math.max(p.hunger[i], p.hunger[j]) + intrusion))) {
    const loser = rng.chance(0.5) ? i : j;
    if (policed) p.health[loser] = Math.max(Math.min(p.health[loser], 0.25), p.health[loser] - 0.05 - rng.next() * 0.15);
    else p.health[loser] -= 0.25 + rng.next() * 0.5;
    p.woundedAt[loser] = tick;
    p.woundedBy[loser] = loser === i ? B.id : A.id;
    const hurtTribe = loser === i ? A : B;
    rememberTribe(hurtTribe, hurtTribe === A ? B : A, 'coups', policed ? -0.1 : -0.25, `ils ont blessé ${p.names[loser]}`, tick, 1);
    next -= 0.15;
    // Entre deux pays qui ont des gazettes, une bagarre de frontière ne fait plus une ligne de l'histoire.
    if (!policed && (A.fightTold[B.id] ?? -1e9) < tick - 24 * 90) {
      A.fightTold[B.id] = tick;
      const why = home && intrusion > 0.2 ? ` La tribu ${home.name} défend son territoire.` : '';
      chronicle.add(tick, `Affrontement entre ${p.names[i]} (${A.name}) et ${p.names[j]} (${B.name}) : ${p.names[loser]} est blessé${p.sex[loser] ? '' : 'e'}.${why}`, A.id);
    }
  }
  setRelation(A, B, next);

  // Entre gens bien disposés, on se montre ce qu'on sait faire.
  if (next > 0.1) {
    // On apprend d'autant mieux qu'on se comprend.
    const u = 0.25 + 0.75 * understanding(A, B);
    shareSkills(p, i, j, A, B, u, chronicle, tick);
    shareSkills(p, j, i, B, A, u, chronicle, tick);
    // Troc : ce qu'on a en trop contre ce qui nous manque.
    const what = barter(p, i, j);
    if (what) {
      traded(A, B, what, chronicle, tick, [p.names[i], p.names[j]], !worthTelling(p, A, B));
      next += 0.03;
      setRelation(A, B, next);
    }
    if (rng.chance(0.02 * next)) borrowWord(A, B, rng);
    if (rng.chance(0.02 * next)) borrowWord(B, A, rng);
  }
}

/** j (de la tribu To) apprend de i (tribu From) ce que i sait mieux que lui. */
export function shareSkills(p: People, i: number, j: number, From: Tribe, To: Tribe, u: number, chronicle: Chronicle, tick: number) {
  // Entre deux pays qui ont leurs écoles, on ne s'apprend plus à tresser une corde : les inventions voyagent par les livres et les machines (voir modern/research.ts).
  if (bygone(From) && bygone(To)) return;
  const all = skillTables(p).all, learnt: string[] = [];
  let theirs = '';
  for (let n = 0; n < all.length; n++) {
    const k = all[n], known = k[i];
    if (known < KNOWS || k[j] >= known) continue;
    const s = SKILLS[n];
    // Un savoir de métier ne passe qu'entre villages qui en ont l'usage.
    if (GUILD.has(s) && !(isVillage(From) && isVillage(To) && To.found.includes(s === 'seal' ? 'pottery' : 'seal'))) continue;
    const before = k[j];
    k[j] += (k[i] - k[j]) * 0.15 * (0.5 + p.sociability[j] + p.curiosity[j] * 0.5) * u;
    const verb = VERB[s];
    if (verb && before < KNOWS && k[j] >= KNOWS && !(p.members[To.id] ?? []).some((m) => m !== j && k[m] >= KNOWS)) {
      // Avec le savoir vient souvent le mot de l'autre tribu.
      const c = SKILL_CONCEPT[s];
      const word = c && To.words[c] === undefined ? From.words[c] : undefined;
      if (c && word) To.words[c] = word;
      learnt.push(verb);
      theirs ||= word ?? '';
    }
  }
  // Une seule visite, une seule phrase. (En ville, personne ne raconte plus que quelqu'un a appris à tresser une corde.)
  if (!learnt.length || bygone(To) || eraSeen(From)) return;
  // Un hameau qui apprend un geste de plus, dans un monde plein, n'est une nouvelle que si c'est le feu.
  if (learnt.length < 3 && !learnt.includes(VERB.make!) && !worthTelling(p, To)) return;
  const rest = learnt.length - 4, said = rest > 0 ? `${learnt.slice(0, 4).join(', à ')}, et ${rest > 1 ? `${rest} autres choses encore` : 'une autre chose encore'}` : chain(learnt, 'et', 'à ');
  // Dix hameaux apprennent la même chose de la même ville : on ne le dit qu'une fois tous les dix ans.
  if (learnt.length > 1 && tick - (p.concert.told[`leçon ${learnt.join()}`] ?? -1e9) < 10 * 360 * TICKS_PER_DAY) return;
  if (learnt.length > 1) p.concert.told[`leçon ${learnt.join()}`] = tick;
  const word = !theirs ? '' : learnt.length > 1 ? ', avec les mots de là-bas' : ` (et l'appelle comme eux : « ${theirs} »)`;
  chronicle.add(tick, `${p.names[j]} (${To.name}) apprend de la tribu ${From.name} à ${said}${word}.`, To.id);
}

/** Pour déplacer un camp : se tenir loin des tribus hostiles. */
export function hostileNear(p: People, tribe: Tribe, x: number, y: number, W: number): boolean {
  for (const t of p.tribes) {
    if (t === tribe || t.population <= 0) continue;
    const r = tribe.relations[t.id];
    if (r !== undefined && r < -0.2 && dist(x, y, t.campX, t.campY, W) < 3) return true;
  }
  return false;
}
