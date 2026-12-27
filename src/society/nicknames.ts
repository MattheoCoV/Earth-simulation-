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
const FOLK: Record<Trait, [Nick[], Nick[]]> = {
  generosity: [
    [['Poing-Fermé', 'Poing-Fermé', 'rien n’en sort'], ['Compte-Miettes', 'Compte-Miettes', 'il sait ce qu’il reste dans chaque jarre', 'elle sait ce qu’il reste dans chaque jarre'], ['Rends-le-Moi', 'Rends-le-Moi', 'c’est ce qu’il dit en prêtant', 'c’est ce qu’elle dit en prêtant'], ['Garde-Tout', 'Garde-Tout', 'on ne sait jamais, cela peut servir']],
    [['Main-Ouverte', 'Main-Ouverte', 'il donne sans compter', 'elle donne sans compter'], ['Table-Mise', 'Table-Mise', 'il y a toujours un bol de plus chez lui', 'il y a toujours un bol de plus chez elle'], ['Bon-Cœur', 'Bon-Cœur', 'on lui demande tout, et il dit oui', 'on lui demande tout, et elle dit oui'], ['Porte-Ouverte', 'Porte-Ouverte', 'on entre chez lui sans frapper', 'on entre chez elle sans frapper']],
  ],
  caution: [
    [['Casse-Cou', 'Casse-Cou', 'il ne regarde jamais où il saute', 'elle ne regarde jamais où elle saute'], ['Trompe-la-Mort', 'Trompe-la-Mort', 'trois chutes du même toit'], ['Passe-Devant', 'Passe-Devant', 'il y va, et il réfléchit après', 'elle y va, et elle réfléchit après'], ['Joue-avec-le-Feu', 'Joue-avec-le-Feu', 'les sourcils ont repoussé']],
    [['Pas-à-Pas', 'Pas-à-Pas', 'il regarde toujours où il met les pieds', 'elle regarde toujours où elle met les pieds'], ['Deux-Fois', 'Deux-Fois', 'il vérifie toujours une seconde fois', 'elle vérifie toujours une seconde fois'], ['Ferme-Bien', 'Ferme-Bien', 'il se relève la nuit pour la porte', 'elle se relève la nuit pour la porte'], ['Attends-Voir', 'Attends-Voir', 'c’est sa réponse à tout']],
  ],
  sociability: [
    [['l’Ours', 'l’Ourse', 'mieux vaut le laisser tranquille', 'mieux vaut la laisser tranquille'], ['Trois-Mots', 'Trois-Mots', 'par jour, et encore'], ['Porte-Close', 'Porte-Close', 'il est chez lui, mais il ne répond pas', 'elle est chez elle, mais elle ne répond pas'], ['le Muet', 'la Muette', 'il parle très bien, quand il veut', 'elle parle très bien, quand elle veut']],
    [['Langue-Pendue', 'Langue-Pendue', 'il parle à tout le monde', 'elle parle à tout le monde'], ['Boute-en-Train', 'Boute-en-Train', 'les fêtes commencent quand il arrive', 'les fêtes commencent quand elle arrive'], ['Tout-le-Monde', 'Tout-le-Monde', 'il connaît tout le monde, et leurs cousins', 'elle connaît tout le monde, et leurs cousins'], ['Conte-Moi', 'Conte-Moi', 'il veut l’histoire entière', 'elle veut l’histoire entière'], ['Sait-Tout', 'Sait-Tout', 'les nouvelles passent d’abord chez lui', 'les nouvelles passent d’abord chez elle']],
  ],
  drive: [
    [['Dort-Debout', 'Dort-Debout', 'jamais pressé', 'jamais pressée'], ['Après-la-Soupe', 'Après-la-Soupe', 'c’est quand il le fera', 'c’est quand elle le fera'], ['Bras-Ballants', 'Bras-Ballants', 'il regarde très bien les autres travailler', 'elle regarde très bien les autres travailler'], ['Demain', 'Demain', 'c’est pour demain'], ['Beau-Repos', 'Beau-Repos', 'il connaît tous les coins d’ombre', 'elle connaît tous les coins d’ombre']],
    [['Lève-Tôt', 'Lève-Tôt', 'au travail avant le soleil'], ['Dix-Bras', 'Dix-Bras', 'on dirait qu’il en a dix', 'on dirait qu’elle en a dix'], ['Tient-Bon', 'Tient-Bon', 'il finit ce qu’il commence', 'elle finit ce qu’elle commence'], ['Toujours-Prêt', 'Toujours-Prête', 'son sac est déjà fait']],
  ],
  curiosity: [
    [['Reste-Ici', 'Reste-Ici', 'le bout du champ lui suffit'], ['Comme-Avant', 'Comme-Avant', 'c’était mieux avant'], ['Vieux-Chemin', 'Vieux-Chemin', 'il passe toujours par le même', 'elle passe toujours par le même'], ['À-Quoi-Bon', 'À-Quoi-Bon', 'il pose la question, puis il rentre', 'elle pose la question, puis elle rentre']],
    [['Nez-au-Vent', 'Nez-au-Vent', 'toujours parti voir plus loin', 'toujours partie voir plus loin'], ['Et-Pourquoi', 'Et-Pourquoi', 'il le demandait déjà à trois ans', 'elle le demandait déjà à trois ans'], ['Démonte-Tout', 'Démonte-Tout', 'il ne remonte pas toujours', 'elle ne remonte pas toujours'], ['Fouille-Partout', 'Fouille-Partout', 'il trouve toujours quelque chose', 'elle trouve toujours quelque chose'], ['Œil-Ouvert', 'Œil-Ouvert', 'rien ne passe sans qu’il le voie', 'rien ne passe sans qu’elle le voie']],
  ],
};

/** Où l'on habite, quand le caractère ne dit rien. */
const HOMES: Nick[] = [
  ['du Pont', 'du Pont', 'sa maison est juste après le pont'], ['du Puits', 'du Puits', 'sa porte donne sur le puits'], ['de la Côte', 'de la Côte', 'sa maison est en haut, et il s’en plaint', 'sa maison est en haut, et elle s’en plaint'], ['du Four', 'du Four', 'sa maison sent le pain'],
  ['de la Ruelle', 'de la Ruelle', 'il faut tourner deux fois pour arriver chez lui', 'il faut tourner deux fois pour arriver chez elle'], ['du Bout', 'du Bout', 'sa maison est la dernière du chemin'], ['de la Rive', 'de la Rive', 'il a les pieds dans l’eau chaque printemps', 'elle a les pieds dans l’eau chaque printemps'], ['du Bois', 'du Bois', 'sa maison touche les arbres'],
];

/** Le trait le plus marqué, s'il l'est vraiment. */
function marked<N>(p: People, i: number, table: Record<Trait, [N, N]>, least: number): N | null {
  let best: N | null = null, top = least;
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
  if (nature && hash(i, 73) < 0.8) return nature[Math.floor(hash(i, 74) * nature.length)];
  if (p.post[i] >= 0) return ['des Champs', 'des Champs', 'sa maison est loin du village'];
  if (hash(i, 75) < 0.7) return HOMES[Math.floor(hash(i, 76) * HOMES.length)];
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
