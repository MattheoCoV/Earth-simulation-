import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import { allied, atWar, declareWar, remember } from '../society/diplomacy';
import { honor } from '../society/prestige';
import { moveHome, sameRealm } from '../society/realm';
import { firepower } from './army';
import { bold } from './needs';
import { useOf } from './state';

/**
 * Rattraper les autres.
 *
 * Lois du monde :
 * - le dernier venu a un avantage : la machine existe déjà, il y a des plans, et des gens à embaucher qui l'ont montée ailleurs.
 *   Plus l'écart est grand, plus on copie vite, si l'on accepte de copier ;
 * - pour apprendre, on envoie des jeunes gens. Ils partent vraiment, vivent là-bas trois ans, et tous ne rentrent pas ;
 * - celui qui a des navires de fer n'attend pas toujours qu'on lui ouvre. Un traité signé sous les canons enrichit l'un, étouffe
 *   les ateliers de l'autre, et lui apprend quand même beaucoup de choses. Un jour, il le déchire.
 */
const YEAR = 360 * 24;

/** Des étudiants partis chez les autres : où, qui, et quand ils doivent rentrer. */
export interface Mission {
  to: number;
  who: number[];
  back: number;
}
/** Un traité que l'on n'a pas voulu : à qui l'on a dû ouvrir son port, et depuis quand. */
export interface Grip {
  by: number;
  since: number;
}

/** Combien il est plus facile de copier ce qui est vieux ailleurs, d'après l'âge du plus avancé que l'on fréquente. */
export const latecomer = (gap: number) => 1 + 0.45 * Math.max(0, Math.min(6, gap));
/** Ceux qui rentrent, et les ingénieurs que l'on paie, traduisent les plans. */
export const tutored = (t: Tribe, tick: number) => (tick < t.modern.tutor ? 1.5 : 1);

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const once = (p: People, t: Tribe, k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (t.modern.told.push(k), true);

/** Une fois par mois, pour une ville qui n'est pas en tête (`teachers` : de qui elle peut apprendre, voir research.ts). */
export function abroad(p: People, t: Tribe, teachers: [Tribe, number][], rng: Rng, chronicle: Chronicle, tick: number): void {
  comeBack(p, t, rng, chronicle, tick);
  // Les ingénieurs étrangers se paient, et ils partent quand on ne paie plus.
  const m = t.modern;
  if (tick < m.tutor && !m.grip) {
    const wage = 0.008 * t.population;
    if (t.silver > wage) t.silver -= wage;
    else m.tutor = tick;
  }
  yoke(p, t, rng, chronicle, tick);
  sendOff(p, t, teachers, rng, chronicle, tick);
}

function sendOff(p: People, t: Tribe, teachers: [Tribe, number][], rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (m.mission || tick - m.sent < 9 * YEAR || t.population < 150 || t.silver < 0.6 * t.population || t.besieged >= 0 || t.pest || t.scarce > 0.5) return;
  const host = teachers.filter(([o]) => o.age >= t.age + 2 && !atWar(t, o) && !o.pest && o.besieged < 0).sort((a, b) => b[0].age * (0.5 + b[1]) - a[0].age * (0.5 + a[1]))[0]?.[0];
  // Un pays qui se méfie des nouveautés attend longtemps, sauf si on l'a déjà forcé une fois.
  if (!host || !rng.chance(0.004 + 0.035 * bold(t) ** 2 + (m.grip ? 0.03 : 0))) return;
  const ready = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] < 28 && p.partner[i] < 0 && p.army[i] < 0 && p.pregnantSince[i] < 0 && i !== t.chief && p.health[i] > 0.5);
  const wish = (i: number) => p.curiosity[i] + 0.8 * Math.min(1, p.know.writing[i] / KNOWS) + 0.2 * p.drive[i];
  const who = ready.sort((a, b) => wish(b) - wish(a)).slice(0, Math.min(9, 3 + Math.floor(t.population / 200)));
  if (who.length < 3) return;
  const fee = 0.3 * t.population;
  t.silver -= fee;
  host.silver += fee;
  for (const i of who) moveHome(p, i, t, host);
  m.mission = { to: host.id, who, back: tick + 3 * YEAR + rng.int(YEAR / 2) };
  m.sent = tick;
  chronicle.add(tick, once(p, t, 'mission')
    ? `À ${placeOf(t)}, on en a assez d’être les derniers à savoir. ${who.length} jeunes gens, ${p.names[who[0]]} en tête, partent pour ${placeOf(host)} avec une seule consigne : tout regarder, tout noter, et rentrer. Le jour du départ, les mères sont sur le quai, et personne ne sait quel chapeau il faut porter là-bas.`
    : `${placeOf(t) === t.city ? t.city : cap(placeOf(t))} envoie ${who.length} jeunes gens étudier à ${placeOf(host)}, pour trois ans.`, t.id);
}

function comeBack(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern, trip = m.mission;
  if (!trip) return;
  const host = p.tribes[trip.to], early = host.population <= 0 || atWar(t, host);
  if (tick < trip.back && !early) return;
  m.mission = null;
  const alive = trip.who.filter((i) => p.alive[i] && p.tribe[i] === host.id);
  // Trois ans, à vingt ans, c'est long : on s'y est parfois marié.
  const home = alive.filter((i) => p.partner[i] < 0 && p.army[i] < 0 && i !== host.chief && p.pregnantSince[i] < 0 && (early || rng.chance(0.92)));
  const stay = alive.length - home.length;
  for (const i of home) {
    moveHome(p, i, host, t);
    p.know.writing[i] = Math.max(p.know.writing[i], KNOWS + 0.3);
    honor(p, i, 0.4, `a étudié à ${placeOf(host)}`);
  }
  if (!home.length) {
    if (alive.length) chronicle.add(tick, `Des jeunes gens que ${placeOf(t)} avait envoyés étudier à ${placeOf(host)}, aucun n’est rentré. Ils écrivent, disent-ils, dès qu’ils ont un moment.`, t.id);
    return;
  }
  m.tutor = tick + Math.round((14 * YEAR * home.length) / trip.who.length);
  // Ce qu'ils racontent ne plaît pas à tout le monde.
  const shock = bold(t) < 0.45;
  if (shock) t.grudge = Math.min(1, t.grudge + 0.06);
  chronicle.add(tick, `${early ? `La guerre les chasse de ${placeOf(host)} avant la fin` : `Trois ans ont passé`} : ${home.length > 1 ? `${home.length} des étudiants de ${placeOf(t)} rentrent` : `un étudiant de ${placeOf(t)} rentre`}, avec des malles de plans${stay ? `. ${stay > 1 ? `${stay} autres se sont mariés là-bas` : 'Un autre s’est marié là-bas'}` : ''}. ${shock ? 'Ils ne s’habillent plus comme leurs parents, et leurs parents ne leur répondent plus.' : `${p.names[home[0]]} demande un terrain, des briques et cent ouvriers, et on les lui donne.`}`, t.id);
}

/** Un pays fort et des navires de fer, un port fermé en face. */
function yoke(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (m.grip) {
    const by = p.tribes[m.grip.by], years = (tick - m.grip.since) / YEAR;
    // Les cotonnades arrivent moins cher que ce que l'on file ici : l'argent part, et les métiers s'arrêtent.
    const toll = Math.min(t.silver, 0.006 * t.silver + 0.004 * t.population);
    t.silver -= toll;
    by.silver += toll;
    t.grudge = Math.min(1, t.grudge + 0.006);
    m.fx.industrie -= 0.15;
    const free = by.population <= 0 || t.age >= by.age - 1 || sameRealm(p, t, by), strong = firepower(t) * t.population > 0.6 * firepower(by) * by.population || (by.atWar.length > 0 && t.grudge > 0.3);
    if (!free && !(years > 4 && strong && rng.chance(0.04))) return;
    m.grip = null;
    if (by.population <= 0 || sameRealm(p, t, by)) return;
    t.grudge *= 0.5;
    remember(by, t, 'traité', -0.3, 'ils ont déchiré le traité', tick, 0.6);
    chronicle.add(tick, `Après ${Math.max(1, Math.round(years))} ans, ${placeOf(t)} déchire le traité que ${placeOf(by)} lui avait fait signer sous ses canons. Les douaniers étrangers font leurs valises, et l’on danse sur le quai jusqu’au matin.`, t.id);
    return;
  }
  if (t.harbour < 0 || t.population < 90 || t.overlord >= 0 || t.atWar.length || t.age >= 12 || tick - m.sent < 4 * YEAR) return;
  const by = p.tribes.find((A) => A !== t && A.population > 1.2 * t.population && A.age >= Math.max(12, t.age + 3) && A.age <= 14 && A.harbour >= 0 && useOf(A, 'bateauvapeur') > 0.4 && t.relations[A.id] !== undefined
    && !allied(A, t) && !sameRealm(p, A, t) && !A.atWar.length && A.rule !== 'citoyens');
  if (!by || !rng.chance(0.006)) return;
  const [A, B] = [cap(placeOf(by)), placeOf(t)];
  if (bold(t) > 0.62 && firepower(t) * t.population > 0.3 * firepower(by) * by.population) {
    remember(by, t, 'port', -0.4, 'ils ont tiré sur nos navires', tick, 0.8);
    chronicle.add(tick, `Quatre navires noirs, sans voiles, jettent l’ancre devant ${B}. ${A} demande que l’on ouvre le port à ses marchands. On lui répond avec les vieux canons de la citadelle.`, t.id);
    declareWar(p, by, t, leaderOf(p, by), ['ils ont tiré sur nos navires', 'leur port reste fermé'], p.tribes.filter((o) => o.population > 0), chronicle, tick, '', 'tribut');
    return;
  }
  m.grip = { by: by.id, since: tick };
  remember(t, by, 'traité', -0.5, 'ils nous ont fait signer sous leurs canons', tick, 1.2);
  chronicle.add(tick, once(p, t, 'canonniere')
    ? `Un matin, quatre navires noirs, sans voiles et crachant de la fumée, jettent l’ancre devant ${B}. ${A} demande poliment que l’on ouvre le port à ses marchands, et laisse ses canons tournés vers les maisons pendant que l’on réfléchit. On signe. Le traité est en deux langues, et ne dit pas la même chose dans les deux.`
    : `Les navires de fer de ${placeOf(by)} mouillent devant ${B}, canons découverts. ${cap(B)} ouvre son port, et ses douanes ne lui appartiennent plus.`, t.id);
}
