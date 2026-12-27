/**
 * Ce qui fait une grande figure : onze façons de se faire un nom, chacune avec ce qu'elle change pour les siens.
 *
 * Pour en ajouter une : une ligne ici, ce qui y mène dans WAYS, et l'effet là où il sert (`gift`, dans figures.ts).
 */
export const CALLING_IDS = ['capitaine', 'savant', 'batisseur', 'voyageur', 'prospecteur', 'artiste', 'guerisseur', 'guide', 'juste', 'champion', 'chasseur'] as const;
export type CallingId = (typeof CALLING_IDS)[number];

/** Les mots d'une phrase : le nom, son peuple (« la tribu X », que la chronique remplace par sa ville), et l'accord. */
export interface Words {
  n: string;
  c: string;
  il: string;
  Il: string;
  lui: string;
  un: string;
  e: string;
}
type Say = (w: Words) => string;

interface Calling {
  /** « capitaine », au masculin puis au féminin ; et les mots d'après les machines quand ils changent. */
  name: [string, string];
  late?: [string, string];
  icon: string;
  /** Ce que les siens y gagnent, dans sa page. */
  gives: string;
  /** Le jour où l'on s'aperçoit de ce que l'on a : aux temps anciens, puis après les machines. */
  born: Say[];
  modern?: Say[];
  /** Le jour où l'on s'aperçoit de ce que l'on avait. */
  dies: Say[];
}

export const CALLINGS: Record<CallingId, Calling> = {
  capitaine: {
    name: ['capitaine', 'capitaine'], icon: 'swords',
    gives: 'Ceux qui se battent à ses côtés se battent mieux, et lâchent pied plus tard.',
    born: [
      (w) => `Dans les rangs, on ne dit plus « en avant », on dit « derrière ${w.lui} » : ${w.c} a ${w.un} capitaine.`,
      (w) => `Les plus vieux combattants de ${w.c} ont enfin trouvé à qui obéir sans soupirer.`,
      (w) => `En face, on demande maintenant si ${w.il} est là, avant de demander combien ils sont.`,
    ],
    dies: [
      () => 'On plante son arme devant sa porte, pointe en bas. Un mois plus tard, personne n’a osé la déplacer.',
      () => 'Ses anciens compagnons viennent à l’enterrement par le chemin le plus long, au pas, sans que personne l’ait demandé.',
      (w) => `Au repas, on laisse sa place vide. Les plus jeunes demandent à qui elle est, et l’on n’a pas fini de leur répondre quand le jour se lève sur ${w.c}.`,
    ],
  },
  savant: {
    name: ['inventeur', 'inventrice'], late: ['savant', 'savante'], icon: 'lightbulb',
    gives: 'On cherche et l’on invente plus vite.',
    born: [
      (w) => `${w.Il} pose des questions auxquelles personne n’avait pensé, puis y répond, ce qui est plus rare. On prend l’habitude de lui apporter ce qui ne marche pas.`,
      () => 'Ses voisins entendent du bruit la nuit et ont cessé de s’en plaindre : au matin, il y a parfois quelque chose de nouveau.',
      (w) => `On vient de loin lui montrer des cailloux, des plantes et des objets cassés. Chez ${w.c}, quelqu’un sait regarder.`,
    ],
    modern: [
      (w) => `Sur son tableau, il est écrit « ne pas effacer », et même le balayeur a compris pourquoi. Chez ${w.c}, on commence à s’en vanter.`,
      (w) => `${w.Il} oublie son manteau, son déjeuner et le nom de ses élèves, mais jamais une virgule.`,
      (w) => `Dans les congrès, on garde pour ${w.lui} une chaise au premier rang. ${w.Il} s’assied au fond, près de la sortie, et c’est là que l’on se retourne.`,
    ],
    dies: [
      () => 'Sur sa table, on trouve une page à moitié remplie. Trois personnes passeront leur vie à deviner la suite.',
      () => 'On enterre ses outils avec le corps, sauf un, que quelqu’un a gardé sans le dire.',
      () => 'On classe ses affaires pendant un an. Dans la dernière boîte, il y a la réponse à une question que l’on n’a pas encore posée.',
    ],
  },
  batisseur: {
    name: ['bâtisseur', 'bâtisseuse'], icon: 'hammer',
    gives: 'Les chantiers vont plus vite.',
    born: [
      () => 'On reconnaît ses murs à ce que la pluie n’y entre pas. Plus personne ne pose une pierre sans lui demander son avis, et l’avis est toujours : « plus droit ».',
      (w) => `${w.Il} regarde un terrain vide comme d’autres regardent un repas.`,
      () => 'Quand le mur est de travers, les maçons le voient à sa figure, et le refont sans qu’il y ait un mot à dire.',
    ],
    dies: [
      () => 'Au premier orage après sa mort, on monte voir ses toits. Rien n’a bougé.',
      () => 'Dans le dernier mur commencé, les maçons laissent une pierre en moins, à hauteur de sa main.',
    ],
  },
  voyageur: {
    name: ['voyageur', 'voyageuse'], icon: 'compass',
    gives: 'Ceux qui partent en mer reviennent plus souvent.',
    born: [
      (w) => `${w.Il} raconte des pays où personne d’autre n’est allé. Les enfants demandent si c’est vrai, et les vieux espèrent que non.`,
      (w) => `Il y a chez ${w.lui} un caillou de chaque rivage. On vient les toucher avant de partir, pour se donner du courage.`,
      (w) => `On lui demande le chemin de partout, même les gens de ${w.c} qui ne vont nulle part.`,
    ],
    dies: [
      (w) => `On lui avait gardé une tombe avec vue. Pour une fois, ${w.il} y reste.`,
      () => 'On l’enterre avec ses chaussures aux pieds, au cas où.',
    ],
  },
  prospecteur: {
    name: ['prospecteur', 'prospectrice'], icon: 'pickaxe',
    gives: 'On trouve plus vite ce qui dort sous terre, et l’on creuse mieux.',
    born: [
      (w) => `${w.Il} goûte la terre avant de parler, et plus personne ne rit. Quand ${w.il} s’arrête de marcher, toute une équipe sort ses pioches.`,
      (w) => `On dit qu’${w.il} entend les pierres. ${w.Il} répond qu’${w.il} regarde ses pieds, tout simplement, quand les autres regardent devant.`,
      (w) => `Des marchands ${w.e ? 'la' : 'le'} suivent à deux jours de marche, en faisant semblant de se promener.`,
    ],
    dies: [
      () => 'Dans ses poches, on trouve des cailloux. On les fait voir à tout le monde, au cas où.',
      () => 'On creuse sa tombe avec beaucoup de respect, et l’on regarde tout de même ce qu’il y a au fond.',
    ],
  },
  artiste: {
    name: ['artiste', 'artiste'], icon: 'palette',
    gives: 'Les colères retombent, et les voisins nous regardent autrement.',
    born: [
      (w) => `Quand ${w.il} travaille, on fait moins de bruit autour, et personne ne l’a demandé.`,
      (w) => `On l’imite chez ${w.c}, mal, et avec tant de sérieux que cela devient une manière.`,
      () => 'Des gens qui ne se parlent plus ont pleuré au même endroit devant son œuvre. Ils sont repartis ensemble, sans se parler davantage.',
    ],
    dies: [
      () => 'On découvre ce que tout le monde savait : cela valait bien plus que ce qu’on lui en donnait.',
      () => 'On laisse son atelier comme il est. Au bout d’un an, la poussière elle-même a l’air signée.',
    ],
  },
  guerisseur: {
    name: ['guérisseur', 'guérisseuse'], late: ['médecin', 'médecin'], icon: 'leaf',
    gives: 'Les malades et les blessés se remettent mieux.',
    born: [
      (w) => `${w.Il} touche un front, dit « demain », et le lendemain cela va mieux.`,
      () => 'Ses remèdes sont très amers. On s’en plaint partout, en pleine santé.',
      () => 'La nuit, quand cela va mal, c’est à sa porte que l’on frappe, avant celle du chef.',
    ],
    dies: [
      (w) => `${w.Il} avait remis sur pied la moitié de ceux qui portent le corps.`,
      () => 'Pendant des semaines, on trouve devant sa porte des œufs, du pain, une poule : tout ce que l’on n’avait pas eu le temps de lui rendre.',
    ],
  },
  guide: {
    name: ['meneur', 'meneuse'], late: ['homme d’État', 'femme d’État'], icon: 'crown',
    gives: 'Ceux qui nous obéissent se révoltent moins, et l’on se dispute moins chez nous.',
    born: [
      (w) => `Quand ${w.il} se tait, on attend la suite. C’est la moitié du métier, et ${w.il} connaît aussi l’autre.`,
      (w) => `Avant de dire oui ou non, on cherche maintenant ses yeux. ${w.Il} le sait, et tourne la tête un peu plus lentement.`,
      (w) => `Ses ennemis eux-mêmes disent « ${w.il} », sans avoir besoin de préciser qui.`,
    ],
    dies: [
      (w) => `On parle bas pendant neuf jours. Le dixième, on se dispute, et l’on comprend à quoi ${w.il} servait.`,
      (w) => `Chacun raconte le jour où ${w.il} lui a parlé. Pour que tout soit vrai, il faudrait trois vies.`,
    ],
  },
  juste: {
    name: ['juste', 'juste'], icon: 'scale',
    gives: 'Les vieilles querelles s’éteignent plus vite, chez nous et avec les voisins.',
    born: [
      (w) => `Deux familles brouillées depuis vingt ans lui ont apporté leur affaire. Elles sont reparties fâchées contre ${w.lui}, mais ensemble.`,
      (w) => `${w.Il} n’a ni soldats ni trésor, et l’on baisse la voix quand ${w.il} entre.`,
      (w) => `Quand on hésite, chez ${w.c}, on se demande ce qu’${w.il} en dirait. On fait parfois autre chose, un peu honteux.`,
    ],
    dies: [
      () => 'Des gens que personne ne connaît viennent de très loin, restent debout au fond, et repartent sans dire ce qu’ils lui devaient.',
      () => 'On cherche quoi écrire sur sa tombe. On finit par n’écrire que son nom, et tout le monde trouve que cela suffit.',
    ],
  },
  champion: {
    name: ['champion', 'championne'], icon: 'trophy',
    gives: 'On s’ennuie moins, et l’on vient de loin pour nous voir.',
    born: [
      (w) => `Les enfants de ${w.c} ne jouent plus à la guerre, ils jouent à être ${w.lui}. On se dispute pour savoir à qui c’est le tour.`,
      (w) => `On lui offre à manger partout, on lui tâte les bras, et ${w.il} n’ose plus dire qu’${w.il} a sommeil.`,
      () => 'Des étrangers viennent voir si ce que l’on raconte est vrai. Ils repartent en le racontant à leur tour, un peu plus fort.',
    ],
    dies: [
      () => 'On court une course en son honneur. Personne n’ose la gagner.',
      () => 'Le record tiendra encore longtemps. On va le voir, comme on va voir une tombe.',
    ],
  },
  chasseur: {
    name: ['maître de la chasse', 'maîtresse de la chasse'], icon: 'target',
    gives: 'Les chasseurs rapportent plus de viande.',
    born: [
      () => 'Les autres mettent leurs pas dans les siens, un pied après l’autre, et rentrent avec de la viande.',
      () => 'On raconte que les bêtes connaissent son nom, et qu’elles ne le prononcent pas.',
      (w) => `${w.Il} peut rester assis${w.e} si longtemps que les oiseaux l’oublient. C’est tout le secret, et personne d’autre n’en est capable.`,
    ],
    dies: [
      () => 'On pose son arme contre un arbre, face au vent. Le lendemain, il y a des traces tout autour.',
      () => 'On lui laisse la meilleure part, une dernière fois, et personne ne regarde qui la mange.',
    ],
  },
};

/** Ce que l'on a fait, et le chemin que cela ouvre. Le premier qui convient l'emporte ; `k` : ce que cela pèse, à côté de la gloire du jour. */
const WAYS: [RegExp, CallingId, number][] = [
  [/remède|vaccin|antibiotique|anesthésie|microbes|rayons X|médecine/, 'guerisseur', 1.2],
  [/^a trouvé (?!le gisement)|^a (bâti|construit|posé|creusé|hissé|fait rouler) l[ae] premi/, 'savant', 1],
  [/chasseu/, 'chasseur', 0.6],
  [/aux jeux de|ses jeux au monde/, 'champion', 0.9],
  [/gisement/, 'prospecteur', 1.3],
  [/devant tout le monde$/, 'champion', 0.7],
  [/^a gardé son sang-froid|enfant perdu/, 'juste', 1.1],
  [/mis fin à une guerre|captifs vers/, 'juste', 1.1],
  [/pris des bêtes/, 'capitaine', 0.4],
  [/bataille|armée|flotte|tournoi|duel|village ennemi|^a pris \p{Lu}|raid|revenue? des bois|adoubé/u, 'capitaine', 0.9],
  [/ signé | chanté|en faisant rire/, 'artiste', 0.8],
  [/étudié à/, 'savant', 0.3],
  [/guériss|soign/, 'guerisseur', 1.4],
  [/^est allée? au bout/, 'voyageur', 0.6],
  [/bout de la mer|tour du monde|plus de villes|océan|pôle|ciel dans un ballon|espace|Lune|autre monde/, 'voyageur', 1],
  [/achev(é|er) |fini l|bâti|puits|hôtel|grande tour|la rivière|une source|rigoles/, 'batisseur', 1],
  [/tout donné|dit tout haut|page sur une porte|sagesse|prend aux riches|rendu une couronne|unir?|uni deux|généreu|l’exil/, 'juste', 1.1],
  [/ lois?$| loi | lois |conseil|élue?|soumis|protège|fête|fait céder|nourri les siens|couronne|serfs|fondé une ville/, 'guide', 0.8],
  [/^(a|est) /, 'savant', 1],
];
export function wayOf(deed: string): { calling: CallingId; k: number } | null {
  const w = WAYS.find(([re]) => re.test(deed));
  return w ? { calling: w[1], k: w[2] } : null;
}

/** Passer les frontières, puis passer le temps (`ici` : « On a donné son nom à… », ou rien). */
export const KNOWN: Say[] = [
  (w) => `On parle de ${w.n} jusque chez des gens qui ne sauraient pas dire où l’on trouve ${w.c}.`,
  (w) => `Un marchand jure avoir dîné avec ${w.n}. Il ment, et c’est à cela que l’on mesure une réputation : celle-ci a passé toutes les frontières.`,
  (w) => `Très loin de chez ${w.c}, une mère a donné à son enfant le nom de ${w.n}, sans l’avoir jamais vu${w.e}.`,
  (w) => `Le nom de ${w.n} voyage maintenant plus vite que ${w.lui}.`,
  (w) => `On demande à ${w.n} comment on fait pour être connu${w.e} partout. ${w.Il} répond qu’${w.il} n’est jamais allé${w.e} voir.`,
];
export const LEGEND: Say[] = [
  (w) => `Il y a des noms que l’on se rappelle quand on a oublié tout le reste. Celui de ${w.n} vient d’entrer dans ce petit nombre-là.`,
  (w) => `Les vieux racontent déjà ${w.n} aux enfants, alors qu’${w.il} habite à trois portes de là.`,
  (w) => `Deux villes se disputent l’honneur d’avoir vu naître ${w.n}. On ne le lui a pas demandé.`,
  (w) => `On ne compare plus ${w.n} à personne. Ce sont les autres, maintenant, que l’on compare à ${w.lui}.`,
];
/** Ce qui porte son nom, selon l'âge : la chronique dit « On a donné son nom à… ». */
export const NAMED: [number, string[]][] = [
  [14, ['une station', 'un lycée', 'un aéroport', 'un pont', 'une place', 'un bateau de sauvetage', 'une petite planète']],
  [11, ['une rue', 'une école', 'un navire', 'une locomotive', 'un pont', 'un square, où l’on n’a pas le droit de marcher sur l’herbe']],
  [7, ['une porte de la ville', 'une auberge', 'une cloche', 'un navire', 'une fontaine', 'un pont', 'une sorte de fromage']],
  [0, ['une source', 'une colline', 'un gué', 'une étoile', 'un sentier', 'un vieil arbre']],
];

export const callingName = (id: CallingId, male: boolean, age: number): string => ((age >= 11 && CALLINGS[id].late) || CALLINGS[id].name)[male ? 0 : 1];
/** « un capitaine », « une inventrice », « un homme d’État ». */
export const oneOf = (id: CallingId, male: boolean, age: number): string => `${male ? 'un' : 'une'} ${callingName(id, male, age)}`;
export const RANKS = ['', 'Connu chez les siens', 'Connu partout', 'Une légende'];
export const rankWords = (rank: number, male: boolean): string => (male ? RANKS[rank] : RANKS[rank].replace('Connu', 'Connue')) ?? '';
