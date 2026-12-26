import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Chronicle } from '../events/chronicle';
import { redHaired } from '../render/looks';
import { JOB_NAMES, Job } from './trades';

/**
 * Les surnoms. On naît avec un nom court, et la vie en ajoute parfois un autre : une cicatrice, un exploit,
 * une façon de régner, un caractère. Dans une ville où trois personnes portent le même nom, il faut bien
 * les distinguer : c'est ainsi que sont nés beaucoup de noms de famille du Moyen Âge.
 *
 * Le surnom suit le nom (« Biar Trois-Doigts ») : tout ce qui nomme quelqu'un le dit donc aussi.
 * Rien ici ne touche au hasard de la partie : les surnoms ne changent pas l'histoire.
 */

/** Au masculin, au féminin, et pourquoi (au masculin, au féminin s'il diffère). */
type Nick = readonly [m: string, f: string, why: string, whyF?: string];

const SCARS: Nick[] = [
  ['Trois-Doigts', 'Trois-Doigts', 'deux doigts perdus dans un combat'],
  ['le Balafré', 'la Balafrée', 'une cicatrice gardée d’un combat'],
  ['le Borgne', 'la Borgne', 'un œil perdu dans un combat'],
  ['le Boiteux', 'la Boiteuse', 'une blessure qui n’a jamais bien guéri'],
  ['Nez-Cassé', 'Nez-Cassé', 'un coup reçu en pleine figure'],
  ['Dur-à-Tuer', 'Dure-à-Tuer', 'laissé pour mort, et revenu', 'laissée pour morte, et revenue'],
];

/** Les chasseurs sont nombreux : à chacun le sien, jamais deux fois le même dans une tribu. */
export const HUNTERS: Nick[] = [
  ['Sans-Bruit', 'Sans-Bruit', 'le gibier ne l’entend pas venir'],
  ['Œil-de-Faucon', 'Œil-de-Faucon', 'il voit une bête avant tout le monde', 'elle voit une bête avant tout le monde'],
  ['Longue-Lance', 'Longue-Lance', 'il touche de plus loin que les autres', 'elle touche de plus loin que les autres'],
  ['Tue-Loup', 'Tue-Loup', 'un loup de moins autour du camp'],
  ['Nez-de-Chien', 'Nez-de-Chien', 'une piste vieille de deux jours lui suffit'],
  ['Trois-Cerfs', 'Trois-Cerfs', 'trois cerfs en une seule chasse'],
  ['Pied-de-Biche', 'Pied-de-Biche', 'il court aussi vite que ce qu’il chasse', 'elle court aussi vite que ce qu’elle chasse'],
  ['Longue-Piste', 'Longue-Piste', 'des jours entiers derrière la même bête'],
];

/** Ce qu'on retient d'un exploit (le texte de fame, voir prestige.ts). */
const FEATS: [RegExp, Nick][] = [
  [/guériss/, ['Mains-Douces', 'Mains-Douces', 'il soigne tout le monde', 'elle soigne tout le monde']],
  [/tournoi|duel/, ['Bras-de-Fer', 'Bras-de-Fer', 'personne ne l’a fait plier']],
  [/aux jeux de/, ['Pied-Léger', 'Pied-Léger', 'une couronne gagnée aux jeux']],
  [/chanté/, ['Belle-Voix', 'Belle-Voix', 'on se tait quand il chante', 'on se tait quand elle chante']],
  [/faisant rire/, ['Grand-Rire', 'Grand-Rire', 'il fait rire jusqu’au chef', 'elle fait rire jusqu’au chef']],
  [/sagesse/, ['le Sage', 'la Sage', 'on vient de loin lui demander conseil']],
  [/captifs|libertés?/, ['Brise-Chaînes', 'Brise-Chaînes', 'des gens lui doivent leur liberté']],
  [/villes que personne/, ['Longues-Jambes', 'Longues-Jambes', 'des années passées sur les routes']],
  [/la mer|une flotte|colonie/, ['Pied-Marin', 'Pied-Marin', 'la mer ne lui fait pas peur']],
  [/exil/, ['l’Exilé', 'l’Exilée', 'des années passées loin des siens']],
  [/puits/, ['le Sourcier', 'la Sourcière', 'il a trouvé l’eau sous le village', 'elle a trouvé l’eau sous le village']],
  [/des bêtes à la tribu/, ['Vole-Bœufs', 'Vole-Bœufs', 'des bêtes prises de nuit chez les voisins']],
  [/nourri les siens|tout donné|une fête|aux pauvres|généreu/, ['Main-Ouverte', 'Main-Ouverte', 'personne ne repart de chez lui le ventre vide', 'personne ne repart de chez elle le ventre vide']],
  [/pardonné|tendu la main/, ['le Clément', 'la Clémente', 'il a pardonné quand il pouvait punir', 'elle a pardonné quand elle pouvait punir']],
  [/lois?$/, ['le Juste', 'la Juste', 'la loi est la même pour tous, et c’est écrit']],
  [/a pris le pouvoir/, ['Main-de-Fer', 'Main-de-Fer', 'il gouverne seul', 'elle gouverne seule']],
  [/achev|a bâti|hôtel/, ['le Bâtisseur', 'la Bâtisseuse', 'ce qu’il a bâti se voit de loin', 'ce qu’elle a bâti se voit de loin']],
  [/bataille|une armée|un raid|une attaque|un siège|son château|ennemi|a pris /, ['Cœur-de-Loup', 'Cœur-de-Loup', 'il n’a pas reculé', 'elle n’a pas reculé']],
  [/donné aux siens|appris aux siens|poudre|feu du vin|la Terre|en plein jour/, ['l’Ingénieux', 'l’Ingénieuse', 'il a trouvé ce que personne ne cherchait', 'elle a trouvé ce que personne ne cherchait']],
];

type Trait = 'curiosity' | 'caution' | 'sociability' | 'generosity' | 'drive';
const TRAITS: Trait[] = ['generosity', 'caution', 'sociability', 'drive', 'curiosity'];

/** Ce qu'un peuple dit de qui le mène : d'abord quand le trait est bas, puis quand il est haut. */
const RULERS: Record<Trait, [Nick, Nick]> = {
  generosity: [['le Rapace', 'la Rapace', 'il garde tout pour lui', 'elle garde tout pour elle'], ['le Bon', 'la Bonne', 'il partage quand le grain manque', 'elle partage quand le grain manque']],
  caution: [['le Hardi', 'la Hardie', 'il décide vite, et passe devant', 'elle décide vite, et passe devant'], ['le Prudent', 'la Prudente', 'rien ne se décide avant d’avoir tout pesé']],
  sociability: [['le Taciturne', 'la Taciturne', 'trois mots suffisent à sa journée'], ['le Bien-Aimé', 'la Bien-Aimée', 'il connaît chacun par son nom', 'elle connaît chacun par son nom']],
  drive: [['le Fainéant', 'la Fainéante', 'on attend souvent ses décisions'], ['l’Infatigable', 'l’Infatigable', 'debout avant tout le monde']],
  curiosity: [['l’Entêté', 'l’Entêtée', 'on a toujours fait ainsi, et c’est tout'], ['Mille-Questions', 'Mille-Questions', 'il veut tout comprendre', 'elle veut tout comprendre']],
};

/** Entre deux personnes du même nom, celui de tous les jours. */
const FOLK: Record<Trait, [Nick, Nick]> = {
  generosity: [['Poing-Fermé', 'Poing-Fermé', 'rien n’en sort'], ['Main-Ouverte', 'Main-Ouverte', 'il donne sans compter', 'elle donne sans compter']],
  caution: [['Casse-Cou', 'Casse-Cou', 'il ne regarde jamais où il saute', 'elle ne regarde jamais où elle saute'], ['Pas-à-Pas', 'Pas-à-Pas', 'il regarde toujours où il met les pieds', 'elle regarde toujours où elle met les pieds']],
  sociability: [['l’Ours', 'l’Ourse', 'mieux vaut le laisser tranquille', 'mieux vaut la laisser tranquille'], ['Langue-Pendue', 'Langue-Pendue', 'il parle à tout le monde', 'elle parle à tout le monde']],
  drive: [['Dort-Debout', 'Dort-Debout', 'jamais pressé', 'jamais pressée'], ['Lève-Tôt', 'Lève-Tôt', 'au travail avant le soleil']],
  curiosity: [['Reste-Ici', 'Reste-Ici', 'le bout du champ lui suffit'], ['Nez-au-Vent', 'Nez-au-Vent', 'toujours parti voir plus loin', 'toujours partie voir plus loin']],
};

/** Le trait le plus marqué, s'il l'est vraiment. */
function marked(p: People, i: number, table: Record<Trait, [Nick, Nick]>, least: number): Nick | null {
  let best: Nick | null = null, top = least;
  for (const t of TRAITS) {
    const v = p[t][i] - 0.5;
    if (Math.abs(v) > top) (top = Math.abs(v)), (best = table[t][v > 0 ? 1 : 0]);
  }
  return best;
}

const elided = (word: string) => (/^[aeiouhéèêà]/i.test(word) ? `l’${word}` : '');
/** Son métier, tant que le nom tient en un mot : « le Potier », « l’Orfèvre ». */
function trade(p: People, i: number): Nick | null {
  const job = p.job[i] as Job;
  if (job === Job.None || job === Job.Soldier || job === Job.Guard) return null;
  const [m, f] = JOB_NAMES[job].map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  if (!m || m.includes(' ')) return null;
  return [elided(m) || `le ${m}`, elided(f) || `la ${f}`, 'c’est son métier'];
}

/** Assez grand pour qu'on parle de lui, et pas encore surnommé. */
const FROM = 13;
export const firstName = (name: string) => name.split(' ')[0];

/** Donne ce surnom, une fois pour toutes. */
function call(p: People, i: number, n: Nick): string {
  const nick = p.sex[i] ? n[0] : n[1];
  p.names[i] = `${firstName(p.names[i])} ${nick}`;
  p.byname[i] = (!p.sex[i] && n[3]) || n[2];
  return nick;
}

/** Ce que sa vie lui a valu, s'il y a de quoi. */
function earned(p: People, i: number, t: Tribe, tick: number): Nick | null {
  const free = (n: Nick) => !(p.members[t.id] ?? []).some((j) => p.alive[j] && p.byname[j] && p.names[j].endsWith(` ${p.sex[j] ? n[0] : n[1]}`));
  if (tick - p.woundedAt[i] < 24 * 32 && hash(i, 31) < 0.6) return SCARS[Math.floor(hash(i, 37) * SCARS.length)];
  if (t.ruler === i && hash(i, 41 + Math.floor(tick / (24 * 30))) < 0.03) return marked(p, i, RULERS, 0.12);
  const feat = p.fame[i];
  if (feat && /chasseu/.test(feat)) {
    if (hash(i, 43) > 0.3) return null;
    const from = Math.floor(hash(i, 71) * HUNTERS.length);
    return HUNTERS.map((_, k) => HUNTERS[(from + k) % HUNTERS.length]).find(free) ?? null;
  }
  if (feat && hash(i, 43) < 0.55) {
    const nick = FEATS.find(([re]) => re.test(feat))?.[1];
    return nick && free(nick) ? nick : null;
  }
  if (p.pest[i] === -1 && hash(i, 47) < 0.3) return ['le Rescapé', 'la Rescapée', 'il a guéri de la peste', 'elle a guéri de la peste'];
  if (p.age[i] >= 70 && hash(i, 53) < 0.4) return ['l’Ancien', 'l’Ancienne', 'plus personne ne se souvient de sa jeunesse'];
  if (redHaired(i) && hash(i, 59) < 0.7) return ['le Roux', 'la Rousse', 'ses cheveux se voient de loin'];
  return null;
}

/** Pour ne plus confondre deux personnes du même nom : le roux, le potier, celui des champs, ou le plus jeune. */
function distinguish(p: People, i: number): Nick {
  if (redHaired(i)) return ['le Roux', 'la Rousse', 'ses cheveux se voient de loin'];
  const byTrade = trade(p, i);
  if (byTrade && hash(i, 61) < 0.7) return byTrade;
  const nature = marked(p, i, FOLK, 0.2);
  if (nature) return nature;
  if (p.post[i] >= 0) return ['des Champs', 'des Champs', 'sa maison est loin du village'];
  return ['le Jeune', 'la Jeune', 'quelqu’un de plus âgé porte déjà ce nom'];
}

/** Chaque jour, un trentième des gens : leur mois leur a-t-il valu un surnom ? */
export function dailyNicknames(p: People, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    // Une fois par mois, on compte aussi ceux qui portent le même nom.
    const eldest = (day + t.id) % 30 === 0 ? new Map<string, number>() : null;
    for (const i of members) {
      if (!p.alive[i] || p.age[i] < FROM) continue;
      const known = !!p.byname[i];
      if (!known && (i + day) % 30 === 0) {
        const nick = earned(p, i, t, tick);
        if (nick) {
          const before = p.names[i], given = call(p, i, nick);
          if (t.ruler === i) chronicle.add(tick, `La tribu ${t.name} n’appelle plus ${before} que « ${given} » : ${p.byname[i]}.`, t.id);
          else if (members.length < 150) chronicle.add(tick, `On appelle désormais ${before} « ${given} » : ${p.byname[i]}.`, t.id);
          continue;
        }
      }
      if (!eldest || known) continue;
      const same = eldest.get(p.names[i]);
      if (same === undefined) eldest.set(p.names[i], i);
      else {
        const young = p.age[same] < p.age[i] ? same : i;
        eldest.set(p.names[i], young === i ? same : i);
        if (hash(young, 67) < 0.5) call(p, young, distinguish(p, young));
      }
    }
  }
}
