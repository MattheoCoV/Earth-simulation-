import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { remember } from '../society/diplomacy';
import { markets } from '../society/money';
import type { World } from '../world/world';
import { seaward } from './outport';
import { REACH } from './worldwide';
import { buildingsOf, eraSeen, useOf } from './state';
import { have, take } from './yards';

/**
 * Vivre aujourd'hui : ce qui arrive à un monde qui a tout, relié par les airs, et qui chauffe.
 *
 * Lois du monde :
 * - un virus nouveau naît sur un marché et prend l'avion. Il cherche les vieux. On peut fermer les portes, et cela coûte cher ; les laboratoires
 *   trouvent un vaccin d'autant plus vite qu'ils savent lire les gènes ;
 * - la chaleur tue en été ceux qui sont seuls au dernier étage, et la mer monte dans les ports : une digue se bâtit après, rarement avant ;
 * - on finit par signer quelque chose, tous ensemble ;
 * - et l'on part en voyage : une ville qui a gardé ses vieilles pierres vit aussi de ceux qui viennent les regarder.
 */
const YEAR = 360 * 24, MONTH = 30 * 24;

export interface Virus {
  name: string;
  born: number;
  from: number;
  /** Depuis quand on a un vaccin (-1 : on cherche). */
  cure: number;
  dead: number;
  /** Les villes où il est déjà passé. */
  been: number[];
}

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const once = (p: People, t: Tribe, k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (t.modern.told.push(k), true);
const flies = (t: Tribe) => t.modern.reach >= REACH.avion;

/** La planète entière, une fois par mois. */
export function monthlyWorld(p: People, heat: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const wide = p.tribes.filter((t) => t.population > 0 && flies(t));
  if (p.virus) vaccine(p, rng, chronicle, tick);
  else if (wide.length >= 2 && tick - p.virusAt > 15 * YEAR && rng.chance(0.006)) outbreak(p, rng, chronicle, tick);
  if (p.heatTold > 1 && heat < 0.5) {
    const t = wide.find((o) => o.modern.fx.puits > 0.3);
    if (t && once(p, t, 'ciel')) chronicle.add(tick, `Les hirondelles sont en retard, et les vieux de ${placeOf(t)} en pleurent de joie. La planète a rendu la moitié du degré qu’on lui avait pris. Au pied des ventilateurs, quelqu’un a peint : « Désolés. On range. »`, -1);
  }
  if (p.accord < 0 && heat > 0.9) {
    const green = p.tribes.filter((t) => t.population > 80 && useOf(t, 'ecologie') > 0.25);
    if (green.length < 2 || !rng.chance(0.03 * heat)) return;
    p.accord = tick;
    const host = green.reduce((a, b) => (a.modern.level > b.modern.level ? a : b));
    for (const A of green) {
      A.modern.told.push('accord');
      for (const B of green) if (A !== B) remember(A, B, 'accord', 0.15, 'nous avons promis la même chose pour le ciel', tick, 0.5);
    }
    chronicle.add(tick, `Deux semaines sans dormir à ${placeOf(host)}. À la dernière minute, quelqu’un remplace « devra » par « devrait », un marteau tombe, et des gens très sérieux se mettent à pleurer : ${green.length} peuples promettent ensemble de moins salir le ciel. C’est écrit. Il reste à le faire.`, host.id);
  }
}

function outbreak(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  const at = p.tribes.filter((t) => t.population > 60 && !t.shut && markets(p, t).some(([o]) => o.modern.open));
  if (!at.length) return;
  const t = at[rng.int(at.length)];
  p.virus = { name: `la grippe ${/^[AEIOUYÉÈ]/i.test(t.city || t.name) ? 'd’' : 'de '}${t.city || t.name}`, born: tick, from: t.id, cure: -1, dead: 0, been: [t.id] };
  t.modern.ill = tick;
  // Le marché peut être celui d'un village sans docteur : c'est alors une ville lointaine qui reçoit le flacon.
  const labs = p.tribes.filter((o) => o !== t && o.population > 0 && flies(o)), lab = labs.length ? labs.reduce((x, y) => (y.modern.level > x.modern.level ? y : x)) : null;
  const seen = eraSeen(t) >= 13 || !lab ? 'son médecin aussi. On regarde au microscope' : `la guérisseuse aussi. Un flacon part dans la paille, sur deux ânes puis dans un avion. À ${placeOf(lab)}, on regarde au microscope`;
  chronicle.add(tick, `Sur un marché de ${placeOf(t)}, un vendeur tousse. Dix jours plus tard, ${seen} une petite boule à piquants que personne n’a jamais vue, et l’on dit qu’il n’y a pas de quoi s’inquiéter.`, t.id);
}

/** Des laboratoires du monde entier sur le même problème. */
function vaccine(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  const v = p.virus!, months = (tick - v.born) / MONTH;
  if (v.cure < 0) {
    let work = 0, best: Tribe | null = null, top = 0;
    for (const t of p.tribes) {
      if (t.population <= 0 || useOf(t, 'antibiotiques') < 0.2) continue;
      const labs = buildingsOf(p, t).filter((b) => b.built >= 1 && b.works.id === 'recherche').length, k = labs * (0.02 + 0.09 * useOf(t, 'genome'));
      work += k;
      if (k > top) (top = k), (best = t);
    }
    if (months > 4 && best && rng.chance(Math.min(0.5, work))) {
      v.cure = tick;
      chronicle.add(tick, `À ${placeOf(best)}, une chercheuse que personne ne voulait financer regarde deux colonnes de chiffres, les refait, et appelle sa mère. Le vaccin marche. On l’envoie partout dans des caisses de glace.`, best.id);
    }
  }
  if (p.tribes.some((t) => t.population > 0 && t.modern.ill >= 0)) return;
  if (v.dead >= 3) {
    const t = p.tribes[v.from];
    chronicle.add(tick, `Un matin, plus personne ne compte les malades. ${cap(v.name)} est passée par ${v.been.length > 1 ? `${v.been.length} villes et villages` : 'une seule ville'} et a pris ${v.dead} personnes, presque toutes âgées. On se serre de nouveau la main, avec une petite hésitation.`, t.id);
  }
  p.virus = null;
  p.virusAt = tick;
}

/** Une ville des temps modernes, une fois par mois. */
export function monthlyCity(p: People, world: World, t: Tribe, heat: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (heat > 0.6) summer(p, world, t, heat, rng, chronicle, tick);
  if (heat > 1 && t.harbour >= 0 && !seaward(t)) surge(p, t, heat, rng, chronicle, tick);
  visitors(p, t, chronicle, tick);
}

/** Le virus chez elle, une fois par mois : même un village sans une seule machine peut l'attraper. */
export function flu(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, v = p.virus;
  if (m.ill < 0) return;
  const since = (tick - m.ill) / MONTH;
  if (!v || since > (t.shut ? 9 : 7)) return void (m.ill = -1);
  const jab = v.cure >= 0 && useOf(t, 'vaccin') > 0.2, k = (1 - 0.45 * Math.min(1, m.fx.sante)) * (t.shut ? 0.35 : 1) * (jab ? 0.12 : 1) * Math.min(1, 0.3 + 0.35 * since);
  let dead = 0;
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && p.army[i] < 0 && rng.chance((p.age[i] > 62 ? 0.03 : p.age[i] > 40 ? 0.0025 : 0.0003) * k)) p.lostToVirus.add(i), dead++;
  v.dead += dead;
  for (const [o, use] of markets(p, t)) if (o.modern.ill < 0 && !v.been.includes(o.id) && rng.chance(0.75 * Math.min(1, use) * (jab ? 0.2 : 1))) (o.modern.ill = tick), v.been.push(o.id);
  // Fermer, ou non : il faut des gazettes pour le savoir, de quoi vivre portes closes, et des gens qui se croient les uns les autres.
  if (!jab && since >= 1 && since < 5 && m.fx.nouvelles > 0.3 && (t.shut || rng.chance((t.rule === 'chef' ? 0.35 : 0.5) * (1 - t.grudge)))) {
    const fresh = !t.shut;
    t.shut = 31;
    t.grudge = Math.min(1, t.grudge + 0.02);
    if (fresh && t.population > 200) chronicle.add(tick, once(p, t, 'confinement')
      ? `Les rues de ${placeOf(t)} sont vides. On ne sort qu’avec un papier que l’on s’est signé soi-même. À huit heures, tout le monde se met à la fenêtre et applaudit, sans trop savoir si c’est pour les infirmières ou pour entendre les autres.`
      : `${cap(placeOf(t))} ferme ses portes à son tour, et chacun reste chez soi.`, t.id);
  }
}

function summer(p: People, world: World, t: Tribe, heat: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  // Le milieu de l'été, de ce côté-ci de l'équateur.
  const month = Math.floor((tick % YEAR) / MONTH), north = t.campY < world.height / 2;
  if (month !== (north ? 4 : 10) || !rng.chance(0.3 * (heat - 0.5))) return;
  const m = t.modern, cool = useOf(t, 'menager') * (m.load > 0 ? Math.min(1, m.power / m.load) : 0);
  const k = 0.05 * Math.min(1.5, heat) * (1 - 0.5 * Math.min(1, m.fx.sante)) * (1 - 0.6 * cool);
  let dead = 0;
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && (p.age[i] > 66 || p.age[i] < 1) && rng.chance(k)) p.lostToHeat.add(i), dead++;
  t.grain *= 0.94;
  if (dead < 2) return;
  // (Quand chaque été est trop chaud, on finit par ne plus le dire tous les ans. C'est peut-être le pire.)
  const first = once(p, t, 'canicule');
  if (!first && dead < 6 && chronicle.events.some((e) => e.tribe === t.id && tick - e.tick < 5 * YEAR && /été trop chaud|sans un souffle/.test(e.text))) return;
  chronicle.add(tick, first
    ? `Quinze nuits sans un souffle à ${placeOf(t)}. Les volets restent fermés, les fontaines sont pleines d’enfants, et au dernier étage des gens âgés n’ouvrent plus à personne. ${dead} ne rouvriront pas. En septembre, chacun demande à son voisin comment il s’appelle.`
    : `Encore un été trop chaud à ${placeOf(t)} : ${dead} personnes âgées n’en voient pas la fin, et le blé grille sur pied.`, t.id);
}

function surge(p: People, t: Tribe, heat: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (m.told.includes('digue')) return;
  if (m.told.includes('inondation')) {
    // On la bâtit après.
    const need = 30 + 0.05 * t.population;
    if (useOf(t, 'beton') < 0.2 || have(t, 'ciment') < need) return;
    take(t, 'ciment', need);
    m.told.push('digue');
    chronicle.add(tick, `${cap(placeOf(t))} ferme la dernière porte de sa digue : onze ans de disputes, un mur de béton le long de la mer, et une promenade dessus, pour que cela serve aussi quand il fait beau.`, t.id);
    return;
  }
  if (!rng.chance(0.008 * heat)) return;
  m.told.push('inondation');
  const hit = buildingsOf(p, t).filter((b) => b.built >= 1).sort(() => rng.next() - 0.5).slice(0, 3);
  for (const b of hit) b.works.wear = Math.min(0.95, b.works.wear + 0.35);
  t.homes *= 0.96;
  t.grain *= 0.85;
  t.grudge = Math.min(1, t.grudge + 0.05);
  chronicle.add(tick, `Une grande marée, du vent, et la mer n’attend pas à la porte : à ${placeOf(t)}, elle entre dans les caves, puis dans les rues, puis dans les lits. On circule trois jours en barque entre les immeubles. Les vieux disent qu’on n’avait jamais vu cela. Les savants disent qu’on le reverra.`, t.id);
}

/** Ceux qui viennent voir : il faut de quoi venir, de quoi payer, et quelque chose à regarder. */
function visitors(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  m.guests = 0;
  if (t.atWar.length || t.shut || m.fx.transport < 0.3) return;
  let sights = 0;
  for (const s of p.monuments) if (s.tribe === t.id && !s.works && !s.ruin && s.built >= 1) sights++;
  const draw = Math.min(1, sights / 9);
  if (!draw) return;
  for (const [o, use] of markets(p, t)) {
    if (!o.modern.open || o.modern.level < 0.45 || o.modern.ill >= 0) continue;
    const many = 0.05 * o.population * Math.min(1.4, o.modern.level) * Math.min(1, use) * draw * (flies(o) || flies(t) ? 1 : 0.4), pay = Math.min(0.02 * Math.max(0, o.silver), 0.25 * many);
    o.silver -= pay;
    t.silver += pay;
    m.guests += many;
  }
  if (m.guests > 25 && once(p, t, 'touristes')) chronicle.add(tick, `Des autocars s’arrêtent devant les vieilles pierres de ${placeOf(t)}. Des gens en descendent, regardent en l’air, tournent le dos à ce qu’ils sont venus voir, sourient à une petite machine, et remontent. Le soir, le marchand de cartes postales a gagné plus que son père en un an.`, t.id);
}
