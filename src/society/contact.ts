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
import { guardian } from './realm';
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

/** Un carreau où passent des gens de plusieurs tribus. */
const MIXED = -1;

/** Toutes les trois heures : qui croise qui, entre tribus voisines ? */
export function encounters(p: People, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const tribes = p.tribes.filter((t) => t.population > 0);
  // Une grille large comme la vue : chaque carreau dit de quelle tribu on y trouve du monde (MIXED : de plusieurs).
  // Presque tout le monde n'a autour de soi que les siens : on écarte d'un coup des carreaux entiers.
  const cells = new Map<number, number>();
  const out = tribes.map((t) => {
    const folk: number[] = [], at: number[] = [], mine = new Set<number>();
    // Un luth ou un bâton de marche : on laisse passer ceux qui voyagent (voir roamers.ts).
    // Des soldats en campagne ne se promènent pas : leurs rencontres sont dans war.ts.
    for (const k of p.members[t.id] ?? []) {
      if (p.age[k] < 8 || p.army[k] >= 0 || isApart(t, k)) continue;
      const c = Math.floor(p.x[k] / SIGHT + 4) * 65536 + Math.floor(p.y[k] / SIGHT + 4);
      folk.push(k);
      if (at[at.length - 1] !== c) mine.add(c);
      at.push(c);
    }
    for (const c of mine) cells.set(c, cells.has(c) ? MIXED : t.id);
    return { folk, at, mine };
  });
  const crossed = (c: number, id: number) => {
    for (let dx = -65536; dx <= 65536; dx += 65536)
      for (let dy = -1; dy <= 1; dy++) {
        const o = cells.get(c + dx + dy);
        if (o !== undefined && o !== id) return true;
      }
    return false;
  };
  const near = out.map(({ folk, at, mine }, a) => {
    const busy = new Set([...mine].filter((c) => crossed(c, tribes[a].id)));
    const some = { folk: [] as number[], at: [] as number[], cells: new Map<number, number[]>() };
    if (busy.size)
      for (let n = 0; n < folk.length; n++) {
        if (!busy.has(at[n])) continue;
        some.folk.push(folk[n]);
        some.at.push(at[n]);
        const same = some.cells.get(at[n]);
        if (same) same.push(folk[n]);
        else some.cells.set(at[n], [folk[n]]);
      }
    return some;
  });
  /** Ceux de l'autre tribu qui sont dans ce carreau ou juste à côté, dans l'ordre où on les a comptés. */
  const around = (there: Map<number, number[]>, c: number): number[] => {
    const out: number[] = [];
    for (let dx = -65536; dx <= 65536; dx += 65536)
      for (let dy = -1; dy <= 1; dy++) {
        const some = there.get(c + dx + dy);
        if (some) out.push(...some);
      }
    return out.sort((a, b) => a - b);
  };
  for (let a = 0; a < tribes.length; a++) {
    if (!near[a].folk.length) continue;
    for (let b = a + 1; b < tribes.length; b++) {
      if (!near[b].folk.length) continue;
      const A = tribes[a], B = tribes[b];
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
  const [home, intrusion] = trespass(p.land, tile, A, B, r);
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
  for (let n = 0; n < SKILLS.length; n++) {
    const s = SKILLS[n], k = all[n];
    if (k[i] < KNOWS || k[j] >= k[i]) continue;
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
