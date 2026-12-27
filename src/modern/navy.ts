import { noteDeed } from '../society/annals';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { allied, atWar, declareWar, remember } from '../society/diplomacy';
import { boost } from '../society/genius';
import { gain } from '../society/pacts';
import { boarders, drowned, FIGHT_HOURS, FORM, sink, toll, type SeaFight } from '../society/piracy';
import { shake } from '../society/polity';
import { honor } from '../society/prestige';
import { sameRealm } from '../society/realm';
import { goesBySea, seaLeg } from '../society/seafaring';
import { Job } from '../society/trades';
import { fuelled } from '../veins/effects';
import { capital, VEINS, VEIN_KINDS } from '../veins/kinds';
import { tellOnce } from '../veins/state';
import type { World } from '../world/world';
import { supply } from './army';
import { at, rivalry } from './concert';
import type { Stuff } from './ids';
import { quayOf } from './outport';
import { buildingsOf, bygone, ironclad, shutIn, useOf } from './state';
import { STUFF } from './stuff';
import { anew } from '../events/news';

/**
 * La mer des grandes puissances.
 *
 * Lois du monde :
 * - un cuirassé, c'est l'acier d'une année d'usine. Il faut un chantier, un port, et un ennemi qui en construit aussi ;
 * - qui tient la mer n'a pas besoin de débarquer : il s'assoit devant le port de l'autre, et attend. Le pétrole, le minerai et le grain
 *   qui venaient par bateau ne viennent plus, et les usines s'arrêtent l'une après l'autre ;
 * - le plus faible ne sort pas : il passe dessous. Un sous-marin coule des cargos, et parfois le paquebot de quelqu'un qui ne se battait pas ;
 * - une flotte sans charbon ni pétrole est un musée.
 */
const DAY = 24, MONTH = 30 * DAY, YEAR = 360 * DAY;
const MOST = 10, CREW = 8;
/** Ce que mange un navire sur la cale, en acier. */
const PLATES = { iron: 6, deck: 10, sub: 3 };
/** Ce qu'il faut d'avance pour fermer un port, et en dessous de quoi l'on rentre. */
const HOLD = 1.5, SLIP = 1.1;

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const Place = (t: Tribe) => capital(placeOf(t));
const hulls = (t: Tribe) => Math.floor(t.galleys + 1e-9);
/** De quoi chauffer : le mazout quand on a des moteurs, le charbon avant. */
const bunker = (t: Tribe): Stuff => (useOf(t, 'moteur') > 0.5 ? 'carburant' : 'charbon');
const steaming = (t: Tribe) => (t.modern.stock[bunker(t)] >= 1 ? 1 : 0.45) * (0.5 + 0.5 * fuelled(t));

/** Une flotte d'acier emporte son charbon : pour elle, la mer entière est une rade. */
const withinReach = (p: People, A: Tribe, B: Tribe) => (ironclad(A) ? p.sea!.sameSea(A.harbour, B.harbour) : seaLeg(p, A, B) < Infinity);

/** Ce que pèse sa marine. Un pont d'envol vaut deux cuirassés, à condition d'avoir des avions à poser dessus. */
export function seaMight(t: Tribe): number {
  if (!ironclad(t)) return 0.3 * t.galleys;
  const n = t.modern.navy, planes = Math.min(n.decks, t.modern.stock.avions / 2);
  return (t.galleys + planes + 0.3 * n.subs) * (0.4 + 0.6 * supply(t)) * steaming(t) * (1 + 0.3 * useOf(t, 'radar')) * boost(t, 'mer', 0.2);
}

/** Ce qu'elle voudrait avoir au mouillage : cela dépend de sa taille, de ses rivales, et de ce qu'elle a à perdre en mer. */
export function fleetWanted(p: People, t: Tribe): { iron: number; decks: number; subs: number } {
  if (!ironclad(t) || t.harbour < 0 || t.port < 0.7 || t.population < 150) return { iron: 0, decks: 0, subs: 0 };
  const foes = t.atWar.map((id) => p.tribes[id]).filter((o) => o.population > 0 && o.harbour >= 0 && ironclad(o)), m = t.modern;
  const n = t.population / 260, why = 0.15 * t.port + (t.seaPower ? 0.3 : 0) + 0.8 * m.alarm + (foes.length ? 0.6 : 0);
  const iron = Math.min(MOST, 1.6 * n * why * useOf(t, 'cuirasse'));
  // Celle qui ne peut pas gagner au canon construit ce que l'on ne voit pas.
  const outdone = p.tribes.some((o) => o !== t && o.population > 0 && ironclad(o) && (atWar(t, o) || (rivalry(p, t, o)?.heat ?? 0) > 0.3) && seaMight(o) > 1.2 * seaMight(t));
  return {
    iron,
    decks: Math.min(3, Math.floor((iron / 3) * useOf(t, 'porteavions'))),
    subs: Math.min(12, 1.6 * n * (0.8 * m.alarm + (foes.length ? 0.6 : 0)) * useOf(t, 'sousmarin') * (outdone ? 1.4 : 0.7)),
  };
}

/** Une fois par jour, après les raids. */
export function dailyNavy(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const month = day % 30 === 23, watch = day % 5 === 2;
  if (!p.sea || (!month && !watch)) return;
  const alive = p.tribes.filter((t) => t.population > 0);
  if (month) for (const t of alive) if (t.modern.open) shipyard(p, t, chronicle, tick), prowl(p, t, alive, world, rng, chronicle, tick);
  for (const t of alive) if (shutIn(t)) reopen(p, t, chronicle, tick);
  for (const A of alive) if (A.atWar.length && ironclad(A) && hulls(A) >= 2) putToSea(p, A, rng, chronicle, tick, world.width);
  if (month) for (const t of alive) if (shutIn(t)) siege(p, t);
}

function shipyard(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = t.modern, n = m.navy;
  n.decks = Math.min(n.decks, hulls(t));
  if (!t.atWar.length) n.sunk *= 0.9;
  if (!ironclad(t)) return;
  const want = fleetWanted(p, t), yard = buildingsOf(p, t).find((b) => b.built >= 1 && (b.works.id === 'chantier' || b.works.id === 'terminal'));
  // En mer comme à quai, il faut chauffer et repeindre.
  const s = m.stock, fuel = bunker(t);
  s[fuel] = Math.max(0, s[fuel] - 0.12 * t.galleys - 0.08 * n.subs);
  t.galleys *= t.galleys > want.iron + 1 ? 0.985 : 0.998;
  n.subs *= n.subs > want.subs + 1 ? 0.97 : 0.996;
  if (!yard) return;
  const pace = (0.25 + 0.75 * yard.works.run) * (t.atWar.length ? 1.5 : 1) * boost(t, 'mer', 0.4);
  const lay = (gap: number, step: number, each: number) => {
    const q = Math.max(0, Math.min(gap, step * pace, s.acier / each));
    s.acier -= q * each;
    return q;
  };
  const before = hulls(t);
  if (n.decks < want.decks && t.galleys >= 2) n.decks += lay(1, 0.12, PLATES.deck);
  t.galleys += lay(want.iron - t.galleys, 0.35, PLATES.iron);
  n.subs += lay(want.subs - n.subs, 0.4, PLATES.sub);
  if (before < 1 && hulls(t) >= 1 && !m.told.includes('cuirasse')) {
    m.told.push('cuirasse');
    chronicle.add(tick, anew(p, 'cuirasse', [
      `Le premier cuirassé de ${placeOf(t)} descend de sa cale, et la vague mouille les officiels jusqu’à la ceinture. Il a coûté une année d’acier. On espère qu’il ne servira jamais, et l’on commande le deuxième.`,
      `${Place(t)} baptise son premier cuirassé. La bouteille refuse trois fois de se casser. Les vieux marins ne disent rien, mais aucun ne s’engage à bord.`,
      `${capital(at(t))}, l’école est fermée pour que les enfants voient partir le premier cuirassé. L’instituteur leur fait calculer combien d’hôpitaux flottent devant eux.`,
    ]), t.id);
  }
}

// --- Devant le port de l'autre ---

/** Combien de ports elle ferme déjà. */
const posts = (p: People, A: Tribe) => p.tribes.reduce((n, o) => n + (o.population > 0 && o.modern.navy.by === A.id ? 1 : 0), 0);
/** Ceux qui se battent à ses côtés contre B comptent pour moitié : deux amiraux, deux avis. */
const withFriends = (p: People, A: Tribe, B: Tribe) => seaMight(A) + p.tribes.reduce((s, o) => s + (o !== A && o.population > 0 && ironclad(o) && atWar(o, B) && (allied(o, A) || sameRealm(p, o, A)) ? 0.5 * seaMight(o) : 0), 0);

function putToSea(p: People, A: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  if (shutIn(A) && !rng.chance(0.2)) return;
  for (const id of A.atWar) {
    const B = p.tribes[id], b = B.modern.navy;
    if (B.population < 40 || B.harbour < 0 || B.port < 0.5 || b.by === A.id || !withinReach(p, A, B)) continue;
    const ma = withFriends(p, A, B), mb = withFriends(p, B, A);
    if (hulls(B) >= 2 && ironclad(B)) {
      // On ne cherche la bataille que si l'on croit pouvoir la gagner ; en face, on ne sort que si l'on y croit aussi.
      if (tick - b.fought > 4 * MONTH && tick - A.modern.navy.fought > 4 * MONTH && ma > 0.7 * mb && ma < 2.2 * mb && rng.chance(0.12)) return void battle(p, A, B, rng, tick);
    }
    if (b.by < 0 && ma > HOLD * mb + 0.5 && posts(p, A) < Math.floor(hulls(A) / 2)) return blockade(p, A, B, chronicle, tick, W);
  }
}

/** Ce qui lui venait par la mer, avec ses mots à elle. */
export function overseas(p: People, t: Tribe, W: number): string[] {
  const from = (id: number | undefined) => id !== undefined && p.tribes[id]?.population > 0 && goesBySea(p, t, p.tribes[id], W);
  const list = [...VEIN_KINDS.filter((k) => from(t.veins.from[k])).map((k) => VEINS[k].the), ...(Object.keys(t.modern.from) as Stuff[]).filter((s) => from(t.modern.from[s])).map((s) => STUFF[s].the)];
  return [...new Set(list)];
}

function blockade(p: People, A: Tribe, B: Tribe, chronicle: Chronicle, tick: number, W: number): void {
  const b = B.modern.navy, cut = overseas(p, B, W).slice(0, 3), here = placeOf(A), there = placeOf(B), n = Math.min(6, hulls(A));
  b.by = A.id;
  b.since = tick;
  remember(B, A, 'blocus', -0.4, 'ils ferment notre port', tick, 1);
  const lost = !cut.length ? 'Les voiliers de pêche eux-mêmes restent à quai' : `${capital(cut.length > 1 ? `${cut.slice(0, -1).join(', ')} et ${cut.at(-1)}` : cut[0])} ${cut.length > 1 ? 'venaient' : 'venait'} par là`;
  chronicle.add(tick, anew(p, bygone(B) ? 'blocus' : 'blocus-pirogues', [
    `Un matin, ${n} silhouettes grises barrent l’horizon de ${there}. Elles ne tirent pas : elles attendent. La flotte de ${here} ferme le port, et plus un ${bygone(B) ? 'cargo' : 'bateau'} n’entre ni ne sort. ${lost}.`,
    // (Il faut avoir connu les pneus pour les regretter.)
    ...(bygone(B) ? [`${capital(at(B))}, le café disparaît le premier, puis le savon, puis les pneus. La flotte de ${here} ferme le port, et l’on regarde l’horizon comme on regarde un thermomètre. ${lost}.`] : []),
    `Les pêcheurs de ${there} rentrent à vide : on les a renvoyés poliment, d’un coup de canon devant l’étrave. La flotte de ${here} ferme le port. ${lost}.`,
  ]), B.id);
}

/** Encore assez de monde devant ce port ? */
function reopen(p: People, B: Tribe, chronicle: Chronicle, tick: number): void {
  const b = B.modern.navy, A = p.tribes[b.by], peace = !A || A.population <= 0 || !atWar(A, B);
  if (!peace && hulls(A) >= 2 && B.harbour >= 0 && withFriends(p, A, B) > SLIP * withFriends(p, B, A)) return;
  const months = Math.round((tick - b.since) / MONTH);
  b.by = -1;
  if (months < 2) return;
  const there = placeOf(B);
  chronicle.add(tick, peace
    ? anew(p, 'port-ouvert', [
      `Le premier cargo depuis ${months} mois entre dans le port de ${there}. On l’applaudit comme une actrice. Il ne transporte que des oignons.`,
      `Le port de ${there} rouvre après ${months} mois. Les dockers ont oublié où ils avaient rangé leurs crochets, et retrouvent leurs jurons tout de suite.`,
    ])
    : `Au bout de ${months} mois, il n’y a plus assez de navires devant ${there} pour en faire le tour. Un cargo tente sa chance, feux éteints, et passe. Le lendemain, il en passe dix : la flotte de ${placeOf(A)} ne ferme plus rien.`, B.id);
}

/** Un mois de plus sans rien voir venir. */
function siege(p: People, B: Tribe): void {
  const A = p.tribes[B.modern.navy.by];
  gain(p, A, B, 0.2);
  B.grudge = Math.min(1, B.grudge + 0.01);
  // Les cargos restés dehors changent de pavillon.
  B.ships = Math.max(1, 0.97 * B.ships);
}

// --- La bataille ---

export function battle(p: People, A: Tribe, B: Tribe, rng: Rng, tick: number): SeaFight {
  const q = quayOf(p, B, B.reach), ships = [A, B].map((t) => Math.min(8, Math.max(1, hulls(t))));
  // (Près de ses côtes, on répare plus vite et l'on connaît les bancs de sable.)
  const ma = withFriends(p, A, B), mb = 1.15 * withFriends(p, B, A), won = rng.chance(ma ** 2 / Math.max(1e-6, ma ** 2 + mb ** 2));
  const men = [boarders(p, A, CREW * ships[0]), boarders(p, B, CREW * ships[1])];
  const f: SeaFight = {
    id: p.nextArmy++, kind: 'bataille', x: q.x + q.dx * 0.9, y: q.y + q.dy * 0.9, dx: -q.dx, dy: -q.dy, a: A.id, b: B.id, shipsA: ships[0], shipsB: ships[1],
    sailA: true, sailB: true, start: tick + FORM, end: tick + FORM + FIGHT_HOURS, sunk: [], won, army: -1,
  };
  const lost = [sink(f, 0, men[0], won ? 0.1 + 0.15 * rng.next() : 0.35 + 0.25 * rng.next(), rng), sink(f, 1, men[1], won ? 0.35 + 0.25 * rng.next() : 0.1 + 0.15 * rng.next(), rng)];
  p.seaFights.push(f);
  for (const t of [A, B]) t.modern.navy.fought = tick, (t.modern.stock.armes = Math.max(0, t.modern.stock.armes - 0.6 * hulls(t)));
  const [V, L] = won ? [A, B] : [B, A], crew = men[won ? 0 : 1], [here, there] = [placeOf(A), placeOf(B)];
  gain(p, V, L, 1);
  noteDeed(p, A, B, 'mer', won, [ships[0], ships[1]], [drowned(f, 0), drowned(f, 1)], tick, [lost[0], lost[1]]);
  shake(L, 0.12);
  if (drowned(f, 0)) remember(A, B, 'noyés', -0.35, 'ils ont coulé nos navires', tick, 1);
  if (drowned(f, 1)) remember(B, A, 'noyés', -0.35, 'ils ont coulé nos navires', tick, 1);
  if (crew.length) honor(p, crew.reduce((x, y) => (p.prestige[y] > p.prestige[x] ? y : x)), 0.5, 'a gagné une bataille en mer');
  const count = `${toll(lost[0], drowned(f, 0), Place(A))}, ${toll(lost[1], drowned(f, 1), placeOf(B))}`;
  const end = !won ? `Ceux de ${here} rentrent au ralenti` : hulls(B) - lost[1] >= 2 ? `Ceux de ${there} rentrent au port, et n’en ressortent pas de l’hiver` : `${Place(B)} n’a plus que ses quais pour regarder la mer`;
  f.tale = A.modern.navy.decks >= 1 && B.modern.navy.decks >= 1
    ? anew(p, 'bataille-ponts', [
      `Bataille au large de ${there}, et les deux flottes ne se sont jamais vues. Des avions partent de ponts grands comme des champs, et ceux qui reviennent ne retrouvent pas toujours leur piste. ${count}. ${end}.`,
      `Au large de ${there}, tout se joue en cinq minutes, le temps qu’il faut pour remettre de l’essence sur un pont encombré. ${count}. ${end}.`,
    ])
    : anew(p, 'bataille-fer', [
      `Deux lignes de fumée se croisent au large de ${there}. Les flottes de ${here} et de ${there} se tirent dessus à vingt kilomètres, sur des points gris. Au premier obus au but, tout le monde comprend que l’acier brûle. ${count}. ${end}.`,
      `Au large de ${there}, on se bat toute la journée dans la brume et la fumée, et les amiraux passent la nuit à deviner qui a gagné. ${count}. ${end}.`,
      `Les vitres de ${there} tremblent depuis l’aube, et il n’y a pas d’orage. En mer, les cuirassés de ${here} et ceux de ${there} vident leurs soutes à obus. ${count}. ${end}.`,
    ]);
  return f;
}

// --- Sous l'eau ---

const LINERS = ['l’Étoile du Matin', 'la Princesse Odile', 'le Grand Large', 'la Belle Saison', 'l’Aurore', 'la Ville Lumière', 'le Bon Retour', 'la Colombe'];

/** Une fois par mois : des cargos ne rentrent pas. */
function prowl(p: People, t: Tribe, alive: Tribe[], world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const n = t.modern.navy;
  if (n.subs < 1 || !t.atWar.length || steaming(t) < 0.4) return;
  const X = t.atWar.map((id) => p.tribes[id]).filter((o) => o.population > 0 && o.harbour >= 0 && o.ships >= 2 && withinReach(p, t, o)).sort((a, b) => b.ships + b.galleys - a.ships - a.galleys)[0];
  if (!X) return;
  const x = X.modern.navy, down = Math.min(0.25 * X.ships, 0.22 * n.subs * (0.4 + 1.2 * rng.next())), whole = Math.floor(x.sunk + down) - Math.floor(x.sunk);
  X.ships -= down;
  x.sunk += down;
  X.silver = Math.max(0, X.silver - 0.02 * down * X.population);
  // Les escorteurs apprennent : une oreille sous l'eau, puis un radar.
  n.subs -= n.subs * Math.min(0.25, 0.012 * X.galleys * (1 + 1.5 * useOf(X, 'radar')) * (0.5 + rng.next()));
  if (whole >= 1) {
    const crew = (p.members[X.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && (p.job[i] === Job.Sailor || p.job[i] === Job.Soldier) && p.age[i] >= 16);
    for (let k = Math.min(crew.length, whole + rng.int(2)); k > 0; k--) p.lostAtSea.add(crew.splice(rng.int(crew.length), 1)[0]);
    const [a, b] = [placeOf(X), placeOf(t)];
    if (tellOnce(X, `torpille-${t.id}`, tick, 1))
      chronicle.add(tick, anew(p, 'torpille', [
        `Un cargo de ${a} se casse en deux par une nuit calme. Personne n’a rien vu, sauf un mousse, qui parle d’une ligne de bulles. ${Place(t)} a mis la guerre sous l’eau.`,
        `Les cargos de ${a} ne partent plus seuls. Ils traversent à quarante, à la vitesse du plus lent, et comptent chaque matin combien ils sont. Les sous-marins de ${b} comptent aussi.`,
        `Au port de ${a}, on écrit à la craie les navires attendus. On n’efface plus les noms : on tire un trait. Les sous-marins de ${b} chassent la nuit.`,
        `La radio de ${a} donne une recette de gâteau sans sucre, sans beurre et sans œufs. Les sous-marins de ${b} ont envoyé le reste au fond.`,
      ]), X.id);
  }
  // Devant son propre port fermé, une torpille compte double.
  if (n.by >= 0 && rng.chance(0.03 * n.subs)) {
    const A = p.tribes[n.by];
    A.galleys = Math.max(0, A.galleys - 1);
    chronicle.add(tick, `Une torpille lancée du port de ${placeOf(t)} ouvre un cuirassé de ${placeOf(A)} comme une boîte. Il était à l’ancre, et l’on y jouait aux cartes. Le lendemain, les autres mouillent deux fois plus loin.`, t.id);
  }
  liner(p, t, X, alive, world, rng, chronicle, tick);
}

/** Quelqu'un qui ne se battait pas. */
function liner(p: People, t: Tribe, X: Tribe, alive: Tribe[], world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!rng.chance(0.006 * t.modern.navy.subs) || tick - (t.veins.told.paquebot ?? -1e9) < 3 * YEAR) return;
  const N = alive.filter((o) => o !== t && o !== X && o.population >= 150 && o.modern.open && o.age >= 12 && o.ships >= 1 && !atWar(o, t) && !allied(o, t) && !sameRealm(p, o, t) && goesBySea(p, o, X, world.width)).sort((a, b) => b.population - a.population)[0];
  if (!N) return;
  t.veins.told.paquebot = tick;
  const name = LINERS[rng.int(LINERS.length)], folk = (p.members[N.id] ?? []).filter((i) => p.alive[i] && p.army[i] < 0 && p.age[i] >= 10 && p.job[i] !== Job.Sailor), dead = Math.min(folk.length, 4 + rng.int(6));
  for (let k = 0; k < dead; k++) p.lostAtSea.add(folk.splice(rng.int(folk.length), 1)[0]);
  N.ships = Math.max(0, N.ships - 1);
  remember(N, t, 'paquebot', -0.7, `ils ont coulé ${name}`, tick, 1.2);
  const r = rivalry(p, N, t);
  if (r) r.heat = Math.min(1, r.heat + 0.25);
  const angry = leaderOf(p, N) >= 0 && !N.atWar.length && rng.chance(allied(N, X) ? 0.8 : 0.4);
  chronicle.add(tick, `Le paquebot de ${placeOf(N)}, ${name}, coule en dix-huit minutes avec son orchestre. ${dead} morts. Un sous-marin de ${placeOf(t)} l’avait pris pour autre chose, ou pas. ${capital(at(N))}, on n’avait rien à voir avec cette guerre. ${angry ? 'On en achète tous les journaux, et l’on ne lit que la liste des noms.' : 'Le gouvernement envoie une lettre très longue, et des fleurs.'}`, N.id);
  if (angry) declareWar(p, N, t, leaderOf(p, N), [`ils ont coulé ${name}`], alive, chronicle, tick, '', 'vengeance');
}

// --- Ce que l'affichage montre ---

export interface NavyView {
  /** Cuirassés, porte-avions, sous-marins. */
  iron: number;
  decks: number;
  subs: number;
  /** Qui ferme son port (-1 : personne), avec combien de navires, et depuis combien de jours. */
  by: number;
  line: number;
  days: number;
  /** Combien de ses navires sont partis fermer un port. */
  out: number;
  sunk: number;
}
export const NO_NAVY: NavyView = { iron: 0, decks: 0, subs: 0, by: -1, line: 0, days: 0, out: 0, sunk: 0 };
export function navyView(p: People, t: Tribe, tick: number): NavyView {
  const n = t.modern.navy, mine = ironclad(t) ? hulls(t) : 0;
  if (n.by < 0 && !mine && n.subs < 1) return NO_NAVY;
  const line = (A: Tribe) => Math.min(5, Math.max(2, Math.floor(hulls(A) / Math.max(1, posts(p, A)))));
  const decks = Math.min(mine, Math.floor(n.decks));
  return { iron: mine - decks, decks, subs: Math.floor(n.subs), by: n.by, line: n.by >= 0 ? line(p.tribes[n.by]) : 0, days: n.by >= 0 ? Math.floor((tick - n.since) / DAY) : 0, out: mine ? Math.min(mine, posts(p, t) * line(t)) : 0, sunk: Math.floor(n.sunk) };
}
