import type { Invention } from '../mind/invention-ids';
import type { Art } from '../society/scholars';
import type { EdificeId, Effects, Pull, Stuff, TechId } from './ids';

/**
 * Les technologies d'après la Renaissance.
 *
 * Avant, une trouvaille tenait dans une tête : elle passait d'un geste à un œil, et mourait avec la dernière personne qui savait.
 * Depuis l'imprimerie, une ville sait des choses qu'aucun de ses habitants ne sait en entier. Une technologie appartient donc à la ville.
 *
 * Tout est dans ce tableau. Ajouter une technologie, c'est ajouter une ligne : ce qu'il faut savoir avant, ce qu'il faut avoir bâti,
 * ce qui pousse à la chercher, ce qu'elle change. Les moteurs (research.ts, industry.ts, building.ts) ne connaissent aucun nom.
 */
export type Field = 'sciences' | 'énergie' | 'industrie' | 'transports' | 'champs' | 'bâtiment' | 'santé' | 'armée' | 'nouvelles' | 'société';
export const FIELDS: Field[] = ['sciences', 'énergie', 'industrie', 'transports', 'champs', 'bâtiment', 'santé', 'armée', 'nouvelles', 'société'];

export interface Tech {
  name: string;
  /** Rang de son âge dans AGE_STEPS (10 : XVIIe siècle… 15 : aujourd'hui, 16 : demain). */
  era: number;
  field: Field;
  needs: TechId[];
  /** Les trouvailles d'avant, portées par des gens d'ici, et ce que les livres doivent déjà contenir. */
  found?: Invention[];
  arts?: Partial<Record<Art, number>>;
  /** Ce qu'il faut avoir bâti, et de quoi faire des essais. */
  has?: EdificeId[];
  tries?: Partial<Record<Stuff, number>>;
  /** Il faut un port. */
  coast?: boolean;
  /** Mois de travail d'un bon savant. */
  effort: number;
  pull: Partial<Record<Pull, number>>;
  gives?: Effects;
  /** La première fois au monde : qui, et où. */
  tale: (w: string, c: string) => string;
  /** Ce que cela change, pour l'encyclopédie, et comment c'est arrivé sur Terre. */
  why: string;
  earth: string;
}

export const TECHS: Record<TechId, Tech> = {
  // --- Le siècle des sciences (XVIIe) ---
  methode: {
    name: 'la méthode expérimentale', era: 10, field: 'sciences', needs: [], found: ['press', 'glasses'], arts: { nombres: 0.55, ciel: 0.4 }, effort: 90, pull: { curiosite: 1 },
    gives: { savoir: 0.3 },
    tale: (w, c) => `« Les anciens l’ont écrit. » ${w} répond : « Essayons. » Deux boulets, un gros et un petit, lâchés du plus haut toit de ${c}. Ils touchent le sol ensemble, et mille ans de livres se trompent. Désormais, on vérifie.`,
    why: 'On ne croit plus un livre parce qu’il est vieux : on fait l’essai, on le note, et quelqu’un d’autre le refait. Tout ce qui suit en dépend.',
    earth: 'Francis Bacon (1620), Galilée (1638)',
  },
  gravitation: {
    name: 'les lois du mouvement', era: 10, field: 'sciences', needs: ['methode'], found: ['spyglass'], arts: { ciel: 0.7, nombres: 0.7 }, effort: 130, pull: { curiosite: 1, guerre: 0.3, mer: 0.3 },
    gives: { savoir: 0.15, armes: 0.05 },
    tale: (w, c) => `Une pomme tombe, la lune ne tombe pas. ${w} passe dix-huit mois sur cette question, et trouve que si : la lune tombe aussi, sans arrêt, autour de nous. Une seule règle, écrite à ${c}, suffit pour le ciel et pour les pommes.`,
    why: 'Une même règle pour la pomme, la lune et le boulet de canon. On peut enfin calculer une machine avant de la construire.',
    earth: 'Isaac Newton, Principia (1687)',
  },
  microscope: {
    name: 'le microscope', era: 10, field: 'sciences', needs: ['methode'], found: ['glasses'], effort: 80, pull: { curiosite: 0.8, maladie: 0.6 },
    gives: { savoir: 0.05, hygiene: 0.05 },
    tale: (w, c) => `${w} vend du drap, et taille des verres le soir pour en compter les fils. Une goutte d’eau de mare sous le verre : il y a du monde dedans, et ça nage. À ${c}, on fait la queue pour voir, et l’on ne boit plus pareil.`,
    why: 'Une goutte d’eau est pleine d’êtres vivants. Il faudra deux siècles pour comprendre que certains nous tuent.',
    earth: 'Antoni van Leeuwenhoek, drapier à Delft (1674)',
  },
  vide: {
    name: 'le poids de l’air', era: 10, field: 'sciences', needs: ['methode'], arts: { nombres: 0.6 }, effort: 90, pull: { curiosite: 0.8, mines: 0.7 },
    gives: { savoir: 0.05 },
    tale: (w, c) => `Pourquoi aucune pompe ne tire l’eau plus haut que dix mètres ? ${w} retourne un tube de vif-argent, et le métal s’arrête tout seul à mi-hauteur : c’est l’air de ${c} qui le pousse. Nous vivons au fond d’un océan, et il pèse.`,
    why: 'L’air pousse de tous les côtés. Qui sait faire le vide d’un côté d’un piston a trouvé une force.',
    earth: 'Torricelli (1643), Pascal au Puy de Dôme (1648), Guericke (1654)',
  },
  pendule: {
    name: 'l’horloge à pendule', era: 10, field: 'industrie', needs: ['methode'], found: ['clock'], effort: 80, pull: { curiosite: 0.5, commerce: 0.4, mer: 0.4 },
    gives: { industrie: 0.05, batir: 0.03 },
    tale: (w, c) => `Une lampe se balance dans le grand sanctuaire de ${c}. Loin ou près, elle met toujours le même temps. ${w} compte avec son pouls, puis accroche un poids au bout d’une tige : l’horloge ne perd plus un quart d’heure par jour, mais dix secondes.`,
    why: 'L’heure devient la même pour tous. On paie bientôt les gens au temps passé, et plus à la pièce.',
    earth: 'Christiaan Huygens (1656)',
  },
  calcul: {
    name: 'les machines à calculer', era: 10, field: 'sciences', needs: ['pendule'], arts: { nombres: 0.8 }, effort: 110, pull: { curiosite: 0.6, pouvoir: 0.5, commerce: 0.5 },
    gives: { savoir: 0.08, tresor: 0.1 },
    tale: (w, c) => `Le père de ${w} compte les impôts de ${c} jusqu’à minuit. ${w} lui fabrique une boîte à roues dentées : on tourne, et les retenues se font toutes seules. Cinquante exemplaires, tous rendus par des gens vexés.`,
    why: 'On calcule des tables, des risques, des impôts. L’assurance et la statistique naissent là.',
    earth: 'Blaise Pascal, la pascaline (1642) ; Leibniz (1673)',
  },
  gazette: {
    name: 'la gazette', era: 10, field: 'nouvelles', needs: [], found: ['press'], effort: 60, pull: { commerce: 0.6, curiosite: 0.5, pouvoir: 0.3 },
    gives: { nouvelles: 0.25 },
    tale: (w, c) => `Quatre pages chaque samedi : une guerre lointaine, le prix du grain, un veau à deux têtes. ${w} en vend trois cents dans les rues de ${c}. La semaine suivante, les gens demandent la suite du veau.`,
    why: 'Pour la première fois, des gens qui ne se connaissent pas pensent à la même chose le même jour.',
    earth: 'La Relation de Strasbourg (1605), la Gazette de Renaudot (1631)',
  },
  actions: {
    name: 'les compagnies par actions', era: 10, field: 'société', needs: ['gazette'], effort: 80, pull: { commerce: 0.9, mer: 0.8 },
    gives: { tresor: 0.15, transport: 0.05 },
    tale: (w, c) => `Un navire coûte trop cher pour une seule personne, et s’il coule elle est ruinée. ${w} coupe le navire en cent morceaux de papier. À ${c}, une veuve, un boulanger et un duc possèdent maintenant chacun un bout du même mât, et se l’échangent sous une arcade.`,
    why: 'On partage le risque, donc on ose. On peut aussi vendre très cher un morceau de papier qui ne vaut rien.',
    earth: 'La Compagnie néerlandaise des Indes orientales et la bourse d’Amsterdam (1602)',
  },
  manufacture: {
    name: 'les manufactures', era: 10, field: 'industrie', needs: [], found: ['press', 'weave'], effort: 70, pull: { commerce: 0.8, pouvoir: 0.5, bras: 0.3 },
    gives: { industrie: 0.1 },
    tale: (w, c) => `Un tisserand fait tout, et le fait en un mois. ${w} en réunit quarante sous un seul toit : l’un carde, l’autre file, un autre ne fait que des bords. À ${c}, le même drap sort en trois jours, et plus personne ne sait en faire un seul en entier.`,
    why: 'Chacun ne fait plus qu’un geste. On produit dix fois plus, sans une seule machine nouvelle.',
    earth: 'Les Gobelins (1662) ; Adam Smith et son épingle en dix-huit gestes (1776)',
  },
  platine: {
    name: 'le fusil à silex', era: 10, field: 'armée', needs: [], found: ['musket', 'wheellock'], effort: 70, pull: { guerre: 1.2 },
    gives: { armes: 0.1 },
    tale: (w, c) => `Un silex pincé dans une mâchoire, une plaque d’acier, un ressort : la même étincelle que l’on tire d’une pierre depuis toujours, mais au bon endroit. ${w} tire sous la pluie devant tout ${c}. Neuf fois sur dix, le coup part.`,
    why: 'Plus de mèche qui brille la nuit et s’éteint sous l’averse. Un soldat tire trois coups par minute.',
    earth: 'Marin Le Bourgeoys (vers 1610)',
  },
  baionnette: {
    name: 'la baïonnette', era: 10, field: 'armée', needs: ['platine'], found: ['pike'], effort: 40, pull: { guerre: 1.2 },
    gives: { armes: 0.1 },
    tale: (w, c) => `À court de poudre, un garde de ${c} enfonce le manche de son couteau dans le canon de son arme, et tient en respect un cheval. ${w} fait souder une douille : le fusil devient une pique, et la pique disparaît des armées.`,
    why: 'Celui qui tire n’a plus besoin que quelqu’un le protège. Une armée entière porte la même arme.',
    earth: 'La baïonnette à douille, généralisée par Vauban vers 1689',
  },
  regiments: {
    name: 'les régiments permanents', era: 10, field: 'armée', needs: ['platine'], effort: 70, pull: { guerre: 0.8, pouvoir: 0.9 },
    gives: { armes: 0.12, ordre: 0.08 },
    tale: (w, c) => `Des soldats que l’on renvoie chez eux l’hiver oublient tout au printemps. ${w} propose de les garder : une caserne, une paie, le même habit pour tous et le même pas. Les enfants de ${c} apprennent à marcher au tambour en les suivant.`,
    why: 'Une armée qui ne rentre jamais chez elle : elle coûte tous les jours, elle obéit tous les jours.',
    earth: 'Gustave Adolphe de Suède, puis Louvois : 400 000 hommes sous Louis XIV',
  },
  prairies: {
    name: 'les navets et le trèfle', era: 10, field: 'champs', needs: [], found: ['rotation'], effort: 60, pull: { faim: 1, place: 0.8 },
    gives: { champs: 0.2, bras: 0.05 },
    tale: (w, c) => `Un champ sur trois se repose et ne donne rien. ${w} y sème du trèfle, puis des navets, et y met des moutons. La terre de ${c} ne s’est jamais reposée, et elle est plus grasse qu’avant.`,
    why: 'Plus de jachère : le trèfle nourrit la terre, le navet nourrit les bêtes, les bêtes fument le champ.',
    earth: 'La Flandre, puis le Norfolk au XVIIe siècle',
  },
  ecluses: {
    name: 'les canaux à écluses', era: 10, field: 'transports', needs: [], found: ['press'], arts: { nombres: 0.75 }, effort: 100, pull: { distance: 0.9, commerce: 0.7 },
    gives: { transport: 0.15, batir: 0.05 },
    tale: (w, c) => `Un bateau ne monte pas une colline. ${w} l’enferme entre deux portes, laisse entrer l’eau, et le bateau monte tout seul, avec ses cent tonnes. Quinze ans de pelles autour de ${c}, et un cheval tire ce que cent mulets portaient.`,
    why: 'Un cheval tire cinquante fois plus sur l’eau que sur une route. Le grain, la pierre et bientôt le charbon voyagent.',
    earth: 'Pierre-Paul Riquet, le canal du Midi (1666 à 1681)',
  },

  // --- Les Lumières (XVIIIe) ---
  pompe: {
    name: 'la pompe à feu', era: 11, field: 'énergie', needs: ['vide'], has: ['mine'], effort: 110, pull: { mines: 1.6, bras: 0.3 },
    gives: { mines: 0.5 },
    tale: (w, c) => `L’eau monte dans la mine de ${c} plus vite que les seaux. ${w}, qui vend du fer, remplit un cylindre de vapeur et l’arrose d’eau froide : le vide se fait, l’air pousse le piston, et la pompe avale. Elle mange autant de charbon qu’une rue, mais elle ne dort pas.`,
    why: 'Le feu travaille à la place des bras. On descend trois fois plus profond, là où le charbon est bon.',
    earth: 'Thomas Newcomen, mine de Dudley (1712)',
  },
  coke: {
    name: 'la fonte au coke', era: 11, field: 'industrie', needs: ['manufacture'], found: ['iron'], has: ['mine'], effort: 100, pull: { bois: 1.3, guerre: 0.4 },
    gives: { mines: 0.1 },
    tale: (w, c) => `Il faut une forêt pour fondre une cloche, et il n’y a plus de forêt. Le charbon de terre rend le fer cassant ; ${w} le cuit d’abord, comme on le fait pour le houblon, et le soufre s’en va. Le fourneau de ${c} ne mange plus un seul arbre.`,
    why: 'Le fer ne dépend plus des forêts. On en fait des ponts, des marmites et des cylindres.',
    earth: 'Abraham Darby, Coalbrookdale (1709)',
  },
  vapeur: {
    name: 'la machine à vapeur', era: 11, field: 'énergie', needs: ['pompe', 'coke', 'pendule'], effort: 160, pull: { bras: 0.8, commerce: 0.6, mines: 0.6 },
    gives: { industrie: 0.35, mines: 0.3 },
    tale: (w, c) => `On répare une pompe à feu, et ${w} n’en revient pas : on refroidit le cylindre à chaque coup, trois quarts du charbon partent pour rien. Un second cylindre, toujours froid, à côté du premier. Puis une bielle, une roue, et le va-et-vient devient un tour. À ${c}, une roue tourne sans rivière, sans vent et sans cheval.`,
    why: 'De la force n’importe où, n’importe quand, sans rivière ni vent. C’est la porte de tout ce qui suit.',
    earth: 'James Watt (1769, puis la rotation en 1781)',
  },
  filature: {
    name: 'les métiers mécaniques', era: 11, field: 'industrie', needs: ['manufacture', 'pendule'], effort: 100, pull: { commerce: 0.9, bras: 0.7 },
    gives: { industrie: 0.2 },
    tale: (w, c) => `Le rouet de ${w} tombe sur le côté, et la roue continue de tourner, la broche debout. Alors pourquoi pas huit broches ? Pourquoi pas quatre-vingts ? À ${c}, une enfant file autant que cent fileuses, et cent fileuses se demandent ce qu’elles vont devenir.`,
    why: 'Un fil dix fois moins cher. Le drap du pauvre devient aussi bon que celui du riche, et des milliers de fileuses perdent leur pain.',
    earth: 'James Hargreaves (1764), Richard Arkwright (1769)',
  },
  encyclopedie: {
    name: 'l’Encyclopédie', era: 11, field: 'nouvelles', needs: ['gazette', 'methode'], effort: 130, pull: { curiosite: 1.2, colere: 0.3 },
    gives: { savoir: 0.25, nouvelles: 0.1 },
    tale: (w, c) => `Tout ce que l’on sait, de A à Z, avec des dessins, y compris comment on fait des bas. ${w} y passe vingt ans, et la prison une fois. À ${c}, les puissants l’interdisent, puis demandent en secret le tome suivant.`,
    why: 'Les secrets de métier deviennent publics. Et ranger un roi à la lettre R, entre rhubarbe et roulette, donne des idées.',
    earth: 'Diderot et D’Alembert (1751 à 1772)',
  },
  chimie: {
    name: 'la chimie', era: 11, field: 'sciences', needs: ['vide'], arts: { nombres: 0.7 }, effort: 140, pull: { curiosite: 0.8, guerre: 0.4, confort: 0.3 },
    gives: { savoir: 0.12, industrie: 0.05 },
    tale: (w, c) => `${w} pèse tout : le métal, la cendre, et même l’air de la cloche. Avant et après, la balance dit pareil. Rien ne se perd. À ${c}, on jette les quatre éléments à la poubelle, et l’on recommence la liste à zéro.`,
    why: 'On sait enfin de quoi sont faites les choses. Donc on peut en faire d’autres.',
    earth: 'Antoine Lavoisier, Traité élémentaire de chimie (1789)',
  },
  vaccin: {
    name: 'la vaccine', era: 11, field: 'santé', needs: ['methode'], arts: { corps: 0.6 }, effort: 100, pull: { maladie: 1.5 },
    gives: { sante: 0.12, hygiene: 0.25 },
    tale: (w, c) => `Celles qui traient les vaches n’attrapent jamais la grande vérole. ${w} l’a entendu cent fois, et finit par écouter. Une égratignure au bras d’un enfant de ${c}, un peu de vache, et rien : l’enfant est protégé pour toujours. Les caricatures montrent des patients à cornes.`,
    why: 'On donne une maladie pour rire, et le corps se souvient de la vraie. Les enfants cessent de mourir par dizaines.',
    earth: 'Edward Jenner (1796)',
  },
  selection: {
    name: 'le semoir et les belles bêtes', era: 11, field: 'champs', needs: ['prairies'], effort: 80, pull: { faim: 1, bras: 0.5, place: 0.5 },
    gives: { champs: 0.2, bras: 0.08 },
    tale: (w, c) => `On jette le grain à la volée, et les oiseaux disent merci. ${w} joue de l’orgue : il en copie les trous dans une caisse à roues, et chaque graine tombe à sa place. Avec les moutons les plus gras mariés entre eux, les fermes de ${c} n’ont plus la même silhouette.`,
    why: 'Deux fois moins de semence, des rangs que l’on peut biner, et des moutons deux fois plus lourds.',
    earth: 'Jethro Tull (1701), Robert Bakewell (vers 1760)',
  },
  artillerie: {
    name: 'l’artillerie de campagne', era: 11, field: 'armée', needs: ['regiments', 'gravitation'], found: ['powder'], effort: 90, pull: { guerre: 1.3 },
    gives: { armes: 0.15 },
    tale: (w, c) => `Un canon pèse le poids de trois maisons et chacun a son boulet à lui. ${w} les fait couler tous pareils, percer après coup, et deux fois plus légers. Six chevaux au galop, et l’armée de ${c} a son artillerie là où l’on ne l’attendait pas.`,
    why: 'Des canons légers, tous pareils, dont les pièces s’échangent. C’est déjà une idée d’usine.',
    earth: 'Jean-Baptiste de Gribeauval (1765)',
  },
  chronometre: {
    name: 'le chronomètre de marine', era: 11, field: 'transports', needs: ['pendule'], found: ['compass'], coast: true, effort: 90, pull: { mer: 1.4 },
    gives: { mer: 0.3 },
    tale: (w, c) => `Savoir l’heure de ${c} quand on est au milieu de l’océan, c’est savoir où l’on est. ${w}, qui est menuisier, met quarante ans à faire une montre qui ne craint ni le roulis ni le sel. Après deux mois de mer, elle s’est trompée de cinq secondes.`,
    why: 'On sait enfin où l’on est d’est en ouest. Les navires ne se jettent plus sur des îles qu’ils croyaient loin.',
    earth: 'John Harrison, la montre H4 (1761)',
  },
  diligences: {
    name: 'les routes empierrées', era: 11, field: 'transports', needs: ['ecluses'], effort: 70, pull: { distance: 1.2, pouvoir: 0.5 },
    gives: { transport: 0.2, nouvelles: 0.15 },
    tale: (w, c) => `Trois couches de pierres de plus en plus petites, un fossé de chaque côté, et le milieu un peu bombé : ${w} n’a rien inventé, sinon de s’en occuper. La diligence part de ${c} à l’heure dite, avec huit voyageurs, une poule et le courrier.`,
    why: 'La pluie n’arrête plus personne. Le courrier passe à jour fixe, et les gens se mettent à voyager sans raison.',
    earth: 'Trésaguet (1764), les turgotines (1775), McAdam (1816)',
  },
  montgolfiere: {
    name: 'les ballons', era: 11, field: 'sciences', needs: ['chimie'], effort: 60, pull: { curiosite: 1, confort: 0.3 },
    gives: { savoir: 0.03, confort: 0.02 },
    tale: (w, c) => `${w} fait sécher une chemise au-dessus du feu, et la chemise s’envole. Un an plus tard, un mouton, un canard et un coq montent au-dessus de ${c} dans un sac de papier peint. Ils redescendent. On demande des volontaires, et il y en a trop.`,
    why: 'Cela ne sert presque à rien. Mais des gens sont montés dans le ciel et en sont redescendus, et plus rien n’a l’air impossible.',
    earth: 'Les frères Montgolfier (1783)',
  },
  droits: {
    name: 'les droits de chacun', era: 11, field: 'société', needs: ['encyclopedie'], effort: 120, pull: { colere: 1.6, curiosite: 0.4 },
    gives: { ordre: 0.05, savoir: 0.05 },
    tale: (w, c) => `Dix-sept articles, écrits par ${w} et quelques autres en six jours, dans une salle où l’on jouait à la balle. Le premier tient en une ligne : on naît libres et égaux. À ${c}, on l’affiche sur les portes, et les gens restent devant longtemps après l’avoir lu.`,
    why: 'Le pouvoir vient d’en bas, et il a des règles. Les serfs, les captifs et les rois en tirent chacun leurs conclusions.',
    earth: 'Déclaration d’indépendance (1776), Déclaration des droits de l’homme et du citoyen (1789)',
  },
  paratonnerre: {
    name: 'l’électricité statique', era: 11, field: 'énergie', needs: ['vide'], effort: 80, pull: { curiosite: 1 },
    gives: { savoir: 0.05 },
    tale: (w, c) => `Un cerf-volant, une clé, un orage : c’est très exactement ce qu’il ne faut pas faire. ${w} le fait, et la clé crache une étincelle. La foudre n’est la colère de personne. On plante une tige de fer sur les toits de ${c}, et les clochers cessent de brûler.`,
    why: 'La foudre est la même chose que l’étincelle d’un drap de laine. On ne sait pas encore quoi en faire.',
    earth: 'Benjamin Franklin (1752)',
  },
  marche: {
    name: 'l’économie politique', era: 11, field: 'société', needs: ['encyclopedie', 'actions'], effort: 110, pull: { commerce: 1, pouvoir: 0.4 },
    gives: { tresor: 0.2, transport: 0.1 },
    tale: (w, c) => `« Ce n’est pas de la bonté du boulanger que j’attends mon dîner, mais du soin qu’il a de ses affaires. » ${w} supprime les péages intérieurs de ${c}, laisse les prix tranquilles, et écrit neuf cents pages pour expliquer pourquoi.`,
    why: 'On laisse passer les marchandises. Les prix disent ce qui manque, et parfois ils crient.',
    earth: 'Turgot (1766), Adam Smith, La Richesse des nations (1776)',
  },

  // --- La révolution industrielle (XIXe) ---
  usine: {
    name: 'l’usine à vapeur', era: 12, field: 'industrie', needs: ['vapeur', 'filature'], effort: 130, pull: { commerce: 1, bras: 0.8 },
    gives: { industrie: 0.35 },
    tale: (w, c) => `Une seule machine au sous-sol, un arbre de fer sous le plafond, deux cents courroies. ${w} éclaire les ateliers la nuit pour ne jamais arrêter la vapeur. À ${c}, on se lève désormais au sifflet, tous ensemble, et l’on rentre noir.`,
    why: 'Les gens vont à la machine, et plus l’inverse. La campagne se vide, la ville déborde.',
    earth: 'Les filatures de Manchester (à partir de 1790)',
  },
  machinesoutils: {
    name: 'les machines-outils', era: 12, field: 'industrie', needs: ['usine'], effort: 140, pull: { bras: 0.8, guerre: 0.5, commerce: 0.4 },
    gives: { industrie: 0.2, batir: 0.1 },
    tale: (w, c) => `Deux vis faites à la main ne vont jamais dans le même trou. ${w} construit un tour qui en taille mille, toutes jumelles, au dixième de cheveu. On démonte dix machines devant les échevins de ${c}, on mélange tout, on remonte : elles marchent.`,
    why: 'Des machines qui font des machines, et des pièces que l’on remplace sans rien limer.',
    earth: 'Henry Maudslay (1800), Joseph Whitworth (1841)',
  },
  acier: {
    name: 'l’acier en grand', era: 12, field: 'industrie', needs: ['coke', 'chimie', 'machinesoutils'], has: ['hautfourneau'], tries: { fonte: 20 }, effort: 160, pull: { guerre: 0.7, distance: 0.5, place: 0.4 },
    gives: { industrie: 0.1, batir: 0.15 },
    tale: (w, c) => `Souffler de l’air froid dans de la fonte liquide pour la chauffer : tout le monde rit de ${w}. Le convertisseur crache vingt minutes de feu au-dessus de ${c}, et il en coule cinq tonnes d’acier. Avant, c’était deux semaines, et le prix de l’argent.`,
    why: 'L’acier coûtait le prix d’un bijou, il coûte celui du pain. Des rails, des ponts, des tours, des obus.',
    earth: 'Henry Bessemer (1856)',
  },
  locomotive: {
    name: 'le chemin de fer', era: 12, field: 'transports', needs: ['vapeur', 'machinesoutils'], has: ['hautfourneau'], tries: { fonte: 15 }, effort: 150, pull: { distance: 1.5, commerce: 0.8, mines: 0.5 },
    gives: { transport: 0.3 },
    tale: (w, c) => `La machine à vapeur est trop lourde pour les routes ; ${w} lui met des roues de fer sur des barres de fer. Elle part de ${c} avec trente-huit wagons, un orchestre, et un cavalier devant pour prévenir les gens. À la descente, le cavalier doit s’écarter en vitesse.`,
    why: 'Une ville à trois jours de marche est à deux heures. Le lait, les nouvelles et les régiments aussi.',
    earth: 'George Stephenson, Stockton-Darlington (1825)',
  },
  bateauvapeur: {
    name: 'le bateau à vapeur', era: 12, field: 'transports', needs: ['vapeur'], coast: true, effort: 100, pull: { mer: 1.5, commerce: 0.4 },
    gives: { mer: 0.4 },
    tale: (w, c) => `${w} met la vapeur dans un bateau, avec deux roues sur les flancs. Le port de ${c} l’appelle « la folie ». Elle remonte le vent et le courant avec quarante passagers qui ont payé pour voir l’explosion, et sont presque déçus.`,
    why: 'On ne demande plus au vent la permission. Les navires arrivent le jour dit.',
    earth: 'Jouffroy d’Abbans (1783), Robert Fulton (1807)',
  },
  pile: {
    name: 'la pile électrique', era: 12, field: 'énergie', needs: ['paratonnerre', 'chimie'], effort: 110, pull: { curiosite: 1 },
    gives: { savoir: 0.08 },
    tale: (w, c) => `Un disque de zinc, un de cuivre, un carton mouillé, et l’on recommence soixante fois. ${w} pose un doigt en haut, un doigt en bas, et saute au plafond. Ce n’est plus une étincelle : à ${c}, l’électricité coule comme un ruisseau.`,
    why: 'Un courant qui dure. À côté du fil, l’aiguille d’une boussole bouge toute seule : quelqu’un va s’en servir.',
    earth: 'Alessandro Volta (1800), Ørsted (1820), Faraday (1831)',
  },
  telegraphe: {
    name: 'le télégraphe', era: 12, field: 'nouvelles', needs: ['pile'], effort: 100, pull: { distance: 1.2, pouvoir: 0.8, guerre: 0.5, commerce: 0.4 },
    gives: { nouvelles: 0.5, ordre: 0.08 },
    tale: (w, c) => `Un point, un trait, un silence : ${w} écrit tout l’alphabet avec un seul doigt. Le premier message part de ${c} et arrive avant que le télégraphiste ait relevé la main. Pour la première fois depuis toujours, une nouvelle va plus vite qu’un cheval.`,
    why: 'La nouvelle arrive avant le messager. Les prix, les ordres et les mensonges aussi.',
    earth: 'Samuel Morse, Washington-Baltimore (1844)',
  },
  gaz: {
    name: 'le gaz d’éclairage', era: 12, field: 'énergie', needs: ['coke', 'chimie'], effort: 70, pull: { lumiere: 1.2, confort: 0.6 },
    gives: { confort: 0.05, ordre: 0.03 },
    tale: (w, c) => `En cuisant le charbon, il s’en échappe un air qui brûle. ${w} le met dans des tuyaux, sous les pavés de ${c}. À la tombée du jour, un homme passe avec une perche, et la rue reste allumée. On découvre les vitrines, les promenades et l’insomnie.`,
    why: 'La nuit cesse d’être noire. Les rues sont plus sûres, et les ateliers ferment plus tard.',
    earth: 'William Murdoch (1792), les rues de Londres (1812)',
  },
  moissonneuse: {
    name: 'la moissonneuse', era: 12, field: 'champs', needs: ['selection', 'machinesoutils'], effort: 90, pull: { bras: 1.3, faim: 0.5 },
    gives: { champs: 0.2, bras: 0.2 },
    tale: (w, c) => `Le blé mûrit partout la même semaine, et il n’y a jamais assez de faux. ${w} attelle deux chevaux à une roue, une lame et un tapis : ils coupent en un jour le champ de dix moissonneurs. À ${c}, neuf d’entre eux prennent leur baluchon, direction la ville.`,
    why: 'Il fallait vingt personnes pour une moisson, il en faut deux. Les autres partent à l’usine.',
    earth: 'Cyrus McCormick (1834)',
  },
  engrais: {
    name: 'les engrais', era: 12, field: 'champs', needs: ['chimie', 'selection'], effort: 100, pull: { faim: 1.3, place: 0.8 },
    gives: { champs: 0.15 },
    tale: (w, c) => `${w} brûle un épi et pèse la cendre : c’est cela qui manque à la terre fatiguée. On lui rend des os broyés, du salpêtre, de la fiente d’oiseaux venue de l’autre bout du monde. Les champs de ${c} avaient l’air morts, ils avaient faim.`,
    why: 'La plante mange des sels, et on peut les lui donner. Avec une usine chimique, les champs rendent le double.',
    earth: 'Justus von Liebig (1840)',
  },
  conserves: {
    name: 'les conserves', era: 12, field: 'santé', needs: ['manufacture', 'chimie'], effort: 60, pull: { faim: 0.8, guerre: 0.7, mer: 0.5 },
    gives: { garde: 0.4 },
    tale: (w, c) => `${w}, confiseur, enferme des petits pois dans une bouteille, la bouche, et la fait bouillir. Six mois plus tard, les généraux de ${c} mangent des petits pois en plein hiver sans comprendre. Lui non plus ne comprend pas, mais il vend.`,
    why: 'La récolte de l’été se mange l’hiver, et au loin. Les disettes font bien moins de morts.',
    earth: 'Nicolas Appert (1795 à 1810)',
  },
  photographie: {
    name: 'la photographie', era: 12, field: 'nouvelles', needs: ['chimie'], effort: 80, pull: { curiosite: 0.8, confort: 0.5 },
    gives: { confort: 0.02, nouvelles: 0.05 },
    tale: (w, c) => `Une plaque enduite, une boîte, huit heures de pose sur la fenêtre. ${w} montre l’image à ${c} : les toits y sont, mais pas un passant. Ils étaient bien là. Ils ont juste bougé.`,
    why: 'On garde le visage de ceux que l’on perd. Et l’on voit, pour de vrai, à quoi ressemble une guerre.',
    earth: 'Nicéphore Niépce (1826), Louis Daguerre (1839)',
  },
  anesthesie: {
    name: 'l’anesthésie', era: 12, field: 'santé', needs: ['chimie'], arts: { corps: 0.75 }, effort: 90, pull: { maladie: 1, guerre: 0.6 },
    gives: { sante: 0.1 },
    tale: (w, c) => `Le meilleur chirurgien est le plus rapide : une jambe en trente secondes, avec quatre personnes pour tenir. ${w} fait respirer une éponge d’éther. À ${c}, le malade se réveille et demande quand on commence.`,
    why: 'On peut opérer lentement, donc bien. Reste à comprendre pourquoi tant de gens meurent la semaine suivante.',
    earth: 'William Morton, Boston (1846)',
  },
  microbes: {
    name: 'les microbes', era: 12, field: 'santé', needs: ['microscope', 'chimie'], effort: 150, pull: { maladie: 1.6, curiosite: 0.4 },
    gives: { sante: 0.18, hygiene: 0.35 },
    tale: (w, c) => `Un bouillon dans un col de cygne ne pourrit jamais ; on casse le col, et il pourrit en trois jours. Ce ne sont ni les humeurs ni les mauvaises odeurs, dit ${w}, ce sont ces petites bêtes. À ${c}, les médecins se lavent enfin les mains, très vexés.`,
    why: 'Ce sont des êtres vivants qui nous rendent malades. On fait bouillir, on lave, on vaccine, et les enfants vivent.',
    earth: 'Louis Pasteur (1861), Robert Koch (1882), Ignace Semmelweis (1847)',
  },
  egouts: {
    name: 'l’eau courante et les égouts', era: 12, field: 'bâtiment', needs: ['microbes'], effort: 80, pull: { maladie: 1.4, place: 0.5, confort: 0.5 },
    gives: { hygiene: 0.3, confort: 0.08, sante: 0.08 },
    tale: (w, c) => `${w} pose un point sur le plan de ${c} pour chaque mort du choléra. Tous les points tournent autour de la même pompe. On en ôte la poignée, puis on ouvre toutes les rues : un tuyau pour l’eau qui arrive, un autre, bien loin, pour celle qui part.`,
    why: 'L’eau propre arrive à l’étage, l’eau sale repart sous la rue. Aucune médecine n’a sauvé plus de monde.',
    earth: 'John Snow (1854), Joseph Bazalgette (1859), Haussmann et Belgrand',
  },
  ciment: {
    name: 'le ciment', era: 12, field: 'bâtiment', needs: ['coke'], effort: 60, pull: { place: 0.9, pouvoir: 0.3 },
    gives: { batir: 0.12 },
    tale: (w, c) => `Du calcaire et de l’argile, cuits jusqu’à ce que cela fonde, puis moulus. ${w} y ajoute de l’eau, et le lendemain c’est une pierre. À ${c}, on coule désormais les murs au lieu de les tailler.`,
    why: 'Une pierre que l’on verse. Elle prend même sous l’eau : des quais, des ponts, des tunnels.',
    earth: 'Louis Vicat (1817), Joseph Aspdin (1824)',
  },
  charpentes: {
    name: 'le fer et le verre', era: 12, field: 'bâtiment', needs: ['machinesoutils', 'coke'], tries: { fonte: 10 }, effort: 80, pull: { place: 1, commerce: 0.5, confort: 0.3 },
    gives: { batir: 0.12, logis: 0.15 },
    tale: (w, c) => `${w} est jardinier, et bâtit des serres. On lui demande un palais : ce sera une serre, longue de cinq cents mètres, montée en dix-sept semaines comme un jeu de construction. À ${c}, on entre dans un bâtiment sans murs, et l’on enlève son chapeau par réflexe.`,
    why: 'Des halles, des gares, des passages couverts. Le toit ne pèse plus rien, et la lumière entre partout.',
    earth: 'Joseph Paxton, le Crystal Palace (1851) ; Baltard ; Eiffel (1889)',
  },
  fusilraye: {
    name: 'le fusil à culasse', era: 12, field: 'armée', needs: ['machinesoutils', 'platine'], effort: 90, pull: { guerre: 1.5 },
    gives: { armes: 0.25 },
    tale: (w, c) => `Des rainures en spirale dans le canon, et la cartouche qui entre par l’arrière. Couché dans l’herbe, ${w} met dix balles dans un tonneau à six cents pas. Les officiers de ${c}, qui aiment les beaux rangs debout en habit rouge, se regardent en silence.`,
    why: 'On touche un homme à six cents pas, couché. Les belles lignes en uniforme vont mourir, au sens propre.',
    earth: 'Dreyse (1836), Minié (1849), Chassepot (1866)',
  },
  ecole: {
    name: 'l’école pour tous', era: 12, field: 'société', needs: ['gazette', 'droits'], effort: 90, pull: { curiosite: 0.8, pouvoir: 0.5, colere: 0.5 },
    gives: { savoir: 0.3, naissances: 0.08, ordre: 0.05 },
    tale: (w, c) => `Une salle, un poêle, une carte, quarante paires de sabots alignées devant la porte. ${w} écrit la date au tableau. À ${c}, ce n’est plus une chance ni une faveur : tous les enfants y vont, même les filles, même ceux du dernier rang.`,
    why: 'Tout le monde lit. Une ville entière peut alors apprendre un métier nouveau en dix ans.',
    earth: 'Prusse (1763), lois Ferry (1881 et 1882)',
  },
  syndicats: {
    name: 'les syndicats', era: 12, field: 'société', needs: ['usine', 'gazette'], effort: 60, pull: { colere: 1.8 },
    gives: { confort: 0.06, sante: 0.04 },
    tale: (w, c) => `Quatorze heures par jour, six jours sur sept. Une personne qui se plaint, on la remplace. ${w} arrête sa machine, et tout l’atelier derrière. Trois semaines de soupe commune à ${c}, et l’on signe : dix heures, pas plus.`,
    why: 'Seul, on supplie. À mille, on négocie. Les journées raccourcissent, les enfants quittent la mine.',
    earth: 'Trade Unions (1824), loi de 1884 en France',
  },
  dynamo: {
    name: 'la dynamo et la lampe', era: 12, field: 'énergie', needs: ['pile', 'vapeur', 'machinesoutils'], effort: 170, pull: { lumiere: 1.3, bras: 0.5, confort: 0.6 },
    gives: { industrie: 0.1 },
    tale: (w, c) => `Un aimant qui tourne dans une bobine, et du courant sort des fils. ${w} essaie six mille plantes pour trouver celle dont le fil brillera sans brûler : un bambou. Un soir d’hiver, à ${c}, quelqu’un tourne un bouton. Toute la rue crie en même temps.`,
    why: 'La force passe dans un fil. On fabrique la lumière à un endroit, et on l’allume dans un autre.',
    earth: 'Zénobe Gramme (1871), Thomas Edison (1879)',
  },
  telephone: {
    name: 'le téléphone', era: 12, field: 'nouvelles', needs: ['telegraphe', 'dynamo'], effort: 90, pull: { distance: 0.8, commerce: 0.6, confort: 0.5 },
    gives: { nouvelles: 0.25, confort: 0.04 },
    tale: (w, c) => `« Venez, j’ai besoin de vous. » Dans la pièce d’à côté, l’assistant de ${w} l’entend par le fil. À ${c}, quarante abonnés, et une demoiselle au milieu qui branche des fiches et connaît tous les secrets de la ville.`,
    why: 'On parle à quelqu’un qui n’est pas là. Il faut encore demander à la demoiselle.',
    earth: 'Alexander Graham Bell (1876)',
  },
  evolution: {
    name: 'l’origine des espèces', era: 12, field: 'sciences', needs: ['encyclopedie', 'selection'], effort: 120, pull: { curiosite: 1.2 },
    gives: { savoir: 0.15 },
    tale: (w, c) => `Cinq ans sur un bateau, vingt ans à ne rien dire. Puis ${w} publie : personne n’a dessiné les bêtes, elles se sont faites toutes seules, en mourant beaucoup. Et nous aussi. Les mille exemplaires partent en un jour, et l’on se dispute à ${c} jusque dans les cimetières.`,
    why: 'Tout ce qui vit a la même grand-mère. Cela range d’un coup la moitié des questions, et en ouvre d’autres.',
    earth: 'Charles Darwin (1859)',
  },

  // --- L'âge du moteur (début du XXe) ---
  petrole: {
    name: 'le pétrole', era: 13, field: 'énergie', needs: ['chimie', 'machinesoutils'], effort: 110, pull: { lumiere: 0.6, commerce: 0.7, mines: 0.4 },
    gives: {},
    tale: (w, c) => `On cherche du sel, et l’on remonte cette huile noire qui gâche tout. ${w} la distille : le haut éclaire, le bas graisse, et le milieu, trop dangereux, se jette à la rivière. Il faudra vingt ans avant qu’à ${c} quelqu’un veuille du milieu.`,
    why: 'Du soleil vieux de cent millions d’années, liquide, qui se met dans un bidon.',
    earth: 'Edwin Drake, Titusville (1859)',
  },
  moteur: {
    name: 'le moteur à explosion', era: 13, field: 'énergie', needs: ['petrole', 'dynamo'], tries: { machines: 2 }, effort: 150, pull: { distance: 0.8, bras: 0.6, guerre: 0.4 },
    gives: { industrie: 0.1 },
    tale: (w, c) => `Aspirer, serrer, exploser, chasser : quatre temps, dont un seul travaille. Le moteur de ${w} tient sur une table et tousse comme un malade. Mais il démarre en une minute, là où la chaudière en demandait soixante. À ${c}, on commence à regarder les chevaux avec pitié.`,
    why: 'Une force que l’on porte dans ses bras, et qui n’a pas besoin d’eau ni de chauffeur.',
    earth: 'Nikolaus Otto (1876), Gottlieb Daimler (1885)',
  },
  automobile: {
    name: 'l’automobile', era: 13, field: 'transports', needs: ['moteur', 'acier'], effort: 110, pull: { distance: 1.2, confort: 0.8, commerce: 0.4 },
    gives: { transport: 0.2 },
    tale: (w, c) => `${w} travaille depuis des mois sur un tricycle à moteur. Un matin, sa femme n’attend plus : elle prend les enfants et roule cent kilomètres pour aller voir sa mère, en débouchant l’arrivée d’essence avec une épingle à chapeau. Toute la route de ${c} est à la fenêtre.`,
    why: 'Chacun part quand il veut, où il veut. Il faut des routes, de l’essence et des bras pour en construire.',
    earth: 'Carl et Bertha Benz (1886 et 1888)',
  },
  chaine: {
    name: 'le travail à la chaîne', era: 13, field: 'industrie', needs: ['automobile', 'dynamo'], effort: 130, pull: { bras: 0.8, commerce: 1 },
    gives: { industrie: 0.45 },
    tale: (w, c) => `Aux abattoirs, la viande avance et les gens restent sur place. ${w} fait pareil, à l’envers : le châssis avance, chacun pose la même vis, et une voiture sort de l’usine de ${c} toutes les trois minutes. Celui qui pose la vis en rêve la nuit.`,
    why: 'Une voiture en une heure et demie au lieu de douze. Elle coûte bientôt trois mois de salaire.',
    earth: 'Henry Ford, Highland Park (1913)',
  },
  avion: {
    name: 'l’avion', era: 13, field: 'transports', needs: ['moteur', 'gravitation'], effort: 140, pull: { curiosite: 0.8, guerre: 0.9, distance: 0.5 },
    gives: { transport: 0.05, armes: 0.05 },
    tale: (w, c) => `${w} répare des vélos, et regarde les oiseaux tordre le bout de leurs ailes. Douze secondes, trente-six mètres, sur une plage déserte près de ${c}. Cinq personnes et un chien ont tout vu. Le journal n’en dit rien : il n’y croit pas.`,
    why: 'Douze secondes la première fois. Quarante ans plus tard, des océans.',
    earth: 'Les frères Wright (1903), Blériot (1909)',
  },
  radio: {
    name: 'la radio', era: 13, field: 'nouvelles', needs: ['dynamo', 'telegraphe'], effort: 120, pull: { mer: 0.7, guerre: 0.6, pouvoir: 0.6, confort: 0.5 },
    gives: { nouvelles: 0.4, confort: 0.04, ordre: 0.05 },
    tale: (w, c) => `Une étincelle ici, et une sonnerie de l’autre côté de la colline, sans aucun fil. ${w} tire un coup de fusil pour dire que cela marche. Quelques années encore, et le soir, à ${c}, toute la famille se tait autour d’un meuble qui parle.`,
    why: 'Une seule voix dans toutes les cuisines. C’est merveilleux pour la musique, et terrible pour certains discours.',
    earth: 'Hertz (1887), Guglielmo Marconi (1895)',
  },
  tracteur: {
    name: 'le tracteur', era: 13, field: 'champs', needs: ['moteur', 'moissonneuse'], effort: 100, pull: { bras: 1.4, faim: 0.6 },
    gives: { champs: 0.25, bras: 0.22 },
    tale: (w, c) => `Un cheval mange un quart de ce qu’il fait pousser. ${w} monte un moteur sur quatre roues de fer, et laboure dans la journée ce que faisaient dix attelages. Le dernier cheval de trait de ${c} prend sa retraite dans un pré, et regarde.`,
    why: 'Un paysan nourrissait cinq personnes, il en nourrit vingt. Les chevaux rendent leurs champs aux gens.',
    earth: 'John Froelich (1892), le Fordson (1917)',
  },
  azote: {
    name: 'le pain tiré de l’air', era: 13, field: 'champs', needs: ['engrais', 'dynamo'], has: ['usinechimique'], effort: 160, pull: { faim: 1.4, guerre: 0.7 },
    gives: { champs: 0.35 },
    tale: (w, c) => `L’air est plein d’azote, et les plantes en meurent de faim. ${w} serre l’air à deux cents fois son poids, sur du fer brûlant, et il en goutte de l’ammoniac. L’usine de ${c} en fait de l’engrais. L’année d’après, elle en fait des explosifs.`,
    why: 'Une personne sur deux, dans le monde d’aujourd’hui, mange grâce à cette réaction. La poudre des obus vient de la même cuve.',
    earth: 'Fritz Haber et Carl Bosch (1909 à 1913)',
  },
  mitrailleuse: {
    name: 'la mitrailleuse', era: 13, field: 'armée', needs: ['fusilraye', 'acier'], effort: 90, pull: { guerre: 1.6 },
    gives: { armes: 0.25 },
    tale: (w, c) => `Le recul fait mal à l’épaule : ${w} s’en sert pour recharger. Six cents coups par minute, sans rien faire que garder le doigt dessus. Un général de ${c} demande à quoi cela pourra bien servir. Il le saura.`,
    why: 'Trois personnes arrêtent un régiment. Tout le monde s’enterre, et la guerre s’assied dans la boue.',
    earth: 'Hiram Maxim (1884)',
  },
  char: {
    name: 'le char d’assaut', era: 13, field: 'armée', needs: ['moteur', 'mitrailleuse'], effort: 110, pull: { guerre: 1.6 },
    gives: { armes: 0.2 },
    tale: (w, c) => `Une tranchée, des barbelés, une mitrailleuse : personne ne passe. ${w} prend un tracteur à chenilles et met une maison d’acier dessus. On l’expédie du port de ${c} sous le nom de « réservoir d’eau », et le nom lui restera.`,
    why: 'Il passe là où un homme meurt. La guerre se remet à bouger, et bientôt très vite.',
    earth: 'Swinton et la bataille de la Somme (1916)',
  },
  beton: {
    name: 'le béton armé', era: 13, field: 'bâtiment', needs: ['ciment', 'acier'], tries: { ciment: 10 }, effort: 80, pull: { place: 1.1, pouvoir: 0.3 },
    gives: { batir: 0.25, logis: 0.2 },
    tale: (w, c) => `Les pots de fleurs en ciment de ${w} se fendent toujours. Un peu de grillage dedans, et ils ne cassent plus. Du pot on passe à la cuve, de la cuve au pont, et du pont aux immeubles de ${c}.`,
    why: 'La pierre supporte qu’on l’écrase, le fer qu’on le tire. Ensemble, ils tiennent des barrages.',
    earth: 'Joseph Monier, jardinier (1867), François Hennebique (1892)',
  },
  gratteciel: {
    name: 'l’ascenseur et le gratte-ciel', era: 13, field: 'bâtiment', needs: ['acier', 'dynamo'], effort: 100, pull: { place: 1.4, commerce: 0.4, pouvoir: 0.3 },
    gives: { logis: 0.35 },
    tale: (w, c) => `${w} monte sur une plate-forme, très haut, et fait couper la corde à la hache. La plate-forme tombe d’un doigt et s’arrête. « Tout va bien ! » Personne ne montait au-delà du cinquième étage ; à ${c}, le dernier étage devient tout à coup le plus cher.`,
    why: 'Une charpente d’acier porte tout, les murs ne portent plus rien. La ville pousse vers le haut.',
    earth: 'Elisha Otis (1854), Chicago (1885)',
  },
  cinema: {
    name: 'le cinéma', era: 13, field: 'nouvelles', needs: ['photographie', 'dynamo'], effort: 60, pull: { confort: 1, curiosite: 0.4 },
    gives: { confort: 0.06 },
    tale: (w, c) => `Trente-trois personnes au sous-sol d’un café de ${c}. Un train entre en gare, droit sur elles, et la première rangée se lève. ${w} pense que son invention n’a aucun avenir commercial.`,
    why: 'Des gens qui n’ont jamais quitté leur rue pleurent pour quelqu’un de l’autre bout du monde.',
    earth: 'Auguste et Louis Lumière (1895)',
  },
  plastique: {
    name: 'les plastiques', era: 13, field: 'industrie', needs: ['petrole', 'chimie'], effort: 100, pull: { confort: 0.8, commerce: 0.6 },
    gives: { industrie: 0.05 },
    tale: (w, c) => `Il faut de l’ivoire pour les boules de billard, et il n’y a plus assez d’éléphants. ${w} fait chauffer du goudron et du formol : une chose brune, dure, qui prend toutes les formes et ne ressemble à rien. À ${c}, on en fait des téléphones, des peignes, puis absolument tout.`,
    why: 'Ni bois, ni pierre, ni métal. Léger, pas cher, et il sera encore là dans cinq cents ans.',
    earth: 'Leo Baekeland, la bakélite (1907)',
  },
  menager: {
    name: 'l’électroménager', era: 13, field: 'industrie', needs: ['dynamo', 'chaine'], effort: 80, pull: { confort: 1.3, bras: 0.5 },
    gives: { confort: 0.06, naissances: 0.12, bras: 0.06 },
    tale: (w, c) => `La lessive prend une journée, et deux bras cassés. ${w} met un moteur dans un baquet. À ${c}, les femmes récupèrent d’un coup un jour par semaine, et commencent à se demander ce qu’elles pourraient en faire.`,
    why: 'La machine à laver a libéré plus de temps que l’ordinateur. Beaucoup de femmes prennent un métier.',
    earth: 'La machine à laver électrique (1908), le réfrigérateur domestique (1913)',
  },
  rayonsx: {
    name: 'les rayons X', era: 13, field: 'santé', needs: ['dynamo', 'anesthesie'], effort: 90, pull: { maladie: 0.9, curiosite: 0.7 },
    gives: { sante: 0.08, savoir: 0.04 },
    tale: (w, c) => `Un tube, du carton noir, et un écran qui brille au fond de la pièce alors qu’il ne devrait pas. ${w} y met la main de sa femme : on voit les os, et l’alliance qui flotte autour. « J’ai vu ma mort », dit-elle. Les médecins de ${c} voient surtout où est la balle.`,
    why: 'On regarde dedans sans ouvrir. Une jambe cassée se répare enfin droite.',
    earth: 'Wilhelm Röntgen (1895), les petites Curies (1914)',
  },
  atome: {
    name: 'la physique de l’atome', era: 13, field: 'sciences', needs: ['rayonsx', 'gravitation'], has: ['academie'], effort: 200, pull: { curiosite: 1.4 },
    gives: { savoir: 0.15 },
    tale: (w, c) => `Quatre ans dans un hangar de ${c} qui prend l’eau, huit tonnes de minerai remuées à la barre de fer, et au bout un dixième de gramme qui luit dans le noir. ${w} le garde dans sa poche. La matière n’est pas pleine : elle est presque vide, et il y a quelque chose de terrible au milieu.`,
    why: 'La matière est de l’énergie très bien rangée. Quelqu’un va demander ce qui se passe si on la dérange.',
    earth: 'Marie et Pierre Curie (1898), Einstein (1905), Rutherford (1911)',
  },
  protection: {
    name: 'la sécurité sociale', era: 13, field: 'société', needs: ['syndicats', 'ecole'], effort: 90, pull: { colere: 1.2, maladie: 0.8 },
    gives: { sante: 0.12, ordre: 0.1, confort: 0.05, naissances: 0.05 },
    tale: (w, c) => `« À chacun selon ses besoins. » Chaque mois, tout ${c} met un peu dans la même caisse, et celui qui tombe est ramassé. ${w} se fait traiter de fou pour les comptes. Les comptes tiennent, et les gens dorment mieux.`,
    why: 'Être malade, vieux ou sans travail n’est plus une condamnation.',
    earth: 'Bismarck (1883), Beveridge (1942), Ambroise Croizat (1945)',
  },

  // --- L'âge atomique (milieu du XXe) ---
  antibiotiques: {
    name: 'les antibiotiques', era: 14, field: 'santé', needs: ['microbes', 'azote'], has: ['usinechimique'], effort: 150, pull: { maladie: 1.6, guerre: 0.6 },
    gives: { sante: 0.2, hygiene: 0.3 },
    tale: (w, c) => `${w} part en vacances sans faire la vaisselle. Au retour, un moisi a poussé dans une boîte, et tout autour, plus un microbe. À ${c}, on en gratte sur des melons, on en récupère jusque dans l’urine des guéris. Une écorchure ne tue plus personne.`,
    why: 'On ne meurt plus d’une dent, d’une épine ou d’un accouchement.',
    earth: 'Alexander Fleming (1928), Florey et Chain (1941)',
  },
  radar: {
    name: 'le radar', era: 14, field: 'armée', needs: ['radio', 'avion'], effort: 100, pull: { guerre: 1.5, mer: 0.4 },
    gives: { armes: 0.15, mer: 0.1 },
    tale: (w, c) => `${w} cherche un rayon de la mort et ne trouve qu’un écho : un avion renvoie les ondes, comme un mur renvoie la voix. À ${c}, une jeune femme regarde un point vert, prend un téléphone, et vingt pilotes courent vers leurs machines.`,
    why: 'On voit dans la nuit et le brouillard. Et, en fondant une barre de chocolat dans sa poche, on invente le four à micro-ondes.',
    earth: 'Robert Watson-Watt (1935)',
  },
  reaction: {
    name: 'l’avion à réaction', era: 14, field: 'transports', needs: ['avion', 'petrole', 'acier'], has: ['aerodrome'], effort: 150, pull: { distance: 1, guerre: 1 },
    gives: { transport: 0.2, armes: 0.1, nouvelles: 0.05 },
    tale: (w, c) => `L’hélice a peur du mur du son. ${w} la jette, et ne garde que le feu : avaler l’air, le brûler, le cracher. L’avion passe au-dessus de ${c} avant son propre bruit. Dix ans plus tard, il transporte des vacanciers.`,
    why: 'Le tour du monde en deux jours, assis. On se met à connaître des plages et des maladies d’ailleurs.',
    earth: 'Frank Whittle, Hans von Ohain (1939), le Comet (1952)',
  },
  ordinateur: {
    name: 'l’ordinateur', era: 14, field: 'sciences', needs: ['radio', 'calcul'], has: ['recherche'], effort: 190, pull: { guerre: 0.8, curiosite: 1, pouvoir: 0.4 },
    gives: { savoir: 0.3, industrie: 0.1 },
    tale: (w, c) => `Trente tonnes, dix-huit mille lampes, et une panne tous les deux jours. ${w} trouve un vrai papillon de nuit dans la machine, et le colle dans le cahier. L’ordinateur de ${c} calcule en trente secondes la trajectoire d’un obus. L’obus en met trente et une.`,
    why: 'Une machine qui ne sait rien faire, mais à qui l’on peut tout demander.',
    earth: 'Alan Turing (1936), Colossus (1943), ENIAC (1945), Grace Hopper',
  },
  fission: {
    name: 'l’énergie nucléaire', era: 14, field: 'énergie', needs: ['atome', 'azote'], has: ['recherche'], tries: { uranium: 3 }, effort: 220, pull: { guerre: 1, bras: 0.3, lumiere: 0.6, air: 0.4 },
    gives: {},
    tale: (w, c) => `Un tas de briques noires sous les gradins d’un stade de ${c}. On retire une barre, doucement, et les compteurs se mettent à chanter. ${w} sourit, laisse chanter vingt-huit minutes, puis dit d’arrêter. Quelqu’un ouvre une bouteille. Personne ne trinque.`,
    why: 'Un gramme de matière vaut trois tonnes de charbon. Pas de fumée, et des déchets pour cent mille ans.',
    earth: 'Lise Meitner (1939), Enrico Fermi, Chicago (1942)',
  },
  bombe: {
    name: 'la bombe atomique', era: 14, field: 'armée', needs: ['fission', 'ordinateur'], has: ['recherche'], tries: { uranium: 6 }, effort: 200, pull: { guerre: 1.8 },
    gives: { armes: 0.5 },
    tale: (w, c) => `Dans un désert loin de ${c}, à cinq heures et demie du matin, le soleil se lève au nord, puis s’éteint. Le sable a fondu en verre vert. Quelques-uns rient, quelques-uns pleurent, la plupart se taisent. ${w} ne parlera plus beaucoup.`,
    why: 'Une arme si forte que ceux qui l’ont n’osent plus se faire la guerre entre eux. Jusqu’ici.',
    earth: 'Trinity, 16 juillet 1945',
  },
  transistor: {
    name: 'le transistor', era: 14, field: 'industrie', needs: ['atome', 'radio'], effort: 140, pull: { curiosite: 0.7, confort: 0.8, commerce: 0.6 },
    gives: { savoir: 0.08, industrie: 0.05 },
    tale: (w, c) => `Un éclat de cristal, deux pointes d’or, un trombone pour tenir le tout. Un courant minuscule en commande un grand, sans lampe et sans chauffer. ${w} l’annonce à ${c}, et le journal en parle page quarante-six.`,
    why: 'La lampe chauffait, claquait, tenait dans la main. Lui tient sur un ongle, et bientôt un milliard sur un ongle.',
    earth: 'Bardeen, Brattain et Shockley (1947)',
  },
  television: {
    name: 'la télévision', era: 14, field: 'nouvelles', needs: ['radio', 'cinema'], effort: 90, pull: { confort: 1.2, pouvoir: 0.5 },
    gives: { nouvelles: 0.2, confort: 0.06, ordre: 0.03 },
    tale: (w, c) => `La première vedette de ${w} est la tête d’une marionnette, trente lignes, toute tremblante. Vingt ans plus tard, un soir de couronnement, tout ${c} s’entasse chez le seul voisin qui a un poste.`,
    why: 'Le même visage dans chaque salon, à la même heure. On ne se rassemble plus sur la place.',
    earth: 'John Logie Baird (1926), Philo Farnsworth (1927)',
  },
  grainsnains: {
    name: 'la révolution verte', era: 14, field: 'champs', needs: ['azote', 'tracteur'], effort: 130, pull: { faim: 1.7, place: 0.6 },
    gives: { champs: 0.5, bras: 0.08 },
    tale: (w, c) => `Un blé bien nourri devient si lourd qu’il se couche. ${w} le croise avec un blé nain, dix ans à genoux dans la poussière. Il tient debout, il rend trois fois plus. Les silos de ${c} débordent, et des famines annoncées n’ont pas lieu.`,
    why: 'Des centaines de millions de gens ne sont pas morts de faim. Les nappes d’eau et les insectes, eux, ont payé.',
    earth: 'Norman Borlaug (années 1950 et 1960)',
  },
  pilule: {
    name: 'la contraception', era: 14, field: 'santé', needs: ['antibiotiques', 'menager'], effort: 90, pull: { confort: 0.8, place: 0.8, colere: 0.3 },
    gives: { naissances: 0.3, confort: 0.03 },
    tale: (w, c) => `Des années de couloirs, de portes fermées et de sermons. ${w} pose sur la table une boîte de vingt et un petits comprimés. À ${c}, pour la première fois, une femme décide seule du nombre de ses enfants.`,
    why: 'Deux enfants que l’on a voulus, au lieu de sept que l’on a eus. Les écoles se remplissent de filles.',
    earth: 'Gregory Pincus et Margaret Sanger (1956 à 1960), loi Neuwirth (1967)',
  },
  conteneurs: {
    name: 'le conteneur', era: 14, field: 'transports', needs: ['automobile', 'bateauvapeur'], coast: true, effort: 80, pull: { commerce: 1.4, mer: 0.9 },
    gives: { mer: 0.5, transport: 0.15, tresor: 0.1 },
    tale: (w, c) => `${w} conduit un camion et attend une journée que des dockers vident sa remorque, sac par sac. Et si l’on soulevait la remorque ? Une boîte de fer, toujours la même. Au port de ${c}, un navire se décharge en un jour au lieu d’une semaine.`,
    why: 'Une simple boîte. Traverser l’océan ne coûte plus rien, alors on fabrique tout ailleurs.',
    earth: 'Malcom McLean (1956)',
  },
  fusee: {
    name: 'la fusée', era: 14, field: 'transports', needs: ['reaction', 'azote'], has: ['recherche'], tries: { acier: 20, carburant: 20 }, effort: 180, pull: { guerre: 1, curiosite: 0.9, pouvoir: 0.7 },
    gives: { armes: 0.15 },
    tale: (w, c) => `Un professeur sourd avait tout calculé dans une cabane, et l’on s’était moqué. ${w} reprend ses pages. La fusée monte au-dessus de ${c}, tremble, et ne redescend pas. On l’avait construite pour tomber sur quelqu’un.`,
    why: 'Quitter la Terre demande d’aller vingt fois plus vite qu’une balle. On y arrive en se disputant.',
    earth: 'Tsiolkovski (1903), Goddard (1926), Korolev et von Braun',
  },
  autoroutes: {
    name: 'les autoroutes', era: 14, field: 'transports', needs: ['automobile', 'beton'], effort: 80, pull: { distance: 1, commerce: 0.7, guerre: 0.3 },
    gives: { transport: 0.25 },
    tale: (w, c) => `Ni croisement, ni village, ni charrette de foin : deux rubans de béton, et rien d’autre que l’envie d’arriver. ${w} coupe le ruban aux portes de ${c}. Le premier embouteillage a lieu le dimanche suivant.`,
    why: 'Une ville s’étale à une heure de voiture dans toutes les directions.',
    earth: 'Milan-Varèse (1924), Interstate Highways (1956)',
  },
  satellite: {
    name: 'le satellite', era: 14, field: 'nouvelles', needs: ['fusee', 'transistor'], has: ['basespatiale'], effort: 170, pull: { pouvoir: 0.8, curiosite: 1, guerre: 0.5 },
    gives: { nouvelles: 0.25, savoir: 0.08, mer: 0.1 },
    tale: (w, c) => `Une boule d’aluminium avec quatre antennes, qui dit « bip ». Toute la planète sort dans son jardin pour l’écouter passer. À ${c}, ${w} laisse la radio allumée toute la nuit, juste pour le bip.`,
    why: 'On voit venir les ouragans, on sait où l’on est à dix mètres près, et l’on découvre que la planète est petite et ronde.',
    earth: 'Spoutnik (1957), Telstar (1962), Meteosat (1977)',
  },
  ecologie: {
    name: 'l’écologie', era: 14, field: 'société', needs: ['evolution', 'engrais'], effort: 80, pull: { air: 2, maladie: 0.4 },
    gives: { propre: 0.3, sante: 0.04 },
    tale: (w, c) => `Un printemps sans un seul oiseau. ${w} compte les nids vides autour de ${c}, remonte la rivière, et trouve l’usine. Le livre fait pleurer les gens, et enrager les fabricants de poudre à insectes. L’année suivante, on met un filtre sur la cheminée.`,
    why: 'Tout ce que l’on jette va quelque part. On pose des filtres, on replante, on ferme ce qui empoisonne.',
    earth: 'Rachel Carson, Printemps silencieux (1962)',
  },

  // --- L'âge numérique ---
  puce: {
    name: 'le microprocesseur', era: 15, field: 'industrie', needs: ['transistor', 'ordinateur'], has: ['recherche'], tries: { machines: 5 }, effort: 200, pull: { commerce: 1, confort: 0.7, curiosite: 0.6 },
    gives: { industrie: 0.2, savoir: 0.15 },
    tale: (w, c) => `On lui demandait douze puces pour douze calculatrices. ${w} n’en dessine qu’une, qui saura tout faire si on le lui explique. L’ordinateur qui remplissait une salle de ${c} tient sur un ongle, et il coûte le prix d’un repas.`,
    why: 'Du calcul partout : dans la voiture, la montre, le grille-pain, sans que personne ne sache bien pourquoi pour le grille-pain.',
    earth: 'Intel 4004 (1971)',
  },
  internet: {
    name: 'Internet', era: 15, field: 'nouvelles', needs: ['puce', 'telephone'], effort: 190, pull: { curiosite: 1, commerce: 0.9, distance: 0.8 },
    gives: { nouvelles: 0.8, savoir: 0.3, tresor: 0.08 },
    tale: (w, c) => `Le premier message devait dire « login ». La machine tombe en panne après deux lettres : ${w} a envoyé « lo ». Vingt ans plus tard, tout ce que ${c} a jamais écrit est à portée de tout le monde, à côté d’une vidéo de chat.`,
    why: 'Tout le monde peut parler à tout le monde. On n’avait pas prévu que tout le monde parlerait en même temps.',
    earth: 'Arpanet (1969), Tim Berners-Lee (1989)',
  },
  robots: {
    name: 'les robots', era: 15, field: 'industrie', needs: ['puce', 'chaine'], tries: { machines: 8 }, effort: 160, pull: { bras: 1.3, commerce: 0.8 },
    gives: { industrie: 0.6, bras: 0.1 },
    tale: (w, c) => `Un bras orange qui ne fume pas, ne dort pas et ne se syndique pas. ${w} lui apprend à souder en lui prenant la main. L’usine de ${c} tourne désormais dans le noir : les robots n’ont pas besoin de lumière.`,
    why: 'On produit sans personne. Reste à savoir quoi faire des personnes.',
    earth: 'Unimate (1961), les usines japonaises des années 1980',
  },
  solaire: {
    name: 'les panneaux solaires', era: 15, field: 'énergie', needs: ['transistor', 'ecologie'], effort: 110, pull: { air: 1.5, lumiere: 0.7 },
    gives: { propre: 0.15 },
    tale: (w, c) => `Une plaque de sable très pur, et la lumière y pousse des électrons. C’était bon pour les satellites, qui ne paient pas leurs factures. ${w} en couvre un champ entier près de ${c}, et l’électricité de midi ne vaut bientôt plus rien.`,
    why: 'Le soleil envoie en une heure ce que l’on consomme en un an. Il se couche, par contre.',
    earth: 'Bell Labs (1954), prix divisé par dix entre 2010 et 2020',
  },
  eolien: {
    name: 'les éoliennes', era: 15, field: 'énergie', needs: ['ecologie', 'beton', 'dynamo'], effort: 100, pull: { air: 1.4, lumiere: 0.6 },
    gives: { propre: 0.12 },
    tale: (w, c) => `Le moulin à vent est de retour, haut comme une cathédrale. ${w} coule une dalle, dresse un mât, et trois pales plus longues qu’un avion se mettent à tourner sur les collines de ${c}. La moitié de la ville les trouve belles.`,
    why: 'On reprend une idée de mille ans, avec de meilleures ailes.',
    earth: 'Le Danemark, à partir de 1978',
  },
  genome: {
    name: 'la lecture des gènes', era: 15, field: 'santé', needs: ['ordinateur', 'antibiotiques', 'evolution'], has: ['recherche'], effort: 170, pull: { maladie: 1.3, curiosite: 0.9 },
    gives: { sante: 0.15, hygiene: 0.2, champs: 0.1 },
    tale: (w, c) => `Trois milliards de lettres, et nous n’en avions lu aucune. ${w} et mille autres mettent treize ans à tout écrire. À ${c}, on trouve dans un livre à soi la maladie de sa grand-mère, et une phrase entière empruntée à un poisson.`,
    why: 'On fabrique un vaccin en trois semaines, et l’on découvre que l’on est à moitié banane.',
    earth: 'Watson, Crick et Rosalind Franklin (1953), le génome humain (2003)',
  },
  mobile: {
    name: 'le téléphone de poche', era: 15, field: 'nouvelles', needs: ['puce', 'satellite'], effort: 110, pull: { confort: 1.3, commerce: 0.8, distance: 0.5 },
    gives: { nouvelles: 0.3, confort: 0.06 },
    tale: (w, c) => `Un kilo, une antenne, vingt minutes de conversation. ${w} s’en sert d’abord pour appeler son concurrent. Quelques années plus tard, dans les rues de ${c}, tout le monde penche la tête vers sa main.`,
    why: 'Un appareil photo, une carte, une banque et une encyclopédie, que l’on utilise surtout pour attendre le bus.',
    earth: 'Martin Cooper (1973), le premier iPhone (2007)',
  },
  ia: {
    name: 'l’intelligence artificielle', era: 15, field: 'sciences', needs: ['internet', 'robots'], has: ['serveurs'], tries: { puces: 30 }, effort: 240, pull: { curiosite: 1.2, commerce: 0.9, bras: 0.6 },
    gives: { savoir: 0.6, industrie: 0.3 },
    tale: (w, c) => `Personne ne lui a appris les règles : on lui a montré tous les livres. Un soir, ${w} pose à la machine de ${c} une question pour laquelle il n’y avait pas de réponse prévue. Elle répond. Elle ajoute même une question.`,
    why: 'Une machine qui apprend au lieu d’obéir. Ceux qui la font ne savent pas toujours pourquoi elle dit cela.',
    earth: 'Rosenblatt (1958), les réseaux profonds (2012), les grands modèles de langage (années 2020)',
  },
  batteries: {
    name: 'la voiture électrique', era: 15, field: 'transports', needs: ['puce', 'automobile'], effort: 110, pull: { air: 1.5, confort: 0.5 },
    gives: { propre: 0.2, transport: 0.05 },
    tale: (w, c) => `Une batterie sous le plancher, et plus un bruit. ${w} traverse ${c} à l’aube, et une vieille dame lui demande si son moteur est cassé. On réentend les oiseaux au carrefour.`,
    why: 'Les villes respirent mieux. Il faut du lithium, et du courant propre, sinon l’on déplace la fumée.',
    earth: 'Batterie lithium-ion (1991), voitures en série (années 2010)',
  },
  tgv: {
    name: 'le train à grande vitesse', era: 15, field: 'transports', needs: ['locomotive', 'beton', 'transistor'], has: ['gare'], tries: { acier: 15 }, effort: 130, pull: { distance: 1.4, air: 0.6 },
    gives: { transport: 0.25, propre: 0.05 },
    tale: (w, c) => `Une voie toute droite, des virages grands comme une ville, et un nez de canard. Le train de ${w} quitte ${c} à l’heure où l’avion attend encore sur la piste. Une vache le regarde passer, avec du retard.`,
    why: 'Trois cents kilomètres à l’heure, sans billet de sécurité ni kérosène.',
    earth: 'Le Shinkansen (1964), le TGV (1981)',
  },
  drones: {
    name: 'les drones', era: 15, field: 'armée', needs: ['mobile', 'avion'], effort: 100, pull: { guerre: 1.4, commerce: 0.4 },
    gives: { armes: 0.25, champs: 0.05 },
    tale: (w, c) => `Quatre hélices, une caméra, et personne dedans. ${w} le fait voler au-dessus des vignes de ${c} pour trouver le pied malade. Un officier demande s’il pourrait porter autre chose qu’une caméra.`,
    why: 'On fait la guerre depuis une chaise, à trois mille kilomètres. On surveille aussi très bien les vignes.',
    earth: 'Années 2000',
  },
  station: {
    name: 'la station spatiale', era: 15, field: 'sciences', needs: ['satellite', 'puce'], has: ['basespatiale'], tries: { acier: 30, ordinateurs: 5 }, effort: 220, pull: { curiosite: 1.5, pouvoir: 0.7 },
    gives: { savoir: 0.15 },
    tale: (w, c) => `Une étoile qui n’est pas une étoile passe au-dessus de ${c}, tous les soirs, et ne clignote pas. Il y a six personnes dedans, dont ${w}, qui voit seize levers de soleil par jour et ne se lasse d’aucun. D’en haut, on cherche les frontières. On ne les trouve pas.`,
    why: 'Des gens de pays fâchés y mangent à la même table.',
    earth: 'Mir (1986), la Station spatiale internationale (1998)',
  },
  renaturation: {
    name: 'le retour des forêts', era: 15, field: 'champs', needs: ['ecologie', 'grainsnains'], effort: 90, pull: { air: 1.4, bois: 0.8, curiosite: 0.3 },
    gives: { propre: 0.2, sante: 0.03 },
    tale: (w, c) => `On nourrit deux fois plus de gens sur deux fois moins de champs. ${w} propose de rendre le reste. Autour de ${c}, on démonte un barrage, on lâche quelques loups, et l’on ne fait plus rien, ce qui demande un courage énorme.`,
    why: 'La forêt revient toute seule si on la laisse tranquille. Avec elle, l’eau, l’ombre et les oiseaux.',
    earth: 'Les forêts d’Europe ont doublé depuis 1850 ; la Grande Muraille verte (2007)',
  },
  fusion: {
    name: 'la fusion', era: 16, field: 'énergie', needs: ['fission', 'ia'], has: ['recherche'], tries: { ordinateurs: 10 }, effort: 320, pull: { lumiere: 1, air: 1.2, curiosite: 1 },
    gives: { propre: 0.3, industrie: 0.2 },
    tale: (w, c) => `On disait toujours « dans trente ans ». À ${c}, cent millions de degrés tiennent en l’air dans un anneau d’aimants, et ne touchent rien. ${w} regarde le compteur : il en sort plus qu’il n’en entre. C’est une étoile, et elle est branchée au réseau.`,
    why: 'Le feu du soleil, avec de l’eau de mer. Pas de fumée, presque pas de déchets.',
    earth: 'Pas encore : premier gain net d’énergie en laboratoire en 2022',
  },
  captage: {
    name: 'le captage du carbone', era: 16, field: 'énergie', needs: ['ecologie', 'chimie', 'robots'], tries: { machines: 8 }, effort: 210, pull: { air: 2, curiosite: 0.4 },
    gives: { propre: 0.08 },
    tale: (w, c) => `« On a mis deux cents ans à le mettre là-haut. » ${w} aligne des ventilateurs dans une plaine près de ${c}, fait passer le vent dans un filtre, et rend le carbone à la pierre. La première année efface une semaine de fumée. On applaudit, puis on compte les semaines.`,
    why: 'Un filtre garde le carbone de l’air, et on l’enferme dans la roche. Le ciel se répare, mais bien plus lentement qu’il ne s’est sali, et il y faut beaucoup de courant.',
    earth: 'Orca (2021), puis Mammoth (2024), en Islande',
  },
  etages: {
    name: 'les champs à étages', era: 16, field: 'champs', needs: ['robots', 'ecologie', 'gratteciel'], effort: 180, pull: { faim: 1.2, place: 1, air: 0.6, curiosite: 0.3 },
    gives: { champs: 0.05, bras: 0.03 },
    tale: (w, c) => `Il ne pleut jamais au quatorzième étage. ${w} fait pousser des salades sous une lumière violette, sans terre, sans saison et sans limaces. À ${c}, on cueille le matin ce que l’on mange à midi, trois rues plus loin. De vieux fermiers viennent voir, les mains dans les poches.`,
    why: 'Des étages de plantes sous des lampes, au milieu de la ville. Presque pas d’eau, presque pas de place, mais du courant jour et nuit : s’il manque, tout fane.',
    earth: 'Dickson Despommier et ses étudiants, à New York (1999)',
  },
  cuve: {
    name: 'la viande sans bête', era: 16, field: 'champs', needs: ['genome', 'antibiotiques'], has: ['recherche'], effort: 200, pull: { faim: 1, air: 1.1, curiosite: 0.6 },
    gives: { champs: 0.1, propre: 0.06, garde: 0.04 },
    tale: (w, c) => `Une boulette, trois ans de travail, le prix d’une maison. ${w} la goûte devant tout ${c}, mâche longtemps, et rend son verdict : « Ça manque un peu de sel. » Aucune bête n’est morte. Quand elle coûtera moins cher qu’une vraie, les prés changeront de métier.`,
    why: 'Quelques cellules, une cuve tiède, de quoi les nourrir. On garde des troupeaux pour le lait, la laine et le plaisir de les voir.',
    earth: 'Mark Post, un steak haché goûté à Londres (2013) ; premières ventes à Singapour (2020)',
  },
  therapie: {
    name: 'la médecine des gènes', era: 16, field: 'santé', needs: ['genome', 'ia'], has: ['hopital'], tries: { remedes: 20, ordinateurs: 5 }, effort: 240, pull: { maladie: 1.6, curiosite: 0.7 },
    gives: { sante: 0.18, confort: 0.03 },
    tale: (w, c) => `Une lettre fausse sur trois milliards, et chaque pas fait mal depuis l’enfance. ${w} va la corriger, une seule fois. À ${c}, une fille de douze ans monte un escalier en courant, s’arrête en haut, redescend, et recommence, pour être sûre.`,
    why: 'On ne soigne plus seulement ce que fait la maladie : on corrige la phrase mal écrite d’où elle vient.',
    earth: 'Emmanuelle Charpentier et Jennifer Doudna (2012) ; premier traitement autorisé (2023)',
  },
  quantique: {
    name: 'l’ordinateur quantique', era: 16, field: 'sciences', needs: ['ia', 'atome'], has: ['recherche'], tries: { ordinateurs: 15, puces: 20 }, effort: 300, pull: { curiosite: 1.5, pouvoir: 0.6, guerre: 0.4 },
    gives: { savoir: 0.25, industrie: 0.05 },
    tale: (w, c) => `Une boîte dorée pend au plafond, plus froide que l’espace. Dedans, une réponse est oui et non à la fois, tant que personne ne regarde. ${w} pose une question qui aurait pris mille ans, sort déjeuner dans ${c}, et rate le résultat.`,
    why: 'Il ne remplace pas les autres machines. Il répond à des questions qu’elles ne finiraient jamais : un remède, un métal, le secret d’un voisin.',
    earth: 'Une idée de Richard Feynman (1981) ; premier calcul annoncé hors de portée des autres machines, et discuté (2019)',
  },
  recyclage: {
    name: 'l’usine qui ne jette rien', era: 16, field: 'industrie', needs: ['robots', 'ecologie', 'plastique'], effort: 180, pull: { mines: 1.4, air: 1, commerce: 0.4 },
    gives: { propre: 0.06 },
    tale: (w, c) => `Au bord de ${c}, une montagne de vieux téléphones, de frigos et de poupées. ${w} n’y voit pas une décharge : « C’est notre meilleure mine. » Des bras trient, des fours séparent, et la casserole d’un grand-père finit dans le train de sa petite-fille.`,
    why: 'Les filons s’épuisent, les poubelles non. On y reprend l’acier, le plastique et les puces sans que personne descende au fond.',
    earth: 'Kalundborg, au Danemark, où chaque usine se nourrit des restes d’une autre (depuis 1972)',
  },
  quatrejours: {
    name: 'la semaine de quatre jours', era: 16, field: 'société', needs: ['robots', 'ia', 'protection'], effort: 150, pull: { confort: 1.3, colere: 1.4, bras: 0.3 },
    gives: { confort: 0.1, ordre: 0.1, sante: 0.03 },
    tale: (w, c) => `Les machines font le travail du vendredi, alors pourquoi y aller ? ${w} pose la question à ${c}, et l’on essaie six mois, pour voir. On fabrique autant, on dort mieux, et le vendredi devient le jour où l’on répare les vélos, où l’on passe chez ses parents, et où l’on ne fait rien.`,
    why: 'Quand les robots produisent, on partage le temps gagné, plutôt que de laisser les uns sans travail et les autres sans soirée.',
    earth: 'Un essai dans soixante et une entreprises du Royaume-Uni (2022)',
  },
  baselune: {
    name: 'la base sur la Lune', era: 16, field: 'sciences', needs: ['station', 'fusion'], has: ['basespatiale'], tries: { acier: 60, ordinateurs: 10, carburant: 40 }, effort: 320, pull: { curiosite: 1.7, pouvoir: 0.8, mines: 0.4 },
    gives: { savoir: 0.2, nouvelles: 0.08, mines: 0.1 },
    tale: (w, c) => `Cinq personnes sous trois mètres de poussière grise, des tomates sous une lampe, et des nuits de quatorze jours. Premier message de ${w} à ${c} : « Ici, la Terre ne se couche jamais. Elle reste au-dessus de la porte, et l’on se surprend à vérifier qu’elle va bien. »`,
    why: 'On n’y passe plus, on y habite, chacun son tour. C’est là que l’on apprend à vivre ailleurs.',
    earth: 'Pas encore : douze personnes y ont marché, de 1969 à 1972',
  },
};

/** Ce que consomme une technologie quand tout le monde s'en sert : par habitant et par mois. Sans cela, elle ne rend plus que le tiers. */
export const RUNS: Partial<Record<TechId, [Stuff, number]>> = {
  locomotive: ['charbon', 0.06],
  bateauvapeur: ['charbon', 0.04],
  engrais: ['engrais', 0.03],
  azote: ['engrais', 0.04],
  grainsnains: ['engrais', 0.03],
  tracteur: ['carburant', 0.03],
  automobile: ['carburant', 0.07],
  char: ['armes', 0.003],
  mitrailleuse: ['armes', 0.003],
  reaction: ['carburant', 0.03],
  robots: ['puces', 0.01],
  drones: ['puces', 0.01],
  therapie: ['remedes', 0.01],
};
