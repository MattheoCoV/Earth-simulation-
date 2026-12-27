import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { isVillage } from '../society/cohesion';
import { markets } from '../society/money';
import { shake } from '../society/polity';
import { moveHome } from '../society/realm';
import { Job } from '../society/trades';
import type { World } from '../world/world';
import { abroad } from './abroad';
import { EDIFICES } from './edifices';
import { FIRST_ERA } from './eras';
import { farewell } from './farewell';
import { dareFeats } from './feats';
import { FX_IDS, TECH_IDS, type Fx } from './ids';
import { SCHOOL_AGE, consume, dealings, MILLS, employ, produce, workRisk, isService } from './industry';
import { layLines, linesOf, rustLines } from './lines';
import { pullsOf } from './needs';
import { applyProgram, govern } from './programs';
import { politics, regimeOf } from './regimes';
import { dailyRegistry, registered } from './registry';
import { callingOf, edge, sayCalling } from './renown';
import { forget, research, teachersOf } from './research';
import { buildingsOf, bygone, inSlump, openTown, useOf } from './state';
import { feedCattle, raiseCattle, richTable } from './cattle';
import { RUNS, TECHS } from './techs';
import { flu, monthlyCity, monthlyWorld } from './today';
import { fallout } from './warfare';
import { wrong } from '../society/laws';
import { applyRights, hiresMinors, roadToll } from './rights';
import { borrowed, reach } from './countryside';
import { renew } from './renewal';
import { drawTogether } from './boroughs';
import { seekCoast } from './outport';
import { widen } from './worldwide';
import { dailyMoon, moonGifts, reachMoon } from '../moon/life';
import { dareWonders } from './wonders';
import { startYards, wideOf } from './yards';

/**
 * Le mois d'une ville des temps modernes, et ce que tout cela change pour les gens :
 * on mange mieux, on meurt moins, on fait moins d'enfants, on respire plus mal, on se met en colère pour d'autres raisons.
 */
const YEAR = 360 * 24;

/**
 * La planète est petite. Au-delà de tant d'habitants, on fait moins d'enfants partout : la place manque, et les gens le sentent.
 * (C'est aussi ce que l'appareil peut suivre, personne par personne.)
 */
export const CROWDED = 4000, FULL = 6500;

export function dailyModern(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  let folk = 0;
  for (const t of p.tribes) folk += Math.max(0, t.population);
  const brake = Math.max(0.12, Math.min(1, 1 - (folk - CROWDED) / (FULL - CROWDED)));
  let smoke = 0, taken = 0;
  if (p.lines.length) rustLines(p);
  const heat = warmth(p);
  if (day % 30 === 4) monthlyWorld(p, heat, rng, chronicle, tick);
  for (const t of p.tribes) {
    const m = t.modern;
    m.brake = brake;
    if (t.population <= 0) {
      if (m.open) abandon(p, t, chronicle, tick);
      continue;
    }
    // (Un troupeau qui rumine compte aussi, au milieu des cheminées.)
    if (m.open) (smoke += m.smog * t.population + 0.15 * m.cattle), (taken += m.fx.puits);
    if (m.open) feedCattle(t);
    if (m.open) dailyRegistry(p, t, chronicle, tick, day);
    if (m.ill >= 0 && (day + t.id * 7) % 30 === 0) flu(p, t, rng, chronicle, tick);
    if ((day + t.id * 7) % 30) continue;
    reach(p, t, world.width, rng, chronicle, tick);
    if (!m.open && isVillage(t)) seekCoast(p, world, t, rng, chronicle, tick);
    if (!m.open && t.age < FIRST_ERA - 1) continue;
    if (!isVillage(t) || t.population < 45) {
      if (m.open) wane(p, t);
      continue;
    }
    if (m.open) {
      produce(p, world, t, chronicle, tick);
      consume(t);
      dealings(p, t);
      raiseCattle(p, t, rng, chronicle, tick);
    }
    effects(p, t, tick);
    const pulls = pullsOf(p, t, tick);
    const teachers = teachersOf(p, t);
    abroad(p, t, teachers, rng, chronicle, tick);
    research(p, t, pulls, rng, chronicle, tick, teachers);
    monthlyCity(p, world, t, heat, rng, chronicle, tick);
    if (!m.open) continue;
    govern(p, t, pulls, regimeOf(p, t), heat, rng, chronicle, tick);
    startYards(p, world, t, pulls, rng, tick);
    dareWonders(p, world, t, pulls, rng, chronicle, tick);
    renew(p, t, rng, chronicle, tick);
    employ(p, t, tick);
    callingOf(p, t, buildingsOf(p, t), chronicle, tick);
    sayCalling(p, t, chronicle, tick);
    layLines(p, world, t, rng, chronicle, tick);
    seekCoast(p, world, t, rng, chronicle, tick);
    drawTogether(p, world, t, rng, chronicle, tick);
    widen(p, t, rng, chronicle, tick);
    reachMoon(p, t, pulls, rng, tick);
    dayToDay(p, t, rng, chronicle, tick);
    drawIn(p, t, rng);
    pullDownWalls(p, t, chronicle, tick);
    trouble(p, t, rng, chronicle, tick);
    politics(p, t, rng, chronicle, tick);
    farewell(p, t, rng, chronicle, tick);
    dareFeats(p, t, rng, chronicle, tick);
  }
  if (p.moon.rockets.length || p.moon.bases.length) dailyMoon(p, rng, chronicle, tick, day);
  // La fumée de toutes les villes finit dans le même ciel (voir climate/iceage.ts, qui fait le contraire).
  p.carbon = Math.max(0, p.carbon + (smoke / 1000) * 0.00007 - p.carbon * 0.00004 - Math.min(p.carbon, taken * SINK));
}
/** Ce qu'une usine à nettoyer le ciel lui reprend par jour : cinq d'entre elles effacent un degré en dix ans environ. */
const SINK = 0.00004;
/** Les degrés que la planète a gagnés. */
export const warmth = (p: { carbon: number }) => 1.6 * Math.log2(1 + p.carbon);

/** Ce que change tout ce qu'elle sait et tout ce qui tourne. */
export function effects(p: People, t: Tribe, tick: number): void {
  const m = t.modern, fx = m.fx, n = Math.max(1, t.population);
  for (const k of FX_IDS) fx[k] = 0;
  if (!bygone(t)) borrowed(t);
  if (!m.open) return;
  for (const id of TECH_IDS) {
    const u = m.known[id], g = TECHS[id].gives;
    if (!u || !g) continue;
    // Un tracteur sans essence fait un joli perchoir.
    const run = RUNS[id], fed = run ? 0.33 + 0.67 * Math.min(1, m.stock[run[0]] / Math.max(0.01, run[1] * n * u)) : 1;
    if (run) {
      const used = Math.min(m.stock[run[0]], run[1] * n * u);
      m.stock[run[0]] -= used;
      m.used[run[0]] = (m.used[run[0]] ?? 0) + used;
    }
    for (const k in g) fx[k as Fx] += g[k as Fx]! * u * fed;
  }
  for (const b of buildingsOf(p, t)) {
    const e = EDIFICES[b.works.id];
    if (b.built < 1 || !e.gives) continue;
    const reach = Math.min(1, (e.per * wideOf(t, b.works.id)) / n) * Math.min(1, b.works.run * 1.15) * edge(t, b.works.id);
    for (const k in e.gives) fx[k as Fx] += e.gives[k as Fx]! * reach;
  }
  // Tout ce monde derrière des guichets, des comptoirs et des écrans : la ville en vit mieux, et les caisses aussi.
  let desks = 0;
  for (const b of buildingsOf(p, t)) if (isService(b)) desks += b.works.men.reduce((a, c) => a + c, 0);
  fx.confort += 0.3 * (desks / n);
  fx.tresor += 0.5 * (desks / n);
  // Du lait et de la viande tous les jours : les enfants d'abord.
  const table = richTable(t);
  (fx.sante += 0.1 * table), (fx.confort += 0.06 * table);
  const wired = linesOf(p, t).filter((l) => l.built >= 1 && !l.cut);
  fx.transport += 0.08 * Math.min(4, wired.filter((l) => l.kind === 'rail' || l.kind === 'route').length);
  fx.nouvelles += 0.1 * Math.min(5, wired.filter((l) => l.kind === 'fil' || l.kind === 'fibre').length);
  const sick = p.blasts.length ? fallout(p, t, tick) : 0;
  if (sick) (fx.sante -= 0.4 * sick), (fx.champs -= 0.3 * sick);
  // Une crise : les commandes s'arrêtent, les caisses aussi.
  if (inSlump(t, tick)) (fx.industrie -= 0.3), (fx.tresor *= 0.4);
  // Ce que l'on a promis tous ensemble : on y perd un peu, et le ciel y gagne.
  if (m.told.includes('accord')) (fx.propre += 0.25), (fx.industrie -= 0.04);
  // Tout le monde chez soi : les ateliers aussi.
  if (m.ill >= 0 && t.shut) fx.industrie -= 0.4;
  if (m.aloft.length) moonGifts(p, t);
  applyProgram(t);
  applyRights(t);
  registered(t);
}

/** Des voitures partout, et personne n'a encore dit de quel côté rouler. */
function crossings(p: People, t: Tribe, members: number[], rng: Rng, chronicle: Chronicle, tick: number): void {
  const toll = (roadToll(t) * members.length) / 12;
  let n = Math.floor(toll) + (rng.chance(toll % 1) ? 1 : 0);
  for (; n > 0; n--) {
    const i = members[rng.int(members.length)];
    if (!p.alive[i] || p.age[i] < 3 || p.army[i] >= 0) continue;
    p.lostOnRoad.add(i);
    wrong(t, 'route', 0.12);
    if (p.tribes.some((o) => o.modern.told.includes('carrefour'))) continue;
    t.modern.told.push('carrefour');
    chronicle.add(tick, `${p.names[i]} traverse sans regarder, comme on l’a toujours fait à ${t.city || t.name}. Le conducteur descend, le chapeau à la main, et répète qu’il ne roulait pas vite. C’est la première fois que l’on meurt ainsi, et chacun comprend qu’il y en aura d’autres.`, t.id);
  }
}

function dayToDay(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, n = t.population, members = p.members[t.id] ?? [];
  t.silver += 0.02 * n * m.fx.tresor * (0.3 + t.market);
  // On ne se fâche pas d'être pauvre, mais de le redevenir. Et d'attendre devant une grille fermée.
  const idle = useOf(t, 'usine') > 0.2 && m.hands > 0 ? Math.max(0, 1 - m.places / m.hands) : 0;
  t.grudge = Math.max(0, Math.min(1, t.grudge + 0.05 * Math.max(0, m.usual - m.level) + 0.012 * idle + 0.004 * m.smog - 0.03 * Math.min(0.8, m.fx.ordre)));
  // Les égouts et l'eau courante.
  if (m.fx.hygiene > 0) t.filth *= 1 - 0.12 * Math.min(1, m.fx.hygiene);
  if (useOf(t, 'egouts') > 0.3) t.drains = Math.min(1, t.drains + 0.05 * useOf(t, 'egouts'));
  // L'école : on y apprend à lire en deux ans, tous ensemble.
  let seats = 0;
  for (const b of buildingsOf(p, t)) if (b.built >= 1 && b.works.id === 'ecole') seats += 70 * b.works.run;
  const read = p.know.writing;
  let kids = 0;
  for (const i of members) if (p.alive[i] && p.age[i] >= SCHOOL_AGE[0] && p.age[i] < SCHOOL_AGE[1]) kids++;
  // Tant qu'aucune loi ne le défend, les plus pauvres envoient les leurs à l'atelier, école ou pas.
  const mills = hiresMinors(t) && buildingsOf(p, t).some((b) => b.built >= 1 && MILLS.has(b.works.id));
  m.desks = seats > 0 && bygone(t) ? Math.min(mills ? 0.65 : 1, seats / Math.max(1, kids)) : 0;
  m.minors = mills ? Math.min(0.45, 0.6 * (1 - m.desks)) : 0;
  if (seats > 0) for (const i of members) if (seats > 0 && p.alive[i] && p.age[i] >= 7 && p.age[i] < 16) (seats--, (read[i] = Math.min(0.85, read[i] + 0.022 * (0.7 + 0.6 * p.curiosity[i]))));
  // Dans une ville qui lit des gazettes, quelques adultes s'y mettent aussi.
  if (m.fx.nouvelles > 0.2) for (const i of members) if (p.alive[i] && p.age[i] >= 16 && read[i] < KNOWS && rng.chance(0.01 * m.fx.nouvelles * p.curiosity[i])) read[i] = KNOWS + 0.05;
  // Le travail tue aussi.
  for (const i of members) {
    if (p.job[i] !== Job.Worker) continue;
    const r = workRisk(p, i, t);
    if (r && rng.chance(r / 12)) p.lostAtWork.add(i);
  }
  crossings(p, t, members, rng, chronicle, tick);
  rehouse(t);
}

/** Un rempart ne protège plus personne des obus, et il empêche la ville de respirer : on l'abat, et l'on garde les pierres. */
function pullDownWalls(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  if (!openTown(t) || t.wall <= 0 || t.besieged >= 0) return;
  if (!t.modern.told.includes('boulevards')) {
    const first = !p.tribes.some((o) => o.modern.told.includes('boulevards')), place = t.city || `la tribu ${t.name}`;
    t.modern.told.push('boulevards');
    if (t.wall > 0.4) chronicle.add(tick, first ? `Un obus passe aujourd’hui par-dessus n’importe quel mur, et les tramways, eux, ne passent pas dessous. ${place[0].toUpperCase()}${place.slice(1)} abat ses remparts. À leur place, un large boulevard planté d’arbres, où l’on vient le dimanche regarder passer les autres.` : `${place[0].toUpperCase()}${place.slice(1)} abat à son tour ses remparts, et plante des arbres à la place.`, t.id);
  }
  const down = Math.min(t.wall, 0.07);
  t.wall -= down;
  t.masonry = Math.min(t.masonry, t.wall);
  t.stone += down * 60;
  if (t.wall <= 0) t.bastions = false;
}

/** La part de la ville que chaque âge refait à son goût, au moins : des Lumières aux étoiles. Le reste est la vieille ville, et l'on y tient. */
const REBUILT = [0.18, 0.36, 0.52, 0.66, 0.76, 0.84];

/** Des immeubles à la place des maisons : la ville pousse en hauteur quand on sait faire et que l'on a de quoi. */
export function rehouse(t: Tribe): void {
  const m = t.modern, town = Math.max(0, Math.floor(t.homes));
  const goal = town * Math.max(REBUILT[Math.min(t.age, 16) - 11] ?? 0, Math.min(0.85, 0.9 * m.fx.logis + (useOf(t, 'manufacture') > 0.5 ? 0.12 : 0)));
  m.flats = Math.min(m.flats, town);
  if (m.flats >= goal || t.stone < 6) return;
  const many = Math.min(goal - m.flats, 0.4 + 0.006 * town * (1 + m.fx.batir));
  t.stone -= 3 * many;
  if (useOf(t, 'ciment') > 0.3) m.stock.ciment = Math.max(0, m.stock.ciment - 4 * many);
  m.flats += many;
}

/** Une ville qui a plus de places que de bras fait venir ceux des villages. */
function drawIn(p: People, t: Tribe, rng: Rng): void {
  const m = t.modern;
  if (useOf(t, 'usine') < 0.2 || m.staff > 0.92 * m.places || t.shelter < 0.8 || t.grain < 10 * t.population || t.pest) return;
  const from = p.tribes.filter((o) => o !== t && o.population > 70 && (o.overlord === t.id || o.overlord === t.overlord && t.overlord >= 0) && o.modern.level < m.level).concat(markets(p, t).map(([o]) => o).filter((o) => o.population > 90 && o.modern.level < m.level - 0.1));
  if (!from.length) return;
  const o = from[rng.int(from.length)];
  const who = (p.members[o.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] < 35 && p.job[i] === Job.None && p.army[i] < 0 && i !== o.chief && p.partner[i] < 0 && p.pregnantSince[i] < 0).sort((a, b) => p.curiosity[b] + p.drive[b] - p.curiosity[a] - p.drive[a]);
  for (const i of who.slice(0, 1 + Math.floor(t.population / 400))) if (rng.chance(0.5)) moveHome(p, i, o, t);
}

/** Ce qui va mal : la bourse, la rue, la mine, l'air. */
function trouble(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, place = t.city || `la tribu ${t.name}`, list = buildingsOf(p, t).filter((b) => b.built >= 1);
  const has = (id: string) => list.some((b) => b.works.id === id && b.works.run > 0.2);
  const once = (k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (m.told.push(k), true);

  if (has('bourse') && (m.slump < 0 || tick - m.slump > 12 * YEAR) && rng.chance(0.0035 * (1 + 2 * useOf(t, 'chaine')))) {
    const first = once('krach');
    m.slump = tick;
    let far = 0;
    for (const [o] of markets(p, t)) if (o.modern.open && (o.modern.slump < 0 || tick - o.modern.slump > 6 * YEAR) && rng.chance(0.3 + 0.4 * Math.min(1, o.modern.fx.nouvelles))) (o.modern.slump = tick), far++;
    t.silver *= 0.6;
    shake(t, 0.25);
    chronicle.add(tick, `${first ? `Tout le monde achetait parce que tout le monde achetait. Un jeudi, à ${place}, quelqu’un vend, puis tout le monde vend` : `Nouvelle panique à la bourse de ${place}`}. Le soir, des papiers qui valaient une maison servent à allumer le poêle.${far ? ` La crise gagne ${far > 1 ? `${far} autres villes` : 'une autre ville'} avant la fin du mois.` : ''} Les ateliers renvoient leur monde.`, t.id);
  }

  const works = list.filter((b) => EDIFICES[b.works.id].district === 'industrie' || b.works.id === 'mine');
  if (works.length >= 2 && useOf(t, 'usine') > 0.2 && (t.grudge > 0.35 || m.level < m.usual - 0.06) && rng.chance(0.03 + 0.05 * useOf(t, 'syndicats'))) {
    for (const b of works) b.works.hours = -0.6 * b.works.full * 330;
    const first = once('greve');
    t.grudge *= useOf(t, 'syndicats') > 0.3 ? 0.55 : 0.85;
    if (useOf(t, 'syndicats') > 0.3) m.level += 0.03;
    chronicle.add(tick, first ? `Un matin, le sifflet appelle, et personne ne vient. ${place[0].toUpperCase()}${place.slice(1)} connaît la première grève : trois semaines sans une fumée, des soupes dans la rue, et des patrons qui découvrent combien ils étaient à travailler pour eux.` : `Grève à ${place} : les machines s’arrêtent${useOf(t, 'syndicats') > 0.3 ? ', on discute, et les journées raccourcissent un peu' : ', la troupe disperse les grilles, et rien n’est réglé'}.`, t.id);
  }

  const mine = list.find((b) => b.works.id === 'mine' && b.works.run > 0.3);
  if (mine && rng.chance(0.0025 * (1 - 0.6 * useOf(t, 'syndicats')) * (1 - 0.5 * useOf(t, 'dynamo')))) {
    const at = p.monuments.indexOf(mine), down = (p.members[t.id] ?? []).filter((i) => p.job[i] === Job.Worker && p.bench[i] === at);
    const lost = down.filter(() => rng.chance(0.45));
    for (const i of lost) p.lostAtWork.add(i);
    if (lost.length) {
      mine.works.wear = Math.min(0.9, mine.works.wear + 0.4);
      t.grudge = Math.min(1, t.grudge + 0.1);
      chronicle.add(tick, `Un coup de grisou à la mine de ${place}. ${lost.length > 1 ? `${lost.length} mineurs ne remontent pas` : 'Un mineur ne remonte pas'}. Au dixième jour, on entend encore frapper sur un tuyau, ou bien on a voulu l’entendre.`, t.id);
    }
  }

  if (m.smog > 0.55 && rng.chance(0.012)) {
    const weak = (p.members[t.id] ?? []).filter((i) => p.alive[i] && (p.age[i] > 60 || p.age[i] < 4) && rng.chance(0.1));
    for (const i of weak) p.lostAtWork.delete(i), p.lostToSmoke.add(i);
    if (weak.length) chronicle.add(tick, once('smog') ? `Quatre jours sans vent. À ${place}, le brouillard est jaune et sent l’œuf ; on tient les murs pour avancer. Quand il se lève, ${weak.length} personnes sont mortes, et quelqu’un ose enfin accuser les cheminées.` : `Le brouillard des usines reste une semaine sur ${place}, et ${weak.length > 1 ? `${weak.length} personnes en meurent` : 'une personne en meurt'}.`, t.id);
  }

  const pile = list.find((b) => b.works.id === 'nucleaire' && b.works.run > 0.2);
  if (pile && rng.chance(0.0004 + 0.006 * Math.max(0, pile.works.wear - 0.35))) {
    pile.ruin = true;
    t.grudge = Math.min(1, t.grudge + 0.25);
    const at = p.monuments.indexOf(pile), there = (p.members[t.id] ?? []).filter((i) => p.job[i] === Job.Worker && p.bench[i] === at && rng.chance(0.6));
    for (const i of there) p.lostAtWork.add(i);
    chronicle.add(tick, `À une heure vingt-trois du matin, pendant un essai de sécurité, le réacteur de ${place} s’emballe. Les pompiers montent sur le toit sans savoir. On évacue pour trois jours, dit-on, et personne ne reviendra. Les arbres d’autour sont devenus roux.`, t.id);
  }
}

/** Elle a trop peu de monde pour faire tourner tout cela : on ferme, on oublie. */
function wane(p: People, t: Tribe): void {
  forget(t);
  for (const i of p.members[t.id] ?? []) if (p.job[i] === Job.Worker) (p.job[i] = Job.None), (p.craft[i] = 0), (p.bench[i] = -1);
  for (const b of buildingsOf(p, t)) (b.works.run = 0), b.works.men.fill(0), (b.works.wear = Math.min(1, b.works.wear + 0.02));
  effects(p, t, 0);
}

function abandon(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const left = buildingsOf(p, t);
  for (const b of left) (b.ruin = true), (b.works.run = 0);
  if (left.length > 2) chronicle.add(tick, `Plus une lumière à ${t.city || t.name}. La pluie entre dans les ateliers, un bouleau pousse sur le toit de ${EDIFICES[left[0].works.id].names[0]}, et les machines rouillent là où on les a laissées.`, t.id);
  t.modern.open = false;
  t.modern.cattle = 0;
}
