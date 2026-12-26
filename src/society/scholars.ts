import { bygone } from '../modern/state';
import { hasWork } from './works';
import { dist, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { KNOWS } from '../mind/learning';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { isFree } from './bondage';
import { markets } from './money';
import { honor } from './prestige';
import { Job, countJob } from './trades';

/**
 * Écoles et savants.
 *
 * Lois du monde :
 * - écrire s'apprend enfant, et longtemps. Un scribe rassemble quelques petits chez lui et leur fait recopier des listes : c'est une école.
 *   À Nippour, vers 1740 av. J.-C., l'une d'elles était une simple maison, et on y a retrouvé des centaines de tablettes d'élèves ;
 * - quand le grenier peut nourrir des gens qui ne font que chercher, une cité a des savants. Ils étudient ce qui la tracasse : le ciel là où
 *   il faut semer et naviguer au bon moment, les nombres là où l'on bâtit et où l'on compte, le corps après une épidémie, les pays lointains
 *   là où partent les marchands et les armées ;
 * - ce qui est écrit s'ajoute à ce que les anciens avaient trouvé. Ce qui n'est plus recopié se perd, bien moins vite dans une bibliothèque ;
 * - les livres voyagent avec les marchands : une cité qui a une école recopie ce que sa voisine a découvert ;
 * - une cité prise, ce sont des tablettes brisées. Le vainqueur en emporte parfois : à Ninive, Assurbanipal en a fait venir de tout son empire.
 */
export type Art = 'ciel' | 'nombres' | 'corps' | 'terre';
export const ART_LIST: Art[] = ['ciel', 'nombres', 'corps', 'terre'];

/** À quel point il faut avancer pour franchir chaque pas. */
export const STEPS = [0.3, 0.6, 0.9];

interface Study {
  /** « étudie le ciel » */
  about: string;
  /** Les trois pas : ce que l'on sait alors, en deux mots, puis ce que raconte la chronique. */
  steps: [short: string, tale: (who: string, place: string) => string][];
}
export const ARTS: Record<Art, Study> = {
  ciel: {
    about: 'le ciel',
    steps: [
      ['le calendrier', (w, c) => `Nuit après nuit, ${w} note quelle étoile se lève juste avant le soleil. À ${c}, on ne se demande plus quand semer : on regarde le calendrier.`],
      ['la route des étoiles', (w, c) => `${w} a compris que cinq étoiles se promènent parmi les autres, et qu'une seule ne bouge jamais. Les marins de ${c} savent désormais où est le nord.`],
      ['le retour des éclipses', (w, c) => `En relisant dix-huit ans de tablettes, ${w} voit que les éclipses reviennent toujours dans le même ordre. À ${c}, on peut dire à l'avance quel jour le soleil s'éteindra.`],
    ],
  },
  nombres: {
    about: 'les nombres',
    steps: [
      ['l’arpentage', (w, c) => `${w} mesure un champ avec une corde à nœuds et en calcule la surface sur sa tablette. À ${c}, chacun paie enfin selon ce qu'il cultive.`],
      ['le triangle à angle droit', (w, c) => `Trois, quatre, cinq : avec une corde de douze nœuds, ${w} trace un angle parfaitement droit. Les bâtisseurs de ${c} montent leurs murs plus vite, et ils tiennent.`],
      ['les leviers et les poulies', (w, c) => `« Donnez-moi un appui, et je soulèverai la grande maison. » ${w} montre sur la place de ${c} qu'avec une corde passée dans trois poulies, un enfant soulève ce que trois adultes ne bougeaient pas.`],
    ],
  },
  corps: {
    about: 'le corps',
    steps: [
      ['un livre de remèdes', (w, c) => `${w} fait écrire tous les remèdes que l'on se transmettait à voix basse, avec ceux qui marchent et ceux qui ne marchent pas. ${c} a son premier livre de médecine.`],
      ['l’art de recoudre et de remettre les os', (w, c) => `${w} décrit une à une les blessures qu'on lui amène : celle que l'on soigne, celle que l'on combat, celle pour laquelle on ne peut rien. À ${c}, on meurt moins de ses plaies.`],
      ['le cours des fièvres', (w, c) => `${w} remarque que la fièvre suit l'eau sale et la foule, pas la colère des esprits. À ${c}, on fait bouillir, on lave, et on garde les malades à part.`],
    ],
  },
  terre: {
    about: 'les pays lointains',
    steps: [
      ['une carte du pays', (w, c) => `${w} interroge les marchands, les marins, les captifs, puis grave le tout sur une tablette : ${c} au milieu, l'eau autour, et des noms jusqu'au bord. C'est la première carte.`],
      ['les chemins mesurés', (w, c) => `Des marcheurs envoyés par ${w} comptent leurs pas d'une ville à l'autre. Avec leurs listes d'étapes, les marchands de ${c} ne perdent plus leur route.`],
      ['la Terre est ronde', () => ''],
    ],
  },
};

export function freshScholars() {
  return {
    /** Tient-on école ici, et depuis assez longtemps pour que cela dure (0..1) ? Élèves en ce moment. */
    school: 0,
    pupils: 0,
    /** Ce que ses écrits contiennent, 0..1 par matière. */
    arts: {} as Partial<Record<Art, number>>,
    /** Ce que ses savants étudient cette année. */
    study: '' as '' | Art,
    /** Pas déjà racontés (« ciel1 »). */
    artsTold: [] as string[],
    /** Le tour du monde, en jours de marche, tel qu'on l'a calculé (0 : on n'en sait rien). */
    girth: 0,
  };
}
export type ScholarState = ReturnType<typeof freshScholars>;

/** Sait-elle cela (1 à 3) ? */
export const knowsArt = (t: Tribe, art: Art, step: number) => (t.arts[art] ?? 0) >= STEPS[step - 1];
export const artSteps = (t: Tribe, art: Art) => STEPS.filter((s) => (t.arts[art] ?? 0) >= s).length;
const scholarsOf = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.job[i] === Job.Scholar);

// --- Ce que cela change ---

/** La part de la fièvre et des petits maux qui reste, quand on sait les soigner. */
export const cure = (t: Tribe) => (t.spirits ? 0.93 : 1) * (t.healers ? 0.7 : 1) * (1 - 0.1 * artSteps(t, 'corps')) * (1 - 0.8 * Math.min(1, t.modern.fx.sante));
/** Semer le bon jour. */
export const calendar = (t: Tribe) => (knowsArt(t, 'ciel', 1) ? 1.06 : 1);
/** Chance qu'une heure de chantier en vaille deux. */
/** (Une horloge fait commencer et finir ensemble : on perd moins de temps sur un chantier.) */
export const engineering = (t: Tribe) => 0.15 * Math.max(0, artSteps(t, 'nombres') - 1) + (t.found.includes('clock') ? 0.06 : 0);
/** Qui, dans cette cité, avait annoncé l'éclipse (-1 : personne) ? */
export function foretells(p: People, t: Tribe): number {
  if (!knowsArt(t, 'ciel', 3)) return -1;
  return scholarsOf(p, t).sort((a, b) => p.curiosity[b] - p.curiosity[a])[0] ?? -1;
}

/** Combien de savants une cité peut-elle vouloir ? */
export const wantsScholars = (t: Tribe) => t.school >= 0.5 && t.population >= 100;

/** Un scribe tient-il l'école en ce moment ? (pour dire ce qu'il fait) */
export const teaching = (t: Tribe) => t.school > 0.3 && t.pupils > 0;

/** Une fois par mois : l'école, les savants, les copies, l'oubli. */
export function dailyScholars(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 13) % 30) continue;
    if (!isVillage(t)) {
      if (t.school || Object.keys(t.arts).length) Object.assign(t, freshScholars());
      continue;
    }
    school(p, t, rng, chronicle, tick);
    research(p, t, world, rng, chronicle, tick, day);
  }
}

function school(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const members = p.members[t.id] ?? [], masters = members.filter((i) => p.alive[i] && p.job[i] === Job.Scribe);
  const open = masters.length && t.population >= 70 && t.besieged < 0;
  t.school = Math.max(0, Math.min(1, t.school + (open ? 0.006 * Math.min(3, masters.length) : -0.01)));
  t.pupils = 0;
  if (!open || t.school < 0.3) return;
  if (!t.artsTold.includes('ecole')) {
    t.artsTold.push('ecole');
    const w = p.names[masters[0]];
    const known = p.tribes.some((o) => o !== t && o.artsTold.includes('ecole'));
    chronicle.add(tick, known ? `${t.city || `La tribu ${t.name}`} a son école : ${w} y apprend à écrire à une poignée d'enfants.` : `Dans la cour de sa maison, ${w} fait recopier des signes à une poignée d'enfants. Qui se trompe écrase l'argile et recommence. Personne n'avait encore tenu école.`, t.id);
  }
  // Peu d'enfants y vont, et pour des années : il faut pouvoir se passer d'eux aux champs. Même dans les grandes cités
  // antiques, une personne sur dix à peine savait lire. Les curieux restent.
  const k = p.know.writing, seats = Math.ceil(Math.min(2 * masters.length, 0.03 * t.population) * (t.university ? 2 : 1) * (hasWork(p, t, 'imprimerie') ? 1.6 : 1));
  const kids = members.filter((i) => p.alive[i] && isFree(p, i) && p.age[i] >= 7 && p.age[i] < 17 && k[i] < 0.6).sort((a, b) => k[b] + 0.5 * p.curiosity[b] - k[a] - 0.5 * p.curiosity[a]);
  for (const i of kids.slice(0, seats)) {
    t.pupils++;
    k[i] = Math.min(0.6, k[i] + 0.006 * (0.5 + p.curiosity[i]));
    if (rng.chance(0.1) && t.found.includes('seal')) p.know.seal[i] = Math.max(p.know.seal[i], KNOWS);
  }
}

/** Ce qui tracasse la cité : c'est cela qu'elle paie ses savants pour étudier. */
function matter(p: People, t: Tribe, art: Art, tick: number): number {
  switch (art) {
    case 'ciel':
      return 0.5 + 0.4 * t.canal + 0.4 * t.port + 0.3 * t.beliefs.reduce((m, b) => Math.max(m, b.strength), 0);
    case 'nombres':
      return 0.45 + (t.site || t.work >= 0 ? 0.4 : 0) + 0.3 * t.market + t.levy;
    case 'corps':
      return 0.35 + (t.plague ? 0.7 : tick < t.immuneUntil ? 0.35 : 0) + 0.5 * t.filth;
    case 'terre':
      return 0.3 + 0.08 * t.ships + 0.1 * countJob(p, t, Job.Merchant) + (t.atWar.length ? 0.25 : 0);
  }
}

function research(p: People, t: Tribe, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const minds = scholarsOf(p, t), library = p.monuments.some((m) => m.tribe === t.id && m.kind === 'bibliotheque' && m.built >= 1 && !m.ruin);
  // Des moines qui recopient valent une bibliothèque ; une université attire les meilleurs esprits (voir cloister.ts).
  const cloistered = countJob(p, t, Job.Monk) >= 3;
  for (const a of ART_LIST) if (t.arts[a]) t.arts[a] = Math.max(0, t.arts[a]! - (library || cloistered || hasWork(p, t, 'college') || hasWork(p, t, 'imprimerie') ? 0.0001 : minds.length || t.school > 0.5 ? 0.0003 : 0.002));

  if (minds.length) {
    if (!t.study || (day + t.id * 13) % 720 === 0) {
      const score = (a: Art) => matter(p, t, a, tick) * (1.1 - (t.arts[a] ?? 0)) * (0.7 + 0.6 * rng.next());
      t.study = ART_LIST.map((a) => [score(a), a] as const).reduce((x, y) => (y[0] > x[0] ? y : x))[1];
    }
    const wit = minds.reduce((s, i) => s + 0.4 + p.curiosity[i], 0);
    gain(p, t, t.study, 0.0012 * Math.min(5, wit) * (library ? 1.4 : 1) * (t.university ? 1.6 : 1) * (t.found.includes('glasses') ? 1.2 : 1) * (1 - 0.5 * (t.arts[t.study] ?? 0)), minds, world, chronicle, tick, null);
  } else t.study = '';

  // Les marchands rapportent des copies, si quelqu'un ici sait les lire.
  if (t.school < 0.3) return;
  for (const [o, use] of markets(p, t))
    for (const a of ART_LIST) {
      const ahead = (o.arts[a] ?? 0) - (t.arts[a] ?? 0);
      if (ahead > 0.05) gain(p, t, a, 0.008 * use * ahead * (hasWork(p, o, 'imprimerie') ? 3 : 1), minds, world, chronicle, tick, o);
    }
}

function gain(p: People, t: Tribe, art: Art, amount: number, minds: number[], world: World, chronicle: Chronicle, tick: number, from: Tribe | null): void {
  const before = artSteps(t, art);
  t.arts[art] = Math.min(1, (t.arts[art] ?? 0) + amount);
  const now = artSteps(t, art);
  if (now <= before) return;
  const key = `${art}${now}`;
  if (t.artsTold.includes(key)) return;
  t.artsTold.push(key);
  const place = t.city || t.name, first = !p.tribes.some((o) => o !== t && o.artsTold.includes(key));
  const who = minds.length ? minds.reduce((a, b) => (p.curiosity[b] > p.curiosity[a] ? b : a)) : -1;
  if (art === 'terre' && now === 3) return void measure(p, t, world, who, chronicle, tick);
  const [short, tale] = ARTS[art].steps[now - 1];
  if (first && who >= 0) {
    honor(p, who, 0.8, `a donné aux siens ${short}`);
    chronicle.add(tick, tale(p.names[who], place), t.id);
  } else if (from && now > 1 && bygone(t)) chronicle.add(tick, `Un professeur rentre de ${from.city || `chez la tribu ${from.name}`} avec une malle de livres, que l’on traduit à ${place} : on y apprend ${short}.`, t.id);
  else if (from && now > 1) chronicle.add(tick, `Un marchand rapporte de ${from.city || `chez la tribu ${from.name}`} des tablettes que l'on recopie à ${place} : on y apprend ${short}.`, t.id);
}

/** Un pas de marcheur : 25 km par jour ; une case fait 1/256 du tour de la planète. */
const LEAGUES_A_DAY = 25;
const GIRTH_KM = 40_000;

/**
 * Le même jour à midi, un bâton n'a pas la même ombre ici et loin au nord : la Terre est courbe.
 * Le calcul se fait avec les vraies positions des deux villages. S'ils ne sont pas exactement l'un au-dessus de l'autre, le résultat est faux
 * d'autant, comme il a pu l'être pour Ératosthène (Syène n'est pas tout à fait au sud d'Alexandrie).
 */
export function measureEarth(world: World, A: Pick<Tribe, 'campX' | 'campY'>, B: Pick<Tribe, 'campX' | 'campY'>): number {
  const W = world.width, angle = (Math.abs(A.campY - B.campY) * 180) / world.height;
  if (angle < 1) return 0;
  const km = (dist(A.campX, A.campY, B.campX, B.campY, W) * GIRTH_KM) / W;
  return Math.round(((360 / angle) * km) / LEAGUES_A_DAY / 10) * 10;
}

function measure(p: People, t: Tribe, world: World, who: number, chronicle: Chronicle, tick: number): void {
  // Il faut un correspondant assez loin au nord ou au sud, et le plus possible sur la même ligne.
  const far = p.tribes
    .filter((o) => o !== t && o.population > 0 && isVillage(o) && (t.relations[o.id] ?? -1) > -0.2 && Math.abs(o.campY - t.campY) > 2)
    .sort((a, b) => Math.abs(a.campX - t.campX) / Math.abs(a.campY - t.campY) - Math.abs(b.campX - t.campX) / Math.abs(b.campY - t.campY))[0];
  const place = t.city || t.name, name = who >= 0 ? p.names[who] : 'Un savant';
  const days = far ? measureEarth(world, t, far) : 0;
  t.girth = days;
  if (who >= 0) honor(p, who, 1, 'a compris que la Terre est ronde');
  // Les deux premiers font parler d'eux ; ensuite, cela s'enseigne.
  if (p.tribes.filter((o) => o !== t && o.artsTold.includes('terre3')).length > 1) return;
  chronicle.add(
    tick,
    days > 700 && days < 3600
      ? `Le même jour à midi, un bâton planté à ${place} et un autre dans le village de la tribu ${far.name} n'ont pas la même ombre. ${name} fait compter les pas entre les deux, trace un cercle, et n'en croit pas ses calculs : la Terre est une boule, et il faudrait ${days.toLocaleString('fr-FR')} jours de marche pour en faire le tour.`
      : `Les navires qui s'éloignent disparaissent par la coque avant la voile, et l'ombre de la Terre sur la Lune est toujours ronde. ${name}, à ${place}, ose l'écrire : la Terre est une boule.`,
    t.id,
  );
}

/** La cité est prise : on brise les tablettes, et le vainqueur emporte celles que quelqu'un, chez lui, saura lire. Renvoie ce qui a été perdu (0..1). */
export function burnBooks(B: Tribe, A: Tribe | null, share: number): number {
  let most = 0;
  for (const a of ART_LIST) {
    const had = B.arts[a] ?? 0;
    if (!had) continue;
    most = Math.max(most, had);
    if (A && A.school > 0.3) A.arts[a] = Math.max(A.arts[a] ?? 0, had * 0.7);
    B.arts[a] = had * (1 - share);
  }
  B.school *= 1 - share;
  return most;
}

// --- Pour la fiche de tribu ---

export interface ScholarView {
  school: boolean;
  pupils: number;
  /** Combien de personnes savent écrire. */
  readers: number;
  scholars: number;
  study: '' | Art;
  /** Ce qu'elle sait, par matière : le nombre de pas franchis, et où l'on en est du suivant. */
  arts: { art: Art; steps: number; level: number }[];
  girth: number;
}
export const NO_SCHOLARS: ScholarView = { school: false, pupils: 0, readers: 0, scholars: 0, study: '', arts: [], girth: 0 };

export function scholarView(p: People, t: Tribe): ScholarView {
  const arts = ART_LIST.filter((a) => (t.arts[a] ?? 0) > 0.02).map((art) => ({ art, steps: artSteps(t, art), level: t.arts[art]! }));
  if (t.school < 0.3 && !arts.length) return NO_SCHOLARS;
  const members = p.members[t.id] ?? [];
  return {
    school: t.school >= 0.3,
    pupils: t.pupils,
    readers: members.filter((i) => p.alive[i] && p.know.writing[i] >= KNOWS).length,
    scholars: scholarsOf(p, t).length,
    study: t.study,
    arts,
    girth: knowsArt(t, 'terre', 3) ? t.girth : 0,
  };
}
