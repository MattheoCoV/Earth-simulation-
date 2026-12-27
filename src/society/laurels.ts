import type { People, Tribe } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../modern/concert';
import { bygone } from '../modern/state';
import { strength } from './diplomacy';
import { vassalHelp } from './realm';
import { countJob, Job } from './trades';

/**
 * Les trois couronnes : la ville la plus riche du monde, la plus forte, la plus savante.
 *
 * Lois du monde :
 * - personne ne les donne. Dès qu'il y a trois villes, les voyageurs comparent, et finissent par être d'accord ;
 * - une réputation a un an de retard : il faut dépasser nettement la première, et longtemps, pour que les gens changent d'avis ;
 * - une couronne sert à quelque chose. On vient chercher fortune chez la plus riche, on obéit plus volontiers à la plus forte, on étudie mieux chez la plus savante ;
 * - et elle se paie : celle qui la porte a derrière elle une rivale qui compte les mois (voir causesOf, dans modern/concert.ts) ;
 * - il arrive qu'une seule ville porte les trois. Plus tard, on donne son nom à ce temps-là.
 */
export const LAUREL_IDS = ['or', 'fer', 'livre'] as const;
export type LaurelId = (typeof LAUREL_IDS)[number];

/** Un règne : quelle ville, depuis quand, jusqu'à quand (-1 : il dure encore). */
export interface Reign {
  by: number;
  from: number;
  to: number;
}
interface Crown {
  /** Qui la porte (-1 : personne) et depuis quand ; qui la talonne, et depuis combien de mois. */
  by: number;
  since: number;
  rival: number;
  months: number;
  past: Reign[];
}
const nobody = (): Crown => ({ by: -1, since: -1, rival: -1, months: 0, past: [] });
export const freshLaurels = () => ({ crowns: { or: nobody(), fer: nobody(), livre: nobody() } as Record<LaurelId, Crown>, centuries: [] as Reign[] });
export type Laurels = ReturnType<typeof freshLaurels>;

interface Facts {
  /** « la plus riche ». */
  name: string;
  /** Ce qu'elle y gagne, dans la fiche. */
  gives: string;
  /** Ce que l'on compare, ce qu'il faut au moins pour que l'on en parle, et de combien il faut dépasser la première. */
  score: (p: People, t: Tribe) => number;
  floor: number;
  lead: number;
  first: (c: string) => string;
  /** Elle passe de `f` à `c` après `n` ans : avant les machines, puis après. */
  taken: ((c: string, f: string, n: string) => string)[];
  late: ((c: string, f: string, n: string) => string)[];
  /** La ville qui la portait n'existe plus. */
  heir: (c: string) => string;
}

export const LAURELS: Record<LaurelId, Facts> = {
  or: {
    name: 'la plus riche', gives: 'chaque étal y rapporte un septième de plus, et l’on vient de loin y chercher fortune',
    score: (_, t) => t.silver, floor: 150, lead: 1.25,
    first: (c) => `On raconte que les coffres de ${c} ferment à trois clefs, et que les trois gardiens ne se parlent plus. Personne ne les a vus, et tout le monde est d’accord : c’est la ville la plus riche du monde.`,
    taken: [
      (c, f, n) => `Sans se donner le mot, les marchands ont changé de route : on veut maintenant être payé comme à ${c}. La ville la plus riche du monde était ${f}, depuis ${n}. Elle l’apprend par le prix du poivre.`,
      (c, f) => `À ${f}, les changeurs rangent leurs balances un peu plus tôt le soir. Quand on a quelque chose de cher à vendre, c’est à ${c} que l’on va : il n’y a pas plus riche au monde.`,
      (c, f, n) => `Le plus gros marchand de ${f} marie sa fille à ${c}, et l’on comprend que ce n’est pas par amour. Pendant ${n}, la ville la plus riche du monde a été l’autre.`,
    ],
    late: [
      (c, f, n) => `Les journaux publient le classement : ${c} est maintenant la ville la plus riche du monde. À ${f}, première depuis ${n}, la nouvelle est en page sept, sous la météo.`,
      (c, f) => `Une banque de ${f} ouvre un petit bureau à ${c}, puis y installe son directeur, puis son coffre. La ville la plus riche du monde a changé, et cela s’est fait en trois déménagements.`,
      (c, f) => `On ne dit plus « riche comme à ${f} », mais « riche comme à ${c} ». Les dictionnaires suivront.`,
    ],
    heir: (c) => `Il fallait bien que quelqu’un prenne la place. Les marchands se sont tournés vers ${c}, qui est maintenant la ville la plus riche du monde, et fait semblant d’être surprise.`,
  },
  fer: {
    name: 'la plus forte', gives: 'ceux qui lui obéissent se révoltent moins volontiers',
    score: (p, t) => (t.overlord < 0 ? strength(p, t) + vassalHelp(p, t) : 0), floor: 80, lead: 1.15,
    first: (c) => `Quand deux villes se disputent, elles finissent toujours par la même phrase : « Et que dira ${c} ? » C’est à cela que l’on reconnaît la ville la plus forte du monde.`,
    taken: [
      (c, f) => `On ne baisse plus la voix en parlant de ${f}, mais en parlant de ${c}. Personne n’a livré bataille pour cela : il a suffi de compter les lances. C’est elle, à présent, la ville la plus forte du monde.`,
      (c, f, n) => `Les envoyés des petits royaumes passent d’abord à ${c}, puis à ${f}, s’il leur reste un cadeau. Pendant ${n}, c’était l’inverse.`,
      (c, f) => `Un capitaine de ${f} revient de ${c} et demande à parler au chef sans témoin. Le lendemain, on double la garde. La ville la plus forte du monde n’est plus celle que l’on croyait.`,
    ],
    late: [
      (c, f) => `Au grand défilé de ${c}, les invités étrangers ont compté les canons, puis recompté. Le soir même, ils écrivent tous la même lettre : ${f} n’est plus la ville la plus forte du monde.`,
      (c, f, n) => `${f} a gardé ses beaux uniformes, et ${c} a eu le reste. Après ${n}, les états-majors du monde entier refont leurs cartes dans la semaine.`,
      (c, f) => `Aux grandes conférences, on attendait ${f} pour commencer. Aujourd’hui on a commencé sans elle, et l’on a attendu ${c}. La plus forte, c’est celle que l’on attend.`,
    ],
    heir: (c) => `Les voisins de ${c} ont regardé autour d’eux, et n’ont trouvé personne de plus fort. Ils ont poussé un soupir, puis préparé des cadeaux.`,
  },
  livre: {
    name: 'la plus savante', gives: 'on y trouve et l’on y invente un dixième plus vite',
    score: (p, t) => t.found.length + Object.values(t.modern.known).reduce((s, v) => s + (v ?? 0), 0) + 0.5 * countJob(p, t, Job.Scholar) + 2 * t.modern.fx.savoir, floor: 24, lead: 1.04,
    first: (c) => `Quand deux savants ne sont pas d’accord, ils écrivent à ${c}. La réponse met des mois, et donne tort aux deux. On dit que c’est la ville la plus savante du monde.`,
    taken: [
      (c, f) => `Un jeune homme de ${f} demande la permission de partir étudier à ${c}. Son maître la refuse, réfléchit toute la nuit, et prend la route avec lui. On ne trouve pas ville plus savante au monde.`,
      (c, f, n) => `On copie à ${f} les livres de ${c}. Pendant ${n}, c’était l’inverse, et l’on trouve que les marges étaient mieux tenues.`,
      (c, f) => `Une question posée à ${f} revient avec cette réponse : « Demandez à ${c}. » C’est ainsi que l’on apprend où se trouve maintenant la ville la plus savante du monde.`,
    ],
    late: [
      (c, f) => `Pour la première fois, les professeurs de ${f} citent ceux de ${c} sans lever les yeux au ciel. La ville la plus savante du monde a changé, et cela tient dans une note de bas de page.`,
      (c, f) => `Les meilleurs élèves du monde ne demandent plus le chemin de ${f}. Ils apprennent l’accent de ${c}, et la cuisine de ${c}, avec plus de courage.`,
      (c, f, n) => `Tous les grands articles venaient de ${f}, depuis ${n}. Ils viennent maintenant de ${c}, et ceux de ${f} commencent par « Comme l’a montré… ».`,
    ],
    heir: (c) => `Les savants avaient besoin d’une adresse où s’écrire. Ils ont choisi ${c}, et se plaignent déjà des lenteurs de sa bibliothèque.`,
  },
};

/** Les trois à la fois : ce que l'on en dit au début, et le jour où cela finit. */
export const CENTURY = {
  first: (c: string) => `La plus riche, la plus forte, la plus savante : ${c} porte les trois couronnes. On y est insupportable, on y construit partout, et ailleurs on copie jusqu’à ses chapeaux. Plus tard, on appellera ce temps-là le siècle de ${c}.`,
  gone: (c: string, n: string) => `${c} n’est plus la première en tout. Le siècle de ${c} aura duré ${n} ; ceux qui l’ont vécu en parleront bien plus longtemps que cela.`,
};

/** Il faut trois villes pour comparer, un an d'avance pour convaincre, et l'on ne retient que les derniers règnes. */
const CITIES = 3, FOLK = 100, MONTHS = 12, KEPT = 12;

export const holds = (p: People, t: Tribe, id: LaurelId): boolean => p.laurels.crowns[id].by === t.id;
/** Ce que cette couronne change pour celle qui la porte : `k` en plus, ou rien. */
export const crowned = (p: People, t: Tribe, id: LaurelId, k: number): number => (holds(p, t, id) ? 1 + k : 1);
/** L'une est en train de prendre à l'autre une de ses couronnes. */
export const chases = (p: People, A: Tribe, B: Tribe): boolean =>
  LAUREL_IDS.some((id) => {
    const c = p.laurels.crowns[id];
    return c.months >= 3 && ((c.by === A.id && c.rival === B.id) || (c.by === B.id && c.rival === A.id));
  });

const cityOf = (t: Tribe) => t.city || t.name;
const spell = (ticks: number) => {
  const n = Math.max(1, Math.round(ticks / TICKS_PER_YEAR));
  return n > 1 ? `${n} ans` : 'un an';
};

/** Une fois par mois, les voyageurs comparent. */
export function dailyLaurels(p: People, chronicle: Chronicle, tick: number, day: number): void {
  if (day % 30 !== 24) return;
  const { crowns, centuries } = p.laurels;
  const cities = p.tribes.filter((t) => t.city && t.population >= FOLK);
  let quiet = true;
  for (const id of LAUREL_IDS) {
    const c = crowns[id], d = LAURELS[id], holder = c.by >= 0 && p.tribes[c.by].population > 0 && p.tribes[c.by].city ? p.tribes[c.by] : null;
    if (c.by < 0 && cities.length < CITIES) continue;
    // La meilleure des autres, si elle vaut que l'on en parle.
    const [best, top] = cities.filter((t) => t !== holder).reduce<[Tribe | null, number]>((a, t) => {
      const s = d.score(p, t);
      return s > a[1] ? [t, s] : a;
    }, [null, d.floor]);
    if (holder) {
      const over = best && top > d.lead * d.score(p, holder);
      if (!over) {
        // Une rivale qui faiblit se fait oublier moins vite qu'elle ne s'était fait connaître.
        if (c.months > 0 && --c.months === 0) c.rival = -1;
        continue;
      }
      if (c.rival !== best.id) (c.rival = best.id), (c.months = Math.min(c.months, 3));
      if (++c.months < MONTHS) continue;
    }
    // Une seule nouvelle à la fois : les autres attendront le mois prochain.
    if (!quiet || (!holder && c.by < 0 && !best)) continue;
    const was = c.by, since = c.since;
    if (was >= 0) c.past = [...c.past, { by: was, from: since, to: tick }].slice(-KEPT);
    (c.by = best ? best.id : -1), (c.since = tick), (c.rival = -1), (c.months = 0);
    if (!best) continue;
    quiet = false;
    const name = cityOf(best);
    const text = was < 0 ? (c.past.length ? d.heir(name) : d.first(name)) : holder ? anew(p, `couronne-${id}${bygone(best) ? '-tard' : ''}`, (bygone(best) ? d.late : d.taken).map((say) => say(name, cityOf(holder), spell(tick - since)))) : d.heir(name);
    chronicle.add(tick, text, best.id);
  }
  // Les trois au même endroit, et depuis un an au moins.
  const by = crowns.or.by, now = centuries.at(-1), open = now && now.to < 0 ? now : null, all = by >= 0 && LAUREL_IDS.every((id) => crowns[id].by === by);
  if (open && (!all || by !== open.by)) {
    open.to = tick;
    if (p.tribes[open.by].population > 0) chronicle.add(tick, CENTURY.gone(cityOf(p.tribes[open.by]), spell(tick - open.from)), open.by);
  } else if (!open && all && LAUREL_IDS.every((id) => tick - crowns[id].since >= TICKS_PER_YEAR)) {
    centuries.push({ by, from: tick, to: -1 });
    if (centuries.length > KEPT) centuries.shift();
    chronicle.add(tick, CENTURY.first(cityOf(p.tribes[by])), by);
  } else if (open) {
    // On y râle comme ailleurs, mais avec un certain orgueil.
    const t = p.tribes[by];
    t.grudge = Math.max(0, t.grudge - 0.01);
  }
}

export interface LaurelView {
  id: LaurelId;
  by: number;
  since: number;
  /** Celle qui la talonne (-1 : personne), et où elle en est de son année d'avance (0..1). */
  rival: number;
  near: number;
  past: Reign[];
}
export interface LaurelsView {
  crowns: LaurelView[];
  centuries: Reign[];
}
export const laurelsView = (p: People): LaurelsView => ({
  crowns: LAUREL_IDS.map((id) => [id, p.laurels.crowns[id]] as const).filter(([, c]) => c.by >= 0).map(([id, c]) => ({ id, by: c.by, since: c.since, rival: c.rival, near: c.months / MONTHS, past: c.past })),
  centuries: p.laurels.centuries,
});
/** Celles que porte cette ville. */
export const laurelsOf = (p: People, t: Tribe): { id: LaurelId; since: number }[] => LAUREL_IDS.filter((id) => holds(p, t, id)).map((id) => ({ id, since: p.laurels.crowns[id].since }));
