import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { forgiveDebts } from './bondage';
import { isVillage, scribes } from './cohesion';
import { head, title, will } from './polity';
import { honor } from './prestige';
import { ROAD } from './realm';
import { SEA_LANE } from './seafaring';

/**
 * Les lois écrites.
 *
 * Loi du monde : les mêmes torts reviennent toujours. Tant qu'on se connaît tous, on les règle à la voix et de mémoire ;
 * dans une cité, chacun a sa version. Un jour, quelqu'un fait écrire la règle, et on la dresse là où tout le monde passe.
 * Chaque sorte de tort s'accumule à son rythme (vengeances, dettes, impôts trop lourds, captifs, mesures truquées, héritages
 * disputés, digues mal tenues, étrangers sans droits, bois coupés trop vite, rues qui brûlent), et la loi qui vient d'abord est celle dont le village a le plus besoin : deux cités n'ont pas les mêmes lois.
 * Certaines coûtent à ceux qui gouvernent. Un chef avide les refuse jusqu'à ce que la colère l'y force ;
 * une assemblée de citoyens les vote presque tout de suite.
 */
export type LawKind = 'sang' | 'dette' | 'impot' | 'captifs' | 'mesures' | 'heritage' | 'eau' | 'etrangers' | 'foret' | 'feu';

export interface Law {
  kind: LawKind;
  tick: number;
  /** Qui l'a fait écrire (« le chef Oum », « l'assemblée »). */
  by: string;
}

interface Text {
  /** Ce qui est gravé, et en deux mots pour la fiche. */
  says: string;
  short: string;
  /** Pourquoi maintenant. */
  why: string;
  /** Ceux qui gouvernent y perdent quelque chose. */
  costly: boolean;
}

export const LAWS: Record<LawKind, Text> = {
  sang: { says: 'Qui blesse ou tue sera jugé. Nul ne se venge lui-même.', short: 'les blessures et les meurtres se jugent', why: 'trop de familles se vengeaient elles-mêmes', costly: false },
  dette: { says: 'Nul ne perd sa liberté pour une dette.', short: 'nul ne perd sa liberté pour une dette', why: 'trop des siens servaient pour un peu de grain emprunté', costly: true },
  impot: { says: 'Le grenier prend une mesure sur huit, jamais davantage.', short: 'l’impôt ne dépasse pas un huitième', why: 'on ne savait jamais ce que le chef prendrait', costly: true },
  captifs: { says: 'Qui a servi sept ans est libre.', short: 'un captif est libre au bout de sept ans', why: 'les captifs s’enfuyaient ou se soulevaient', costly: true },
  mesures: { says: 'Une seule mesure pour le grain, un seul poids pour le métal.', short: 'mêmes poids et mêmes mesures pour tous', why: 'chaque marchand apportait sa propre mesure', costly: false },
  heritage: { says: 'La place du chef va à son aîné, et nul ne la dispute.', short: 'l’aîné succède, et nul ne le conteste', why: 'chaque succession divisait les siens', costly: false },
  eau: { says: 'Chacun cure son bout de canal. Qui laisse sa digue céder rend au voisin le grain perdu.', short: 'chacun entretient son bout de canal et paie les dégâts', why: 'une digue mal tenue noyait le champ d’à côté', costly: false },
  foret: { says: 'Qui coupe un arbre épargne la souche. Le bois autour du sanctuaire n’est à personne : qui y touche paie.', short: 'on épargne la souche des arbres, et nul ne touche au bois sacré', why: 'il ne restait plus un arbre à une matinée de marche', costly: false },
  feu: { says: 'Nul ne bâtit contre le mur du voisin. Chaque rue garde de l’eau, et qui entend crier au feu accourt.', short: 'de l’espace entre les maisons, et de l’eau dans chaque rue', why: 'la cité avait brûlé d’un bout à l’autre', costly: false },
  etrangers: { says: 'Qui vit ici depuis dix ans, y travaille et y paie sa part, est d’ici.', short: 'au bout de dix ans, qui vient d’ailleurs devient d’ici', why: 'des gens nés ailleurs faisaient vivre le village sans y avoir de voix', costly: true },
};

const YEAR = 360 * TICKS_PER_DAY;
/** La part du grain que la loi permet au plus. */
export const LEVY_CAP = 0.125;

export function freshLaws() {
  return {
    laws: [] as Law[],
    /** Torts qui s'accumulent, par sorte ; à 1, une loi devient nécessaire. */
    wrongs: {} as Partial<Record<LawKind, number>>,
  };
}

export const hasLaw = (t: Tribe, kind: LawKind) => t.laws.some((l) => l.kind === kind);

/** Un tort de plus de cette sorte. */
export function wrong(t: Tribe, kind: LawKind, amount: number): void {
  if (!hasLaw(t, kind)) t.wrongs[kind] = Math.min(3, (t.wrongs[kind] ?? 0) + amount);
}

/** Avec combien de voisins fait-elle régulièrement commerce ? */
export function partners(p: People, t: Tribe): number {
  let n = 0;
  for (const o of p.tribes) {
    if (o === t || o.population <= 0) continue;
    const [lo, hi] = t.id < o.id ? [t, o] : [o, t];
    if ((lo.roads[hi.id] ?? 0) >= ROAD || (lo.seaRoutes[hi.id] ?? 0) >= SEA_LANE) n++;
  }
  return n;
}

/** Une fois par mois : les torts s'ajoutent, et le plus lourd finit par donner une loi. */
export function monthlyLaws(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!isVillage(t) || t.population < 50) return;
  // Plus on est nombreux, moins on se connaît : les disputes tournent plus souvent au sang.
  wrong(t, 'sang', 0.0035 * Math.max(0, (t.population - 60) / 40));
  if (t.levy > LEVY_CAP) wrong(t, 'impot', 0.03 * t.grudge + 0.05 * (t.levy - LEVY_CAP));
  if (t.captives) wrong(t, 'captifs', 0.02 * Math.min(1, t.captives / (0.15 * t.population)));
  wrong(t, 'mesures', 0.004 * Math.min(4, partners(p, t)));

  if (t.hall < 0.7 || !scribes(p, t) || tick - (t.laws[t.laws.length - 1]?.tick ?? -1e9) < YEAR) return;
  const kinds = (Object.keys(t.wrongs) as LawKind[]).filter((k) => t.wrongs[k]! >= 1 && !hasLaw(t, k) && (k !== 'heritage' || t.rule === 'chef'));
  const kind = kinds.sort((a, b) => t.wrongs[b]! - t.wrongs[a]!)[0];
  if (!kind) return;
  const { costly } = LAWS[kind];
  const soul = will(p, t);
  const ready = t.rule === 'citoyens' ? 0.4 : (costly ? 0.05 * (0.2 + soul.generosity) : 0.15) * (t.rule === 'conseil' ? 1.4 : 1) * (1 + 4 * t.crisis);
  if (rng.chance(ready)) enact(p, t, kind, chronicle, tick);
}

export function enact(p: People, t: Tribe, kind: LawKind, chronicle: Chronicle, tick: number): void {
  const law = LAWS[kind];
  const first = !t.laws.length;
  t.laws.push({ kind, tick, by: head(p, t, false) });
  delete t.wrongs[kind];
  const chief = leaderOf(p, t);
  if (chief >= 0) honor(p, chief, 0.6, first ? 'a fait graver les premières lois' : 'a fait écrire une loi');
  t.grudge *= kind === 'impot' || kind === 'dette' ? 0.4 : 0.8;
  if (kind === 'impot') t.levy = Math.min(t.levy, LEVY_CAP);
  const freed = kind === 'dette' ? forgiveDebts(p, t) : 0;
  const where = t.hallKind === 'temple' ? 'devant le temple' : 'devant la grande maison';
  const how = t.rule === 'citoyens' ? 'vote une loi, qu’on grave' : t.rule === 'conseil' ? 'fait écrire une loi, qu’on grave' : 'fait graver une loi';
  chronicle.add(
    tick,
    `${title(p, t)} ${how} sur une pierre dressée ${where} : « ${law.says} » ${cap(law.why)}.${freed ? ` Les dettes sont effacées, et ${freed > 1 ? `${freed} personnes retrouvent leur` : 'une personne retrouve sa'} liberté.` : ''}${first ? ` C'est la première loi écrite de ${t.city || `la tribu ${t.name}`}.` : ''}`,
    t.id,
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
