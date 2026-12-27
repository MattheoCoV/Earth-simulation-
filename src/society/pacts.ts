import { scored } from '../modern/concert';
import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { INVENTION_IDS } from '../mind/invention-ids';
import { KNOWS, learn } from '../mind/learning';
import { bygone } from '../modern/state';
import { addKit, kitWords, noKit, type Piece } from './arms';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { allied, atWar, avgHunger, balance, endWar, remember, strength } from './diplomacy';
import { feudLine } from './feuds';
import { missingOre, recipeOf, type Ore } from './ores';
import { isPirate, strikeSails } from './piracy';
import { title, will } from './polity';
import { honor } from './prestige';
import { canRule, moveHome, sameRealm, submit, vassalsOf } from './realm';
import { wayTo } from './seafaring';
import { understanding } from './speech';
import { settleVeins } from '../veins/claims';
import { needsArms } from './war';

/**
 * Ce que l'on veut d'une guerre, ce que l'on signe pour en sortir, et ce que vaut une parole.
 *
 * Lois du monde :
 * - on ne se bat pas pour rien : des terres, une mine, un tribut, une vengeance. Celui qui perd paie dans cette
 *   monnaie-là, et d'autant plus que la guerre a mal tourné pour lui ;
 * - une paix se garde mieux quand un enfant du chef vit chez l'autre. Il y grandit, et rentre avec ce qu'il a appris ;
 * - un allié qui ne se bat pas peut encore envoyer des armes, du métal et du grain ;
 * - quand l'un devient trop fort, ses voisins se rapprochent, même s'ils ne s'aimaient pas ;
 * - une parole trahie se sait partout, et l'on trouve ensuite moins d'alliés ;
 * - deux ennemis qui ont le même ami peuvent lui demander de trancher ;
 * - à force de vivre sous la même autorité, vainqueurs et vaincus parlent la même langue et ne sont plus qu'un peuple.
 */
export type Aim = 'terres' | 'gisement' | 'tribut' | 'serment' | 'vengeance' | 'pirates' | 'butin' | 'aide' | 'défense' | 'puissance' | 'couronne';

/** Ce que veut chacun, en mots, pour la fiche. */
const AIM_TEXT: Record<Aim, string> = {
  terres: 'pour des terres',
  gisement: 'pour ses mines',
  tribut: 'pour la soumettre',
  serment: 'parce qu’elle a rompu son serment',
  vengeance: 'pour se venger',
  pirates: 'pour en finir avec ses pirates',
  butin: 'pour ce qu’elle possède',
  aide: 'pour aider une alliée',
  défense: 'pour se défendre',
  puissance: 'pour savoir laquelle des deux commande',
  couronne: 'pour ne plus obéir à personne',
};

export interface Hostage {
  who: number;
  from: number;
  until: number;
}

export function freshPacts() {
  return {
    /** Ce qu'elle veut de chaque guerre en cours, et qui a l'avantage (positif : elle gagne). */
    aims: {} as Record<number, Aim>,
    tally: {} as Record<number, number>,
    /** Enfants de chefs qui vivent chez elle pour garantir une paix. */
    hostages: [] as Hostage[],
    /** Paroles trahies dont tout le monde se souvient encore (0 : on lui fait confiance). */
    broken: 0,
    /** À quel point elle ne fait plus qu'un avec celle qui la commande (0..1). */
    blend: 0,
    sentAt: -1e9,
    /** La dernière fois que l'on a raconté qu'on l'aidait dans sa guerre. */
    helpedAt: -1e9,
  };
}

const YEAR = 360 * TICKS_PER_DAY;
const HOSTAGE_YEARS = 6;
/** Une réputation se refait en une dizaine d'années. */
const FORGET = 0.99975;
/** Un peuple soumis depuis une génération et demie, sans colère, ne se sent plus vaincu. */
const BLEND_YEARS = 35;

/** Pourquoi A en veut à B : le manque d'abord, puis le souvenir le plus lourd. */
export function aimOf(A: Tribe, B: Tribe, given?: Aim): Aim {
  if (given) return given;
  for (const need of ['métal', 'sel', 'bois', 'outils', 'nourriture', 'eau', 'toit', 'vêtements'] as const) {
    const a = A.answers[need];
    if (a?.way === 'conquérir' && a.target === B.id) return need === 'métal' || need === 'sel' || need === 'outils' ? 'gisement' : isVillage(A) ? 'terres' : 'butin';
  }
  const worst = (A.memory[B.id] ?? []).filter((m) => m.w < -0.15).sort((x, y) => x.w - y.w)[0]?.key;
  if (worst && ['champs', 'hameau', 'terres'].includes(worst)) return 'terres';
  if (worst === 'pirates') return 'pirates';
  return worst && ['tue', 'pille', 'chaines', 'attaque', 'exige', 'guerre'].includes(worst) ? 'vengeance' : canRule(A) ? 'tribut' : 'butin';
}

/** A vient de l'emporter sur B (une bataille, un siège, un raid). */
export function gain(p: People, A: Tribe, B: Tribe, v: number): void {
  if (!atWar(A, B)) return;
  scored(p, A, B, v);
  A.tally[B.id] = Math.max(-5, Math.min(5, (A.tally[B.id] ?? 0) + v));
  B.tally[A.id] = -A.tally[B.id];
}

export const breakWord = (t: Tribe, v: number): void => void (t.broken = Math.min(1, t.broken + v));

/** Les siens vivent chez l'autre : on y pense à deux fois avant de prendre les armes. */
export const holdsHostage = (A: Tribe, from: Tribe) => A.hostages.some((h) => h.from === from.id);

// --- La paix, et ce qu'elle coûte ---

/** Les terres de L les plus proches de W changent de mains, sauf celles qui touchent son village. Renvoie combien. */
export function cedeLand(p: People, W: Tribe, L: Tribe, part: number, width: number): number {
  const land = p.land;
  if (!land) return 0;
  const mine: [number, number][] = [];
  for (let i = 0; i < land.owner.length; i++) {
    if (land.holder(i) !== L.id) continue;
    const x = (i % width) + 0.5, y = Math.floor(i / width) + 0.5;
    if (dist(x, y, L.campX, L.campY, width) > 1.6) mine.push([dist(x, y, W.campX, W.campY, width), i]);
  }
  const taken = mine.sort((a, b) => a[0] - b[0]).slice(0, Math.floor(mine.length * part));
  for (const [, i] of taken) (land.owner[i] = W.id), (land.claim[i] = 0.6);
  return taken.length;
}

/** Une part de ce que l'on a : du grain, des bêtes, de l'argent, des armes. En mots. */
function indemnity(W: Tribe, L: Tribe, part: number): string {
  const give = (key: 'grain' | 'herd' | 'silver' | 'arms', share: number): number => {
    const n = key === 'herd' || key === 'arms' ? Math.floor(L[key] * share) : L[key] * share;
    L[key] -= n;
    W[key] += n;
    return n;
  };
  const grain = give('grain', 0.3 * part), herd = give('herd', 0.3 * part), silver = give('silver', 0.5 * part), arms = give('arms', 0.4 * part);
  L.reserved = Math.min(L.reserved, L.grain);
  const parts = [grain > 5 ? 'du grain' : '', herd ? `${herd} bête${herd > 1 ? 's' : ''}` : '', silver > 1 ? 'de l’argent' : '', arms ? `${arms} arme${arms > 1 ? 's' : ''} de métal` : ''].filter(Boolean);
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts[parts.length - 1]}`;
}

/** Un enfant du chef vaincu part grandir chez le vainqueur : tant qu'il y est, la paix tient mieux. */
function giveHostage(p: People, W: Tribe, L: Tribe, tick: number): string {
  if (!isVillage(W) || L.population < 20 || bygone(W)) return '';
  const chief = leaderOf(p, L);
  if (chief < 0) return '';
  const child = (p.members[L.id] ?? []).find((i) => p.alive[i] && isFree(p, i) && p.army[i] < 0 && p.age[i] >= 6 && p.age[i] <= 20 && p.partner[i] < 0 && (p.mother[i] === chief || p.father[i] === chief));
  if (child === undefined) return '';
  moveHome(p, child, L, W);
  W.hostages.push({ who: child, from: L.id, until: tick + HOSTAGE_YEARS * YEAR });
  return `${p.names[child]}, ${p.sex[child] ? 'fils' : 'fille'} de ${p.names[chief]}, part vivre en otage chez le vainqueur`;
}

/** La guerre est finie, W a l'avantage sur L (`s` : à quel point). Renvoie ce que L paie, en une phrase, ou ''. */
export function terms(p: People, W: Tribe, L: Tribe, aim: Aim, s: number, width: number, tick: number): string {
  if (s < 0.75) return '';
  const part = Math.min(1, s / 3), out: string[] = [];
  // La mine que l'on se disputait change de main, ou paie (voir veins/claims.ts).
  const vein = settleVeins(p, W, L, s, tick);
  if (vein) out.push(vein);
  const ruled = (aim === 'tribut' || aim === 'serment') && s >= 1.5 && canRule(W) && isVillage(L) && L.overlord < 0 && !sameRealm(p, W, L);
  if (ruled) {
    submit(p, L, W, 'conquête', tick);
    out.push(L.bond === 'alliance' ? 'enverra désormais des soldats au vainqueur' : `versera désormais ${Math.round(L.tribute * 100)} % de ses récoltes`);
  } else if (aim === 'terres' || (aim === 'gisement' && !vein)) {
    const n = cedeLand(p, W, L, 0.3 * part, width);
    // Le hameau s'installera sur la terre qui portait ce qui manquait (voir spoils dans needs.ts).
    W.wonOver = L.id;
    const ore = aim === 'gisement' && missingOre(W);
    if (n) out.push(`cède ${n > 1 ? `${n} cases de son pays` : 'un coin de son pays'}${ore ? ', avec le droit d’y creuser' : ''}`);
  }
  if (isPirate(L) && strikeSails(p, W, L, tick)) out.push('livre ses navires et jure de laisser passer les marchands');
  if (!out.length || aim === 'vengeance') {
    const paid = indemnity(W, L, part);
    if (paid) out.push(`paie ${paid}`);
  }
  if (out.length) remember(L, W, 'paix-dure', -0.2 * part, 'ils nous ont dicté leur paix', tick, 0.6);
  const hostage = s >= 1 ? giveHostage(p, W, L, tick) : '';
  const first = out.length ? ` La tribu ${L.name} ${out.join(' et ')}.` : '';
  return `${first}${hostage ? ` ${hostage}.` : ''}`;
}

/** Trop peu de survivants pour refaire un village : ils entrent chez le vainqueur, qui leur donne une place. */
export function adopt(p: People, A: Tribe, B: Tribe, most: number, tick: number): number {
  if (B.population <= 0 || B.population > most || A.population < 3 * B.population) return 0;
  const who = (p.members[B.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0);
  if (who.length < B.population) return 0;
  for (const i of who) moveHome(p, i, B, A);
  inherit(p, A, B, tick);
  return who.length;
}

/** Ce que B possédait passe à A : B n'est plus un peuple à part, ses guerres et ses alliances finissent avec elle. */
export function inherit(p: People, A: Tribe, B: Tribe, tick: number): void {
  A.grain += B.grain;
  A.store += B.store;
  A.herd += B.herd;
  A.modern.cattle += B.modern.cattle;
  B.modern.cattle = 0;
  A.arms += B.arms;
  A.horses += B.horses;
  addKit(A.kit, B.kit);
  B.grain = B.store = B.herd = B.arms = B.horses = 0;
  B.kit = noKit();
  for (const id of [...B.atWar]) endWar(B, p.tribes[id], tick);
  B.allies = [];
  for (const t of p.tribes) t.allies = t.allies.filter((id) => id !== B.id);
}

// --- S'allier contre le plus fort ---

/** Celles qui font peur à A : bien plus fortes qu'elle, et qui ont déjà soumis quelqu'un ou l'ont déjà attaquée. */
export function giants(p: People, A: Tribe, alive: Tribe[], width: number): Tribe[] {
  const own = strength(p, A);
  return alive.filter((H) => {
    if (H === A || A.relations[H.id] === undefined || allied(A, H) || sameRealm(p, A, H) || H.population < 1.3 * A.population) return false;
    const vassals = vassalsOf(p, H);
    if (!vassals.length && balance(A, H).grief < 0.3) return false;
    return wayTo(p, A, H, width) < 18 && strength(p, H) + vassals.reduce((s, v) => s + 0.4 * strength(p, v), 0) > 1.6 * own;
  });
}
/** Une géante que B craint aussi. */
export const sharedGiant = (B: Tribe, feared: Tribe[]): Tribe | undefined => feared.find((H) => H !== B && !allied(B, H) && B.relations[H.id] !== undefined && H.population > 1.2 * B.population && B.overlord !== H.id && H.overlord !== B.id);

/** Ce qu'une réputation retire à l'envie de s'allier. */
export const distrust = (t: Tribe) => 0.8 * t.broken;

// --- Aider sans se battre ---

/** A envoie à B, en guerre, ce qu'elle a en trop : armes, métal, ou grain. */
export function sendHelp(p: People, A: Tribe, B: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!isVillage(A) || !B.atWar.length || A.besieged >= 0 || B.besieged >= 0 || tick - A.sentAt < YEAR / 2) return;
  const soul = will(p, A);
  if (!rng.chance(0.15 + 0.35 * soul.generosity)) return;
  const sent = noKit(), n = Math.max(1, A.population), calm = !A.atWar.length;
  const parts: string[] = [];
  if (calm) {
    // On garde de quoi se défendre soi-même.
    const over: Partial<Record<Piece, number>> = { shields: 0.15 * n, spears: 0.3 * n, bows: 0.25 * n };
    for (const k of ['shields', 'spears', 'bows'] as const) {
      const extra = Math.floor(Math.min(0.3 * A.kit[k], A.kit[k] - over[k]!));
      if (extra >= 3 && B.kit[k] < 0.4 * B.population) (A.kit[k] -= extra), (sent[k] = extra);
    }
    const metal = needsArms(B) ? Math.floor(Math.min(0.25 * A.arms, A.arms - 0.15 * n)) : 0;
    if (metal >= 2) (A.arms -= metal), (B.arms += metal);
    addKit(B.kit, sent);
    const words = kitWords(sent, Math.max(0, metal));
    if (words) parts.push(words);
    const ore = missingOre(B) as Ore | '';
    if (ore && A.ores[ore] > 6 * (recipeOf(B)[ore] ?? 1)) {
      const load = 0.4 * A.ores[ore];
      A.ores[ore] -= load;
      B.ores[ore] += load;
      parts.push('du métal pour ses forges');
    }
  }
  if (A.grain > 18 * n && B.grain < 10 * B.population) {
    const load = Math.min(0.15 * A.grain, 4 * B.population);
    A.grain -= load;
    A.reserved = Math.min(A.reserved, A.grain);
    B.grain += load;
    parts.push('du grain');
  }
  if (!parts.length) return;
  A.sentAt = tick;
  // Dix alliées qui envoient du grain le même mois : la première suffit à la chronique.
  const news = tick - B.helpedAt > YEAR / 3;
  if (news) B.helpedAt = tick;
  remember(B, A, 'aide', 0.5, 'ils nous ont aidés pendant la guerre', tick, 1.2);
  remember(A, B, 'donne', 0.1, 'nous les avons aidés', tick, 0.4);
  if (news) chronicle.add(tick, `La tribu ${A.name} envoie ${parts.join(', et ')} à son alliée, la tribu ${B.name}, qui est en guerre.`, A.id);
}

// --- Demander à un ami commun de trancher ---

/** Deux tribus en guerre qui respectent la même voisine peuvent s'en remettre à elle. */
function arbitrate(p: People, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, width: number): void {
  for (const A of alive)
    for (const id of [...A.atWar]) {
      const B = p.tribes[id];
      if (B.id < A.id || B.population <= 0 || tick - (A.warSince[B.id] ?? tick) < YEAR / 2 || A.besieged >= 0 || B.besieged >= 0) continue;
      // Qui gagne largement n'a besoin de personne pour juger.
      if (Math.abs(A.tally[B.id] ?? 0) > 1.5) continue;
      let judge: Tribe | null = null, best = 0;
      for (const C of alive) {
        if (C === A || C === B || !isVillage(C) || atWar(C, A) || atWar(C, B) || sameRealm(p, C, A) || sameRealm(p, C, B) || C.broken > 0.3) continue;
        const trust = Math.min(C.relations[A.id] === undefined ? -1 : (A.relations[C.id] ?? -1), C.relations[B.id] === undefined ? -1 : (B.relations[C.id] ?? -1));
        if (trust < 0.2 || wayTo(p, C, A, width) > 16 || wayTo(p, C, B, width) > 16) continue;
        // On écoute mieux une cité, un grand village, un sanctuaire.
        const weight = trust + (C.city ? 0.3 : 0) + (C.hall >= 0.7 ? 0.2 : 0) + 0.2 * Math.min(2, C.population / Math.max(A.population, B.population));
        if (weight > best) (best = weight), (judge = C);
      }
      if (!judge) continue;
      const tired = (will(p, A).caution + will(p, B).caution) / 2, kind = will(p, judge);
      if (!rng.chance(0.12 * best * (0.3 + tired) * (0.4 + 0.6 * kind.sociability))) continue;
      const land = [A.aims[B.id], B.aims[A.id]].includes('terres') || [A, B].some((X) => (X.memory[(X === A ? B : A).id] ?? []).some((m) => m.key === 'champs'));
      endWar(A, B, tick);
      for (const [X, Y] of [[A, B], [B, A]]) {
        X.memory[Y.id] = (X.memory[Y.id] ?? []).filter((m) => m.key !== 'champs');
        X.truce[Y.id] = tick + 10 * YEAR;
        remember(X, judge, 'arbitre', 0.4, 'ils ont su juger entre nos voisins et nous', tick, 0.8);
      }
      const chief = leaderOf(p, judge);
      if (chief >= 0) honor(p, chief, 0.5, 'a mis fin à une guerre entre ses voisins');
      chronicle.add(tick, `Les tribus ${A.name} et ${B.name} s'en remettent à la tribu ${judge.name}, que toutes deux respectent. ${title(p, judge)} ${land ? 'mesure la plaine et plante une borne entre leurs champs' : 'écoute les deux camps et partage les torts'} : la guerre s'arrête là.`, judge.id);
    }
}

// --- Jour après jour ---

export function dailyPacts(p: People, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number, width: number): void {
  const day = Math.floor(tick / TICKS_PER_DAY);
  for (const t of alive) {
    t.broken = t.broken * FORGET < 0.01 ? 0 : t.broken * FORGET;
    if (t.hostages.length) t.hostages = t.hostages.filter((h) => keepHostage(p, t, h, rng, chronicle, tick));
  }
  if (day % 30 === 0) arbitrate(p, alive, rng, chronicle, tick, width);
}

/** L'otage est-il encore là ? */
function keepHostage(p: People, t: Tribe, h: Hostage, rng: Rng, chronicle: Chronicle, tick: number): boolean {
  const F = p.tribes[h.from], i = h.who, son = p.sex[i] === 1;
  if (!p.alive[i]) {
    if (F.population > 0) {
      remember(F, t, 'otage', -0.6, `${p.names[i]} est ${son ? 'mort' : 'morte'} en otage chez eux`, tick, 1);
      chronicle.add(tick, `${p.names[i]}, que la tribu ${F.name} avait ${son ? 'confié' : 'confiée'} en otage à la tribu ${t.name}, ne rentrera pas : la nouvelle de sa mort arrive chez les siens.`, F.id);
    }
    return false;
  }
  if (p.tribe[i] !== t.id || F.population <= 0) return false;
  // Pendant une guerre, on ne rend pas un otage.
  if (tick < h.until || atWar(t, F) || p.army[i] >= 0) return true;
  if (p.partner[i] >= 0 && p.alive[p.partner[i]] && p.tribe[p.partner[i]] === t.id) {
    remember(F, t, 'otage', 0.4, `${p.names[i]} a fondé un foyer chez eux`, tick, 0.8);
    remember(t, F, 'otage', 0.4, `${p.names[i]} a fondé un foyer chez nous`, tick, 0.8);
    chronicle.add(tick, `${p.names[i]} n'est plus en otage et pourrait rentrer dans la tribu ${F.name}. Mais ${son ? 'il' : 'elle'} a maintenant ${p.names[p.partner[i]]}, et reste vivre dans la tribu ${t.name}.`, t.id);
    return false;
  }
  moveHome(p, i, t, F);
  // Il a grandi au milieu de leurs artisans et de leurs soldats.
  const news = INVENTION_IDS.filter((s) => t.found.includes(s) && !F.found.includes(s));
  const learned = news.length ? news[rng.int(news.length)] : null;
  if (learned) learn(p, i, learned, Math.max(0.6, KNOWS));
  remember(F, t, 'otage', 0.3, `ils nous ont rendu ${p.names[i]}, bien ${son ? 'traité' : 'traitée'}`, tick, 0.8);
  p.prestige[i] += 0.5;
  chronicle.add(tick, `Après ${HOSTAGE_YEARS} ans passés en otage dans la tribu ${t.name}, ${p.names[i]} rentre chez les siens, dans la tribu ${F.name}.${learned ? ` ${son ? 'Il' : 'Elle'} a regardé travailler leurs artisans, et rapporte un savoir que personne n'avait ici.` : ` ${son ? 'Il' : 'Elle'} parle maintenant leur langue comme la sienne.`}`, F.id);
  return false;
}

/** Une journée de plus sous la même autorité : la langue, les mariages et les marchés rapprochent les deux peuples. */
export function blendDay(p: People, V: Tribe, L: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (V.bond === 'alliance' || V.blend >= 1) return;
  const calm = Math.max(0, 1 - 1.6 * V.strain) * (avgHunger(p, V) > 0.45 ? 0.3 : 1);
  V.blend = Math.min(1, V.blend + (calm * (V.bond === 'province' ? 1.4 : 1)) / (BLEND_YEARS * 360));
  // Les mots de la capitale entrent dans la langue du pays.
  if (rng.chance(0.004)) {
    const other = Object.keys(L.words).filter((c) => V.words[c as keyof typeof V.words] !== L.words[c as keyof typeof L.words]) as (keyof typeof L.words)[];
    if (other.length) {
      const c = other[rng.int(other.length)];
      V.words[c] = L.words[c];
    }
  }
  if (V.blend < 1) return;
  V.strain *= 0.4;
  chronicle.add(tick, `Cela fait des dizaines d'années que la tribu ${V.name} vit sous l'autorité de la tribu ${L.name}. ${understanding(V, L) > 0.8 ? 'On y parle la même langue, on' : 'On'} se marie d'un village à l'autre, et plus personne n'y dit « eux » : c'est désormais un seul peuple.`, V.id);
}

// --- Ce que montre la fiche ---

export interface PactView {
  /** Guerres en cours : contre qui, ce qu'elle veut, qui a l'avantage. */
  wars: { id: number; aim: string; score: number }[];
  /** Otages qui vivent chez elle, et les siens qui vivent chez d'autres. */
  held: { name: string; who: number; from: number }[];
  given: { name: string; who: number; at: number }[];
  broken: number;
  blend: number;
  /** Vols et morts que d'autres ne lui ont pas payés. */
  feuds: { id: number; line: string }[];
}
export const NO_PACT: PactView = { wars: [], held: [], given: [], broken: 0, blend: 0, feuds: [] };

export function pactView(p: People, t: Tribe): PactView {
  return {
    wars: t.atWar.filter((id) => p.tribes[id].population > 0).map((id) => ({ id, aim: p.lodes.list[t.veins.aim[id]] ? `pour ${p.lodes.list[t.veins.aim[id]].name}` : AIM_TEXT[t.aims[id] ?? 'défense'], score: t.tally[id] ?? 0 })),
    held: t.hostages.map((h) => ({ name: p.names[h.who], who: h.who, from: h.from })),
    given: p.tribes.flatMap((o) => o.hostages.filter((h) => h.from === t.id).map((h) => ({ name: p.names[h.who], who: h.who, at: o.id }))),
    broken: t.broken,
    blend: t.overlord >= 0 ? t.blend : 0,
    feuds: Object.keys(t.feuds).map(Number).filter((id) => p.tribes[id].population > 0).map((id) => ({ id, line: feudLine(t, p.tribes[id]) })).filter((f) => f.line),
  };
}

/** « en otage chez… », pour la fiche d'une personne. */
export function hostageLine(p: People, i: number): string {
  const h = p.tribes[p.tribe[i]]?.hostages.find((x) => x.who === i);
  return h ? `${p.sex[i] ? 'envoyé' : 'envoyée'} en otage par la tribu ${p.tribes[h.from].name}` : '';
}
