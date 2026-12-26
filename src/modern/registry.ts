import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Chronicle } from '../events/chronicle';
import { firstName } from '../society/nicknames';
import { Job } from '../society/trades';
import { useOf } from './state';

/**
 * L'état civil.
 *
 * Jusque-là, un surnom mourait avec celui qui le portait. Quand les droits de chacun entrent dans la vie d'une ville, un commis fait le tour
 * des maisons avec un gros registre et écrit ce qu'il entend : « le Jeune » devient « Lejeune », la maison près du pont devient « Dupont »,
 * et ce nom-là passe aux enfants. Chaque peuple a sa manière : ici le nom vient du père, là de la mère ; ici d'un lieu, là d'un métier ou d'un aïeul.
 *
 * Rien ici ne touche au hasard de la partie : tout se tire de `hash`. Le nom suit le prénom dans `names`, et `byname` dit d'où il vient.
 */
export interface Registry {
  /** Quand on a ouvert le registre (-1 : pas encore). */
  since: number;
  /** Part des gens qui y sont écrits (0..1). */
  share: number;
  /** Les noms les plus portés, et par combien de personnes. */
  top: [name: string, bearers: number][];
}

/** Ce qui distingue un nom de famille d'un surnom, dans `byname`. */
const FAMILY = 'nom de famille venu ';
export const isFamilyName = (why: string) => why.startsWith(FAMILY);
const surname = (name: string) => name.slice(name.indexOf(' ') + 1);

const YEAR = 360 * 24;
/** Le tour des maisons prend un an. */
const ROUNDS = 12;

type Origin = readonly [name: string, from: string];
const PLACES: Origin[] = [
  ['Dupont', 'd’une maison près du pont'], ['Dumoulin', 'd’une maison à côté du moulin'], ['Duval', 'd’une maison au fond du vallon'], ['Dubois', 'd’une maison à la lisière du bois'],
  ['Delarive', 'd’une maison au bord de l’eau'], ['Duchemin', 'd’une maison au bord du chemin'], ['Dumarais', 'd’un pré qui prenait l’eau'], ['Dugué', 'du gué où l’on passait la rivière'],
  ['Deschamps', 'd’une ferme au milieu des champs'], ['Laforge', 'd’une maison qui sentait le charbon de la forge'], ['Fontaine', 'd’une maison en face de la fontaine'], ['Delaporte', 'd’une maison contre la porte de la ville'],
  ['Dupré', 'd’un pré que l’on fauchait deux fois'], ['Duverger', 'de six pommiers et d’une clôture'], ['Delacour', 'd’une maison au fond d’une cour'], ['Dumur', 'd’une maison adossée au rempart'],
  ['Dufour', 'de la rue du four'], ['Dupuits', 'd’une maison à côté du puits'], ['Lagrange', 'd’une grange où l’on avait fini par habiter'], ['Dumont', 'd’une maison en haut de la côte'],
  ['Duclos', 'd’un champ fermé par une haie'], ['Desnoyers', 'de trois noyers devant une porte'], ['Dubuisson', 'd’un buisson que personne n’a jamais taillé'], ['Laroche', 'd’une maison contre un rocher'],
  ['Durieu', 'd’un ruisseau qui passait dans la cuisine, certaines années'], ['Desruelles', 'd’une ruelle où deux personnes ne se croisaient pas'], ['Delaplace', 'd’une maison sur la place'], ['Vallée', 'de la vallée d’à côté'],
];
const TRADES: Origin[] = [
  ['Potier', 'd’un aïeul potier'], ['Tisserand', 'd’un aïeul tisserand'], ['Meunier', 'd’un aïeul meunier'], ['Charron', 'd’un aïeul qui faisait des roues'], ['Fournier', 'd’un aïeul qui tenait le four'],
  ['Berger', 'd’un aïeul berger'], ['Boucher', 'd’un aïeul boucher'], ['Charpentier', 'd’un aïeul charpentier'], ['Couvreur', 'd’un aïeul couvreur'], ['Tonnelier', 'd’un aïeul tonnelier'], ['Cordier', 'd’un aïeul qui faisait des cordes'],
  ['Verrier', 'd’un aïeul verrier'], ['Pêcheur', 'd’un aïeul pêcheur'], ['Carrier', 'd’un aïeul qui taillait la pierre'], ['Bouvier', 'd’un aïeul qui menait les bœufs'], ['Tanneur', 'd’un aïeul tanneur, au bout du village, contre le vent'],
  ['Fabre', 'd’un aïeul forgeron'], ['Masson', 'd’un aïeul maçon'], ['Sabotier', 'd’un aïeul qui faisait des sabots'], ['Cloutier', 'd’un aïeul qui faisait des clous'], ['Marchand', 'd’un aïeul marchand'], ['Vigneron', 'd’un aïeul vigneron'],
  ['Teinturier', 'd’un aïeul teinturier, dont les mains étaient bleues'], ['Passeur', 'd’un aïeul passeur'], ['Marin', 'd’un aïeul marin'], ['Chasseur', 'd’un aïeul chasseur'],
];
/** Quand l'aïeul avait un vrai métier, c'est celui-là. */
const OF_JOB: Partial<Record<Job, string>> = { [Job.Potter]: 'Potier', [Job.Weaver]: 'Tisserand', [Job.Merchant]: 'Marchand', [Job.Smith]: 'Fabre', [Job.Sailor]: 'Marin' };
/** Une terminaison par peuple pour dire « enfant de » (souvent aucune). */
const CHILD_OF = ['', '', '', 'ik', 'or', 'esh', 'une', 'ane'];

/** Comment un peuple nomme ses familles : par qui le nom passe, et d'où il vient le plus souvent. */
export const customOf = (t: Pick<Tribe, 'id'>) => ({ mother: hash(t.id, 811) < 0.35, way: Math.floor(hash(t.id, 812) * 3), ending: CHILD_OF[Math.floor(hash(t.id, 813) * CHILD_OF.length)] });

/** « le Jeune » devient « Lejeune », « Nez-au-Vent » « Nezauvent » : le commis écrit ce qu'il entend. */
export function fuse(nick: string): string {
  const w = nick.toLowerCase().replace(/[’ -]/g, '').replace(/à/g, 'a');
  return w.charAt(0).toUpperCase() + w.slice(1);
}
/** « enfant de Trachia », à la manière de ce peuple. */
const childOf = (name: string, ending: string) => (ending ? name.replace(/[aeiouy]+$/, '') + ending : name);

/** Un nom tout neuf pour les descendants de cette personne (toujours le même pour elle). */
function coin(p: People, t: Tribe, root: number): Origin {
  const { way, ending } = customOf(t), nick = p.byname[root] && !isFamilyName(p.byname[root]) ? surname(p.names[root]) : '';
  if (nick && hash(root, 821) < 0.55) return [fuse(nick), `d’un surnom, « ${nick} »`];
  const how = hash(root, 822) < 0.6 ? way : Math.floor(hash(root, 823) * 3), pick = (bank: Origin[]) => bank[Math.floor(hash(root, 824) * bank.length)];
  // Personne ne descend de soi-même : qui n'a pas de parents connus prend le nom de sa rue.
  if (how === 0 || (how === 2 && p.alive[root])) return pick(PLACES);
  if (how === 1) return TRADES.find(([n]) => n === OF_JOB[p.job[root] as Job]) ?? pick(TRADES);
  const elder = firstName(p.names[root]);
  return [childOf(elder, ending), `d’${p.sex[root] ? 'un aïeul' : 'une aïeule'} du nom ${/^[aeiouyéèêœ]/i.test(elder) ? 'd’' : 'de '}${elder}`];
}

/** Écrit quelqu'un au registre, après son père ou sa mère : toute une famille porte ainsi le même nom, même si l'aïeul est mort depuis longtemps. */
function enrol(p: People, t: Tribe, i: number, up = 0): void {
  if (isFamilyName(p.byname[i] ?? '')) return;
  const [first, second] = customOf(t).mother ? [p.mother[i], p.father[i]] : [p.father[i], p.mother[i]], parent = first >= 0 ? first : second;
  // Celui ou celle qui commande garde le nom que le peuple lui a donné, et le transmet.
  const own = parent < 0 || up >= 3 || (t.ruler === i && !!p.byname[i]);
  let name: string, from: string;
  if (own) [name, from] = coin(p, t, i);
  // Un parent parti vivre chez d'autres garde son nom là-bas : on ne le renomme pas d'ici.
  else if (p.alive[parent] && p.tribe[parent] !== t.id && !isFamilyName(p.byname[parent] ?? '')) [name, from] = coin(p, t, parent);
  else {
    enrol(p, t, parent, up + 1);
    p.names[i] = `${firstName(p.names[i])} ${surname(p.names[parent])}`;
    p.byname[i] = p.byname[parent];
    return;
  }
  p.names[i] = `${firstName(p.names[i])} ${name}`;
  p.byname[i] = FAMILY + from;
}

const nameOf = (t: Tribe) => t.city || t.name;

/** Ce que l'on raconte le jour où l'on ouvre le registre. */
function tell(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const c = nameOf(t), before = p.tribes.filter((o) => o !== t && o.modern.registry.since >= 0), first = !before.length;
  const line = customOf(t).mother && !before.some((o) => customOf(o).mother) ? ' Ici, les enfants prennent le nom de leur mère, et personne n’y voit rien d’étrange.' : '';
  const who = (p.members[t.id] ?? []).find((i) => p.alive[i] && p.age[i] > 30 && p.byname[i] && !isFamilyName(p.byname[i]) && t.ruler !== i);
  if (first && who !== undefined) {
    const nick = surname(p.names[who]);
    chronicle.add(tick, `Un commis de ${c} frappe à chaque porte, un gros registre sous le bras. Il demande à chacun comment on l’appelle, et il écrit ce qu’il entend. « ${nick} » devient « ${fuse(nick)} ». Dans cent ans, une famille entière portera ce nom sans savoir pourquoi.${line}`, t.id);
  } else {
    const say = [
      `${c} ouvre un registre des naissances, des mariages et des morts. Ceux qui n’ont pas de nom de famille ont jusqu’à dimanche pour en trouver un.`,
      `On compte les gens de ${c}, un par un et par écrit. Chacun repart avec un nom de famille. La ville, elle, sait enfin qui n’a pas payé l’impôt.`,
      `À ${c}, il y avait onze personnes du même nom dans la même rue, et une seule lettre à porter. Le facteur demande des noms de famille. On les lui donne.`,
    ];
    chronicle.add(tick, say[(before.length - 1 + say.length) % say.length] + line, t.id);
  }
}

/** Chaque jour, un trentième des gens passe devant le commis ; chaque mois, on compte. */
export function dailyRegistry(p: People, t: Tribe, chronicle: Chronicle, tick: number, day: number): void {
  const m = t.modern;
  if (m.registry.since < 0) {
    if ((day + t.id * 7) % 30 || useOf(t, 'droits') < 0.25 || t.population < 60) return;
    tell(p, t, chronicle, tick);
    m.registry = { since: tick, share: 0, top: [] };
  }
  const members = p.members[t.id] ?? [], months = ((tick - m.registry.since) / YEAR) * 12;
  for (const i of members) if ((i + day) % 30 === 0 && p.alive[i] && months >= Math.floor(hash(i, 841) * ROUNDS)) enrol(p, t, i);
  if ((day + t.id * 7) % 30) return;
  const by = new Map<string, number>();
  let n = 0, all = 0;
  for (const i of members) {
    if (!p.alive[i]) continue;
    all++;
    if (!isFamilyName(p.byname[i] ?? '')) continue;
    n++;
    by.set(surname(p.names[i]), (by.get(surname(p.names[i])) ?? 0) + 1);
  }
  m.registry.share = n / Math.max(1, all);
  m.registry.top = [...by].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 6);
}

/** Une ville qui sait qui habite où lève mieux l'impôt, et retrouve plus vite les gens. */
export function registered(t: Tribe): void {
  const { fx, registry } = t.modern;
  fx.tresor += 0.06 * registry.share;
  fx.ordre += 0.04 * registry.share;
}
