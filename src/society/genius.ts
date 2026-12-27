import type { People, Tribe } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isVillage } from './cohesion';
import { Job } from './trades';

/**
 * Le génie des peuples : ce pour quoi l'on finit par être connu, et ce que l'on y gagne.
 *
 * Lois du monde :
 * - personne ne choisit sa civilisation dans une liste. Un peuple qui vit de la mer pendant cinq ans construit mieux ses navires que les autres,
 *   parce que les enfants ont joué dans les coques et que les vieux savent où le bois casse ;
 * - on ne se distingue que par comparaison : seuls ceux qui font une chose nettement plus que les autres en prennent le pli ;
 * - on n'a que deux talents, et l'on peut les perdre. Un port qui s'ensable fait des marins qui racontent ;
 * - quand un peuple a un talent, il a aussi sa troupe, avec un nom, une couleur et une réputation. En face, on la reconnaît de loin.
 *
 * Pour en ajouter un : une ligne dans GENII, et `boost` ou `valour` là où il sert.
 */
export const GENIUS_IDS = ['mer', 'marche', 'mine', 'terre', 'guerre', 'cheval', 'savoir', 'pierre', 'troupeau', 'foi'] as const;
export type GeniusId = (typeof GENIUS_IDS)[number];

export interface GeniusFacts {
  /** « Peuple de la mer ». */
  name: string;
  /** Ce que l'on y gagne, dans la fiche. */
  gives: string;
  /** Ce que l'on regarde (à comparer aux autres), et en dessous de quoi ce n'est pas un talent. */
  score: (p: People, t: Tribe, jobs: number[]) => number;
  floor: number;
  /** La toute première fois sur la planète, les suivantes, et quand on l'a perdu. */
  first: (c: string) => string;
  again: (c: string) => string;
  gone: (c: string) => string;
  /** Sa troupe : dans l'Antiquité, au Moyen Âge, au temps de la poudre, des usines, puis de l'atome. */
  corps: readonly [string, string, string, string, string];
  /** Ce qu'elle a fait, le soir d'une victoire ; et au temps des moteurs, quand cela ne se fait plus. */
  feat: string;
  late?: string;
}

const per = (n: number, t: Tribe) => (100 * n) / Math.max(1, t.population);
const sum = (o: object) => (Object.values(o) as number[]).reduce((a, b) => a + b, 0);

export const GENII: Record<GeniusId, GeniusFacts> = {
  mer: {
    name: 'Peuple de la mer', gives: 'ses navires se bâtissent plus vite, et il en a davantage',
    score: (_, t) => (t.port >= 0.5 && t.harbour >= 0 ? 0.08 * t.ships + 0.3 * sum(t.seaRoutes) + (t.seaPower ? 0.4 : 0) : 0), floor: 0.6,
    first: (c) => `Dans ${c}, les enfants apprennent les nœuds avant les lettres, et l’on dit d’un maladroit qu’il est « né au sec ». Partout ailleurs, quand on parle d’eux, on dit maintenant : le peuple de la mer.`,
    again: (c) => `${c} regarde plus souvent l’horizon que ses champs. C’est devenu, là aussi, un peuple de la mer.`,
    gone: (c) => `Il reste dans ${c} quelques coques retournées, qui servent de bancs. On ne l’appelle plus le peuple de la mer, sauf les vieux, et seulement le soir.`,
    corps: ['Rameurs', 'Arbalétriers de bord', 'Abordeurs', 'Fusiliers marins', 'Plongeurs'], feat: 'sont arrivés par l’eau, là où personne ne regardait',
  },
  marche: {
    name: 'Peuple de marchands', gives: 'chaque étal rapporte moitié plus d’argent',
    score: (_, t) => t.market * Math.sqrt(t.silver / Math.max(1, t.population)), floor: 1.8,
    first: (c) => `Dans ${c}, même les disputes finissent par un prix. On y pèse, on y compte, on y serre la main en regardant ailleurs. Les voisins ont trouvé un nom pour ces gens-là : le peuple des marchands.`,
    again: (c) => `On vend de tout dans ${c}, y compris ce que l’on n’a pas encore. Un peuple de marchands de plus.`,
    gone: (c) => `Les étals de ${c} sont à moitié vides, et les bons marchands sont partis avec les bonnes adresses. Le talent s’est perdu.`,
    corps: ['Gardes de caravane', 'Gardes du marché', 'Mousquetaires', 'Volontaires', 'Escorteurs'], feat: 'ont tenu le chemin jusqu’au soir, sans perdre un sac',
  },
  mine: {
    name: 'Peuple de mineurs', gives: 'ses mines rendent un tiers de plus',
    score: (p, t) => per(p.lodes.list.reduce((s, v) => s + (v.owner === t.id ? v.dug : 0), 0), t), floor: 2,
    first: (c) => `Dans ${c}, on reconnaît une bonne roche au bruit qu’elle fait sous le doigt. Les gens y ont la peau pâle et les mains larges, et ils se saluent en tapant deux fois sur la table. On les appelle le peuple des mineurs.`,
    again: (c) => `Dans ${c}, il y a maintenant plus de rues dessous que dessus. Encore un peuple de mineurs.`,
    gone: (c) => `Les galeries de ${c} se remplissent d’eau, et plus personne ne sait lire la roche. Le talent est resté au fond.`,
    corps: ['Frondeurs des carrières', 'Mineurs de siège', 'Sapeurs', 'Sapeurs', 'Démineurs'], feat: 'avaient creusé toute la nuit, et la terre s’est ouverte au bon endroit', late: 'avaient ouvert le chemin dans la nuit, un piège après l’autre',
  },
  terre: {
    name: 'Peuple de laboureurs', gives: 'un sac de grain de plus tous les douze',
    score: (_, t) => (t.tilled / Math.max(1, t.population)) * Math.sqrt(t.grain / Math.max(1, t.population)), floor: 8,
    first: (c) => `Dans ${c}, on goûte la terre avant de l’acheter. Les champs y sont droits, les greniers pleins, et l’on n’y est jamais pressé, sauf en août. Les voisins, qui ont eu faim, disent avec envie : le peuple des laboureurs.`,
    again: (c) => `Autour de ${c}, il n’y a plus une motte qui n’ait un nom. Voilà un autre peuple de laboureurs.`,
    gone: (c) => `Les jeunes de ${c} ne savent plus dire si un épi est mûr. On y mange toujours, mais le talent est parti.`,
    corps: ['Piquiers des champs', 'Faucheurs', 'Miliciens', 'Territoriaux', 'Gardes du pays'], feat: 'se battaient devant leurs propres champs, et cela s’est vu',
  },
  guerre: {
    name: 'Peuple de soldats', gives: 'ses armées frappent un huitième plus fort',
    score: (_, t, j) => per(j[Job.Soldier] + j[Job.Knight] + j[Job.Guard], t) + 4 * Math.min(2, t.atWar.length) + 3 * Math.max(0, t.genius.won), floor: 10,
    first: (c) => `Dans ${c}, on offre un bouclier aux nouveau-nés, et l’on attend de voir s’ils le tiennent. Les voisins parlent bas en passant devant ses portes, et disent : le peuple des soldats.`,
    again: (c) => `Dans ${c}, on ne demande plus à un garçon s’il sera soldat, mais dans quel rang. Un peuple de soldats de plus.`,
    gone: (c) => `Les boucliers de ${c} sont accrochés aux murs, et les enfants demandent à quoi ils servaient. Personne ne s’en plaint.`,
    corps: ['Longs Boucliers', 'Gardes au sanglier', 'Grenadiers', 'Gardes de fer', 'Ombres'], feat: 'n’ont pas reculé d’un pas, même quand c’était raisonnable',
  },
  cheval: {
    name: 'Peuple de cavaliers', gives: 'ses chevaux sont plus nombreux, et sa charge plus dure',
    score: (_, t) => t.horses / Math.max(1, t.population), floor: 0.08,
    first: (c) => `Dans ${c}, on compte les distances en chevaux fatigués. Un enfant y monte avant de courir, et l’on n’y dit jamais « je pars » mais « je selle ». Le peuple des cavaliers, disent les autres, en regardant la poussière retomber.`,
    again: (c) => `On entend les chevaux de ${c} avant de voir ses toits : encore un peuple de cavaliers.`,
    gone: (c) => `Les écuries de ${c} servent de granges. On y trouve encore un fer, de temps en temps, et l’on fait un vœu.`,
    corps: ['Archers à cheval', 'Lanciers', 'Hussards', 'Dragons', 'Éclaireurs'], feat: 'ont tourné la colline au galop, et tout s’est joué là', late: 'sont revenus avant l’aube avec la place de chaque canon, et tout s’est joué là',
  },
  savoir: {
    name: 'Peuple de savants', gives: 'il trouve et il invente un cinquième plus vite',
    score: (_, t, j) => per(j[Job.Scholar], t) + sum(t.arts) + 1.5 * t.modern.fx.savoir, floor: 2.6,
    first: (c) => `Dans ${c}, on corrige le conteur au milieu de son histoire, et il remercie. On y vient de loin poser une question, et l’on repart avec trois. Les autres disent, un peu pour rire : le peuple des savants.`,
    again: (c) => `Dans ${c}, un livre se prête plus facilement qu’une marmite. C’est aussi, désormais, un peuple de savants.`,
    gone: (c) => `Dans ${c}, on brûle de vieux cahiers pour allumer le four. Personne ne sait plus ce qu’il y avait dedans.`,
    corps: ['Arpenteurs', 'Artificiers', 'Canonniers', 'Pionniers', 'Pilotes'], feat: 'avaient tout calculé la veille, y compris le vent',
  },
  pierre: {
    name: 'Peuple de bâtisseurs', gives: 'ses grands chantiers avancent un quart plus vite',
    score: (p, t) => p.monuments.reduce((s, m) => s + (m.tribe === t.id && m.done > 0 && !m.works ? 1 : 0), 0) / Math.sqrt(Math.max(50, t.population) / 100), floor: 2,
    first: (c) => `Dans ${c}, un mur de travers empêche tout le quartier de dormir. On y plante un échafaudage comme ailleurs un cerisier, en pensant aux petits-enfants. On les appelle le peuple des bâtisseurs.`,
    again: (c) => `${c} se voit maintenant de trois jours de marche. Un autre peuple de bâtisseurs.`,
    gone: (c) => `Dans ${c}, on admire les vieux murs sans savoir comment ils tiennent. Le dernier maître n’a pas eu d’élève.`,
    corps: ['Gardes du rempart', 'Gardes des tours', 'Gardes des bastions', 'Gardes des forts', 'Gardes des dômes'], feat: 'avaient dressé une palissade en une nuit, et l’ennemi s’est cassé dessus', late: 'avaient coulé le béton pendant la nuit, et rien n’est passé',
  },
  troupeau: {
    name: 'Peuple de bergers', gives: 'ses bêtes se multiplient plus vite',
    score: (_, t) => t.herd / Math.max(1, t.population), floor: 0.25,
    first: (c) => `Dans ${c}, chaque bête a un nom, et l’on se trompe plus souvent sur celui du voisin. On y mesure la richesse à la largeur du nuage de poussière, le soir. Les autres disent : le peuple des bergers.`,
    again: (c) => `Dans ${c}, le chien passe avant l’invité. Voilà un autre peuple de bergers.`,
    gone: (c) => `Les cloches de ${c} sont rangées dans un coffre. Les prés ont servi à autre chose.`,
    corps: ['Frondeurs', 'Bâtons ferrés', 'Chasseurs à pied', 'Chasseurs de montagne', 'Chasseurs de montagne'], feat: 'connaissaient chaque sentier, et sont descendus d’où personne ne descend',
  },
  foi: {
    name: 'Peuple de prière', gives: 'les colères y retombent plus vite',
    score: (_, t, j) => per(j[Job.Monk] + 0.4 * j[Job.Priest], t) + (t.relic ? 1.4 : 0), floor: 2.1,
    first: (c) => `Dans ${c}, on se tait à la même heure, et même les chiens le savent. Des pèlerins y arrivent à pied, y laissent leurs cailloux et repartent plus légers. Partout, on dit : le peuple de la prière.`,
    again: (c) => `Les cloches de ${c} règlent maintenant jusqu’aux querelles. Un autre peuple de prière.`,
    gone: (c) => `Dans ${c}, on ne se tait plus à l’heure dite. On ne sait pas quel jour cela s’est arrêté.`,
    corps: ['Veilleurs', 'Frères d’armes', 'Dévoués', 'Brancardiers', 'Casques blancs'], feat: 'chantaient en avançant, et cela faisait plus peur que des cris', late: 'sont allés chercher les blessés des deux côtés, sans demander la permission',
  },
};

export interface Talent {
  id: GeniusId;
  since: number;
}
export const freshGenius = () => ({
  /** Vers quoi ce peuple penche (0..1 par talent), ses talents (deux au plus), sa troupe et sa réputation. */
  genius: {
    bent: {} as Partial<Record<GeniusId, number>>,
    has: [] as Talent[],
    /** Depuis quand elle a sa troupe (-1 : pas encore), sa gloire (0..1), ses victoires récentes, et l'époque dont on connaît le nom. */
    corps: -1,
    fame: 0,
    won: 0,
    named: 0,
  },
});
export type GeniusState = ReturnType<typeof freshGenius>;

export const hasGenius = (t: Tribe, id: GeniusId): boolean => t.genius.has.some((g) => g.id === id);
/** Ce que ce talent change : `k` en plus, ou rien. */
export const boost = (t: Tribe, id: GeniusId, k: number): number => (hasGenius(t, id) ? 1 + k : 1);
/** Ce que vaut son armée en plus d'une autre : le métier des armes, les chevaux, et la troupe que tout le monde regarde. */
export const valour = (t: Tribe): number => boost(t, 'guerre', 0.12) * (hasGenius(t, 'cheval') && t.horses >= 4 ? 1.08 : 1) * (t.genius.corps >= 0 ? 1.03 + 0.07 * t.genius.fame : 1);

/** À quel temps appartient sa troupe : bronze et fer, châteaux, poudre, usines, atome. */
export const corpsEra = (age: number): 0 | 1 | 2 | 3 | 4 => (age <= 7 ? 0 : age <= 8 ? 1 : age <= 11 ? 2 : age <= 13 ? 3 : 4);

/** « rouges », « bleus » : la couleur de la tribu, comme on la crie sur un champ de bataille. */
const DYES: [string, number, number, number][] = [
  ['rouges', 215, 65, 70], ['jaunes', 242, 201, 76], ['bleus', 70, 140, 240], ['violets', 160, 95, 215], ['verts', 80, 190, 90], ['fauves', 220, 145, 70], ['roses', 245, 150, 210], ['bruns', 150, 100, 50], ['pourpres', 205, 60, 145],
  ['gris', 158, 156, 150], ['blancs', 225, 238, 228], ['turquoise', 60, 200, 185],
];
const dyeOf = ([r, g, b]: readonly number[]) => DYES.reduce((a, d) => (far(d, r, g, b) < far(a, r, g, b) ? d : a))[0];
const far = (d: readonly (string | number)[], r: number, g: number, b: number) => (+d[1] - r) ** 2 + (+d[2] - g) ** 2 + (+d[3] - b) ** 2;

/** « les Hussards bleus » : le nom de sa troupe, qui change avec les armes. */
export const corpsName = (t: { genius: { has: Talent[] }; color: readonly number[] }, era: number): string => (t.genius.has.length ? `les ${GENII[t.genius.has[0].id].corps[era]} ${dyeOf(t.color)}` : '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** La chronique met le nom de la ville à la place, quand il y en a une (voir events/nations.ts). */
const placeOf = (t: Tribe) => `la tribu ${t.name}`;

/** Cinq ans à faire une chose mieux que les autres pour en prendre le pli, huit pour l'oublier. */
const TAKES = 60, FADES = 96, MOST = 2;

/** Une fois par mois : qui fait quoi plus que les autres. */
export function dailyGenius(p: People, chronicle: Chronicle, tick: number, day: number): void {
  if (day % 30 !== 17) return;
  const folk = p.tribes.filter((t) => t.population >= 40 && isVillage(t));
  const jobs = new Map(folk.map((t) => {
    const j = new Array<number>(Job.Worker + 1).fill(0);
    for (const i of p.members[t.id] ?? []) if (p.alive[i]) j[p.job[i]]++;
    return [t, j];
  }));
  // On ne se distingue pas dans un monde de trois villages : il faut quelqu'un à qui se comparer.
  const places = folk.length < 3 ? 0 : Math.max(1, Math.floor(folk.length / 7));
  const best = new Map<Tribe, Set<GeniusId>>(folk.map((t) => [t, new Set()]));
  for (const id of GENIUS_IDS) {
    const g = GENII[id];
    const ranked = folk.map((t) => [t, g.score(p, t, jobs.get(t)!)] as const).filter(([, s]) => s >= g.floor).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id);
    for (const [t] of ranked.slice(0, places)) best.get(t)!.add(id);
  }
  // Une planète gardée d'avant cette loi : on y connaissait déjà les marins et les cavaliers, il manquait seulement de le dire.
  const already = p.geniusSince < 0 && tick > 10 * TICKS_PER_YEAR ? 0.75 : 0;
  if (p.geniusSince < 0) p.geniusSince = tick;
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const g = t.genius, mine = best.get(t);
    for (const id of GENIUS_IDS) {
      const was = g.bent[id] ?? 0;
      if (mine?.has(id)) g.bent[id] = Math.min(1, was + 1 / TAKES + already);
      else if (was > 0) g.bent[id] = Math.max(0, was - 1 / FADES);
      if (g.bent[id] === 0) delete g.bent[id];
    }
    for (const h of [...g.has]) if ((g.bent[h.id] ?? 0) < 0.25) {
      g.has = g.has.filter((o) => o !== h);
      if (!g.has.length) (g.corps = -1), (g.fame = 0);
      if (t.population >= 60) chronicle.add(tick, cap(GENII[h.id].gone(placeOf(t))), t.id);
    }
    if (g.has.length < MOST) {
      const next = GENIUS_IDS.filter((id) => (g.bent[id] ?? 0) >= 1 && !hasGenius(t, id))[0];
      if (next) {
        const fresh = !p.tribes.some((o) => hasGenius(o, next));
        g.has.push({ id: next, since: tick });
        chronicle.add(tick, cap((fresh ? GENII[next].first : GENII[next].again)(placeOf(t))), t.id);
      }
    }
    if (hasGenius(t, 'foi')) t.grudge = Math.max(0, t.grudge - 0.02);
    g.fame *= 0.995;
    g.won *= 0.97;
    corps(t, jobs.get(t), chronicle, tick);
  }
}

/** Sa troupe : elle naît le jour où il y a un talent, du monde et des armes ; son nom suit son temps. */
function corps(t: Tribe, jobs: number[] | undefined, chronicle: Chronicle, tick: number): void {
  const g = t.genius, era = corpsEra(t.age);
  if (!g.has.length) return;
  if (g.corps < 0) {
    const armed = jobs ? jobs[Job.Soldier] + jobs[Job.Knight] + jobs[Job.Guard] : 0;
    if (t.population < 90 || (armed < 5 && !t.atWar.length)) return;
    (g.corps = tick), (g.named = era);
    chronicle.add(tick, `${cap(placeOf(t))} choisit trente des siens, leur donne la même couleur et les meilleures armes. Ce sont ${corpsName(t, era)}. Les mères sont fières, et dorment mal.`, t.id);
  } else if (era > g.named) {
    const was = corpsName(t, g.named), now = corpsName(t, era);
    g.named = era;
    if (was !== now && g.fame >= 0.2) chronicle.add(tick, `Dans ${placeOf(t)}, ${was} rendent leurs vieilles armes à l’arsenal et en reçoivent d’autres. On les appellera ${now}. Le drapeau, lui, reste le même, avec ses trous.`, t.id);
  }
}

/** Le soir d'une bataille : la réputation monte ou descend, et l'on raconte ce qu'ils ont fait ('' : rien à en dire). `wall` : on s'est battu sur un rempart, pas en plaine. */
export function corpsFought(p: People, armies: readonly { tribe: number }[], won: boolean, wall: '' | 'dehors' | 'dedans' = ''): string {
  let said = '';
  for (const id of new Set(armies.map((a) => a.tribe))) {
    const t = p.tribes[id], g = t.genius;
    g.won = Math.min(3, g.won + (won ? 1 : -0.5));
    if (g.corps < 0) continue;
    g.fame = Math.max(0, Math.min(1, g.fame + (won ? 0.2 : -0.1)));
    if (won && !said) said = ` ${cap(corpsName(t, corpsEra(t.age)))} de la tribu ${t.name} ${wall === 'dehors' ? 'sont passés les premiers' : wall ? 'n’ont pas lâché un seul pas de rempart' : (t.age >= 13 && GENII[g.has[0].id].late) || GENII[g.has[0].id].feat}.`;
  }
  return said;
}

/** Combien de ses hommes portent la couleur de la troupe : les trente meilleurs, et jamais plus de la moitié d'une armée. */
export const picked = (t: Tribe, men: number): number => (t.genius.corps >= 0 ? Math.min(30, Math.ceil(men / 2)) : 0);

export interface GeniusView {
  has: Talent[];
  /** Ce qui vient : [talent, chemin parcouru 0..1], du plus avancé au moins avancé. */
  coming: [GeniusId, number][];
  corps: string;
  /** Depuis quand (en années), et sa gloire. */
  corpsYears: number;
  fame: number;
}
export const NO_GENIUS: GeniusView = { has: [], coming: [], corps: '', corpsYears: 0, fame: 0 };
export function geniusView(t: Tribe, tick: number): GeniusView {
  const g = t.genius;
  return {
    has: g.has.map((h) => ({ ...h })),
    coming: g.has.length >= MOST ? [] : (Object.entries(g.bent) as [GeniusId, number][]).filter(([id, b]) => b >= 0.3 && !hasGenius(t, id)).sort((a, b) => b[1] - a[1]).slice(0, 1),
    corps: g.corps >= 0 ? corpsName(t, corpsEra(t.age)) : '',
    corpsYears: g.corps >= 0 ? Math.floor((tick - g.corps) / TICKS_PER_YEAR) : 0,
    fame: g.fame,
  };
}
