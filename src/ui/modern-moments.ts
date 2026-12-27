import type { People } from '../agents/people';
import { AMBITIONS } from '../society/ambitions';
import { ADVICES } from '../society/chosen';
import { EDIFICES } from '../modern/edifices';
import { ERAS } from '../modern/eras';
import { FEATS } from '../modern/feats';
import { LINES } from '../modern/lines';
import { TECHS, type Field } from '../modern/techs';
import { GENII } from '../society/genius';
import { CENTURY, LAURELS } from '../society/laurels';
import type { MomentKind } from './moments';
import { borderKind } from './border-moments';
import { rivalKind } from './rival-moments';

/**
 * Reconnaître une nouvelle des temps modernes sans écrire une règle par technologie : chaque ligne des tableaux porte déjà son récit.
 * On garde de chacun le plus long morceau qui ne change pas, et l'on regarde si la nouvelle le contient.
 */
const FIELD_ICON: Record<Field, string> = { sciences: 'atom', énergie: 'zap', industrie: 'factory', transports: 'train', champs: 'wheat', bâtiment: 'house', santé: 'heart-pulse', armée: 'swords', nouvelles: 'book-open', société: 'users' };
/** Rare dans une phrase, et jamais dans un nom. */
const HOLE = '\u0001';
const core = (text: string) => text.split(HOLE).reduce((a, b) => (b.length > a.length ? b : a), '');

let known: [string, MomentKind][] | null = null;
function table(): [string, MomentKind][] {
  const out: [string, MomentKind][] = [], add = (text: string, k: MomentKind) => out.push([core(text), k]);
  for (const e of ERAS) add(e.text(HOLE), { icon: 'milestone', tone: '', weight: 10 });
  for (const f of FEATS) add(f.tale(HOLE, HOLE, (m) => m), { icon: 'trophy', tone: 'doux', weight: 10 });
  for (const d of Object.values(TECHS)) add(d.tale(HOLE, HOLE), { icon: FIELD_ICON[d.field], tone: d.field === 'armée' ? 'rude' : 'doux', weight: 9 });
  for (const e of Object.values(EDIFICES)) add(e.first(HOLE), e.wonder ? { icon: 'landmark', tone: 'doux', weight: 11 } : { icon: e.district === 'industrie' || e.district === 'mine' ? 'factory' : 'landmark', tone: '', weight: 7 });
  for (const l of Object.values(LINES)) add(l.first(HOLE, HOLE), { icon: 'train', tone: 'doux', weight: 9 }), add(l.then(HOLE, HOLE), { icon: 'train', tone: '', weight: 5 });
  // (Un talent se gagne à tout âge : sa ligne aussi porte son récit.)
  for (const g of Object.values(GENII)) add(g.first(HOLE), { icon: 'flag', tone: 'doux', weight: 9 }), add(g.again(HOLE), { icon: 'flag', tone: 'doux', weight: 8 }), add(g.gone(HOLE), { icon: 'flag', tone: '', weight: 7 });
  for (const d of Object.values(LAURELS)) for (const say of [d.first, d.heir, ...d.taken, ...d.late]) add(say(HOLE, HOLE, HOLE), { icon: 'crown', tone: 'doux', weight: 9 });
  // (Le peuple que l'on a choisi : ce qu'il voulait et qu'il a, et les idées que l'on a soufflées.)
  const some = { lodes: { list: [{ name: HOLE }] }, tribes: [{ city: HOLE }] } as unknown as People;
  for (const d of Object.values(AMBITIONS)) for (const say of d.tales) add(say(HOLE, some, some.tribes[0], { of: 0, from: 0, to: 0 }), { icon: d.icon, tone: 'doux', weight: 9 });
  for (const d of Object.values(ADVICES)) for (const say of d.yes) add(say(HOLE, HOLE), { icon: d.icon, tone: 'doux', weight: 9 });
  add(CENTURY.first(HOLE), { icon: 'crown', tone: 'doux', weight: 11 }), add(CENTURY.gone(HOLE, HOLE), { icon: 'crown', tone: '', weight: 10 });
  return out;
}
const MORE: [RegExp, MomentKind][] = [
  [/on cherchera une ville, puis une année\. On trouvera/, { icon: 'milestone', tone: 'doux', weight: 10 }],
  [/On l’appelle la Grande Guerre|Il a fallu mettre un numéro/, { icon: 'swords', tone: 'rude', weight: 12 }],
  [/dans une salle toute en miroirs|les canons s’arrêtent, et l’on entend les oiseaux/, { icon: 'handshake', tone: 'doux', weight: 11 }],
  [/Sur la septième|on arrache les piquets des autres|machines à coudre ont un canon|Une lettre sans signature arrive|posait beaucoup de questions et ne savait pas compter|Deux coups de feu\.|et il n’y a pas un nuage dessus|six fusées debout|et l’arbitre dit non|Les trois touchent\.|dans un tas de fumier, et se relèvent|La dot, c’était .+ n’a toujours pas envoyé les clefs|Dedans, il y a son oreille|demande un couloir : une route/, { icon: 'triangle-alert', tone: 'rude', weight: 9 }],
  [/personne ne donne de conseils|Il n’y a qu’une chaise, et elle|n’y a qu’une chaise|attellent les leurs|qui pensaient la même chose tout bas|mains se lèvent\.|et sa mère sur un chariot|dont on ne voit pas le bout|une maquette sous le bras|heure de sommeil en plus|personnes y vont\.|trouvent l’argument suffisant/, { icon: 'footprints', tone: '', weight: 9 }],
  [/ce sera la grande rue|Cette fois, \d+ personnes déchargent|dix ans sans impôt pour qui bâtira|ses planches font la première maison|un pot de braises prises|coupe le ruban devant un champ vide|« Ici, bientôt, tout »/, { icon: 'flag', tone: 'doux', weight: 10 }],
  [/descendent de leurs charrettes chez|on a compté les bols pour l’hiver|C’est plus petit que dans la lettre|y a planté ses choux|arrivent .+ un jour de pluie|, et chacune connaît quelqu’un/, { icon: 'users', tone: 'doux', weight: 5 }],
  [/^Un an a passé|\. Un an a passé, |^Premier anniversaire d/, { icon: 'users', tone: 'doux', weight: 6 }],
  [/, sa cité (?:fille|mère)[.,]|Une mère est fière de cela, en public/, { icon: 'users', tone: 'doux', weight: 6 }],
  [/ garde sa couronne[,. ]/, { icon: 'crown', tone: 'doux', weight: 9 }],
  [/ reprend sa parole à /, { icon: 'crown', tone: 'rude', weight: 9 }],
  [/ rend sa couronne à /, { icon: 'crown', tone: 'rude', weight: 8 }],
  [/presque la forme d’un trône|compte les lances en sortant|nouveau sceau de|quatre voix sur quarante|n’ont plus la même couleur|a changé la carte au mur|et l’on ne dort pas très bien|l’heure où on la ferme|commençait à dater|avec un mot un peu trop court/, { icon: 'crown', tone: '', weight: 6 }],
  [/On cherche un nom pour ce qui vient de finir|, .+ auront fait la .*guerre|demande comment s’appelait sa guerre/, { icon: 'book-open', tone: '', weight: 8 }],
  [/est indépendante depuis onze minutes|devient un pays\. Il lui manque|On danse trois jours\. Le quatrième/, { icon: 'flag', tone: 'doux', weight: 9 }],
  [/perd six mois de travail\. Sous une bâche/, { icon: 'flame', tone: 'rude', weight: 9 }],
  [/ferme le port/, { icon: 'ship', tone: 'rude', weight: 10 }],
  [/deux flottes ne se sont jamais vues|remettre de l’essence sur un pont|Deux lignes de fumée se croisent|les amiraux passent la nuit à deviner|vident leurs soutes à obus/, { icon: 'ship', tone: 'rude', weight: 11 }],
  [/dans le port de .+On l’applaudit comme une actrice|Les dockers ont oublié où|ne ferme plus rien\./, { icon: 'ship', tone: 'doux', weight: 8 }],
  [/a mis la guerre sous l’eau|comptent aussi\.$|on tire un trait|une recette de gâteau sans sucre|comme une boîte\. Il était à l’ancre/, { icon: 'ship', tone: 'rude', weight: 8 }],
  [/coule en dix-huit minutes avec son orchestre/, { icon: 'ship', tone: 'rude', weight: 11 }],
  [/premier cuirassé/, { icon: 'ship', tone: '', weight: 8 }],
  [/y plante des pieux pour ses futurs quais|et ce sera son port\.$|veut des navires à elle\. Il faut|plante un piquet sur une plage|une cabane, trois tentes et une pile de pierres|ce que coûte le port des autres/, { icon: 'ship', tone: '', weight: 7 }],
  [/a la mer, au bout d’une longue route|rentrent le soir en sentant le poisson|partout où l’on n’est pas attendu|l’eau monte juste à la hauteur prévue|a la mer\. Elle est loin|On ouvre les quais de/, { icon: 'ship', tone: 'doux', weight: 9 }],
  [/à ses quais de .+ avec des seaux et des pelles/, { icon: 'train', tone: 'doux', weight: 8 }],
  [/moteurs tournants/, { icon: 'plane', tone: 'rude', weight: 9 }],
  [/leur donne la même couleur et les meilleures armes|rendent leurs vieilles armes à l’arsenal/, { icon: 'shield', tone: '', weight: 8 }],
  [/papiers qui valaient une maison/, { icon: 'trending-down', tone: 'rude', weight: 9 }],
  [/on prend la vieille prison|hisse son propre drapeau|décrochent le portrait|Trois jours de barricades|qui a une réponse à tout|des camions s’arrêtent devant le parlement/, { icon: 'flag', tone: 'rude', weight: 9 }],
  [/première grève|^Grève à/, { icon: 'users', tone: 'rude', weight: 7 }],
  [/coup de grisou/, { icon: 'pickaxe', tone: 'rude', weight: 8 }],
  [/le brouillard est jaune|brouillard des usines/, { icon: 'wind', tone: 'rude', weight: 7 }],
  [/réacteur de .+ s’emballe/, { icon: 'triangle-alert', tone: 'rude', weight: 10 }],
  [/un deuxième soleil|efface la ville/, { icon: 'triangle-alert', tone: 'rude', weight: 11 }],
  [/une seule consigne : tout regarder|avec des malles de plans/, { icon: 'book-open', tone: 'doux', weight: 8 }],
  [/que ses cartes laissaient en blanc|que personne n’avait mise sur une carte/, { icon: 'globe', tone: 'doux', weight: 9 }],
  [/petite boule à piquants|applaudit, sans trop savoir|ferme ses portes à son tour|plus personne ne compte les malades/, { icon: 'triangle-alert', tone: 'rude', weight: 9 }],
  [/Le vaccin marche/, { icon: 'heart-pulse', tone: 'doux', weight: 9 }],
  [/sans un souffle à|Encore un été trop chaud|la mer n’attend pas à la porte/, { icon: 'thermometer-sun', tone: 'rude', weight: 8 }],
  [/remplace « devra » par|ferme la dernière porte de sa digue/, { icon: 'globe', tone: 'doux', weight: 8 }],
  [/Un rideau, un papier plié|vote, et change d’avis|vote à son tour, et|nouveau plan est affiché/, { icon: 'scale', tone: '', weight: 7 }],
  [/navires noirs, sans voiles|ses douanes ne lui appartiennent plus/, { icon: 'swords', tone: 'rude', weight: 9 }],
  [/déchire le traité que/, { icon: 'flag', tone: 'doux', weight: 9 }],
  [/abat (ses|à son tour ses) remparts/, { icon: 'house', tone: 'doux', weight: 6 }],
  [/L’endroit s’appellera|quand il fallait les rendre|avec deux bouts de bois|La deuxième, il pleut|plus dans quel tiroir|trompé de porte|obtient l’auberge|on laisse le banc|où finit la ville|On l’écrit au coin d’une rue|quelqu’un a bâti dessus|toucher au grand arbre|rentrent dîner où/, { icon: 'house', tone: 'doux', weight: 6 }],
  [/ sans une commande : /, { icon: 'factory', tone: '', weight: 5 }],
];
export function modernKind(text: string): MomentKind | null {
  known ??= table();
  const has = / a maintenant ([^.«]+)\.$/.exec(text)?.[1];
  if (has && Object.values(EDIFICES).some((e) => e.names[1] === has)) return { icon: 'factory', tone: '', weight: 5 };
  const learnt = / connaît maintenant ([^.]+)\.$/.exec(text)?.[1];
  if (learnt && Object.values(TECHS).some((d) => learnt.startsWith(d.name))) return { icon: 'book-open', tone: '', weight: 5 };
  return rivalKind(text) ?? borderKind(text) ?? known.find(([w]) => w.length > 14 && text.includes(w))?.[1] ?? MORE.find(([re]) => re.test(text))?.[1] ?? null;
}
