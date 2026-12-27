import { boost } from '../society/genius';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { bygone, eraSeen, shutIn, useOf } from '../modern/state';
import { atWar, remember, traded } from '../society/diplomacy';
import { metalOf } from '../society/ores';
import { will } from '../society/polity';
import { gift, promise } from '../society/figures';
import { honor } from '../society/prestige';
import { sameRealm } from '../society/realm';
import { goesBySea, wayTo } from '../society/seafaring';
import { holdLand } from '../society/territory';
import type { World } from '../world/world';
import { advanceTreks, claims } from './claims';
import { anew, worthTelling } from '../events/news';
import { atPlace, capital, many, ofPlace, PACE, SIZE_WORDS, VEINS, VEIN_KINDS, wordsAt, type VeinKind } from './kinds';
import { knowWorld, reachOf, settleCountries, sow, wayToVein } from './land';
import { crowned, holdings, PLAIN, record, supplyOf, tellOnce, wantOf, type Vein } from './state';

/**
 * Les grands gisements, mois après mois.
 *
 * Lois du monde :
 * - personne ne voit sous terre. Des prospecteurs partent du village, un peu plus loin chaque année, et ne cherchent que ce dont on sait se servir ;
 * - une grande découverte ne reste pas secrète : un marchand la raconte, un allié s'en vante, un ennemi l'apprend en comptant les chariots ;
 * - ce que l'on tire se garde, se consomme, se vend. Plus c'est rare sur la planète, plus c'est cher ;
 * - une veine finit toujours. Ceux qui en vivaient s'en aperçoivent après.
 */
const YEAR = 360 * 24;
const MONTH = 30;
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function dailyVeins(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  knowWorld(p, world);
  if (!p.lodes.list.length) {
    if (!p.tribes.some((t) => t.population > 0)) return;
    sow(p, world, rng);
    if (tick > 20 * YEAR) settleOld(p, world, rng, chronicle, tick);
  }
  advanceTreks(p, world, rng, chronicle, tick);
  if (day % MONTH !== 7) return;
  if (day % 360 === 187) settleCountries(p, world, rng);
  const alive = p.tribes.filter((t) => t.population > 0);
  prices(p, alive);
  for (const v of p.lodes.list) if (v.owner >= 0) dig(p, world, v, chronicle, tick);
  for (const t of alive) consume(p, t, tick);
  for (const t of alive) search(p, world, t, rng, chronicle, tick);
  news(p, alive, rng);
  for (const t of alive) buy(p, world, t, alive, rng, chronicle, tick);
  crowns(p, alive, chronicle, tick);
  claims(p, world, alive, rng, chronicle, tick);
}

/** Une vieille planète reçoit ses gisements : ce que ses peuples savaient déjà exploiter a déjà un maître, le reste attend. */
function settleOld(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const alive = p.tribes.filter((t) => t.population >= 25), ways = new Map(alive.map((t) => [t.id, reachOf(t)]));
  let known = 0;
  for (const v of p.lodes.list) {
    const near = alive.filter((t) => VEINS[v.kind].use(t) > 0.05).map((t) => ({ t, far: wayToVein(p, world, t, v, ways.get(t.id)) })).filter((o) => o.far < Infinity).sort((a, b) => a.far - b.far);
    if (!near.length || !rng.chance(0.75)) continue;
    known++;
    const { t } = near[0];
    v.found = tick - rng.int(20 * YEAR);
    v.known = near.map((o) => o.t.id);
    record(v, 'trouve', v.found, t.id);
    v.left = Math.round(v.full * (0.45 + 0.5 * rng.next()));
    if (!rng.chance(0.7)) continue;
    open(p, world, v, t, v.found);
    v.hands = 0.7;
    v.wall = 0.6 * rng.next();
  }
  for (const t of alive) for (const kind of VEIN_KINDS) {
    const want = wantOf(t, kind);
    if (!want) continue;
    t.veins.supply[kind] = PLAIN;
    t.veins.hoard[kind] = 6 * want;
    t.veins.look[kind] = 6 + rng.int(6);
  }
  for (const t of alive) for (const kind of VEIN_KINDS) t.veins.told[`couronne-${kind}`] = tick;
  if (known) chronicle.add(tick, `Les plus vieux mineurs de la planète dressent la liste de ce qu’ils connaissent : ${known} grands gisements, avec leur nom et leur maître. Ils jurent qu’il y en a d’autres, et refusent de dire où.`);
}

/** À partir d'aujourd'hui, elle y creuse. */
export function open(p: People, world: World, v: Vein, t: Tribe, tick: number): void {
  const holder = p.land?.holder(v.tile) ?? -1;
  v.owner = t.id;
  v.since = tick;
  v.hands = 0.15;
  v.dug = 0;
  v.lord = -1;
  v.share = 0;
  if (!v.known.includes(t.id)) v.known.push(t.id);
  if (p.land && (holder < 0 || holder === t.id)) holdLand(p.land, world, t.id, v.tile);
  record(v, 'poste', tick, t.id);
}
export function abandon(v: Vein, tick: number): void {
  if (v.owner >= 0) record(v, 'laisse', tick, v.owner);
  Object.assign(v, { owner: -1, hands: 0, dug: 0, lord: -1, share: 0 });
}

/** Plus il en manque sur la planète, plus c'est cher. */
function prices(p: People, alive: Tribe[]): void {
  for (const kind of VEIN_KINDS) {
    let want = 0, have = 0;
    for (const t of alive) {
      const w = wantOf(t, kind);
      want += w * (1 - VEINS[kind].crumbs(t));
      have += (t.veins.hoard[kind] ?? 0) / 24;
    }
    for (const v of p.lodes.list) if (v.kind === kind && v.owner >= 0) have += v.dug;
    const now = want < 0.05 ? 0 : clamp(1 - have / want), old = p.lodes.rare[kind];
    p.lodes.rare[kind] = old === undefined ? now : old + 0.25 * (now - old);
  }
}
export const priceOf = (p: People, kind: VeinKind) => VEINS[kind].price * (1 + 3 * (p.lodes.rare[kind] ?? 0));

/** Ce que des outils de fer, puis des machines, changent au fond d'une mine. */
const skill = (t: Tribe) => 1 + (metalOf(t) === 'iron' ? 0.3 : 0) + (t.modern.open ? 0.5 * useOf(t, 'vapeur') + 0.6 * useOf(t, 'dynamo') + 0.6 * useOf(t, 'conteneurs') : 0);

function dig(p: People, world: World, v: Vein, chronicle: Chronicle, tick: number): void {
  const t = p.tribes[v.owner];
  if (t.population <= 0) return abandon(v, tick);
  // Il faut des bras : un petit peuple ne tient pas dix mines.
  const posts = p.lodes.list.reduce((n, o) => n + (o.owner === t.id ? o.size : 0), 0), can = clamp((0.012 * t.population + 0.6) / Math.max(1, posts)) * (t.besieged >= 0 ? 0.3 : 1);
  v.hands += 0.25 * (can - v.hands);
  v.wall = Math.min(1, v.wall + (t.atWar.length || tick - v.fought < 6 * YEAR ? 0.03 : 0.006));
  if (p.land && v.lord < 0 && p.land.holder(v.tile) < 0) holdLand(p.land, world, t.id, v.tile);
  const have = t.veins.hoard[v.kind] ?? 0, want = wantOf(t, v.kind), full = have > 30 * want + 8;
  v.dug = tick < v.cut ? 0 : Math.min(v.left, PACE[v.size] * v.hands * skill(t) * boost(t, 'mine', 0.33) * gift(p, t, 'prospecteur', 0.12) * (full ? 0.25 : 1));
  v.left -= v.dug;
  let mine = v.dug;
  const lord = v.lord >= 0 ? p.tribes[v.lord] : null;
  if (lord) {
    if (lord.population <= 0) (v.lord = -1), (v.share = 0);
    else {
      lord.veins.hoard[v.kind] = (lord.veins.hoard[v.kind] ?? 0) + v.share * v.dug;
      mine -= v.share * v.dug;
    }
  }
  t.veins.hoard[v.kind] = have + mine;
  bring(t, v.kind, mine);
  const { of } = VEINS[v.kind], place = t.city || `la tribu ${t.name}`;
  if (v.left < 0.12 * v.full && !(v.told & 1)) {
    v.told |= 1;
    chronicle.add(tick, `${capital(atPlace(v.name))}, les mineurs de ${place} remontent plus de cailloux que ${of}. Les anciens tapent la roche du doigt et ne disent rien : le gisement s’épuise.`, t.id);
  }
  if (v.left > 0.5) return;
  v.left = 0;
  record(v, 'epuise', tick, t.id);
  const years = Math.max(1, Math.round((tick - v.since) / YEAR)), last = !p.lodes.list.some((o) => o !== v && o.owner === t.id && o.kind === v.kind);
  Object.assign(v, { owner: -1, hands: 0, dug: 0, lord: -1, share: 0 });
  chronicle.add(tick, `Après ${years > 1 ? `${years} ans` : 'un an'}, le gisement ${ofPlace(v.name)} est épuisé. Le dernier mineur souffle sa lampe et laisse la porte ouverte.${last && wantOf(t, v.kind) > 0 ? ` Pour ${place}, c’est la fin d’une époque : ${wordsAt(v.kind, eraSeen(t)).without}, ou il faudra acheter, demander, prendre.` : ''}`, t.id);
}

/** Ce qui sort d'un grand gisement va d'abord là où l'on s'en sert : à la forge, au trésor, à l'usine. */
function bring(t: Tribe, kind: VeinKind, load: number): void {
  const room = (ore: 'copper' | 'tin' | 'iron', n: number) => void (t.ores[ore] = Math.max(t.ores[ore], Math.min(0.8 * t.population + 10, t.ores[ore] + n)));
  const s = t.modern.stock, w = t.modern.want, open = t.modern.open;
  if (kind === 'cuivre') room('copper', 3 * load);
  else if (kind === 'etain') room('tin', 0.8 * load);
  else if (kind === 'fer') room('iron', 3 * load);
  else if (kind === 'sel') t.ores.salt = Math.max(t.ores.salt, Math.min(0.8 * t.population, t.ores.salt + 6 * load));
  else if (kind === 'or') t.silver += 2.5 * load;
  else if (kind === 'charbon' && open) s.charbon = Math.max(s.charbon, Math.min(1.5 * w.charbon, s.charbon + 25 * load));
  else if (kind === 'petrole' && open) s.petrole = Math.max(s.petrole, Math.min(1.5 * w.petrole, s.petrole + 30 * load));
  else if (kind === 'uranium' && open) s.uranium = Math.max(s.uranium, Math.min(Math.max(8, 1.5 * w.uranium), s.uranium + 0.4 * load));
}

/** Un mois de besoins, et ce que l'on ressent quand le tas est vide. */
function consume(p: People, t: Tribe, tick: number): void {
  const life = t.veins;
  for (const d of life.dues) {
    const to = p.tribes[d.to];
    if (to.population <= 0 || tick >= d.until || atWar(t, to)) continue;
    const have = life.hoard[d.kind] ?? 0, n = Math.min(have, d.load);
    life.hoard[d.kind] = have - n;
    to.veins.hoard[d.kind] = (to.veins.hoard[d.kind] ?? 0) + n;
  }
  if (life.dues.length) life.dues = life.dues.filter((d) => tick < d.until && p.tribes[d.to].population > 0 && !atWar(t, p.tribes[d.to]));
  for (const kind of VEIN_KINDS) {
    const want = wantOf(t, kind);
    if (want <= 0) {
      if (life.supply[kind] !== undefined) delete life.supply[kind];
      continue;
    }
    const base = VEINS[kind].crumbs(t), have = life.hoard[kind] ?? 0, got = Math.min(have, want * (1 - base));
    life.hoard[kind] = have - got;
    const now = Math.min(1, base + got / want) + (crowned(p, t, kind) ? 0.15 : 0), old = life.supply[kind] ?? Math.max(base, 0.5);
    life.supply[kind] = old + 0.2 * (now - old);
  }
  // Ce que cela change tout de suite chez soi : des lames, des machines, une cour qui brille.
  const stone = wantOf(t, 'obsidienne');
  if (stone > 0) t.tools = Math.min(0.6 * t.population, t.tools + 0.03 * stone * 10 * Math.max(0, supplyOf(t, 'obsidienne') - 0.4));
  if (wantOf(t, 'gemmes') > 0) t.grudge = Math.max(0, t.grudge - 0.004 * supplyOf(t, 'gemmes'));
}

// --- Chercher ---

/** À quel point il lui en faut : ce qui manque le plus passe devant. */
export const hunger = (t: Tribe, kind: VeinKind) => { const n = VEINS[kind].use(t); return n <= 0 ? 0 : Math.min(1, 0.35 + n) * (1 - supplyOf(t, kind)); };

function search(p: People, world: World, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 12 || t.besieged >= 0) return;
  const reach = reachOf(t), far = Math.max(reach.land, reach.sea), curious = 0.6 + 0.8 * (1 - will(p, t).caution);
  for (const kind of VEIN_KINDS) {
    if (VEINS[kind].use(t) <= 0.05) continue;
    const ring = (t.veins.look[kind] = Math.min(far, (t.veins.look[kind] ?? 2) + (0.12 + 0.25 * hunger(t, kind)) * curious * (1 + 0.04 * far)));
    for (const v of p.lodes.list) {
      if (v.kind !== kind || v.left <= 0 || v.known.includes(t.id)) continue;
      let dx = Math.abs(v.x - t.campX);
      dx = Math.min(dx, world.width - dx);
      if (Math.hypot(dx, v.y - t.campY) > ring || !rng.chance(0.18 * gift(p, t, 'prospecteur', 0.8)) || wayToVein(p, world, t, v, reach) === Infinity) continue;
      find(p, v, t, rng, chronicle, tick);
      break;
    }
  }
}

/** Quelqu'un gratte la terre, et comprend. */
export function find(p: People, v: Vein, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  v.known.push(t.id);
  if (v.found >= 0) return;
  v.found = tick;
  record(v, 'trouve', tick, t.id);
  const f = VEINS[v.kind], place = t.city || `la tribu ${t.name}`, first = !p.lodes.list.some((o) => o !== v && o.kind === v.kind && o.found >= 0);
  const adults = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14 && p.age[i] < 60 && p.army[i] < 0);
  // Qui en a déjà trouvé un sait où regarder : une fois sur deux, c'est encore lui.
  const known = adults.filter((i) => promise(p, i, 'prospecteur') > 0), pool = known.length && rng.chance(0.5) ? known : adults, who = pool.length ? pool[rng.int(pool.length)] : -1;
  const name = who >= 0 ? p.names[who] : 'Un éclaireur';
  if (who >= 0) honor(p, who, 0.3, `a trouvé le gisement ${ofPlace(v.name)}`);
  if (v.size === 3 || first) v.rush = tick;
  const how = [
    `${name} cherchait une chèvre`, `${name} s’assied pour retirer un caillou de sa chaussure`, `${name} regarde ce que la pluie a mis à nu`, `${name} suit un ruisseau d’une drôle de couleur`, `${name} creuse pour planter un piquet`,
    `${name} se trompe de chemin deux fois`, `${name} gratte une paroi en attendant la fin de l’averse`, `${name} parie qu’il n’y a rien là-haut`, `${name} soulève une pierre pour caler sa marmite`, `${name} suit un blaireau jusque dans son trou`,
  ][rng.int(10)];
  // Tout le monde l'apprend quand c'est énorme : on ne cache pas une montagne.
  if (v.rush === tick) for (const o of p.tribes) if (o !== t && o.population > 0 && o.relations[t.id] !== undefined && VEINS[v.kind].use(o) > 0.05 && !v.known.includes(o.id)) v.known.push(o.id);
  if (v.size === 3) chronicle.add(tick, `${how}, et trouve ${f.some}. Pas une poignée : une montagne. On l’appelle ${v.name}, et la nouvelle court plus vite que les chevaux. Avant la fin du mois, chacun compte ses pioches, puis ses lances. C’est la ruée.`, t.id);
  else if (first) chronicle.add(tick, `${how}, et trouve ${f.some} : un vrai gisement, le premier que l’on connaisse au monde. ${capital(v.name)} ${many(v.name) ? 'donneront' : 'donnera'} ${wordsAt(v.kind, eraSeen(t)).makes}. ${capital(place)} n’est déjà plus la seule à le savoir : la ruée commence.`, t.id);
  else {
    const it = `${how}, et trouve ${f.some}. Le gisement est ${SIZE_WORDS[v.size]}`;
    chronicle.add(tick, anew(p, 'filon', [
      `${it} ; on le nomme ${v.name}, et l’on se promet de n’en parler à personne.`,
      `${it}. On l’appelle ${v.name}, parce qu’il faut bien l’appeler, et l’on rebouche le trou avec des branches.`,
      `${it}. Le soir, chez la tribu ${t.name}, tout le monde a déjà un avis sur ${v.name}, et personne n’y est encore allé.`,
      `${it} ; ce sera ${v.name}. On en rapporte plein ses poches, et les poches n’y survivent pas.`,
    ]), t.id);
  }
}

/** Les nouvelles voyagent : par les marchands et les alliés, moins vite par les espions. */
function news(p: People, alive: Tribe[], rng: Rng): void {
  for (const v of p.lodes.list) {
    if (v.found < 0 || v.left <= 0) continue;
    for (const o of alive) {
      if (v.known.includes(o.id) || VEINS[v.kind].use(o) <= 0.05) continue;
      let best = 0;
      for (const id of v.known) {
        const r = o.relations[id];
        if (r !== undefined && p.tribes[id].population > 0) best = Math.max(best, atWar(o, p.tribes[id]) ? 0.02 : r < -0.2 ? 0.015 : 0.03 + 0.05 * r);
      }
      if (best && rng.chance(best)) v.known.push(o.id);
    }
  }
}

// --- Acheter ---

/** Peut-elle lui en vendre ? */
export function sells(p: People, S: Tribe, t: Tribe, kind: VeinKind, tick: number): boolean {
  const r = S.relations[t.id];
  if (S === t || r === undefined || r < -0.35 || atWar(S, t) || S.shut || t.shut || (S.veins.shut[t.id] ?? 0) > tick || (S.veins.boycott >= 0 && !sameRealm(p, S, t))) return false;
  const have = S.veins.hoard[kind] ?? 0;
  return have > 10 * wantOf(S, kind) + 2;
}

function buy(p: People, world: World, t: Tribe, alive: Tribe[], rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.besieged >= 0) return;
  const life = t.veins, far = t.modern.open && useOf(t, 'bateauvapeur') > 0.3 ? 1e6 : reachOf(t).sea ? 24 : 15;
  for (const kind of VEIN_KINDS) {
    const want = wantOf(t, kind), have = life.hoard[kind] ?? 0;
    delete life.from[kind];
    if (want <= 0 || have > 5 * want) continue;
    let best: Tribe | null = null, top = 0;
    for (const S of alive) {
      if (!sells(p, S, t, kind, tick) || wayTo(p, t, S, world.width) > far || ((shutIn(t) || shutIn(S)) && goesBySea(p, t, S, world.width))) continue;
      const s = (1 + 0.5 * t.relations[S.id]! + (sameRealm(p, S, t) ? 0.5 : 0) + (tick < S.veins.fair ? 0.4 : 0)) * (1 + 0.1 * rng.next()) / (1 + 0.02 * wayTo(p, t, S, world.width));
      if (s > top) (top = s), (best = S);
    }
    if (!best) continue;
    // Celui qui tient presque tout fait son prix.
    const price = priceOf(p, kind) * (sameRealm(p, best, t) || tick < best.veins.fair ? 0.5 : crowned(p, best, kind) ? 1.7 : 1.1);
    let n = Math.min(2.2 * want * (1 - VEINS[kind].crumbs(t)), 0.25 * (best.veins.hoard[kind] ?? 0));
    // De l'argent si l'on en a, du grain sinon, des peaux et des bras à la mauvaise saison ; et l'on n'achète que ce que l'on peut payer.
    const coins = Math.max(0, t.silver - 0.05 * t.population), grain = Math.max(0, t.grain - 9 * t.population), skins = 0.005 * t.population;
    n = Math.min(n, (coins + 0.5 * grain + skins) / price);
    if (n < 0.02) continue;
    const cost = Math.max(0, n * price - skins), silver = Math.min(coins, cost), sacks = 2 * (cost - silver);
    t.silver -= silver;
    best.silver += silver;
    t.grain -= sacks;
    t.reserved = Math.min(t.reserved, t.grain);
    best.grain += 0.8 * sacks;
    best.veins.hoard[kind]! -= n;
    life.hoard[kind] = have + n;
    life.from[kind] = best.id;
    life.paid[kind] = price;
    if (tellOnce(t, `achat-${kind}-${best.id}`, tick, 40)) {
      const first = !best.trades[t.id] && worthTelling(p, t, best) && tellOnce(best, 'troc', tick, 12), dear = price > 2 * VEINS[kind].price;
      traded(t, best, `${VEINS[kind].some} contre ${cost <= 0 ? 'des peaux' : silver > sacks ? 'de l’argent' : 'du grain'}`, chronicle, tick, ['un marchand', 'un mineur'], !first);
      // (Un premier troc raconte déjà le convoi.)
      if (!first && holdings(p, best).some((v) => v.kind === kind) && tellOnce(best, dear ? `cher-${kind}` : 'vend', tick, 25))
        chronicle.add(tick, convoy(kind, best.city || `la tribu ${best.name}`, t.city || `la tribu ${t.name}`, dear, bygone(t), best.id + 3 * t.id), best.id);
    }
  }
}

/** Un premier convoi, raconté de plusieurs façons : sur une planète peuplée, il en part un presque chaque mois. */
function convoy(kind: VeinKind, from: string, to: string, dear: boolean, late: boolean, pick: number): string {
  const { some, of, the } = VEINS[kind], what = late ? 'Des chariots et des wagons' : 'Des chariots';
  const ways = dear
    ? [
        `${what} quittent ${from} chargés ${of}. ${capital(to)} paie très cher, et fait semblant de trouver cela normal.`,
        `${capital(the)} ${many(the) ? 'ont' : 'a'} doublé de prix, et ${from} n’y est pour rien : c’est du moins ce que l’on y raconte. ${capital(to)} compte ses pièces deux fois, et paie.`,
        `Pour avoir ${some}, ${to} vide un coffre devant les marchands de ${from}. Au retour, on pèse chaque sac, et l’on ne trouve rien à redire. C’est presque pire.`,
      ]
    : [
        `${what} quittent ${from} chargés ${of}. ${capital(to)} paie sans trop discuter.`,
        `${capital(to)} achète maintenant ${some} à ${from}. Le chemin est long, le marchand bavard, et tout le monde y gagne.`,
        `Une poignée de main, une date, un nombre de sacs : ${from} vend désormais ${the} de ses mines, et ${to} en prend une bonne part.`,
        `On entend grincer les essieux avant de les voir. Voilà ${the} de ${from}, et du côté de ${to}, quelqu’un court prévenir les autres.`,
      ];
  return ways[pick % ways.length];
}

// --- Le maître du marché ---

/** Qui tire du sol le plus de chaque ressource en porte la couronne : un peu mieux servi, un peu plus écouté, beaucoup plus envié. */
function crowns(p: People, alive: Tribe[], chronicle: Chronicle, tick: number): void {
  for (const kind of VEIN_KINDS) {
    const users = alive.filter((t) => VEINS[kind].use(t) > 0.05), by = new Map<number, number>();
    let all = 0;
    for (const v of p.lodes.list) if (v.kind === kind && v.owner >= 0) (all += v.dug), by.set(v.owner, (by.get(v.owner) ?? 0) + v.dug);
    const old = p.lodes.crowns[kind] ?? -1, [id, dug] = [...by].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
    if (users.length < 3 || all <= 0) {
      if (old >= 0) delete p.lodes.crowns[kind];
      continue;
    }
    if (old >= 0 && (by.get(old) ?? 0) / all >= 0.3 && p.tribes[old].population > 0) {
      if (tick % YEAR < MONTH * 24) for (const o of users) if (o.id !== old && o.relations[old] !== undefined && hunger(o, kind) > 0.25) remember(o, p.tribes[old], 'couronne', -0.05, `ils tiennent presque tout ${VEINS[kind].the}`, tick, 0.4);
      continue;
    }
    if (dug / all < 0.4) {
      if (old >= 0) delete p.lodes.crowns[kind];
      continue;
    }
    p.lodes.crowns[kind] = id;
    const t = p.tribes[id], chief = t.chief;
    // Le seul filon connu ne fait pas un roi : il faut des rivaux.
    if (p.lodes.list.filter((v) => v.kind === kind && v.found >= 0).length < 2 || !tellOnce(t, `couronne-${kind}`, tick, 30)) continue;
    if (chief >= 0 && p.alive[chief]) honor(p, chief, 0.4);
    // (Une guerre fait changer dix couronnes de tête : on raconte la première de chaque ressource, puis une par an.)
    const known = p.tribes.some((o) => o !== t && o.veins.told[`couronne-${kind}`] !== undefined);
    if (known && !tellOnce(t, 'couronnes', tick, 1)) continue;
    const who = t.city || `la tribu ${t.name}`, crown = `la couronne ${ofPlace(VEINS[kind].the)}`;
    chronicle.add(tick, known
      ? `« ${capital(crown)} » change de tête : c’est ${who} qui en tire le plus du sol, maintenant. Les marchands ont déjà changé de sourire.`
      : `Personne ne tire du sol autant ${VEINS[kind].of} que ${who}. Sur les marchés, on dit « ${crown} », et l’on ne le dit pas en souriant.`, t.id);
  }
}
