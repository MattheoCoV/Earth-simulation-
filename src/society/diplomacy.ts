import { warned } from '../borders/road';
import { guarded, lookout, type Post } from '../borders/state';
import { valour } from './genius';
import { firepower } from '../modern/army';
import { dread, talksFirst } from '../modern/warfare';
import { leaderOf, type People, type Tribe } from '../agents/people';
import { exchangeCaptives, isCaptive } from './bondage';
import { head, leaderWords, title, will } from './polity';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import { hash } from '../core/hash';
import { bygone } from '../modern/state';
import type { Chronicle } from '../events/chronicle';
import { CAUSE_WORDS } from '../modern/concert';
import { worthTelling, anew } from '../events/news';
import { named } from '../events/nations';
import { isVillage } from './cohesion';
import { banish, holyFear } from './cloister';
import { pack } from './companions';
import { loaded, steel } from '../veins/effects';
import { kitPower } from './arms';
import { type Aim, adopt, aimOf, breakWord, dailyPacts, distrust, gain, giants, holdsHostage, sendHelp, sharedGiant, terms } from './pacts';
import { warOfNeed } from './needs';
import { dailyFeuds } from './feuds';
import { travelTales } from './contact';
import { between, REASON_WORDS, SHOWN, sour } from './rivals';
import { understanding } from './speech';
import { gift } from './figures';
import { honor } from './prestige';
import { Job, countJob } from './trades';
import { callRealm, conquers, demandSubmission, followersRest, guardian, hegemony, realmDistance, sameRealm, submit, vassalHelp } from './realm';
import { goesBySea, wayTo } from './seafaring';
import { tellOnce } from '../veins/state';
import { heeded, heeds } from './wishes';
import { aiCouncil, askCouncil, type CouncilKind } from './council-ai';
import { describeTraits } from '../mind/personality';
import { away, campaigns, equipment, fighter, musters, price } from './war';

/**
 * Échanges et conflits entre tribus, décidés pour de vraies raisons.
 *
 * Chaque tribu garde en mémoire ce que les autres lui ont fait : un pillage, un des siens tué,
 * des étrangers qui chassent sur ses terres, mais aussi les trocs, l'aide reçue pendant une famine,
 * une parenté. Ces souvenirs s'estompent avec les années.
 *
 * Tous les dix jours, le chef (le plus âgé) pèse ces souvenirs avec son caractère :
 * - un téméraire rancunier déclare plus vite la guerre, surtout si sa tribu a faim et que le voisin
 *   a des réserves ; un prudent regarde d'abord qui est le plus fort ;
 * - un sociable cherche des alliés parmi ceux qui l'ont aidé ou qui ont le même ennemi ;
 * - les pertes usent une guerre, un prudent ou un généreux propose la paix, l'autre accepte ou non ;
 * - un généreux qui a des réserves nourrit un voisin ami affamé, qui s'en souviendra.
 * La chronique dit chaque fois pourquoi.
 */

export interface Memory {
  /** Nature du souvenir (les souvenirs de même nature se cumulent). */
  key: string;
  tick: number;
  /** Poids : négatif = offense, positif = bienfait. */
  w: number;
  /** Raison, telle que la tribu la dirait (« ils ont pillé notre camp »). */
  why: string;
}

const RAID_COOLDOWN = 24 * 120;
const COUNCIL_DAYS = 10;
/** Après la paix, quelques années sans nouvelle guerre entre les deux. */
const TRUCE_YEARS = 4;
/** Une proposition de paix au plus tous les quatre mois. */
const OFFER_DAYS = 120;
/** Un souvenir perd la moitié de son poids en ~2 ans. */
const MEMORY_FADE = 0.999;

/** La tribu A retient quelque chose de la tribu B. */
export function remember(A: Tribe, B: Tribe, key: string, w: number, why: string, tick: number, cap = 1.5): void {
  const list = (A.memory[B.id] ??= []);
  const m = list.find((x) => x.key === key);
  if (m) {
    m.w = Math.sign(w) * Math.min(cap, Math.abs(m.w) + Math.abs(w));
    m.tick = tick;
    m.why = why;
  } else list.push({ key, tick, w: Math.sign(w) * Math.min(cap, Math.abs(w)), why });
  // L'humeur envers l'autre suit.
  const r = A.relations[B.id] ?? 0;
  A.relations[B.id] = Math.max(-1, Math.min(1, r + w * 0.4));
}

/** Somme des offenses (positive) et des bienfaits retenus par A envers B. */
function ledger(A: Tribe, B: Tribe): { grief: number; good: number } {
  let grief = 0, good = 0;
  for (const m of A.memory[B.id] ?? []) {
    if (m.w < 0) grief -= m.w;
    else good += m.w;
  }
  return { grief, good };
}

export const balance = ledger;

/** Les raisons principales (offenses si sign < 0, bienfaits sinon), en mots. */
export function reasons(A: Tribe, B: Tribe, sign: number, n = 2): string[] {
  return (A.memory[B.id] ?? [])
    .filter((m) => Math.sign(m.w) === sign && Math.abs(m.w) > 0.08)
    .sort((a, b) => Math.abs(b.w) - Math.abs(a.w))
    .slice(0, n)
    .map((m) => m.why);
}

/** Les bons souvenirs communs, racontés par quelqu'un d'autre : « elles font du troc », et non « nous faisons du troc ». */
const SHARED: Record<string, string> = {
  troc: 'elles font du troc', chant: 'elles chantent les mêmes histoires', entente: 'elles s’entendent bien', paix: 'elles ont fait la paix', pont: 'un pont les relie', serment: 'elles se sont promis secours',
  ligue: 'leurs villes ont juré ensemble', foi: 'elles prient de la même façon', fete: 'elles dansent aux mêmes fêtes', jeux: 'elles courent aux mêmes jeux', foire: 'elles se retrouvent à la foire', tournoi: 'elles joutent dans le même pré',
  accord: 'elles ont promis la même chose pour le ciel', nations: 'elles siègent à la même table', traite: 'elles ont signé le même traité', mystères: 'elles pleurent aux mêmes spectacles', art: 'elles admirent les mêmes peintres',
  chasse: 'elles chassent dans la même forêt', ambassade: 'leurs envoyés se sont bien reçus', mariage: 'un mariage a uni leurs familles', mere: 'l’une a fondé l’autre', concession: 'elles creusent la même montagne',
};
/** Les services rendus gardent leurs mots : on n'oublie pas une famine. */
const HELPED: Record<string, string> = {
  'ils nous ont nourris pendant la famine': 'l’une a nourri l’autre pendant la famine', 'ils nous ont nourris pendant nos malheurs': 'l’une a nourri l’autre pendant ses malheurs',
  'ils nous ont aidés pendant la guerre': 'l’une a aidé l’autre pendant la guerre', 'ils ont pris les armes pour nous': 'l’une a pris les armes pour l’autre', 'ils sont venus nous défendre': 'l’une est venue défendre l’autre',
  'ils nous ont appris à bâtir': 'l’une a appris à l’autre à bâtir', 'ils nous donnent ce qui nous manque': 'l’une donne à l’autre ce qui lui manque', 'nous les avons aidés': 'l’une a aidé l’autre quand il le fallait',
};
export function bonds(A: Tribe, B: Tribe, n = 2): string[] {
  const good = (A.memory[B.id] ?? []).filter((m) => m.w > 0.08).sort((a, b) => b.w - a.w);
  return [...new Set(good.map((m) => HELPED[m.why] ?? SHARED[m.key]).filter(Boolean))].slice(0, n);
}

/** Une personne est morte des coups d'une autre tribu : les siens ne l'oublient pas. */
export function foughtDeath(p: People, i: number, victim: Tribe, tick: number): void {
  const by = p.woundedBy[i];
  const killer = by >= 0 ? p.tribes[by] : undefined;
  if (!killer || killer === victim) return;
  // « ils l'ont blessé » devient « ils l'ont tué ».
  const list = victim.memory[killer.id];
  if (list) victim.memory[killer.id] = list.filter((m) => !(m.key === 'coups' && m.why.endsWith(p.names[i])));
  remember(victim, killer, 'tue', -0.6, `ils ont tué ${p.names[i]}`, tick, 2);
}

/** Un troc entre i (tribu A) et j (tribu B), si l'un a ce qui manque à l'autre. Renvoie ce qui a été échangé. */
export function barter(p: People, i: number, j: number): string | null {
  for (const [a, b] of [
    [i, j],
    [j, i],
  ]) {
    // Une peau contre de la viande.
    if (p.hides[a] >= 2 && p.hides[b] < 1 && p.clothes[b] < 0.3 && p.provisions[b] > 0.3) {
      p.hides[a] -= 1;
      p.hides[b] += 1;
      p.provisions[b] -= 0.3;
      p.provisions[a] = Math.min(1, p.provisions[a] + 0.3);
      return 'une peau contre de la viande';
    }
    // Un outil de pierre contre de la nourriture.
    if (p.tool[a] > 0.6 && p.tool[b] < 0.05 && p.provisions[b] > 0.4 && p.kKnap[a] >= 0.3) {
      p.tool[b] = p.tool[a];
      p.tool[a] = 0.2; // on s'en refera un
      p.provisions[b] -= 0.4;
      p.provisions[a] = Math.min(1, p.provisions[a] + 0.4);
      return 'un outil de pierre contre de la nourriture';
    }
  }
  return null;
}

/** Un troc qui vient d'avoir lieu : chacun s'en souvient, la chronique raconte le premier. */
export function traded(A: Tribe, B: Tribe, what: string, chronicle: Chronicle, tick: number, names: [string, string], quiet = false): void {
  A.trades[B.id] = (A.trades[B.id] ?? 0) + 1;
  B.trades[A.id] = (B.trades[A.id] ?? 0) + 1;
  remember(A, B, 'troc', 0.08, 'nous faisons du troc', tick, 0.8);
  remember(B, A, 'troc', 0.08, 'nous faisons du troc', tick, 0.8);
  if (quiet || A.trades[B.id] !== 1 || (bygone(A) && bygone(B))) return;
  if (!bygone(A) && !bygone(B)) return void chronicle.add(tick, `Premier troc entre les tribus ${A.name} et ${B.name} : ${names[0] === `la tribu ${A.name}` ? 'elles' : `${names[0]} et ${names[1]}`} échangent ${what}.`, A.id);
  const between = `Premier échange entre la tribu ${A.name} et la tribu ${B.name}`, [a, b] = names;
  const ways = [
    `${between} : ${a} et ${b} troquent des allumettes et un miroir contre trois peaux. Chacun est sûr d’avoir roulé l’autre.`,
    `${between} : une casserole contre un sac de noix. ${a} et ${b} n’ont pas un mot en commun, et marchandent pourtant pendant deux heures.`,
    `${between}. ${cap(a)} et ${b} ont posé leurs affaires sur une couverture, sans rien dire. Des aiguilles d’acier sont parties contre du miel, et l’on s’est serré la main.`,
    `${between} : ${a} et ${b} échangent un couteau d’usine contre une peau tannée comme plus personne ne sait le faire en ville. Des deux côtés, on trouve que l’autre ne connaît pas le prix des choses.`,
  ];
  chronicle.add(tick, ways[Math.floor(hash(A.id * 97 + B.id, 163) * ways.length)], A.id);
}

/** Pendant un conseil, chaque tribu n'est comptée qu'une fois : on y compare tout le monde à tout le monde. */
let counted: Map<number, [number, number]> | null = null;

/** Force de combat : les adultes en bonne santé et présents, mieux armés, à cheval, plus hardis (voir war.ts). */
export function strength(p: People, t: Tribe): number {
  let count = counted?.get(t.id);
  if (!count) {
    count = [0, 0];
    for (const i of p.members[t.id] ?? []) {
      if (p.age[i] < 15 || p.age[i] > 50 || p.health[i] < 0.4 || isCaptive(p, i) || away(p, i)) continue;
      count[0] += fighter(p, i);
      count[1]++;
    }
    counted?.set(t.id, count);
  }
  const [s, n] = count;
  return s * equipment(t, n) * kitPower(loaded(t, t.kit), n) * firepower(t) * steel(t) * valour(t) * heeded(p, t, 'armer', 0.1) * heeded(p, t, 'commercer', -0.05) * heeded(p, t, 'apaiser', -0.07) * gift(p, t, 'capitaine', 0.06);
}

/** Force avec les alliés (qui viendraient en partie aider). */
function power(p: People, t: Tribe): number {
  let s = strength(p, t) + vassalHelp(p, t);
  if (t.overlord >= 0) s += 0.5 * strength(p, p.tribes[t.overlord]);
  for (const id of t.allies) if (p.tribes[id].population > 0) s += 0.5 * strength(p, p.tribes[id]);
  return s;
}

export function avgHunger(p: People, t: Tribe): number {
  const members = p.members[t.id] ?? [];
  let h = 0;
  for (const i of members) h += p.hunger[i];
  return h / Math.max(1, members.length);
}

/** Ce que les autres ont à prendre, par personne de la tribu qui convoite. */
export function covet(B: Tribe, A: Tribe): number {
  return Math.min(1, (B.store + B.grain + B.herd * 2) / 0.3 / Math.max(1, A.population) / 10);
}

/** « le chef Tolwan, très téméraire, » */
function chiefWords(p: People, chief: number, trait: string): string {
  return `${leaderWords(p, p.tribes[p.tribe[chief]], chief)}${trait ? `, ${trait},` : ''}`;
}

/** Le trait du chef qui pèse dans cette décision, tel qu'il est vraiment (ou son trait le plus marqué). */
function trait(p: People, chief: number, key: 'caution' | 'sociability' | 'generosity'): string {
  const male = p.sex[chief] === 1;
  const v = key === 'caution' ? p.caution[chief] : key === 'sociability' ? p.sociability[chief] : p.generosity[chief];
  if (Math.abs(v - 0.5) < 0.15) return '';
  const high = v > 0.5;
  const word = {
    caution: high ? (male ? 'prudent' : 'prudente') : 'téméraire',
    sociability: high ? 'sociable' : 'solitaire',
    generosity: high ? (male ? 'généreux' : 'généreuse') : 'égoïste',
  }[key];
  return Math.abs(v - 0.5) > 0.3 ? `très ${word}` : word;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function joinReasons(list: string[]): string {
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} et ${list[list.length - 1]}`;
}

export const atWar = (A: Tribe, B: Tribe) => A.atWar.includes(B.id);
export const allied = (A: Tribe, B: Tribe) => A.allies.includes(B.id);

export function startWar(A: Tribe, B: Tribe, tick: number) {
  if (!A.atWar.includes(B.id)) A.atWar.push(B.id);
  if (!B.atWar.includes(A.id)) B.atWar.push(A.id);
  A.warSince[B.id] = B.warSince[A.id] = tick;
  // Celui qui déclare la guerre dira pourquoi (voir declareWar) ; qui le suit vient en aide.
  A.aims[B.id] ??= 'aide';
  B.aims[A.id] ??= 'défense';
  A.tally[B.id] = B.tally[A.id] = 0;
  A.relations[B.id] = Math.min(A.relations[B.id] ?? 0, -0.6);
  B.relations[A.id] = Math.min(B.relations[A.id] ?? 0, -0.6);
  // Une guerre défait une alliance.
  A.allies = A.allies.filter((x) => x !== B.id);
  B.allies = B.allies.filter((x) => x !== A.id);
}

/** Fin d'une guerre : on enterre en partie les rancunes, et on se promet quelques années de trêve. */
export function endWar(A: Tribe, B: Tribe, tick: number) {
  A.atWar = A.atWar.filter((x) => x !== B.id);
  B.atWar = B.atWar.filter((x) => x !== A.id);
  delete A.warSince[B.id];
  delete B.warSince[A.id];
  for (const [X, Y] of [
    [A, B],
    [B, A],
  ]) {
    for (const m of X.memory[Y.id] ?? []) if (m.w < 0) m.w *= 0.4;
    delete X.aims[Y.id];
    delete X.tally[Y.id];
    X.truce[Y.id] = tick + TRUCE_YEARS * 360 * TICKS_PER_DAY;
    X.relations[Y.id] = Math.max(X.relations[Y.id] ?? 0, -0.2);
  }
}

/** Une fois par jour : les souvenirs s'estompent ; tous les dix jours, chaque chef tient conseil. */
export function dailyDiplomacy(p: People, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  const alive = p.tribes.filter((t) => t.population > 0);
  for (const A of alive) {
    for (const key in A.memory) {
      const list = A.memory[key];
      for (const m of list) m.w *= MEMORY_FADE;
      A.memory[key] = list.filter((m) => Math.abs(m.w) > 0.03);
    }
    // L'humeur revient doucement vers ce que dicte la mémoire.
    for (const key in A.relations) {
      const B = p.tribes[Number(key)];
      if (!B || B.population <= 0) continue;
      const { grief, good } = ledger(A, B);
      const target = Math.max(-1, Math.min(1, (good - grief) * 0.6)) + (allied(A, B) ? 0.3 : 0) - (atWar(A, B) ? 0.6 : 0) - 0.9 * sour(p, A, B);
      A.relations[B.id] += (target - A.relations[B.id]) * 0.01;
    }
  }
  const day = Math.floor(tick / TICKS_PER_DAY);
  applyAnswers(p, alive, chronicle, tick, W);
  dailyPacts(p, alive, rng, chronicle, tick, W);
  dailyFeuds(p, alive, rng, chronicle, tick, W);
  travelTales(p, alive, rng, chronicle, tick, W);
  for (const A of alive) {
    if ((day + A.id * 3) % COUNCIL_DAYS === 0) {
      counted = new Map();
      council(p, A, alive, rng, chronicle, tick, W);
      counted = null;
    }
    maybeRaid(p, A, rng, chronicle, tick, W);
  }
}

/** Le conseil d'une tribu : guerre, paix, alliance, aide, selon la mémoire et le caractère du chef. */
function council(p: People, A: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, W: number) {
  const chief = leaderOf(p, A);
  if (chief < 0) return;
  const soul = will(p, A);
  const bold = 1 - soul.caution, soc = soul.sociability, gen = soul.generosity, careful = soul.caution;
  const hunger = avgHunger(p, A);
  const sa = power(p, A);
  const feared = giants(p, A, alive, W), peace: Peace[] = [];
  for (const B of alive) {
    if (B === A || A.relations[B.id] === undefined) continue;
    // Une question est déjà posée à l'IA pour ces deux tribus : on attend sa réponse.
    if (aiCouncil.on && aiCouncil.busy(A.id, B.id)) continue;
    // Entre suzerain et vassaux, c'est la fidélité qui décide (voir realm.ts).
    if (sameRealm(p, A, B)) continue;
    const d = wayTo(p, A, B, W);
    // Trop loin pour compter. Deux ennemies se parlent quand même : il faut bien finir les guerres.
    if (d > (A.empire || A.kingdom ? 32 : 25) && !atWar(A, B)) continue;
    const { grief, good } = ledger(A, B);
    // Une tour au bout du pays fait réfléchir : on ne surprendra personne.
    const sb = power(p, B) * (1 + 0.2 * guarded(p, B, A, W));
    const r = A.relations[B.id];

    if (atWar(A, B)) {
      // --- Faire la paix ? Les pertes usent, le temps aussi ; la rancune et l'audace poussent à continuer. ---
      const since = (tick - (A.warSince[B.id] ?? tick)) / (TICKS_PER_DAY * 360);
      if (since < 0.3) continue;
      const losses = (A.memory[B.id] ?? []).filter((m) => m.key === 'tue' || m.key === 'pille' || m.key === 'repousse').reduce((s, m) => s - m.w, 0);
      // Qui perd veut en finir ; qui a gagné ce qu'il voulait aussi.
      const tally = A.tally[B.id] ?? 0;
      const want = losses * (0.4 + careful) + since * 0.6 + gen * 0.4 + Math.max(0, sb / Math.max(1, sa) - 1) * careful - grief * bold * 0.35 + (tally < 0 ? -0.3 * tally : 0.2 * tally) + 0.3 * dread(p, A, B) + talksFirst(p, A, B) + (heeds(p, A, 'apaiser') ? 0.5 : 0);
      if (tick - (A.offered[B.id] ?? -1e9) < OFFER_DAYS * TICKS_PER_DAY || heldBack(A, B, 'paix', tick)) continue;
      // Avec l'IA locale, le chef réfléchit lui-même quand la question se pose vraiment.
      if (aiCouncil.on && want > 0.55 && wantsToAsk(A, B, tick)) {
        A.offered[B.id] = tick;
        askCouncil('paix', facts(p, A, B, chief, `Faut-il proposer la paix à la tribu ${B.name} ?`, [
          losses > 0.5 ? 'la guerre nous a coûté des morts ou des pillages' : '',
          `la guerre dure depuis ${since < 1 ? "moins d'un an" : `${Math.floor(since)} an${since >= 2 ? 's' : ''}`}`,
          ...reasons(A, B, -1).map((r) => `rancune : ${r}`),
        ], want / 0.9), tick);
        continue;
      }
      if (want < 0.9) continue;
      A.offered[B.id] = tick;
      offerPeace(p, A, B, chief, losses, since, chronicle, tick, W, '', peace);
      continue;
    }


    // --- Nourrir un voisin affamé ? Un généreux qui a des réserves le fait, et on s'en souviendra. ---
    const spare = A.store + A.grain - 0.3 * A.population * 4;
    if (spare > 0.6 && hunger < 0.35 && (r > 0 || allied(A, B)) && d < 14 && gen > 0.4) {
      const bh = avgHunger(p, B);
      const struck = B.hardship.length > 0 || B.plague > 0;
      if ((bh > 0.4 || (struck && bh > 0.25)) && B.store + B.grain < 0.3 * B.population && rng.chance(gen * (allied(A, B) ? 1.5 : 1))) {
        const give = Math.min(spare, 0.3 * B.population * 3);
        const fromStore = Math.min(A.store, give);
        A.store -= fromStore;
        A.grain -= give - fromStore;
        B.store += give;
        remember(B, A, 'aide', 0.7, struck ? 'ils nous ont nourris pendant nos malheurs' : 'ils nous ont nourris pendant la famine', tick, 1.2);
        remember(A, B, 'donne', 0.15, 'nous les avons aidés', tick, 0.4);
        honor(p, chief, 0.2, p.sex[chief] ? 'généreux envers les voisins' : 'généreuse envers les voisins');
        // (Les mêmes à la même table, deux fois par mois : la chronique le dit une fois tous les deux ans.)
        if (tellOnce(A, `vivres-${B.id}`, tick, 2)) {
          const giver = cap(chiefWords(p, chief, trait(p, chief, 'generosity')));
          chronicle.add(tick, anew(p, 'vivres', [
            `${giver} fait porter des vivres à la tribu ${B.name}, qui a faim.`,
            `Des sacs, des jarres, et pas de discours : on a faim chez la tribu ${B.name}. ${giver} fait porter des vivres.`,
            `La tribu ${B.name} a faim et n’ose pas le dire. ${giver} fait porter des vivres avant qu’on les lui demande.`,
            `« Ils rendront quand ils pourront. » ${giver} fait porter des vivres à la tribu ${B.name}, qui a faim.`,
          ]), A.id);
        }
      }
    }

    if (allied(A, B)) {
      sendHelp(p, A, B, rng, chronicle, tick);
      if (hegemony(p, A, B, d, rng, chronicle, tick)) continue;
      // --- Rompre une alliance ? Quand les offenses pèsent plus que les bienfaits. ---
      if (grief - good > 0.6) {
        A.allies = A.allies.filter((x) => x !== B.id);
        B.allies = B.allies.filter((x) => x !== A.id);
        // Lâcher un allié en pleine guerre se sait.
        if (B.atWar.length) breakWord(A, 0.4);
        chronicle.add(tick, `La tribu ${A.name} rompt son alliance avec la tribu ${B.name} : ${joinReasons(reasons(A, B, -1))}.`, A.id);
      } else if (good < 0.12 && !A.atWar.length && !B.atWar.length && !sharedGiant(B, feared) && rng.chance(0.06)) {
        // Plus de visites, plus d'échanges, plus d'ennemi : une alliance qui ne sert à rien s'oublie.
        A.allies = A.allies.filter((x) => x !== B.id);
        B.allies = B.allies.filter((x) => x !== A.id);
        for (const [X, Y] of [[A, B], [B, A]]) (X.heldBack[Y.id] ??= {}).alliance = tick + 3 * 360 * TICKS_PER_DAY;
        chronicle.add(tick, `Les tribus ${A.name} et ${B.name} ne se voient plus guère. Personne n'a rompu leur alliance, mais elle est oubliée.`, A.id);
      }
      continue;
    }

    borders(A, B, d, rng, chronicle, tick);

    // --- Exiger sa soumission ? Un chef ambitieux, un voisin plus faible. (Qui a rêvé de paix n'attaque plus personne : voir chosen.ts.) ---
    const calm = heeds(p, A, 'apaiser');
    if (!calm && demandSubmission(p, A, B, W, alive, rng, chronicle, tick)) continue;

    // --- Déclarer la guerre ? Rancune × audace, faim × envie, moins la peur et les bons souvenirs. ---
    // Ce qui manque à la tribu et que l'autre possède (voir needs.ts).
    const lack = warOfNeed(A, B, bold);
    const envy = hunger * covet(B, A);
    const enemyOfFriend = alive.some((C) => C !== A && C !== B && allied(A, C) && atWar(C, B)) ? 0.4 : 0;
    // Un voisin riche et mal défendu tente un chef avide, même le ventre plein.
    const lure = isVillage(A) && isVillage(B) ? 1.3 * (1 - gen) * bold * covet(B, A) * Math.max(0, Math.min(1, sa / Math.max(1, sb) - 0.7)) : 0;
    const fear = careful * Math.max(0, sb / Math.max(0.5, sa) - 0.7);
    const war = grief * (0.4 + bold) + envy * bold * 1.5 + Math.max(0, -r) * 0.4 + enemyOfFriend + lack.weight + lure - good * (0.45 + 0.35 * gen) - fear - gen * 0.25 - (holdsHostage(B, A) ? 0.6 : 0) - holyFear(p, A, B) - dread(p, A, B) - talksFirst(p, A, B);
    const warWhy = () => {
      const why = reasons(A, B, -1);
      why.unshift(...lack.why);
      if (!lack.why.length && envy * bold > 0.25) why.push('nous avons faim et leurs réserves sont pleines');
      else if (lure > 0.3) why.push('leurs greniers sont pleins et leurs défenseurs peu nombreux');
      if (enemyOfFriend) why.push('ils combattent nos alliés');
      return why;
    };
    if (!calm && d < 14 && tick >= (A.truce[B.id] ?? -1e9) && !heldBack(A, B, 'guerre', tick)) {
      if (aiCouncil.on && war > 0.75 && wantsToAsk(A, B, tick)) {
        askCouncil('guerre', facts(p, A, B, chief, `Faut-il déclarer la guerre à la tribu ${B.name} ?`, [
          ...warWhy(),
          ...reasons(A, B, 1).map((r) => `en leur faveur : ${r}`),
          sb > sa * 1.2 ? 'ils sont plus forts que nous' : sa > sb * 1.2 ? 'nous sommes plus forts qu’eux' : 'nos forces sont égales',
        ], war / 1.2), tick);
        continue;
      }
      if (war > 1.2 && rng.chance(0.5)) {
        const L = guardian(p, A);
        if (L && L !== B) {
          settle(p, A, B, L, chronicle, tick);
          continue;
        }
        declareWar(p, A, B, chief, warWhy(), alive, chronicle, tick);
        if (holyFear(p, A, B)) banish(p, A, `prend les armes contre la tribu ${B.name}, qui prie comme les siens, malgré la paix jurée`, chronicle, tick, 0.35, rng);
        continue;
      }
    }

    // --- Proposer une alliance ? Les bienfaits, un ennemi commun, une langue proche. ---
    if (heldBack(A, B, 'alliance', tick)) continue;
    const common = alive.some((C) => C !== A && C !== B && atWar(A, C) && atWar(B, C));
    // On ne tend pas la main à sa rivale, sauf contre un ennemi commun.
    if (!common && sour(p, A, B) > 0.4) continue;
    // Un voisin qui grandit trop fait oublier les vieilles querelles.
    const giant = sharedGiant(B, feared);
    const ally = good * (0.5 + soc) + (common ? 0.6 : 0) + (giant ? 0.55 : 0) - distrust(B) + Math.max(0, r) * 0.4 + understanding(A, B) * 0.2 - grief;
    if (aiCouncil.on && ally > 0.6 && wantsToAsk(A, B, tick)) {
      askCouncil('alliance', facts(p, A, B, chief, `Faut-il proposer une alliance à la tribu ${B.name} ?`, [
        ...reasons(A, B, 1),
        common ? 'nous avons un ennemi commun' : '',
        ...reasons(A, B, -1).map((r) => `rancune : ${r}`),
      ], ally / 0.9), tick);
      continue;
    }
    if (ally > 0.9) {
      const back = ledger(B, A);
      const answer = back.good * (0.5 + will(p, B).sociability) + (common ? 0.6 : 0) + (giant ? 0.4 : 0) - back.grief - distrust(A);
      if (answer > 0.5) {
        A.allies.push(B.id);
        B.allies.push(A.id);
        const why = bonds(A, B);
        // Une parole donnée tient quelques années, même si l'on se voit peu.
        for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'serment', 0.35, 'nous nous sommes promis secours', tick, 0.5);
        if (common) {
          const C = alive.find((C) => C !== A && C !== B && atWar(A, C) && atWar(B, C))!;
          why.unshift(`elles ont le même ennemi, la tribu ${C.name}`);
        }
        if (giant && !(common && atWar(A, giant) && atWar(B, giant))) why.unshift(`la tribu ${giant.name} devient trop forte pour chacune d'elles`);
        if (worthTelling(p, A, B)) chronicle.add(tick, `Les tribus ${A.name} et ${B.name} deviennent alliées : ${joinReasons(why.slice(0, 3)) || 'chacune y trouve son compte'}.`, A.id);
      }
    }
  }
  // Une à une, on les raconte ; à partir de trois le même matin, on ne dit que l'essentiel.
  if (peace.length < 3) for (const o of peace) chronicle.add(tick, o.line, A.id);
  else {
    const paid = peace.map((o) => o.cost.trim()).filter(Boolean);
    chronicle.add(tick, `La tribu ${A.name} n’en peut plus de se battre contre tout le monde. ${A.rule === 'chef' ? cap(chiefWords(p, chief, '')) : title(p, A)} fait porter ${peace.length} fois la même lettre, et ${named(peace.map((o) => o.B))} acceptent la paix.${paid.length ? ` ${paid.slice(0, 2).join(' ')}` : ''}`, A.id);
  }
}
/** Une paix acceptée, en attendant de la raconter. */
interface Peace {
  B: Tribe;
  line: string;
  cost: string;
}


/** Un village vit de la terre à cinq cases autour de lui : plus près que cela, deux villages se la partagent. */
const SHARED_LAND = 10;

/**
 * Deux villages voisins qui grandissent finissent par vouloir les mêmes champs. C'est la plus vieille querelle connue entre cités :
 * Lagash et Umma se sont disputé une plaine pendant près de cent cinquante ans. A retient ce que font les gens de B, qui manquent de terre.
 */
function borders(A: Tribe, B: Tribe, d: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!isVillage(A) || !isVillage(B) || d > SHARED_LAND) return;
  const shared = Math.min(1, (SHARED_LAND - d) / 5);
  const need = Math.max(0, Math.min(1, B.population / Math.max(1, B.capacity) / 0.6 - 0.8));
  if (!rng.chance(0.07 * shared * need)) return;
  const old = (A.memory[B.id] ?? []).some((m) => m.key === 'champs' && m.w < -0.1);
  const flock = B.herd > 0.3 * B.population;
  remember(A, B, 'champs', -0.25, flock ? 'leurs troupeaux mangent nos champs' : 'ils labourent nos terres', tick, 1.5);
  if (!old) chronicle.add(tick, `La terre manque entre deux villages voisins : ${flock ? `les troupeaux de la tribu ${B.name} entrent dans les champs de la tribu ${A.name}` : `des gens de la tribu ${B.name} labourent au-delà de la borne plantée par la tribu ${A.name}`}.`, A.id);
}

/** A déclare la guerre à B (les raisons sont celles que la tribu donnerait, ou le discours du chef). */
export function declareWar(p: People, A: Tribe, B: Tribe, chief: number, why: string[], alive: Tribe[], chronicle: Chronicle, tick: number, speech = '', aim?: Aim) {
  const goal = aimOf(A, B, aim);
  // Attaquer qui vous a fait du bien, on s'en souviendra partout.
  if (ledger(A, B).good > 0.6 && ledger(A, B).grief < 0.3) breakWord(A, 0.3);
  startWar(A, B, tick);
  A.aims[B.id] = goal;
  remember(B, A, 'guerre', -0.3, 'ils nous ont déclaré la guerre', tick, 0.6);
  chronicle.add(
    tick,
    speech
      ? `${cap(chiefWords(p, chief, trait(p, chief, 'caution')))} réunit le conseil : « ${speech} » La tribu ${A.name} part en guerre contre la tribu ${B.name}.`
      : `${A.rule === 'chef' ? `${cap(chiefWords(p, chief, trait(p, chief, 'caution')))} mène la tribu ${A.name} à la guerre` : `${title(p, A)} vote la guerre`} contre la tribu ${B.name} : ${joinReasons(why.slice(0, 3)) || 'ils sont trop près'}.`,
    A.id,
  );
  callAllies(p, A, B, alive, chronicle, tick);
  callLeague(p, A, B, chronicle, tick);
  callRealm(p, A, B, chronicle, tick);
  callFriends(p, A, B, chronicle, tick);
}

/** A propose la paix à B ; le chef de B accepte ou non. */
function offerPeace(p: People, A: Tribe, B: Tribe, chief: number, losses: number, since: number, chronicle: Chronicle, tick: number, W: number, speech = '', batch?: Peace[]) {
  const { caution: careful, generosity: gen } = will(p, A);
  const other = leaderOf(p, B), theirs = will(p, B);
  const otherLedger = ledger(B, A);
  // Qui tient l'autre enfermé derrière ses portes parle en vainqueur.
  const held = (X: Tribe, Y: Tribe) => p.armies.some((a) => a.id === Y.besieged && a.tribe === X.id);
  const shut = held(B, A), tally = (A.tally[B.id] ?? 0) + (held(A, B) ? 1.2 : shut ? -1.2 : 0);
  const accept = other < 0 ? 1 : otherLedger.grief * -0.2 * (1 - theirs.caution) + (0.3 + theirs.caution) * 0.7 + since * 0.3 + theirs.generosity * 0.3 + 0.15 * Math.abs(tally);
  if (accept > 0.4) {
    // Celui qui a l'avantage dit ce qu'il en coûte à l'autre.
    const [winner, loser] = tally >= 0 ? [A, B] : [B, A], aim = winner.aims[loser.id] ?? 'défense';
    endWar(A, B, tick);
    const rest = followersRest(p, A, B, tick);
    const cost = terms(p, winner, loser, aim, Math.abs(tally), W, tick);
    remember(A, B, 'paix', 0.25, 'nous avons fait la paix', tick, 0.5);
    remember(B, A, 'paix', 0.25, 'nous avons fait la paix', tick, 0.5);
    const back = exchangeCaptives(p, A, B);
    const why = shut ? 'du haut de son rempart' : losses > 0.5 ? `après tant de pertes` : since > 1 ? `après une longue guerre` : `sans plus de combats`;
    const opening = speech ? `${cap(chiefWords(p, chief, ''))} va trouver la tribu ${B.name} : « ${speech} »` : `${A.rule === 'chef' ? cap(chiefWords(p, chief, trait(p, chief, careful > gen ? 'caution' : 'generosity'))) : title(p, A)} propose la paix à la tribu ${B.name} ${why}.`;
    const line = `${opening} Elle accepte : la guerre entre les tribus ${A.name} et ${B.name} est finie.${rest.length ? (rest.length > 1 ? ' Leurs vassaux posent les armes aussi.' : ` La tribu ${rest[0].name}, qui les avait suivies, rentre chez elle.`) : ''}${cost}${back ? ` On se rend ${back > 1 ? `${back} captifs` : 'un captif'}.` : ''}`;
    if (batch) batch.push({ B, line, cost });
    else chronicle.add(tick, line, A.id);
  } else {
    const no = reasons(B, A, -1, 1)[0];
    chronicle.add(tick, `${speech ? `${cap(chiefWords(p, chief, ''))} propose la paix : « ${speech} » ` : ''}La tribu ${A.name} propose la paix, mais ${B.rule === 'chef' ? chiefWords(p, other, trait(p, other, 'caution')) : head(p, B)} refuse${no ? ` : ${no}` : ''}.`, A.id);
  }
}

/** A propose une alliance à B ; le chef de B répond selon ce qu'il pense de A. */
function offerAlliance(p: People, A: Tribe, B: Tribe, alive: Tribe[], chronicle: Chronicle, tick: number, speech: string) {
  const common = alive.some((C) => C !== A && C !== B && atWar(A, C) && atWar(B, C));
  const back = ledger(B, A);
  const answer = back.good * (0.5 + will(p, B).sociability) + (common ? 0.6 : 0) - back.grief + 0.2;
  const chief = leaderOf(p, A);
  if (answer > 0.5) {
    A.allies.push(B.id);
    B.allies.push(A.id);
    chronicle.add(tick, `${cap(chiefWords(p, chief, ''))} va trouver la tribu ${B.name} : « ${speech} » Les deux tribus deviennent alliées.`, A.id);
  } else chronicle.add(tick, `${cap(chiefWords(p, chief, ''))} propose une alliance à la tribu ${B.name} : « ${speech} » Mais elle refuse.`, A.id);
}

/** Une question au plus par an et par tribu : le reste du temps, le chef décide d'instinct. */
function wantsToAsk(A: Tribe, B: Tribe, tick: number): boolean {
  if (aiCouncil.busy(A.id, B.id)) return false;
  if (tick - (A.askedAt ?? -1e9) < 360 * TICKS_PER_DAY) return false;
  A.askedAt = tick;
  return true;
}

/** Le chef a dit non après réflexion : il s'y tient un an, son instinct ne passe pas outre. */
function heldBack(A: Tribe, B: Tribe, kind: CouncilKind, tick: number): boolean {
  return tick < (A.heldBack[B.id]?.[kind] ?? -1e9);
}

/** Ce que le chef sait au moment de décider. */
function facts(p: People, A: Tribe, B: Tribe, chief: number, question: string, why: string[], lean: number) {
  const male = p.sex[chief] === 1;
  return {
    a: A.id,
    b: B.id,
    question,
    chief: p.names[chief],
    male,
    age: Math.floor(p.age[chief]),
    traits: describeTraits(p.traitsOf(chief), male),
    tribe: A.name,
    other: B.name,
    population: A.population,
    otherPopulation: B.population,
    hunger: avgHunger(p, A),
    allies: A.allies.map((id) => p.tribes[id].name),
    enemies: A.atWar.map((id) => p.tribes[id].name),
    reasons: why.filter(Boolean).slice(0, 6),
    lean: Math.max(0, Math.min(1.5, lean)),
  };
}

/** Les réponses de l'IA locale, appliquées si la situation n'a pas changé entre-temps. */
function applyAnswers(p: People, alive: Tribe[], chronicle: Chronicle, tick: number, W: number) {
  for (const { request: q, yes, speech } of aiCouncil.takeAnswers()) {
    const A = p.tribes[q.facts.a], B = p.tribes[q.facts.b];
    if (!A || !B || A.population <= 0 || B.population <= 0) continue;
    const chief = leaderOf(p, A);
    if (chief < 0) continue;
    const said = speech.trim().replace(/^«\s*|\s*»$/g, '');
    if (!yes) (A.heldBack[B.id] ??= {})[q.kind] = tick + 360 * TICKS_PER_DAY;
    if (q.kind === 'guerre') {
      if (atWar(A, B) || allied(A, B)) continue;
      if (yes) declareWar(p, A, B, chief, [], alive, chronicle, tick, said);
      else if (said) chronicle.add(tick, `${cap(chiefWords(p, chief, ''))} retient la tribu ${A.name} de faire la guerre à la tribu ${B.name} : « ${said} »`, A.id);
    } else if (q.kind === 'paix') {
      if (!atWar(A, B)) continue;
      const since = (tick - (A.warSince[B.id] ?? tick)) / (TICKS_PER_DAY * 360);
      const losses = (A.memory[B.id] ?? []).filter((m) => m.key === 'tue' || m.key === 'pille' || m.key === 'repousse').reduce((s, m) => s - m.w, 0);
      if (yes) offerPeace(p, A, B, chief, losses, since, chronicle, tick, W, said);
      else if (said) chronicle.add(tick, `${cap(chiefWords(p, chief, ''))} refuse de demander la paix à la tribu ${B.name} : « ${said} »`, A.id);
    } else {
      if (allied(A, B) || atWar(A, B)) continue;
      if (yes) offerAlliance(p, A, B, alive, chronicle, tick, said);
      else if (said) chronicle.add(tick, `${cap(chiefWords(p, chief, ''))} ne veut pas d'alliance avec la tribu ${B.name} : « ${said} »`, A.id);
    }
  }
}

/** Un village sous la main d'une ville moderne ne prend pas les armes contre celui-là tant qu'elle ne le fait pas. */
const heldFor = (p: People, t: Tribe, enemy: Tribe): boolean => {
  const L = guardian(p, t);
  return !!L && L !== enemy && !atWar(L, enemy);
};
/** Deux villages en seraient venus aux armes. La ville dont dépend le premier envoie quelqu'un, et l'on se fâche à moitié moins. */
function settle(p: People, A: Tribe, B: Tribe, L: Tribe, chronicle: Chronicle, tick: number): void {
  for (const [X, Y] of [[A, B], [B, A]]) for (const m of X.memory[Y.id] ?? []) if (m.w < 0) m.w *= 0.5;
  A.truce[B.id] = Math.max(A.truce[B.id] ?? -1e9, tick + 360 * TICKS_PER_DAY);
  if (!tellOnce(L, 'juge', tick, 6)) return;
  chronicle.add(
    tick,
    anew(p, 'juge', [
      `La tribu ${A.name} aiguisait déjà ses haches contre la tribu ${B.name}. La ville de ${L.city || L.name} envoie un juge, deux gendarmes et une carte : on déplace une borne de trente pas, et chacun rentre chez soi.`,
      `Entre les tribus ${A.name} et ${B.name}, il allait y avoir des morts pour un pré. Le fonctionnaire venu de ${L.city || L.name} écoute tout le monde pendant trois jours, puis coupe le pré en deux. Personne n’est content, et personne ne se bat.`,
      `« Ici, c’est moi qui déclare les guerres », rappelle ${L.city || L.name} à la tribu ${A.name}, qui voulait marcher sur la tribu ${B.name}. On rend les fusils. On gardera les insultes.`,
    ]),
    A.id,
  );
}

/** A entre en guerre contre B : ses alliés suivent… ou non. */
function callAllies(p: People, A: Tribe, B: Tribe, alive: Tribe[], chronicle: Chronicle, tick: number) {
  const joined: Tribe[] = [], absent: Tribe[] = [];
  for (const id of [...A.allies]) {
    const C = p.tribes[id];
    // On ne prend pas les armes contre sa propre suzeraine, ni contre sa vassale.
    if (C.population <= 0 || C === B || atWar(C, B) || sameRealm(p, C, B) || heldFor(p, C, B)) continue;
    const chief = leaderOf(p, C);
    if (chief < 0) continue;
    const loyalty = ledger(C, A).good;
    const dislike = ledger(C, B).grief - ledger(C, B).good;
    const join = (loyalty + dislike) * (0.4 + (1 - will(p, C).caution)) - (allied(C, B) ? 1 : 0);
    if (join > 0.5) {
      startWar(C, B, tick);
      joined.push(C);
    } else {
      remember(A, C, 'lache', -0.3, 'ils ne nous ont pas suivis à la guerre', tick, 0.6);
      breakWord(C, 0.08);
      absent.push(C);
    }
  }
  if (joined.length === 1) chronicle.add(tick, `Fidèle à son alliance avec la tribu ${A.name}, la tribu ${joined[0].name} entre elle aussi en guerre contre la tribu ${B.name}.`, joined[0].id);
  else if (joined.length) chronicle.add(tick, `Fidèles à leur alliance avec la tribu ${A.name}, ${named(joined)} entrent elles aussi en guerre contre la tribu ${B.name}.`, joined[0].id);
  if (absent.length === 1) chronicle.add(tick, `La tribu ${absent[0].name}, pourtant alliée, refuse de suivre la tribu ${A.name} dans sa guerre.`, absent[0].id);
  else if (absent.length) chronicle.add(tick, `${cap(named(absent))}, pourtant alliées, refusent de suivre la tribu ${A.name} dans sa guerre.`, absent[0].id);
  // Ceux qui s'allient à nos ennemis…
  for (const C of alive) {
    if (C !== A && C !== B && allied(B, C) && !atWar(A, C)) remember(A, C, 'allie-ennemi', -0.25, `ils sont les alliés de la tribu ${B.name}`, tick, 0.5);
  }
}

/** B est attaquée : ses alliés la défendent, si l'amitié pèse plus que la peur. */
function callFriends(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number) {
  const joined: Tribe[] = [], absent: Tribe[] = [];
  for (const id of [...B.allies]) {
    const C = p.tribes[id];
    if (C.population <= 0 || C === A || atWar(C, A) || allied(C, A) || sameRealm(p, C, A) || heldFor(p, C, A) || leaderOf(p, C) < 0) continue;
    const soul = will(p, C), own = strength(p, C) + 0.6 * strength(p, B);
    const heart = ledger(C, B).good + 0.4 * ledger(C, A).grief - 0.5 * ledger(C, A).good + 0.25;
    if (heart * (0.4 + (1 - soul.caution)) - soul.caution * Math.max(0, strength(p, A) / Math.max(1, own) - 0.8) > 0.5) {
      startWar(C, A, tick);
      remember(B, C, 'secours', 0.4, 'ils ont pris les armes pour nous', tick, 1.2);
      joined.push(C);
    } else {
      remember(B, C, 'lache', -0.35, 'ils nous ont laissés nous défendre seuls', tick, 0.7);
      breakWord(C, 0.2);
      absent.push(C);
    }
  }
  if (joined.length === 1) chronicle.add(tick, `On attaque son alliée, la tribu ${B.name} : la tribu ${joined[0].name} prend les armes contre la tribu ${A.name}.`, joined[0].id);
  else if (joined.length) chronicle.add(tick, `On attaque leur alliée, la tribu ${B.name} : ${named(joined)} prennent les armes contre la tribu ${A.name}.`, joined[0].id);
  if (absent.length === 1) chronicle.add(tick, `La tribu ${B.name} appelle son alliée, la tribu ${absent[0].name}, qui ne vient pas. Ses voisins s'en souviendront.`, absent[0].id);
  else if (absent.length) chronicle.add(tick, `La tribu ${B.name} appelle ses alliées, ${named(absent)}, et aucune ne vient. Leurs voisins s'en souviendront.`, absent[0].id);
}

/** La ligue de B l'a juré : on attaque l'un, on trouve les autres. Un chef très prudent peut se dérober. */
function callLeague(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number) {
  if (!B.league || A.league === B.league) return;
  for (const C of p.tribes) {
    if (C === B || C.league !== B.league || C.population <= 0 || atWar(C, A)) continue;
    const chief = leaderOf(p, C);
    if (chief >= 0 && will(p, C).caution < 0.85) {
      startWar(C, A, tick);
      chronicle.add(tick, `La ligue de ${B.league} tient sa promesse : la tribu ${C.name} prend les armes contre la tribu ${A.name}.`, C.id);
    } else remember(B, C, 'lache', -0.4, 'ils ont oublié le serment de la ligue', tick, 0.8);
  }
}

/** En guerre, une tribu qui a faim (ou qui envie), menée par un chef qui ose, attaque le camp ennemi. */
function maybeRaid(p: People, A: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number) {
  if (!A.atWar.length || A.besieged >= 0 || tick - A.lastRaid < RAID_COOLDOWN) return;
  const chief = leaderOf(p, A);
  if (chief < 0) return;
  const hunger = avgHunger(p, A);
  const bold = 1 - will(p, A).caution;
  for (const id of A.atWar) {
    const B = p.tribes[id];
    // Entre villages, on lève une armée (voir war.ts) ; un raid est l'affaire d'une petite troupe.
    if (B.population <= 0 || (campaigns(A, B) && musters(p, A, W))) continue;
    // La troupe part du village soumis le plus proche.
    if (realmDistance(p, A, B, W) > 10) continue;
    const sa = strength(p, A) + vassalHelp(p, A), sb = (strength(p, B) + vassalHelp(p, B)) * (1 + 0.8 * B.wall); // un rempart décourage et protège
    const want = (0.3 + hunger + covet(B, A)) * (0.3 + bold) * Math.min(1.5, sa / Math.max(1, sb));
    if (!rng.chance(0.03 * want * (1 - 0.6 * guarded(p, B, A, W)))) continue;
    raid(p, A, B, sa, sb, rng, chronicle, tick, goesBySea(p, A, B, W) ? 'débarque de ses navires et ' : '', lookout(p, B, A, W));
    return;
  }
}

/** @param landing « débarque de ses navires et », si l'on vient par la mer. */
function raid(p: People, A: Tribe, B: Tribe, sa: number, sb: number, rng: Rng, chronicle: Chronicle, tick: number, landing: string, seen: Post | null) {
  A.lastRaid = tick;
  B.attackedAt = tick;
  const place = isVillage(B) ? 'le village' : 'le camp';
  // Les défenseurs se battent chez eux : un léger avantage, et plus encore si des chiens les ont réveillés.
  const win = rng.chance(sa / (sa + sb * (1.2 + 0.15 * pack(B) + (seen ? 0.35 : 0))));
  const [winner, loser] = win ? [A, B] : [B, A];
  const enemy = (t: Tribe) => (t === A ? B : A);
  // Des blessés des deux côtés, plus chez les perdants.
  const wounds = (t: Tribe, n: number) => {
    const fighters = (p.members[t.id] ?? []).filter((i) => p.age[i] >= 15 && p.age[i] <= 50 && !away(p, i));
    const hurt: string[] = [];
    for (let k = 0; k < n && fighters.length; k++) {
      const i = fighters.splice(rng.int(fighters.length), 1)[0];
      p.health[i] -= 0.3 + rng.next() * 0.6;
      p.woundedAt[i] = tick;
      p.woundedBy[i] = enemy(t).id;
      hurt.push(p.names[i]);
    }
    return hurt;
  };
  wounds(winner, rng.int(2));
  // Qui mène une victoire, ou repousse une attaque, gagne le respect des siens.
  const hero = leaderOf(p, winner);
  if (hero >= 0) honor(p, hero, 0.3, win ? 'a mené un raid victorieux' : 'a repoussé une attaque');
  const hurt = wounds(loser, 1 + rng.int(3));
  let spoils = '';
  gain(p, winner, loser, 0.5);
  const joined = win ? adopt(p, A, B, 9, tick) : 0;
  if (joined) {
    chronicle.add(tick, `La tribu ${A.name} ${landing}attaque ${place} de la tribu ${B.name}. Ses ${joined} derniers habitants n'ont plus la force de résister : on les emmène, et on leur donne une place autour du feu.`, A.id);
    return;
  }
  if (win && conquers(p, A, B, sa, sb, rng)) {
    submit(p, B, A, 'conquête', tick);
    chronicle.add(tick, `La tribu ${A.name} ${landing}prend le village de la tribu ${B.name}. Au lieu de le vider, elle lui laisse ses champs contre ${price(B)}. Blessés : ${hurt.join(', ')}.`, A.id);
    return;
  }
  if (win) {
    // Des gardes sauvent une partie du grenier.
    const taken = Math.max(0.25, 0.6 - 0.07 * countJob(p, B, Job.Guard));
    const food = (B.store + B.grain) * taken;
    const beasts = Math.floor(B.herd * 0.5);
    B.store *= 1 - taken;
    B.grain *= 1 - taken;
    B.reserved = Math.min(B.reserved, B.grain);
    B.herd -= beasts;
    A.store += food;
    A.herd += beasts;
    A.wonOver = B.id;
    const parts = [food > 0.3 ? 'des réserves' : '', beasts > 0 ? `${beasts} bête${beasts > 1 ? 's' : ''}` : ''].filter(Boolean);
    spoils = parts.length ? ` et emporte ${parts.join(' et ')}` : '';
    remember(B, A, 'pille', -0.7, `ils ont pillé notre ${isVillage(B) ? 'village' : 'camp'}`, tick, 2);
  } else {
    remember(B, A, 'attaque', -0.4, `ils ont attaqué notre ${isVillage(B) ? 'village' : 'camp'}`, tick, 1.5);
    remember(A, B, 'repousse', -0.3, 'ils nous ont repoussés', tick, 1);
  }
  chronicle.add(
    tick,
    win
      ? `La tribu ${A.name} ${landing}attaque ${place} de la tribu ${B.name}${spoils}. Blessés : ${hurt.join(', ')}.`
      : `La tribu ${A.name} ${landing}attaque ${place} de la tribu ${B.name}, mais elle est repoussée. Blessés : ${hurt.join(', ')}.${warned(seen, B, tick, A)}`,
    A.id,
  );
}

/** Ce que l'affichage montre des liens d'une tribu avec les autres. */
export interface TieView {
  id: number;
  status: 'suzeraine' | 'vassale' | 'liguée' | 'alliée' | 'en guerre' | 'rivale' | 'amicale' | 'méfiante' | 'neutre';
  why: string;
}

export function ties(p: People, A: Tribe): TieView[] {
  const out: TieView[] = [];
  for (const key in A.relations) {
    const B = p.tribes[Number(key)];
    if (!B || B.population <= 0) continue;
    const r = A.relations[B.id];
    const near = between(p, A, B);
    let rival;
    const status = A.overlord === B.id ? 'suzeraine' : B.overlord === A.id ? 'vassale' : atWar(A, B) ? 'en guerre' : A.league && A.league === B.league ? 'liguée' : allied(A, B) ? 'alliée' : ((rival = p.concert.pairs.find((o) => (o.a === A.id && o.b === B.id) || (o.a === B.id && o.b === A.id))) && rival.heat >= 0.5) || (near && near.heat >= SHOWN) ? 'rivale' : r > 0.3 ? 'amicale' : r < -0.3 ? 'méfiante' : 'neutre';
    const sign = status === 'en guerre' || status === 'méfiante' || status === 'rivale' ? -1 : status === 'neutre' ? (r < 0 ? -1 : 1) : 1;
    const lower = status === 'suzeraine' ? A : B;
    const bond = status === 'suzeraine' || status === 'vassale' ? `${lower.bond === 'serment' ? 'Par serment' : lower.bond === 'province' ? 'Province' : lower.bond === 'fief' ? 'Confiée à un seigneur de la famille' : lower.bond === 'alliance' ? 'Lui doit des soldats' : 'Soumise par la force'}${lower.tribute ? `, ${lower === A ? 'verse' : 'elle verse'} ${Math.round(lower.tribute * 100)} % de son grain chaque année` : ''}` : '';
    out.push({ id: B.id, status, why: bond || (status === 'liguée' ? `Ligue de ${A.league}` : '') || (status === 'rivale' && (rival?.why.length || near?.why.length) ? cap((rival?.why.map((c) => CAUSE_WORDS[c]) ?? near!.why.map((c) => REASON_WORDS[c])).join(', ')) : '') || cap(joinReasons(reasons(A, B, sign))) });
  }
  const order = { suzeraine: -2, vassale: -1, 'en guerre': 0, rivale: 0.2, liguée: 0.5, alliée: 1, méfiante: 2, amicale: 3, neutre: 4 };
  return out.sort((a, b) => order[a.status] - order[b.status]);
}
