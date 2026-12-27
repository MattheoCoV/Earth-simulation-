import { leaderOf, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { bygone, eraSeen, useOf } from '../modern/state';
import { allied, atWar, balance, declareWar, remember, strength } from '../society/diplomacy';
import { gain } from '../society/pacts';
import { title, will } from '../society/polity';
import { guardian, sameRealm } from '../society/realm';
import type { World } from '../world/world';
import { atPlace, capital, many, ofPlace, VEINS, VEIN_KINDS, wordsAt, type VeinKind } from './kinds';
import { reachOf, wayToVein, worldOf } from './land';
import { nearPost } from '../borders/state';
import { hunger, open, priceOf } from './monthly';
import { holdings, record, tellOnce, type Quest, type Trek, type Vein } from './state';
import { anew, troops } from '../events/news';

/**
 * Ce qui manque ici est là-bas : que fait-on ?
 *
 * Lois du monde :
 * - une veine que personne ne tient est au premier arrivé. Le second s'en souvient ;
 * - la guerre n'est qu'une réponse parmi d'autres. On peut acheter, demander à creuser chez l'autre contre une part, menacer, ou attendre.
 *   Chacun choisit selon ce qu'il est, ce qu'il croit valoir, et ce qu'il pense de son voisin ;
 * - un poste de mine se prend sans raser la ville d'à côté. C'est même tout l'intérêt ;
 * - celui qui tient presque tout finit par se fâcher avec tout le monde à la fois.
 */
const YEAR = 360 * 24;
const DAY = 24;
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const Name = (t: Tribe) => capital(nameOf(t));
/** « 31 soldats de Tartur » : les mots de leur temps. */
const party = (t: Tribe, men: number) => `${men} ${troops(t)} de ${nameOf(t)}`;
/** Une prise de mine se raconte de plusieurs façons : il y en a beaucoup dans une guerre. */
const oneOf = (v: Vein, tick: number, ways: string[]) => ways[Math.floor(hash(v.tile, tick) * ways.length)];

// --- En route ---

/** Tous les jours : ceux qui arrivent. */
export function advanceTreks(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!p.lodes.treks.length) return;
  p.lodes.treks = p.lodes.treks.filter((k) => {
    const t = p.tribes[k.from], v = p.lodes.list[k.vein];
    if (t.population <= 0 || v.left <= 0) return false;
    if (tick < k.eta) return true;
    if (k.goal === 'fonder') settle(p, world, t, v, k, chronicle, tick);
    else storm(p, world, t, v, k, rng, chronicle, tick);
    return false;
  });
}
const busy = (p: People, t: Tribe) => p.lodes.treks.some((k) => k.from === t.id);
function send(p: People, t: Tribe, vein: number, goal: Trek['goal'], men: number, far: number, tick: number): void {
  const pace = 1.4 + (t.found.includes('horse') ? 0.8 : 0) + (t.modern.open ? 6 * useOf(t, 'locomotive') + 8 * useOf(t, 'automobile') : 0);
  p.lodes.treks.push({ from: t.id, vein, goal, men, since: tick, eta: tick + Math.round(Math.max(2, far / pace)) * DAY });
}

/** Les premières tentes, un trou, une palissade. Ou trop tard. */
function settle(p: People, world: World, t: Tribe, v: Vein, k: Trek, chronicle: Chronicle, tick: number): void {
  if (v.owner >= 0) {
    const o = p.tribes[v.owner];
    if (o === t) return;
    if (t.relations[o.id] === undefined) (t.relations[o.id] = 0), (o.relations[t.id] ??= 0);
    remember(t, o, 'devance', -0.3, `ils nous ont devancés ${atPlace(v.name)}`, tick, 0.9);
    const days = Math.max(1, Math.round((tick - v.since) / DAY));
    // Le premier retardataire fait rire, les suivants font longueur.
    if (days < 200 && !(v.told & 2)) chronicle.add(tick, `Les ${k.men} mineurs de ${nameOf(t)} arrivent ${atPlace(v.name)} avec leurs pioches. ${Name(o)} y est déjà, depuis ${days > 1 ? `${days} jours` : 'la veille'}, et offre poliment à boire. On refuse.`, t.id);
    v.told |= 2;
    return;
  }
  const f = VEINS[v.kind], again = v.past.some((n) => n.what === 'poste'), home = t.city ? 'la ville' : 'le village';
  open(p, world, v, t, tick);
  t.veins.quest = null;
  chronicle.add(tick, again
    ? `${Name(t)} rallume les lampes ${atPlace(v.name)}. Il reste ${f.some} au fond, et plus personne pour dire que c’est à lui.`
    : anew(p, bygone(t) ? 'poste-moderne' : 'poste', bygone(t) ? [
      `${Name(t)} plante son signe ${atPlace(v.name)} : une clôture, trois hangars, un groupe qui tousse toute la nuit. Au printemps, les ${f.load} ${f.of} descendent vers ${home}.`,
      `Un ingénieur, un topographe et un cuisinier. C’est le cuisinier qui choisit l’endroit, parce qu’il y a de l’eau. ${Name(t)} plante un drapeau ${atPlace(v.name)}, et les ${f.load} ${f.of} partent avant la fin de l’année.`,
      `On coupe un ruban, on photographie un trou. ${Name(t)} plante son signe ${atPlace(v.name)}, et ${home} attend ses ${f.load} ${f.of}.`,
    ] : [
      `${Name(t)} plante son signe ${atPlace(v.name)} : des tentes, un trou, une palissade. Au printemps, les ${f.load} ${f.of} descendent vers ${home}.`,
      `Quinze jours de pioche pour rien, puis un cri. ${Name(t)} plante un drapeau ${atPlace(v.name)}, et les ${f.load} ${f.of} arrivent à l’automne, avec plus de gardes que de mineurs.`,
      `On y monte avec des pioches, un chien et du pain pour un mois. ${Name(t)} plante son signe ${atPlace(v.name)}. Les ${f.load} ${f.of} redescendent avant la fin du pain.`,
      `${Name(t)} plante un drapeau ${atPlace(v.name)}. Le vent l’emporte la première nuit ; les mineurs, eux, restent. Bientôt, les ${f.load} ${f.of} descendent vers ${home}.`,
    ]), t.id);
}

/** Des adultes qui peuvent se battre et qui sont à la maison. */
const fighters = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] <= 50 && p.army[i] < 0 && p.health[i] > 0.4 && i !== t.chief);
/** Ce que vaut un de ses combattants. */
const worth = (p: People, t: Tribe) => strength(p, t) / Math.max(4, fighters(p, t).length);
function lose(p: People, t: Tribe, by: Tribe, n: number, rng: Rng, tick: number): number {
  const men = fighters(p, t);
  let dead = 0;
  for (; n > 0 && men.length > 6; n--) {
    const i = men.splice(rng.int(men.length), 1)[0];
    p.health[i] = rng.chance(0.35) ? 0 : Math.min(p.health[i], 0.35);
    p.woundedAt[i] = tick;
    p.woundedBy[i] = by.id;
    if (p.health[i] <= 0) dead++;
  }
  return dead;
}

const guardsOf = (t: Tribe, v: Vein) => 3 + Math.min(24, 0.025 * t.population) * (0.4 + 0.6 * v.hands);

/** L'assaut d'un poste : une affaire de quelques dizaines de gens, à l'aube, loin des villes. */
function storm(p: People, world: World, A: Tribe, v: Vein, k: Trek, rng: Rng, chronicle: Chronicle, tick: number): void {
  const B = p.tribes[v.owner];
  if (!B || B === A || !atWar(A, B)) return;
  const guards = Math.round(guardsOf(B, v));
  const a = k.men * worth(p, A) * (0.7 + 0.6 * rng.next()), d = guards * worth(p, B) * (1 + 0.7 * v.wall) * (nearPost(p, B, v, world.width) ? 1.35 : 1) * (0.7 + 0.6 * rng.next());
  const won = a > d;
  v.fought = tick;
  const deadA = lose(p, A, B, Math.round(k.men * (won ? 0.12 : 0.3)), rng, tick), deadB = lose(p, B, A, Math.round(guards * (won ? 0.45 : 0.15)), rng, tick);
  const dead = deadA + deadB, toll = dead ? `${dead} mort${dead > 1 ? 's' : ''}` : 'beaucoup de bosses, pas un mort';
  const wall = v.wall > 0.6 ? 'le fort' : v.wall > 0.25 ? 'la palissade' : 'les tentes';
  if (!won) {
    gain(p, B, A, 0.5);
    record(v, 'defendu', tick, B.id, A.id);
    remember(A, B, 'repousse', -0.2, `ils nous ont chassés ${ofPlace(v.name)}`, tick, 1);
    v.cut = Math.max(v.cut, tick + 40 * DAY);
    chronicle.add(tick, `${party(A, k.men)} attaquent ${atPlace(v.name)} à l’aube. ${oneOf(v, tick, [
      `Les mineurs de ${nameOf(B)} se battent à la pioche et tiennent ${wall} : ${toll}. Le gisement ne change pas de main.`,
      `Ceux de ${nameOf(B)} avaient entendu les chiens, et les attendaient : ${toll}. On retourne creuser le même jour.`,
      `${capital(wall)} tient, et ceux de ${nameOf(B)} aussi : ${toll}. Il faudra revenir plus nombreux, ou ne pas revenir.`,
    ])}`, B.id);
    return;
  }
  gain(p, A, B, 0.9);
  const load = 0.3 * (B.veins.hoard[v.kind] ?? 0);
  B.veins.hoard[v.kind] = (B.veins.hoard[v.kind] ?? 0) - load;
  A.veins.hoard[v.kind] = (A.veins.hoard[v.kind] ?? 0) + load;
  take(p, world, v, A, B, tick, 'pris');
  remember(B, A, 'gisement', -0.5, `ils nous ont pris ${v.name}`, tick, 1.6);
  chronicle.add(tick, `${party(A, k.men)} tombent sur ${v.name} avant le jour et emportent ${wall}. ${capital(toll)}. ${oneOf(v, tick, [
    `À midi, un autre ${A.age >= 9 ? 'drapeau' : 'signe'} flotte au-dessus de la mine, et l’on demande aux mêmes mineurs de continuer.`,
    `Les mineurs de ${nameOf(B)} rentrent chez eux à pied, avec leurs lampes, et racontent.`,
    `Ce qui était déjà sorti du sol change aussi de main : trois jours de chariots.`,
    `On compte les pioches, on répare la porte, et l’on creuse avant la nuit.`,
  ])}`, A.id);
}

function take(p: People, world: World, v: Vein, A: Tribe, B: Tribe, tick: number, what: 'pris' | 'cede' | 'confisque'): void {
  open(p, world, v, A, tick);
  v.past.pop();
  v.hands = 0.5;
  v.wall *= 0.5;
  v.rush = tick;
  if (what !== 'pris') v.wall += 0.2;
  record(v, what, tick, A.id, B.id);
}

// --- La paix ---

/** La guerre est finie, W l'emporte sur L : que devient ce que l'on se disputait ? En une fin de phrase (« la tribu L … »), ou ''. */
export function settleVeins(p: People, W: Tribe, L: Tribe, s: number, tick: number): string {
  const world = worldOf(p), k = W.veins.aim[L.id], lost = p.lodes.list.find((v) => v.owner === L.id && v.past.some((n) => n.what === 'pris' && n.by === L.id && n.to === W.id && tick - n.tick < 12 * YEAR));
  delete W.veins.aim[L.id];
  delete L.veins.aim[W.id];
  if (!world) return '';
  if (lost) {
    take(p, world, lost, W, L, tick, 'cede');
    return `rend ${lost.name}`;
  }
  const v = k === undefined ? undefined : p.lodes.list[k];
  if (!v || v.left <= 0) return '';
  if (v.owner === W.id) return `reconnaît que ${v.name} ${many(v.name) ? 'ne sont' : 'n’est'} plus à elle`;
  if (v.owner !== L.id) return '';
  if (s >= 1.1) {
    take(p, world, v, W, L, tick, 'cede');
    return `laisse ${v.name} au vainqueur, avec ses pioches et ses lampes`;
  }
  oblige(L, W, v.kind, 0.4 * Math.max(1, v.dug), 12, tick);
  record(v, 'tribut', tick, W.id, L.id);
  return `garde ${v.name}, mais enverra chaque année une part de ce qu’elle en tire`;
}
function oblige(from: Tribe, to: Tribe, kind: VeinKind, load: number, years: number, tick: number): void {
  from.veins.dues = from.veins.dues.filter((d) => d.to !== to.id || d.kind !== kind);
  from.veins.dues.push({ to: to.id, kind, load, until: tick + years * YEAR });
}

// --- Chacun choisit ---

const QUEST_YEARS = 2.5;
/** En dessous, on s'en passe. */
const PRESSING = 0.28;

export function claims(p: People, world: World, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const t of alive) {
    if (t.population < 20) continue;
    for (const id in t.veins.aim) if (!atWar(t, p.tribes[+id])) delete t.veins.aim[id];
    if (t.atWar.length) fight(p, world, t, rng, tick);
    landlords(p, world, t, rng, chronicle, tick);
    defy(p, t, rng, chronicle, tick);
    const q = t.veins.quest;
    if (q && (tick - q.since > QUEST_YEARS * YEAR || hunger(t, q.kind) < 0.1)) t.veins.quest = null;
    if (!t.veins.quest || t.veins.quest.way === 'chercher' || t.veins.quest.way === 'attendre') choose(p, world, t, alive, rng, chronicle, tick);
  }
  ambush(p, rng, chronicle, tick);
  for (const t of alive) monopoly(p, t, alive, rng, chronicle, tick);
}

/** En guerre : on envoie du monde prendre ce qui rapporte, d'abord ce pour quoi l'on se bat. */
function fight(p: People, world: World, t: Tribe, rng: Rng, tick: number): void {
  if (t.besieged >= 0 || busy(p, t) || fighters(p, t).length < 14 || !rng.chance(0.4)) return;
  const reach = reachOf(t);
  let best = -1, top = 0.15, far = 0;
  p.lodes.list.forEach((v, k) => {
    if (v.owner < 0 || !t.atWar.includes(v.owner) || !v.known.includes(t.id) || tick - v.fought < 0.4 * YEAR) return;
    const d = wayToVein(p, world, t, v, reach), s = (hunger(t, v.kind) + 0.15 * v.size + (t.veins.aim[v.owner] === k ? 1 : 0)) / (1 + 0.04 * d);
    if (d < Infinity && s > top) (top = s), (best = k), (far = d);
  });
  if (best < 0) return;
  const B = p.tribes[p.lodes.list[best].owner], need = (1.25 * guardsOf(B, p.lodes.list[best]) * worth(p, B) * (1 + 0.7 * p.lodes.list[best].wall)) / Math.max(0.01, worth(p, t));
  const men = Math.round(Math.max(6, Math.min(0.28 * fighters(p, t).length, 90, need)));
  if (men >= 0.6 * need) send(p, t, best, 'prendre', men, far, tick);
}

interface Choice {
  way: Quest['way'];
  vein: number;
  with: number;
  score: number;
  why: string;
  far: number;
}

/** Ce qu'elle peut faire pour avoir ce qui lui manque le plus, et ce qu'elle en pense. */
function choose(p: People, world: World, t: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  let kind: VeinKind | '' = '', need = PRESSING;
  for (const k of VEIN_KINDS) { const h = hunger(t, k) * (k === t.veins.quest?.kind ? 1.1 : 1); if (h > need) (need = h), (kind = k); }
  const soul = will(p, t), bold = 1 - soul.caution;
  // Rien ne manque, mais tout s'achète chez le voisin. Certains chefs dorment très bien ainsi. D'autres comptent ce qu'ils paient.
  const proud = !kind && t.population >= 40 && bold > 0.35 && rng.chance(0.09 * bold);
  if (proud) for (const k of VEIN_KINDS) if (t.veins.from[k] !== undefined && VEINS[k].use(t) > 0.1 && !p.lodes.list.some((v) => v.owner === t.id && v.kind === k)) {
    const h = 0.3 + 0.45 * bold + 0.1 * rng.next();
    if (h > need) (need = h), (kind = k);
  }
  if (!kind) return void (t.veins.quest = null);
  const f = VEINS[kind], reach = reachOf(t), own = strength(p, t), list: Choice[] = [];
  const mine = holdings(p, t).length, room = mine < 1 + Math.floor(t.population / 70);
  p.lodes.list.forEach((v, k) => {
    if (v.kind !== kind || v.left <= 0 || !v.known.includes(t.id) || v.owner === t.id) return;
    const far = wayToVein(p, world, t, v, reach);
    if (far === Infinity) return;
    const near = 1 / (1 + 0.03 * far), holder = v.owner >= 0 ? v.owner : (p.land?.holder(v.tile) ?? -1);
    if (v.owner < 0 && (holder < 0 || holder === t.id || p.tribes[holder].population <= 0)) {
      if (room && !busy(p, t)) list.push({ way: 'fonder', vein: k, with: -1, far, score: (1 + 0.15 * v.size) * near, why: `${v.name} ${many(v.name) ? 'ne sont' : 'n’est'} à personne, à ${Math.round(far)} cases d’ici` });
      return;
    }
    const B = p.tribes[holder];
    if (!B || B === t || t.relations[B.id] === undefined || atWar(t, B)) return;
    const r = t.relations[B.id]!, kin = allied(t, B) || sameRealm(p, t, B), { grief, good } = balance(t, B);
    // Demander à creuser chez l'autre, contre une part.
    if (room && !busy(p, t) && v.lord < 0 && (v.owner < 0 || v.size > 1) && r > -0.2 && tick - (t.veins.asked[B.id] ?? -1e9) > 4 * YEAR)
      list.push({ way: 'concession', vein: k, with: B.id, far, score: (v.owner < 0 ? 0.85 : 0.4) * near * (0.6 + 0.8 * soul.sociability) * (1 + 0.4 * r), why: `${v.name} ${many(v.name) ? 'sont' : 'est'} sur les terres de ${nameOf(B)}, avec qui l’on peut parler` });
    if (kin || t.atWar.length || tick < (t.truce[B.id] ?? -1e9) || t.population < 25) return;
    const helped = B.allies.reduce((s, id) => s + (p.tribes[id].population > 0 ? 0.5 * strength(p, p.tribes[id]) : 0), 0) + (B.overlord >= 0 ? 0.6 * strength(p, p.tribes[B.overlord]) : 0);
    const ratio = own / Math.max(1, strength(p, B) + helped);
    if (ratio < 0.85 || (t.modern.open && useOf(B, 'bombe') > 0.3)) return;
    const greed = near * (0.35 + 1.3 * bold) * (1.15 - 0.6 * soul.generosity) * Math.min(1.5, ratio) * (0.55 + need) * (0.9 + 0.12 * v.size) + 0.3 * Math.min(1, grief) - 0.55 * good;
    if (tick - (t.veins.asked[B.id] ?? -1e9) > 5 * YEAR) list.push({ way: 'ultimatum', vein: k, with: B.id, far, score: 0.95 * greed, why: proud ? `elle en a assez de payer ${nameOf(B)} pour ${f.the}` : `elle se croit plus forte que ${nameOf(B)}, et le dit` });
    if (bold > 0.55 && grief > 0.25) list.push({ way: 'guerre', vein: k, with: B.id, far, score: 0.8 * greed, why: `${nameOf(B)} tient ${v.name}, et les vieux comptes ne sont pas réglés` });
  });
  // Acheter : tant que ce n'est ni trop cher ni trop humiliant.
  const seller = t.veins.from[kind] ?? -1, dear = (t.veins.paid[kind] ?? priceOf(p, kind)) / f.price;
  if (seller >= 0) list.push({ way: 'acheter', vein: -1, with: seller, far: 0, score: (0.75 + 0.35 * soul.sociability) * (1 - 0.22 * (dear - 1)) - (proud ? 0.35 : 0), why: dear > 2.2 ? `${nameOf(p.tribes[seller])} en vend encore, à un prix qui fait mal` : `${nameOf(p.tribes[seller])} en vend, et la paix coûte moins cher que la guerre` });
  list.sort((a, b) => b.score - a.score);
  const c = list[0];
  if (!c || c.score < 0.3) {
    const known = p.lodes.list.some((v) => v.kind === kind && v.left > 0 && v.known.includes(t.id));
    t.veins.quest = { kind, way: known ? 'attendre' : 'chercher', vein: -1, with: -1, since: t.veins.quest?.kind === kind ? t.veins.quest.since : tick, why: holdings(p, t).some((v) => v.kind === kind) ? 'sa mine n’y suffit pas, et les autres sont prises' : known ? 'ceux qui en ont sont trop forts, trop loin ou trop chers' : 'personne ne sait où il y en a' };
    return;
  }
  const v = p.lodes.list[c.vein];
  t.veins.quest = { kind, way: c.way, vein: c.vein, with: c.with, since: tick, why: c.why };
  if (c.way === 'fonder') {
    send(p, t, c.vein, 'fonder', Math.max(6, Math.min(40, Math.round(0.06 * t.population))), c.far, tick);
    if (tick - v.rush < YEAR && tellOnce(t, `ruee-${c.vein}`, tick, 50) && v.past.length < 2) chronicle.add(tick, `À ${t.city || 'l’aube'}, on charge des pioches et des tentes : ${nameOf(t)} part pour ${v.name}, en espérant être la première.`, t.id);
  } else if (c.way === 'concession') askLease(p, world, t, p.tribes[c.with], v, chronicle, tick);
  else if (c.way === 'ultimatum') threaten(p, world, t, p.tribes[c.with], v, c.vein, alive, rng, chronicle, tick);
  else if (c.way === 'guerre' && !guardian(p, t) && rng.chance(0.4)) march(p, t, p.tribes[c.with], c.vein, [`il nous faut ${f.the}, et ${v.name} ${many(v.name) ? 'sont' : 'est'} à eux`], alive, chronicle, tick);
}

/** Laisse-nous creuser chez toi, et prends ta part. */
function askLease(p: People, world: World, t: Tribe, B: Tribe, v: Vein, chronicle: Chronicle, tick: number): void {
  t.veins.asked[B.id] = tick;
  const f = VEINS[v.kind], uses = VEINS[v.kind].use(B) > 0.05, r = B.relations[t.id] ?? 0, kin = allied(t, B) || sameRealm(p, t, B);
  // Celui qui ne sait pas à quoi cela sert le donne pour presque rien, et s'en voudra un jour.
  const yes = v.owner < 0 ? (uses ? r > 0.15 || kin : r > -0.15) : kin || (r > 0.35 && B.veins.supply[v.kind]! > 0.8);
  if (!yes) {
    record(v, 'refus', tick, B.id, t.id);
    remember(t, B, 'refus', -0.12, `ils nous ont fermé ${v.name}`, tick, 0.5);
    t.veins.quest = null;
    if (tellOnce(B, 'refus', tick, 6)) chronicle.add(tick, `${Name(t)} demande à creuser ${atPlace(v.name)}, contre une part ${f.of}. ${title(p, B)} ${[
      'écoute jusqu’au bout, fait resservir à manger, et dit non',
      'demande combien. On lui dit combien. Il y a un long silence, puis la porte',
      'répond que cette terre est sacrée. Elle ne l’était pas la semaine dernière',
      'trouve l’idée excellente, et compte bien s’en occuper sans l’aide de personne',
    ][Math.floor(tick / DAY + v.tile) % 4]}.`, t.id);
    return;
  }
  const share = v.owner >= 0 ? 0.45 : uses ? 0.35 : 0.12;
  open(p, world, v, t, tick);
  v.past.pop();
  v.lord = B.id;
  v.share = share;
  record(v, 'concession', tick, t.id, B.id);
  t.veins.quest = null;
  remember(t, B, 'concession', 0.3, `ils nous laissent creuser ${atPlace(v.name)}`, tick, 0.8);
  remember(B, t, 'concession', 0.15, `ils nous donnent une part ${ofPlace(v.name)}`, tick, 0.6);
  chronicle.add(tick, uses
    ? `${Name(B)} laisse ${nameOf(t)} creuser ${atPlace(v.name)}, contre ${share > 0.4 ? 'près de la moitié' : 'un tiers'} de ce qui en sortira. On signe, on mange, et chaque camp laisse quelqu’un sur place pour compter les paniers.`
    : `${Name(t)} demande la permission de creuser ${atPlace(v.name)}. ${title(p, B)} regarde ces cailloux sans valeur, puis les cadeaux posés devant ${B.rule === 'chef' ? 'son siège' : 'la porte'}, et se demande qui se moque de qui. C’est oui.`, t.id);
}

/** Donne, ou nous viendrons le prendre. */
function threaten(p: People, world: World, A: Tribe, B: Tribe, v: Vein, k: number, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  A.veins.asked[B.id] = tick;
  A.veins.quest = null;
  // Menacer est l'affaire de la ville dont on dépend.
  if (guardian(p, A)) return;
  const f = VEINS[v.kind], soul = will(p, B), ratio = strength(p, A) / Math.max(1, strength(p, B)), ally = B.allies.map((id) => p.tribes[id]).filter((o) => o.population > 0 && !allied(o, A) && !atWar(o, A)).sort((a, b) => strength(p, b) - strength(p, a))[0];
  const speech = `« ${capital(f.the)} ${ofPlace(v.name)}, ou la guerre »`;
  const yield_ = 0.45 * Math.min(2, ratio) + 0.6 * soul.caution - 0.35 * (1 - soul.caution) - (ally ? 0.25 : 0) - 0.5 * v.wall * 0.4 + 0.2 * (rng.next() - 0.5);
  remember(B, A, 'exige', -0.3, `ils ont exigé ${f.the} ${ofPlace(v.name)}`, tick, 1);
  if (yield_ > 0.85) {
    if (v.owner === B.id) oblige(B, A, v.kind, 0.4 * Math.max(1, v.dug), 10, tick), record(v, 'tribut', tick, A.id, B.id);
    else (open(p, world, v, A, tick), v.past.pop(), record(v, 'cede', tick, A.id, B.id));
    chronicle.add(tick, `Un messager de ${nameOf(A)} pose une pioche brisée sur la table : ${speech}. ${title(p, B)} compte ses ${troops(B)}, puis ceux d’en face. ${v.owner === B.id ? `Pendant dix ans, ${nameOf(B)} enverra une part ${f.of} à qui l’a demandée si gentiment.` : `${Name(B)} regarde ailleurs pendant que ${nameOf(A)} s’installe ${atPlace(v.name)}.`}`, A.id);
    return;
  }
  // On a fait le fier. Il faut maintenant aller au bout, ou ravaler sa pioche.
  const help = ally ? 0.6 * strength(p, ally) : 0, go = strength(p, A) > 0.95 * (strength(p, B) + help) && !A.atWar.length && rng.chance(0.4 + 0.5 * (1 - will(p, A).caution));
  record(v, 'refus', tick, B.id, A.id);
  chronicle.add(tick, `Un messager de ${nameOf(A)} apporte trois mots à ${nameOf(B)} : ${speech}. ${title(p, B)} le renvoie avec un caillou${ally ? `, et fait prévenir ${nameOf(ally)}` : ''}.${go ? '' : ` ${Name(A)} dit que ce n’était qu’une question.`}`, B.id);
  if (go) march(p, A, B, k, [`ils refusent de partager ${v.name}`, `sans ${f.name}, ${wordsAt(v.kind, eraSeen(A)).without}`], alive, chronicle, tick);
  else remember(A, B, 'refus', -0.2, `ils nous ont renvoyé notre messager avec un caillou`, tick, 0.8);
}

function march(p: People, A: Tribe, B: Tribe, k: number, why: string[], alive: Tribe[], chronicle: Chronicle, tick: number): void {
  A.veins.aim[B.id] = k;
  A.veins.quest = { kind: p.lodes.list[k].kind, way: 'guerre', vein: k, with: B.id, since: tick, why: `${nameOf(B)} n’a pas voulu partager ${p.lodes.list[k].name}` };
  p.lodes.list[k].rush = tick;
  declareWar(p, A, B, leaderOf(p, A), why, alive, chronicle, tick, '', 'gisement');
}

/** Ce qui est loué peut être repris : une guerre, ou un propriétaire qui a compris ce que cela valait. */
function landlords(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const v of p.lodes.list) {
    if (v.lord !== t.id || v.owner < 0) continue;
    const D = p.tribes[v.owner], war = atWar(t, D);
    const regrets = v.share < 0.2 && hunger(t, v.kind) > 0.3 && strength(p, t) > 0.9 * strength(p, D) && rng.chance(0.03 * (1.3 - will(p, t).caution));
    if (!war && !regrets) continue;
    take(p, world, v, t, D, tick, 'confisque');
    remember(D, t, 'gisement', -0.45, `ils nous ont repris ${v.name}`, tick, 1.4);
    chronicle.add(tick, war
      ? oneOf(v, tick, [
        `La guerre met fin aux politesses : ${nameOf(t)} reprend ${v.name}, que creusaient les gens de ${nameOf(D)}.`,
        `On ne creuse pas chez son ennemi : les gens de ${nameOf(D)} ont une heure pour quitter ${v.name}, et ${nameOf(t)} garde les outils.`,
        `${Name(t)} avait loué ${v.name} aux gens de ${nameOf(D)}. Le bail ne parlait pas de guerre ; il est déchiré quand même.`,
      ])
      : `${Name(t)} a fini par comprendre ce que valaient ces cailloux. Un matin, ses gardes ferment ${v.name} et rendent leurs pioches aux mineurs de ${nameOf(D)}, avec un reçu. On appelle cela reprendre son bien.`, t.id);
  }
}

/** Payer, d'accord. Mais plus à quelqu'un de plus faible que soi. */
function defy(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const d of t.veins.dues) {
    const to = p.tribes[d.to];
    if (sameRealm(p, t, to) || strength(p, t) < 1.25 * strength(p, to) || !rng.chance(0.02 + 0.03 * (1 - will(p, t).caution))) continue;
    t.veins.dues = t.veins.dues.filter((o) => o !== d);
    remember(to, t, 'tribut', -0.4, `ils ont cessé de nous envoyer ${VEINS[d.kind].the}`, tick, 1);
    chronicle.add(tick, `Cette année, les chariots ${VEINS[d.kind].of} que ${nameOf(to)} attendait n’arrivent pas. À la place, un enfant apporte un mot : « Venez les chercher. »`, t.id);
    return;
  }
}

/** Entre la mine et la ville, la route est longue. */
function ambush(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const v of p.lodes.list) {
    if (v.owner < 0 || tick < v.cut || v.dug <= 0) continue;
    const t = p.tribes[v.owner], foe = t.atWar.map((id) => p.tribes[id]).find((o) => o.population > 0 && v.known.includes(o.id));
    if (!rng.chance(foe ? 0.08 : t.outlaws.length ? 0.008 : 0.001)) continue;
    v.cut = tick + (foe ? 60 : 20) * DAY;
    const have = t.veins.hoard[v.kind] ?? 0, load = Math.min(have, 1.5 * v.dug);
    t.veins.hoard[v.kind] = have - load;
    if (foe) foe.veins.hoard[v.kind] = (foe.veins.hoard[v.kind] ?? 0) + load;
    if (!tellOnce(t, 'convoi', tick, 12)) continue;
    chronicle.add(tick, foe
      ? `Le convoi qui descendait ${ofPlace(v.name)} n’arrivera pas : des gens de ${nameOf(foe)} l’attendaient au gué. ${Name(t)} perd un mois ${VEINS[v.kind].of}, et l’ennemi le gagne.`
      : `Des brigands arrêtent les chariots qui descendent ${ofPlace(v.name)}. Ils prennent ${VEINS[v.kind].the}, les bœufs, et le chapeau du charretier.`, t.id);
  }
}

// --- Tenir presque tout ---

/** Fermer le robinet à un rival ; et, de l'autre côté, s'entendre pour ne plus rien acheter à celui qui en profite. */
function monopoly(p: People, H: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  const kind = VEIN_KINDS.find((k) => p.lodes.crowns[k] === H.id && (p.lodes.rare[k] ?? 0) > 0.15), life = H.veins;
  if (life.boycott >= 0) {
    const years = (tick - life.boycott) / YEAR;
    H.silver *= 0.985;
    if (!kind || years > 3 || (years > 0.7 && rng.chance(0.05 + 0.08 * will(p, H).caution))) {
      life.boycott = -1;
      if (kind) (life.fair = tick + 8 * YEAR), chronicle.add(tick, `Les entrepôts de ${nameOf(H)} débordent ${VEINS[kind].of}, et personne n’en veut plus. ${title(p, H)} fait savoir que les prix étaient une erreur de calcul. Les marchands reviennent, sans se presser.`, H.id);
    }
    return;
  }
  if (!kind) return;
  const f = VEINS[kind], buyers = alive.filter((o) => o !== H && o.relations[H.id] !== undefined && H.relations[o.id] !== undefined && !sameRealm(p, o, H) && hunger(o, kind) > 0.2);
  const foe = buyers.find((o) => !allied(o, H) && (H.relations[o.id]! < -0.3 || H.atWar.some((id) => allied(o, p.tribes[id]))) && (life.shut[o.id] ?? 0) < tick);
  if (foe && rng.chance(0.05)) {
    life.shut[foe.id] = tick + 6 * YEAR;
    remember(foe, H, 'embargo', -0.4, `ils ne nous vendent plus ${f.of}`, tick, 1);
    if (tellOnce(H, 'embargo', tick, 6)) chronicle.add(tick, `${Name(H)} ne vendra plus ${f.of} à ${nameOf(foe)}. Aucun mot de guerre, aucun soldat : un entrepôt fermé, et l’on attend de voir qui aura froid le premier.`, H.id);
    return;
  }
  const angry = buyers.filter((o) => o.relations[H.id]! < 0.25);
  if (angry.length >= 3 && priceOf(p, kind) > 1.8 * f.price && tick > life.fair && tick - (life.told.ligue ?? -1e9) > 12 * YEAR && rng.chance(0.06)) {
    life.boycott = life.told.ligue = tick;
    for (const a of angry) for (const b of angry) if (a !== b && a.relations[b.id] !== undefined) remember(a, b, 'ligue', 0.2, `nous avons tenu tête ensemble à ${nameOf(H)}`, tick, 0.6);
    remember(H, angry[0], 'ligue', -0.3, 'ils ont monté tout le monde contre nous', tick, 0.8);
    chronicle.add(tick, `${angry.slice(0, 3).map(nameOf).join(', ').replace(/^./, (c) => c.toUpperCase())}${angry.length > 3 ? ` et ${angry.length - 3} autre${angry.length > 4 ? 's' : ''}` : ''} se réunissent dans une arrière-salle. ${Name(H)} tient presque tout ${f.the}, et le fait payer. On jure de ne plus rien lui acheter, jusqu’à ce que ses prix redescendent sur terre.`, angry[0].id);
  }
}
