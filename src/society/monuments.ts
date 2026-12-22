import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { SKILLS, skill } from '../mind/learning';
import { waterways } from '../world/waterways';
import type { World } from '../world/world';
import { witness } from './beliefs';
import { isVillage } from './cohesion';
import type { Culture } from './culture';
import { faithName, mainFaith } from './faith';
import { title } from './polity';
import { honor } from './prestige';
import { Job, countJob } from './trades';

/**
 * Monuments et merveilles.
 *
 * Loi du monde : une cité qui a du grain et des bras de trop les dépense dans ce qui compte pour elle. Ce qu'elle bâtit dit qui elle est :
 * un roi veut une tombe qui dure plus que lui, des prêtres une montagne pour leur dieu, des marins un feu que l'on voit du large,
 * des citoyens un lieu où se voir tous, des scribes une maison pour tout ce qui est écrit.
 * Il faut des années de travail, du grain pour nourrir ceux qui portent les pierres, et la patience de ceux qui paient.
 * Quand la cité meurt, le monument reste. Ceux qui passent plus tard se demandent qui l'a bâti.
 */
export type MonumentKind = 'tombeau' | 'montagne' | 'phare' | 'theatre' | 'bibliotheque';

export interface Monument {
  kind: MonumentKind;
  tribe: number;
  x: number;
  y: number;
  /** Ce qui en est bâti (0..1), début et fin du chantier. */
  built: number;
  began: number;
  done: number;
  /** « le tombeau de Tolwan », et la personne pour qui il est fait (-1 : personne). */
  name: string;
  who: number;
  culture: Culture;
  /** Personne n'avait encore rien bâti de tel : c'est une merveille du monde. */
  wonder: boolean;
  /** La personne pour qui il est fait y repose. */
  closed: boolean;
  /** La cité n'est plus là : une ruine. */
  ruin: boolean;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'une heure de travail ajoute, et ce qu'elle coûte en grain. */
const PER_HOUR = 0.0000015;
const GRAIN_PER_HOUR = 0.003;
/** Une cité n'en bâtit pas plus de tant. */
const MOST = 3;

export function freshMonuments() {
  return {
    /** Numéro du chantier en cours (-1 : aucun), et la dernière fois qu'on a commencé ou fini. */
    work: -1,
    workAt: -1e9,
  };
}

export const monumentsOf = (p: People, t: Tribe) => p.monuments.filter((m) => m.tribe === t.id && !m.ruin);
const has = (p: People, t: Tribe, kind: MonumentKind) => p.monuments.some((m) => m.tribe === t.id && m.kind === kind && m.built >= 1 && !m.ruin);
/** Un feu en haut d'une tour : moins de navires se perdent. */
export const lighthouse = (p: People, t: Tribe) => has(p, t, 'phare');

/** Le chantier attend-il des bras ? Pas en temps de guerre, ni quand le grain manque. */
export const building = (t: Tribe) => t.work >= 0 && !t.atWar.length && t.besieged < 0 && t.grain > 12 * t.population;

/** Une heure à tirer des pierres. */
export function raiseMonument(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = p.monuments[t.work];
  if (!m) return;
  m.built = Math.min(1, m.built + PER_HOUR);
  t.grain = Math.max(0, t.grain - GRAIN_PER_HOUR);
  if (m.built < 1) return;
  t.work = -1;
  t.workAt = m.done = tick;
  m.wonder = !p.monuments.some((o) => o !== m && o.kind === m.kind && o.done > 0);
  const years = Math.max(1, Math.round((tick - m.began) / YEAR));
  const chief = leaderOf(p, t);
  if (chief >= 0) honor(p, chief, m.wonder ? 1 : 0.5, `a achevé ${m.name}`);
  if (m.kind === 'montagne' || m.kind === 'tombeau') witness(t, m.kind === 'tombeau' ? 'ancetres' : t.beliefs[0]?.kind ?? 'ancetres', 2);
  chronicle.add(tick, `Après ${years} an${years > 1 ? 's' : ''} de travail, ${t.city || `la tribu ${t.name}`} achève ${m.name}. ${m.wonder ? `Personne n'avait jamais rien bâti de tel : on fera la route pour voir cette merveille.` : LOOK[m.kind]}`, t.id);
}

const LOOK: Record<MonumentKind, string> = {
  tombeau: 'On le voit à une journée de marche.',
  montagne: 'De là-haut, les prêtres parlent au ciel.',
  phare: 'Les marins voient son feu bien avant la côte.',
  theatre: 'Toute la cité tient sur ses gradins.',
  bibliotheque: "On y garde tout ce que les anciens ont écrit.",
};

/** Ce qui compte pour cette cité, et le nom de ce qu'elle veut bâtir. */
function wish(p: People, t: Tribe): { kind: MonumentKind; name: string; why: string; who: number }[] {
  const out: { kind: MonumentKind; name: string; why: string; who: number }[] = [];
  const mine = monumentsOf(p, t), chief = leaderOf(p, t), place = t.city;
  const not = (k: MonumentKind) => !mine.some((m) => m.kind === k);
  if (t.rule === 'chef' && chief >= 0 && t.levy > 0 && (t.kingdom || t.dynasty > 0 || t.empire) && !mine.some((m) => m.kind === 'tombeau' && m.who === chief))
    out.push({ kind: 'tombeau', who: chief, name: `le tombeau de ${p.names[chief]}`, why: `${title(p, t)} veut une demeure où l'on se souviendra toujours de ${p.sex[chief] ? 'lui' : 'elle'}` });
  const faith = mainFaith(t);
  if (faith >= 0 && not('montagne') && countJob(p, t, Job.Priest) >= 2) {
    const f = p.faiths[faith];
    out.push({ kind: 'montagne', who: -1, name: f.form === 'dieu' ? `la montagne de ${f.name}` : `le grand sanctuaire de ${f.name}`, why: `Pour ${faithName(f)}, un temple ne suffit plus` });
  }
  if (t.port >= 1 && t.ships >= 3 && not('phare')) out.push({ kind: 'phare', who: -1, name: `le phare de ${place}`, why: `Trop de navires se perdent en cherchant la côte` });
  if (t.rule !== 'chef' && not('theatre')) out.push({ kind: 'theatre', who: -1, name: `le théâtre de ${place}`, why: `Ceux qui décident ensemble veulent un lieu où se voir tous` });
  if (countJob(p, t, Job.Scribe) >= 4 && t.laws.length > 0 && not('bibliotheque')) out.push({ kind: 'bibliotheque', who: -1, name: `la bibliothèque de ${place}`, why: `Les tablettes s'entassent, et personne ne les a toutes lues` });
  return out;
}

/** Un terrain sec hors les murs, au sud-ouest ou à l'ouest, à l'écart des autres monuments. */
function ground(p: People, world: World, t: Tribe): [number, number] | null {
  const waters = waterways(world);
  // Pas sur le chemin d'un voisin, qui part de la porte du sud.
  const paths = Object.keys(t.roads).map((id) => p.tribes[Number(id)]).filter((o) => o?.population > 0);
  const onPath = (x: number, y: number) =>
    paths.some((o) => {
      const gx = t.campX, gy = t.campY + t.reach * 0.86;
      let dx = o.campX - gx;
      dx -= Math.round(dx / world.width) * world.width;
      const dy = o.campY - gy, k = Math.max(0, Math.min(1, ((x - gx) * dx + (y - gy) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - gx - k * dx, y - gy - k * dy) < 0.3;
    });
  // Assez loin pour que la ville puisse encore grandir.
  const near = Math.max(1, t.reach + 0.45);
  for (const far of [near, near + 0.25])
    for (const a of [2.5, 3.1, 3.7, 2.2, 4.3]) {
      const x = t.campX + Math.cos(a) * far, y = t.campY + Math.sin(a) * far * 0.86;
      if (y < 1 || y > world.height - 1 || waters.isWet(x, y, 0.16) || onPath(x, y)) continue;
      if (p.monuments.some((m) => Math.hypot(m.x - x, m.y - y) < 0.4)) continue;
      return [(x + world.width) % world.width, y];
    }
  return null;
}

/** Une fois par jour : commencer, profiter de ce qui est bâti, et laisser des ruines. */
export function dailyMonuments(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const m of p.monuments) {
    const t = p.tribes[m.tribe];
    if (m.who >= 0 && !m.closed && m.built >= 1 && !p.alive[m.who]) {
      m.closed = true;
      witness(t, 'ancetres', 1);
      if (!m.ruin) chronicle.add(tick, `On porte ${p.names[m.who]} dans son tombeau, avec ses armes et du grain pour la route. L'entrée est murée.`, t.id);
    }
    if (m.ruin || (t.population > 0 && isVillage(t))) continue;
    m.ruin = true;
    t.work = -1;
    if (m.built > 0.3) chronicle.add(tick, `Plus personne ne vit au pied ${of(m.name)}. L'herbe pousse entre les pierres, mais elles tiennent debout.`, t.id);
  }
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t) || (day + t.id * 19) % 30) continue;
    benefits(p, t, rng);
    if (t.work >= 0) {
      // Porter des pierres pour un autre finit par lasser.
      if (t.rule === 'chef' && building(t)) t.grudge = Math.min(1, t.grudge + 0.006);
      continue;
    }
    if (!t.city || t.hall < 0.9 || t.population < 140 || t.grain < 25 * t.population || t.atWar.length || t.besieged >= 0 || tick - t.workAt < 15 * YEAR || monumentsOf(p, t).length >= MOST || !rng.chance(0.03)) continue;
    const wishes = wish(p, t);
    const spot = wishes.length ? ground(p, world, t) : null;
    if (!spot) continue;
    const w = wishes[rng.int(wishes.length)];
    t.work = p.monuments.length;
    t.workAt = tick;
    p.monuments.push({ kind: w.kind, tribe: t.id, x: spot[0], y: spot[1], built: 0, began: tick, done: 0, name: w.name, who: w.who, culture: { ...t.culture }, wonder: false, closed: false, ruin: false });
    chronicle.add(tick, `${w.why}. On apporte les premières pierres ${of(w.name)} : il faudra des années.`, t.id);
  }
}

/** « du tombeau », « de la bibliothèque ». */
export const of = (name: string) => (name.startsWith('le ') ? `du ${name.slice(3)}` : `de ${name}`);

function benefits(p: People, t: Tribe, rng: Rng): void {
  for (const m of monumentsOf(p, t)) {
    if (m.built < 1) continue;
    // On vient voir une merveille de loin, et l'on paie son repas.
    if (m.wonder) t.silver += 0.02 * t.population * (0.3 + t.market);
    if (m.kind === 'theatre') for (const i of p.members[t.id] ?? []) (p.loneliness[i] *= 0.5), (p.boredom[i] *= 0.5);
    if (m.kind === 'bibliotheque') {
      // Ce qui est écrit ne meurt pas avec celui qui savait : un curieux le retrouve.
      const list = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] > 12 && p.know.writing[i] > 0.3);
      if (!list.length) continue;
      const i = list[rng.int(list.length)];
      const lost = SKILLS.filter((s) => skill(p, s)[i] < 0.4 && t.found.includes(s as never));
      if (lost.length) skill(p, lost[rng.int(lost.length)])[i] = 0.6;
    }
  }
}
