import { boost } from './genius';
import { EDIFICES, yardOf } from '../modern/edifices';
import type { EdificeId } from '../modern/ids';
import { LATER, isLater, type LaterForm } from '../modern/later';
import type { Works } from '../modern/state';
import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { SKILLS, skill } from '../mind/learning';
import { hash } from '../core/hash';
import { Biome } from '../world/biomes';
import { waterways } from '../world/waterways';
import { type World, tileIndex } from '../world/world';
import { witness } from './beliefs';
import { isVillage } from './cohesion';
import type { Culture, Tradition } from './culture';
import { faithName, mainFaith } from './faith';
import { title } from './polity';
import { gift } from './figures';
import { spur } from './rivals';
import { honor } from './prestige';
import { Job, countJob } from './trades';

/**
 * Monuments et merveilles.
 *
 * Loi du monde : une cité qui a du grain et des bras de trop les dépense dans ce qui compte pour elle. Ce qu'elle bâtit dit qui elle est :
 * un roi veut une tombe qui dure plus que lui, des prêtres une montagne pour leur dieu, des marins un feu que l'on voit du large,
 * des citoyens un lieu où se voir tous, des scribes une maison pour tout ce qui est écrit, et celle qui tient de grands jeux un endroit où les regarder.
 * Il faut des années de travail, du grain pour nourrir ceux qui portent les pierres, et la patience de ceux qui paient.
 * Quand la cité meurt, le monument reste. Ceux qui passent plus tard se demandent qui l'a bâti.
 */
export type MonumentKind = 'tombeau' | 'dieu' | 'phare' | 'theatre' | 'bibliotheque' | 'gardien' | 'stade' | 'chateau' | 'vent' | 'beffroi' | 'sanctuaire' | 'monastere' | 'lices' | 'fosse' | 'halle' | 'hospice' | 'bains' | 'college' | 'relais' | 'colombier' | 'maisonguilde' | 'horloge' | 'imprimerie' | 'leproserie' | 'banque' | 'laboratoire' | 'taverne' | 'saurisserie' | 'palais' | 'scene' | 'observatoire' | 'repaire' | 'edifice';
/** Ceux qu'une cité bâtit pour se montrer ; les châteaux et les ouvrages ont leurs propres règles (castles.ts, works.ts). */
export type Grand = Exclude<MonumentKind, 'chateau' | 'vent' | 'beffroi' | 'sanctuaire' | 'monastere' | 'lices' | 'fosse' | 'halle' | 'hospice' | 'bains' | 'college' | 'relais' | 'colombier' | 'maisonguilde' | 'horloge' | 'imprimerie' | 'leproserie' | 'banque' | 'laboratoire' | 'taverne' | 'saurisserie' | 'palais' | 'scene' | 'observatoire' | 'repaire' | 'edifice'>;
const APART: ReadonlySet<MonumentKind> = new Set(['chateau', 'vent', 'beffroi', 'sanctuaire', 'monastere', 'lices', 'fosse', 'halle', 'hospice', 'bains', 'college', 'relais', 'colombier', 'maisonguilde', 'horloge', 'imprimerie', 'leproserie', 'banque', 'laboratoire', 'taverne', 'saurisserie', 'palais', 'scene', 'observatoire', 'repaire', 'edifice']);
export const isGrand = (m: { kind: MonumentKind }) => !APART.has(m.kind);

/**
 * Ce que l'on bâtit dépend du pays, comme dans l'histoire : la pierre nue et le sable donnent des pyramides et des obélisques,
 * la terre à briques des ziggourats, l'herbe des kourganes, la forêt froide des temples de bois et des navires de pierres…
 */
export type Country = 'desert' | 'maquis' | 'savane' | 'jungle' | 'steppe' | 'foret' | 'froid' | 'roche';
const COUNTRIES: Partial<Record<Biome, Country>> = {
  [Biome.Desert]: 'desert',
  [Biome.Shrubland]: 'maquis',
  [Biome.Savanna]: 'savane',
  [Biome.TropicalForest]: 'jungle',
  [Biome.Rainforest]: 'jungle',
  [Biome.Grassland]: 'steppe',
  [Biome.TemperateForest]: 'foret',
  [Biome.Taiga]: 'froid',
  [Biome.Tundra]: 'froid',
  [Biome.Snow]: 'froid',
  [Biome.Mountain]: 'roche',
};

/** Son nom, ce que l'on en dit une fois fini, et la tradition dont il prend les couleurs (herbe, terre, feutre…) si ce n'est celle du village. */
type Look = [name: string, said: string, dress?: Tradition];
const FORMS = {
  pyramide: ['la pyramide', 'Sa pointe claire se voit à une journée de marche dans le sable.'],
  aiguilles: ['les pyramides', 'Étroites et raides, elles se serrent au-dessus de la plaine.', 'terrasse'],
  degres: ['la pyramide à degrés', 'Sa crête dépasse les plus grands arbres.'],
  mausolee: ['le mausolée', 'Une statue veille tout en haut, au-dessus des colonnes.', 'terrasse'],
  falaise: ['le tombeau de pierre vive', 'Sa façade est taillée dans la montagne elle-même.'],
  tertre: ['le tertre', "Une fois par an, au plus court des jours, le soleil entre jusqu'au fond.", 'tertre'],
  kourgane: ['le kourgane', "On l'a couvert de terre avec ses chevaux et son or.", 'tertre'],
  navire: ['le navire de pierres', "C'est à son bord que l'on part pour l'autre monde.", 'tertre'],
  ziggourat: ['la ziggourat', 'De là-haut, les prêtres parlent au ciel.', 'terrasse'],
  pylones: ['le grand temple', 'Deux obélisques et une allée de béliers mènent à sa porte.', 'terrasse'],
  colonnes: ['le temple à colonnes', 'On voit son fronton peint depuis la mer.', 'terrasse'],
  enceinte: ['la grande enceinte', 'Ses murs tiennent sans une goutte de mortier.', 'ronde'],
  cinqtours: ['le temple aux cinq tours', "C'est la montagne où vivent les dieux, bâtie au milieu des arbres."],
  cerfs: ['les pierres aux cerfs', "Des cerfs gravés s'y envolent vers le soleil.", 'feutre'],
  cromlech: ['le cercle de pierres', "Au plus long des jours, le soleil se lève juste dans l'axe."],
  boisdebout: ['le temple de bois', "Ses toits montent l'un sur l'autre, plus haut que les sapins.", 'longue'],
  terrasses: ['les terrasses du soleil', "Ses pierres sont si bien taillées qu'une lame n'y entre pas.", 'tertre'],
  phare: ['le phare', 'Les marins voient son feu bien avant la côte.'],
  bucher: ['la tour à feu', 'On y brûle un arbre entier chaque nuit pour les marins.'],
  gradins: ['le théâtre', 'Toute la cité tient sur ses gradins.'],
  centcolonnes: ['la salle aux cent colonnes', "À l'ombre de ses colonnes, toute la cité se retrouve.", 'terrasse'],
  palabres: ['la place aux palabres', "Sous son arbre immense, chacun parle jusqu'à ce que tous soient d'accord.", 'tertre'],
  balle: ['le jeu de balle', 'Les jours de fête, toute la cité vient voir la balle passer dans les anneaux.'],
  grandetente: ['la grande tente', 'Tous les clans y ont leur place et leur étendard.', 'feutre'],
  grandehalle: ['la grande halle', "L'hiver, toute la cité y tient autour des feux.", 'longue'],
  bibliotheque: ['la bibliothèque', 'On y garde tout ce que les anciens ont écrit.', 'terrasse'],
  tablettes: ['la maison des tablettes', "L'argile y sèche et y dure plus longtemps que les hommes.", 'terrasse'],
  pavillon: ['le pavillon des écrits', "Au-dessus de son bassin, ni l'eau ni les fourmis n'atteignent les livres.", 'pilotis'],
  gravees: ['les pierres gravées', 'Les lois et les noms y sont pour toujours.'],
  sphinx: ['le sphinx', 'Il regarde se lever le soleil au-dessus du sable.'],
  stele: ['la grande stèle', "D'une seule pierre, haute comme dix maisons."],
  tetes: ['les têtes géantes', 'Chacune a le visage de quelqu’un qui a gouverné.'],
  totems: ['les totems', 'Chaque famille y a son animal.', 'longue'],
  moais: ['les géants de la côte', 'Le dos à la mer, ils veillent sur les vivants.'],
  alignement: ['les alignements', 'Personne ne sait plus les compter.'],
  colosse: ['le colosse', 'Les navires le saluent en entrant au port.'],
  statues: ['les guerriers de pierre', "Une coupe à la main, ils regardent vers l'aube."],
  stade: ['le stade', 'La piste fait six cents pieds, et tout le monde voit enfin l’arrivée.', 'terrasse'],
  hippodrome: ['l’hippodrome', 'Les chevaux y tournent autour de deux bornes, au ras de la pierre.', 'feutre'],
  // Les châteaux ont leurs propres règles (voir castles.ts).
  motte: ['le château', 'Une butte, une palissade, une tour de bois.', 'tertre'],
  ribat: ['le château', 'Quatre murs de terre et une tour à chaque coin.', 'terrasse'],
  tourguet: ['le château', 'Une tour de pierres sèches, haute et étroite.', 'tertre'],
  donjon: ['le château', 'Son donjon se voit de tout le pays.', 'longue'],
  briques: ['le château', 'Ses toits raides dépassent les sapins.', 'longue'],
  courtines: ['le château', 'Deux enceintes, l’une dans l’autre.', 'terrasse'],
  kochk: ['le château', 'Ses murs plissés se voient d’un bout à l’autre de la plaine.', 'terrasse'],
  tenshu: ['le château', 'Sa tour blanche s’envole au-dessus des arbres.'],
  casbah: ['le château', 'Ses tours de terre changent de couleur avec le soir.', 'terrasse'],
  coupoles: ['le château', 'Ses coupoles se voient de loin dans l’herbe jaune.', 'ronde'],
  nidaigle: ['le château', 'Il tient au rocher comme un nid.', 'tertre'],
  // Les ouvrages du Moyen Âge : moulins à vent, beffrois, grands sanctuaires, monastères (voir works.ts).
  moulinpivot: ['le moulin à vent', 'Toute la cabane tourne sur un pieu pour faire face au vent.', 'longue'],
  moulintour: ['le moulin à vent', 'Ses quatre toiles se voient d’une colline à l’autre.', 'terrasse'],
  moulinperse: ['le moulin à vent', 'Entre deux grands murs, le vent pousse des nattes debout autour d’un axe.', 'terrasse'],
  beffroi: ['le beffroi', 'Sa cloche dit l’heure du travail, du feu et du danger.', 'longue'],
  tourtambour: ['la tour du tambour', 'Le tambour y bat les heures de la nuit.'],
  tourcrieur: ['la tour du crieur', 'De là-haut, une voix appelle toute la ville.', 'terrasse'],
  nefs: ['le grand sanctuaire', 'Ses voûtes montent si haut que l’on baisse la voix en entrant.', 'longue'],
  bardeaux: ['le grand sanctuaire', 'Ses toits de bois montent les uns sur les autres comme des écailles.', 'longue'],
  grandecoupole: ['le grand sanctuaire', 'Sa coupole semble suspendue au ciel par une chaîne.', 'terrasse'],
  colonnades: ['le grand sanctuaire', 'Une forêt de colonnes entoure sa cour, et sa tour appelle de loin.', 'terrasse'],
  banco: ['le grand sanctuaire', 'Chaque année, toute la ville monte sur ses murs pour y remettre de la terre.', 'terrasse'],
  pagode: ['le grand sanctuaire', 'Ses toits s’étagent au-dessus des arbres, avec une clochette à chaque coin.'],
  iwans: ['le grand sanctuaire', 'Sa porte est haute comme dix hommes et bleue comme le soir.', 'terrasse'],
  monolithe: ['le grand sanctuaire', 'On l’a taillé d’un seul bloc, de haut en bas, dans la roche.', 'tertre'],
  cloitre: ['le monastère', 'Quatre galeries autour d’un jardin, et le silence.', 'longue'],
  lamaserie: ['le monastère', 'Ses murs blancs s’accrochent à la pente, sous des bannières.', 'terrasse'],
  stoupas: ['le monastère', 'On tourne autour de sa grande cloche de pierre en pensant à autre chose qu’à soi.'],
  zaouia: ['le monastère', 'Sa coupole blanche garde un puits, une école et une table pour les voyageurs.', 'terrasse'],
  lices: ['le pré clos', 'Une barrière au milieu, des tentes au bout : on y brise des lances.', 'longue'],
  // Dans les bois (voir outlaws.ts).
  repaire: ['la cachette', 'Des branches, des peaux, et un sentier que l’on efface derrière soi.', 'tertre'],
  grotte: ['la grotte', 'De loin, on ne voit qu’un peu de fumée entre les rochers.', 'tertre'],
  // Les faubourgs (voir suburb.ts).
  halle: ['la halle', 'Un seul grand toit posé sur une forêt de poteaux.', 'longue'],
  souk: ['le souk couvert', 'Sous ses petites coupoles, chaque métier a son allée.', 'terrasse'],
  bazar: ['le grand bazar', 'Sa coupole laisse tomber un rond de soleil sur les tapis.', 'terrasse'],
  marchetoit: ['le marché couvert', 'Ses toits se touchent, et la pluie n’arrête plus personne.', 'pilotis'],
  hoteldieu: ['l’hospice', 'Une longue salle, deux rangs de lits, et de grandes fenêtres pour chasser le mauvais air.', 'longue'],
  bimaristan: ['l’hospice', 'Autour du bassin, des salles pour les fièvres, pour les yeux et pour les esprits troublés.', 'terrasse'],
  maisonsoins: ['l’hospice', 'On y pèse des racines et des écorces sous un toit qui se relève.', 'pilotis'],
  caseplantes: ['l’hospice', 'Des cases autour d’un jardin où chaque plante a son usage.', 'ronde'],
  etuves: ['les étuves', 'On y crie « les bains sont chauds ! » dès le matin.', 'longue'],
  hammam: ['le hammam', 'Une salle froide, une tiède, une chaude, et la lumière en étoiles.', 'terrasse'],
  sauna: ['les saunas', 'On sort en courant se jeter dans l’eau froide.', 'tertre'],
  bassins: ['les bassins à degrés', 'Des marches descendent dans l’eau de tous les côtés.'],
  collegecour: ['le collège', 'Une cour carrée, une tour, et l’interdiction de marcher sur l’herbe.', 'longue'],
  madrasa: ['le collège', 'Deux tours encadrent sa grande porte couverte d’étoiles.', 'terrasse'],
  sankore: ['le collège', 'Sa tour de terre est hérissée de bois.', 'terrasse'],
  grandesalle: ['le collège', 'On y débat toute la journée, assis par terre.', 'pilotis'],
  auberge: ['l’auberge', 'Une enseigne, une écurie, et de la lumière tard le soir.', 'longue'],
  caravanserail: ['le caravansérail', 'Quatre murs aveugles autour d’une cour pleine de bêtes.', 'terrasse'],
  reposoir: ['le reposoir', 'Un plancher propre, un toit, et une jarre d’eau fraîche pour qui passe.', 'pilotis'],
  colombier: ['le colombier', 'Deux mille trous, deux mille pigeons.', 'longue'],
  tourpigeons: ['le pigeonnier', 'Une tour ronde aux petites tourelles blanches de fiente.', 'terrasse'],
  voliere: ['la volière', 'Les colombes y portent un sifflet qui chante quand elles volent.', 'pilotis'],
  maisonguilde: ['la maison des guildes', 'Son pignon en escalier est plus doré que celui du seigneur.', 'longue'],
  loggia: ['la maison des guildes', 'Ses arches s’ouvrent sur la place, et sa tour dépasse les autres.', 'terrasse'],
  confrerie: ['la maison des guildes', 'On n’y entre qu’en jurant de ne pas tricher.', 'terrasse'],
  assemblee: ['la maison des guildes', 'Des dragons courent sur son toit, un pour chaque métier.', 'pilotis'],
  // Ce que laisse la peste (voir plague.ts).
  fosse: ['la grande fosse', 'L’herbe y pousse plus verte qu’ailleurs.', 'longue'],
  horloge: ['l’horloge', 'Une seule aiguille, et toute la ville marche à son pas.', 'longue'],
  horlogeeau: ['l’horloge à eau', 'À chaque heure, une porte s’ouvre et un petit personnage en sort.', 'terrasse'],
  tourciel: ['la tour de l’horloge', 'Une grande roue d’eau y fait tourner une image du ciel.', 'pilotis'],
  imprimerie: ['l’imprimerie', 'Des feuilles y sèchent sur des cordes, comme du linge.', 'longue'],
  planches: ['la maison des planches gravées', 'Des milliers de planches y dorment debout, une page sur chacune.', 'pilotis'],
  maladrerie: ['la maladrerie', 'Un mur bas, un jardin, une cloche, et la route qui fait un détour.', 'longue'],
  enclos: ['l’enclos des lépreux', 'Des cases autour d’un puits à eux. On pose le pain sur une pierre, et l’on s’en va.', 'ronde'],
  banque: ['la banque', 'Des arcades, un banc de pierre, et des barreaux aux fenêtres du bas.', 'terrasse'],
  comptoir: ['le comptoir des prêteurs', 'On y pèse l’argent sous une lanterne, et l’on n’y élève jamais la voix.', 'pilotis'],
  touralchimie: ['la tour de l’alchimiste', 'Sa cheminée fume vert les jours de pluie.', 'longue'],
  fourneaux: ['les fourneaux de l’alchimiste', 'Sept fourneaux, sept alambics, et une seule personne qui n’a pas dormi.', 'terrasse'],
  taverne: ['la taverne', 'Une branche verte au-dessus de la porte dit qu’il y a à boire.', 'longue'],
  paillote: ['la paillote à boire', 'Des jarres enterrées jusqu’au col, des nattes, et de la place pour un de plus.', 'ronde'],
  saurisserie: ['la saurisserie', 'Dix mille poissons pendus dans la fumée. On la trouve les yeux fermés.', 'longue'],
  claies: ['les claies à poisson', 'Le poisson ouvert sèche au vent, sur des rangées de perches, sous la garde des enfants et des mouettes.', 'pilotis'],
  // Ce que paient les mécènes, et ce que l'on regarde à la longue-vue (voir patrons.ts et reform.ts).
  palazzo: ['le palais', 'Des colonnes, un escalier double, et un plafond que l’on vient voir de loin.', 'terrasse'],
  riad: ['le palais', 'De la rue, un mur nu. Dedans, un bassin, des orangers, et des arcs découpés comme de la dentelle.', 'terrasse'],
  kiosques: ['le palais', 'Des pavillons posés autour d’un étang, un pour chaque saison.', 'pilotis'],
  theatrebois: ['le théâtre', 'Un grand anneau de bois, sans toit au milieu. On y paie un sou pour rester debout.', 'longue'],
  theatrecour: ['le théâtre', 'Une estrade au fond d’une cour, et les balcons des voisins pour loges.', 'terrasse'],
  scenetoit: ['le théâtre', 'Une scène de bois clair sous un toit de temple, et un pin peint au fond.', 'pilotis'],
  observatoire: ['l’observatoire', 'Son toit s’ouvre la nuit, et un long tube en sort.', 'terrasse'],
  grandarc: ['l’observatoire', 'Un escalier vers rien, entre deux arcs de pierre : l’ombre y dit l’heure à deux secondes près.', 'terrasse'],
  terrasseciel: ['l’observatoire', 'Des cercles de bronze tournent les uns dans les autres, tout en haut d’une terrasse.', 'pilotis'],
  cendres: ['le bûcher des morts', 'Le vent a mis des années à emporter la cendre.', 'terrasse'],
  arene: ['le cercle de lutte', 'On s’assoit tout autour, sur la terre levée, et personne n’est mal placé.', 'ronde'],
} satisfies Record<string, Look>;
/** (Les bâtiments d'après la Renaissance ont leur propre tableau, modern/edifices.ts ; et ce que deviennent ceux-ci, le leur : modern/later.ts.) */
export type OldForm = keyof typeof FORMS;
export type MonumentForm = OldForm | LaterForm | EdificeId;
/** Les formes de château (voir castles.ts) et celles des autres monuments. */
export const CASTLE_FORMS: MonumentForm[] = ['motte', 'ribat', 'tourguet', 'donjon', 'briques', 'courtines', 'kochk', 'tenshu', 'casbah', 'coupoles', 'nidaigle'];
export const SUBURB_FORMS: MonumentForm[] = ['halle', 'souk', 'bazar', 'marchetoit', 'hoteldieu', 'bimaristan', 'maisonsoins', 'caseplantes', 'etuves', 'hammam', 'sauna', 'bassins', 'collegecour', 'madrasa', 'sankore', 'grandesalle', 'auberge', 'caravanserail', 'reposoir', 'colombier', 'tourpigeons', 'voliere', 'maisonguilde', 'loggia', 'confrerie', 'assemblee', 'horloge', 'horlogeeau', 'tourciel', 'imprimerie', 'planches', 'maladrerie', 'enclos', 'banque', 'comptoir', 'touralchimie', 'fourneaux', 'taverne', 'paillote', 'saurisserie', 'claies', 'palazzo', 'riad', 'kiosques', 'theatrebois', 'theatrecour', 'scenetoit', 'observatoire', 'grandarc', 'terrasseciel'];
export const WORK_FORMS: MonumentForm[] = ['moulinpivot', 'moulintour', 'moulinperse', 'beffroi', 'tourtambour', 'tourcrieur', 'nefs', 'bardeaux', 'grandecoupole', 'colonnades', 'banco', 'pagode', 'iwans', 'monolithe', 'cloitre', 'lamaserie', 'stoupas', 'zaouia', 'lices', 'fosse', 'cendres', 'repaire', 'grotte', ...SUBURB_FORMS];
export const MONUMENT_FORMS = (Object.keys(FORMS) as MonumentForm[]).filter((f) => !CASTLE_FORMS.includes(f) && !WORK_FORMS.includes(f));

/** Ce que chaque pays bâtit pour chaque besoin ; quand il y a deux façons, chaque peuple a la sienne. */
const BUILDS: Record<Exclude<Grand, 'phare'>, Record<Country, MonumentForm[]>> = {
  tombeau: { desert: ['pyramide'], maquis: ['mausolee'], savane: ['aiguilles'], jungle: ['degres'], steppe: ['kourgane'], foret: ['tertre'], froid: ['navire'], roche: ['falaise'] },
  dieu: { desert: ['pylones'], maquis: ['ziggourat', 'colonnes'], savane: ['enceinte'], jungle: ['cinqtours'], steppe: ['cerfs'], foret: ['cromlech'], froid: ['boisdebout'], roche: ['terrasses'] },
  theatre: { desert: ['centcolonnes'], maquis: ['gradins'], savane: ['palabres'], jungle: ['balle'], steppe: ['grandetente'], foret: ['grandehalle'], froid: ['grandehalle'], roche: ['gradins'] },
  bibliotheque: { desert: ['tablettes'], maquis: ['bibliotheque', 'tablettes'], savane: ['tablettes'], jungle: ['pavillon'], steppe: ['gravees'], foret: ['gravees', 'bibliotheque'], froid: ['gravees'], roche: ['bibliotheque'] },
  stade: { desert: ['hippodrome'], maquis: ['stade'], savane: ['arene'], jungle: ['arene'], steppe: ['hippodrome'], foret: ['stade'], froid: ['arene'], roche: ['stade'] },
  gardien: { desert: ['sphinx'], maquis: ['colosse'], savane: ['stele'], jungle: ['tetes', 'moais'], steppe: ['statues'], foret: ['alignement', 'totems'], froid: ['totems'], roche: ['stele', 'statues'] },
};

/** Le pays qui entoure un lieu : ce que l'on voit le plus à quelques jours de marche. */
export function countryAt(world: World, x: number, y: number): Country {
  const seen = new Map<Country, number>();
  for (let dy = -3; dy <= 3; dy++)
    for (let dx = -3; dx <= 3; dx++) {
      const c = COUNTRIES[world.biome[tileIndex(world, x + dx, Math.max(0, Math.min(world.height - 1, y + dy)))] as Biome];
      if (c) seen.set(c, (seen.get(c) ?? 0) + 1 / (1 + Math.hypot(dx, dy)));
    }
  let best: Country = 'steppe', top = 0;
  for (const [c, n] of seen) if (n > top) (top = n), (best = c);
  return best;
}

const seaside = (world: World, x: number, y: number) => {
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (world.elevation[tileIndex(world, x + dx, Math.max(0, Math.min(world.height - 1, y + dy)))] < 0) return true;
  return false;
};

/** La forme que ce peuple donne à ce monument dans ce pays. */
export function formFor(kind: Grand, country: Country, culture: Culture, id: number): MonumentForm {
  if (kind === 'phare') return country === 'desert' || country === 'maquis' || country === 'savane' || country === 'roche' ? 'phare' : 'bucher';
  const ways = BUILDS[kind][country];
  return ways[Math.floor(hash((culture.from >= 0 ? culture.from : id) * 23 + 11, kind.length) * ways.length)];
}
export const lookOf = (f: MonumentForm): Look => (FORMS[f as OldForm] as Look | undefined) ?? (isLater(f) ? [LATER[f].name, LATER[f].said] : undefined) ?? [EDIFICES[f as EdificeId].names[0], ''];
/** Les couleurs et les matériaux que prend cette forme. */
export const dressOf = (f: MonumentForm, c: Culture): Culture => ({ ...c, tradition: lookOf(f)[2] ?? c.tradition, pigment: PAINT[f] ?? c.pigment });
/** Une brique est rouge partout, des tuiles vernies sont bleues ou noires : ici, la couleur vient de la matière. */
const PAINT: Partial<Record<MonumentForm, number>> = { briques: 0, kochk: 4, tenshu: 1, iwans: 4, grandecoupole: 4, pagode: 0, tourtambour: 0, lamaserie: 0, lices: 0, madrasa: 4, bazar: 4, bimaristan: 4, assemblee: 0, marchetoit: 0, etuves: 4, hammam: 4, sauna: 4, bassins: 5, auberge: 4, pavillon: 4 };

export interface Monument {
  /** À quoi il sert, et la forme que son pays et son peuple lui ont donnée. */
  kind: MonumentKind;
  form: MonumentForm;
  tribe: number;
  x: number;
  y: number;
  /** Ce qui en est bâti (0..1), début et fin du chantier. */
  built: number;
  began: number;
  done: number;
  /** « le tombeau de Tolwan », et la personne pour qui il est fait (-1 : personne). */
  name: string;
  who: number;
  culture: Culture;
  /** Personne n'avait encore rien bâti de tel : c'est une merveille du monde. */
  wonder: boolean;
  /** La personne pour qui il est fait y repose. */
  closed: boolean;
  /** La cité n'est plus là : une ruine. */
  ruin: boolean;
  /** Ce que la chronique dira quand il sera fini (ouvrages de works.ts). */
  said?: string;
  /** Pour un bâtiment des temps modernes : qui y travaille, ce qu'il fait (voir modern/state.ts). */
  works?: Works;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Ce qu'une heure de travail ajoute, et ce qu'elle coûte en grain. */
const PER_HOUR = 0.0000015;
const GRAIN_PER_HOUR = 0.003;
/** Une cité n'en bâtit pas plus de tant. */
const MOST = 4;

export function freshMonuments() {
  return {
    /** Numéro du chantier en cours (-1 : aucun), et la dernière fois qu'on a commencé ou fini. */
    work: -1,
    workAt: -1e9,
  };
}

export const monumentsOf = (p: People, t: Tribe) => p.monuments.filter((m) => m.tribe === t.id && !m.ruin && isGrand(m));
const has = (p: People, t: Tribe, kind: MonumentKind) => p.monuments.some((m) => m.tribe === t.id && m.kind === kind && m.built >= 1 && !m.ruin);
/** Un feu en haut d'une tour : moins de navires se perdent. */
export const lighthouse = (p: People, t: Tribe) => has(p, t, 'phare');

/** Le chantier attend-il des bras ? Pas en temps de guerre, ni quand le grain manque. */
export const building = (t: Tribe) => t.work >= 0 && !t.atWar.length && t.besieged < 0 && t.grain > 12 * t.population;

/** Une heure à tirer des pierres. */
export function raiseMonument(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = p.monuments[t.work];
  if (!m) return;
  m.built = Math.min(1, m.built + PER_HOUR * boost(t, 'pierre', 0.25) * gift(p, t, 'batisseur', 0.25) * spur(p, t));
  t.grain = Math.max(0, t.grain - GRAIN_PER_HOUR);
  if (m.built < 1) return;
  t.work = -1;
  t.workAt = m.done = tick;
  m.wonder = !p.monuments.some((o) => o !== m && o.form === m.form && o.done > 0);
  const years = Math.max(1, Math.round((tick - m.began) / YEAR));
  const chief = leaderOf(p, t);
  if (chief >= 0) honor(p, chief, m.wonder ? 1 : 0.5, `a achevé ${m.name}`);
  if (m.kind === 'dieu' || m.kind === 'tombeau') witness(t, m.kind === 'tombeau' ? 'ancetres' : t.beliefs[0]?.kind ?? 'ancetres', 2);
  chronicle.add(tick, `Après ${years} an${years > 1 ? 's' : ''} de travail, ${t.city || `la tribu ${t.name}`} achève ${m.name}. ${m.wonder ? `Personne n'avait jamais rien bâti de tel : on fera la route pour voir cette merveille.` : lookOf(m.form)[1]}`, t.id);
}


/** Ce qui compte pour cette cité : pour qui l'on bâtit, et pourquoi. */
interface Wish {
  kind: Grand;
  to: string;
  why: string;
  who: number;
}
function wish(p: People, t: Tribe): Wish[] {
  const out: Wish[] = [];
  const mine = monumentsOf(p, t), chief = leaderOf(p, t), place = t.city;
  const not = (k: MonumentKind) => !mine.some((m) => m.kind === k);
  if (t.rule === 'chef' && chief >= 0 && t.levy > 0 && (t.kingdom || t.dynasty > 0 || t.empire) && !mine.some((m) => m.kind === 'tombeau' && m.who === chief))
    out.push({ kind: 'tombeau', who: chief, to: p.names[chief], why: `${title(p, t)} veut une demeure où l'on se souviendra toujours de ${p.sex[chief] ? 'lui' : 'elle'}` });
  const faith = mainFaith(t);
  if (faith >= 0 && not('dieu') && countJob(p, t, Job.Priest) >= 2) out.push({ kind: 'dieu', who: -1, to: p.faiths[faith].name, why: `Pour ${faithName(p.faiths[faith])}, un temple ne suffit plus` });
  if (t.port >= 1 && t.ships >= 3 && not('phare')) out.push({ kind: 'phare', who: -1, to: place, why: `Trop de navires se perdent en cherchant la côte` });
  if (t.rule !== 'chef' && not('theatre')) out.push({ kind: 'theatre', who: -1, to: place, why: `Ceux qui décident ensemble veulent un lieu où se voir tous` });
  if (countJob(p, t, Job.Scribe) >= 4 && t.laws.length > 0 && not('bibliotheque')) out.push({ kind: 'bibliotheque', who: -1, to: place, why: `Les écrits s'entassent, et personne ne les a tous lus` });
  const games = p.games.find((g) => g.home === t.id && !g.ended);
  if (games && games.held >= 2 && not('stade')) out.push({ kind: 'stade', who: -1, to: place, why: `Aux derniers jeux, on se poussait et l'on montait aux arbres pour voir quelque chose` });
  // Une cité qui a déjà bâti pour elle-même veut que l'on sache de loin à qui est ce pays.
  if (mine.length > 0 && not('gardien')) out.push({ kind: 'gardien', who: -1, to: place, why: `${place} veut que l'on sache de loin à qui est ce pays` });
  return out;
}

/** Un terrain sec hors les murs, au sud-ouest ou à l'ouest, à l'écart des autres monuments. */
export function ground(p: People, world: World, t: Tribe, wide = false, gap = 0.52): [number, number] | null {
  const waters = waterways(world);
  // Pas sur le chemin d'un voisin, qui part de la porte du sud.
  const paths = Object.keys(t.roads).map((id) => p.tribes[Number(id)]).filter((o) => o?.population > 0);
  const onPath = (x: number, y: number) =>
    paths.some((o) => {
      const gx = t.campX, gy = t.campY + t.reach * 0.86;
      let dx = o.campX - gx;
      dx -= Math.round(dx / world.width) * world.width;
      const dy = o.campY - gy, k = Math.max(0, Math.min(1, ((x - gx) * dx + (y - gy) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - gx - k * dx, y - gy - k * dy) < 0.3;
    });
  // Ni sous l'aqueduc, qui arrive tout droit de sa source (voir render/canals.ts).
  const spring = t.springAt, long = spring ? Math.hypot(spring.x, spring.y) : 0;
  const underArches = (x: number, y: number) => {
    if (!spring || t.aqueduct <= 0) return false;
    const dx = x - t.campX, dy = y - t.campY, along = (dx * spring.x + dy * spring.y) / long;
    return along > 0 && along < long && Math.abs(dy * spring.x - dx * spring.y) / long < 0.3;
  };
  // Le pied au sec : dans un port, la moitié des alentours est de l'eau.
  const afloat = (x: number, y: number) => [[0, 0], [0.17, 0], [-0.17, 0], [0, 0.13], [0, -0.13]].some(([dx, dy]) => waters.inSea(x + dx, y + dy));
  // Assez loin pour que la ville puisse encore grandir.
  const near = Math.max(1, t.reach + (t.bastions ? 0.72 : 0.45));
  // (`wide` : les ouvrages, plus nombreux, vont où il reste de la place, sauf devant la porte.)
  for (const far of wide ? [near, near + 0.25, near + 0.5, near + 0.8, near + 1.1, near + 1.45, near + 1.8, near + 2.2] : [near, near + 0.25])
    for (const a of wide ? far - near < 1.1 ? [3.4, 2.8, 4, 5.2, 0.2, 5.8, 2.4, 0.6, 4.6] : [3.4, 3.1, 2.8, 3.7, 4, 4.3, 5.2, 4.9, 0.2, 5.5, 5.8, 6.1, 2.4, 0.6, 4.6] : [2.5, 3.1, 3.7, 2.2, 4.3]) {
      const x = t.campX + Math.cos(a) * far, y = t.campY + Math.sin(a) * far * 0.86;
      if (y < 1 || y > world.height - 1 || waters.isWet(x, y, 0.16) || afloat(x, y) || onPath(x, y) || underArches(x, y)) continue;
      if (p.monuments.some((m) => Math.hypot(m.x - x, m.y - y) < (m.kind === 'lices' ? 0.52 : wide ? gap : 0.4))) continue;
      return [(x + world.width) % world.width, y];
    }
  return null;
}

/** Un quai, un derrick ou un barrage ont le droit d'avoir les pieds dans l'eau. */
const atWater = (m: Monument) => !!m.works && (!!EDIFICES[m.works.id].coast || !!EDIFICES[m.works.id].river || EDIFICES[m.works.id].district === 'port');

/** Autrefois, on bâtissait parfois au milieu du port : ce qui a les pieds dans l'eau revient au sec. */
export function bringAshore(p: People, world: World, t: Tribe): void {
  const waters = waterways(world);
  for (const m of p.monuments) {
    if (m.tribe !== t.id || m.ruin || atWater(m) || !waters.afloat(m.x, m.y, 0.6 * yardOf(m))) continue;
    // La côte est pleine ? On se serre, ou l'on bâtit plus loin.
    const dry = ground(p, world, t, true, 0.42) ?? ground(p, world, t, true, 0.3);
    if (dry) [m.x, m.y] = dry;
  }
}

/** Une fois par jour : commencer, profiter de ce qui est bâti, et laisser des ruines. */
export function dailyMonuments(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  const left = new Map<Tribe, string[]>();
  for (const m of p.monuments) {
    const t = p.tribes[m.tribe];
    if (m.who >= 0 && !m.closed && m.built >= 1 && !p.alive[m.who]) {
      m.closed = true;
      witness(t, 'ancetres', 1);
      if (!m.ruin) chronicle.add(tick, `On porte ${p.names[m.who]} dans son tombeau, avec ses armes et du grain pour la route. L'entrée est murée.`, t.id);
    }
    if (m.ruin || (t.population > 0 && isVillage(t))) continue;
    m.ruin = true;
    // (Une ville industrielle s'éteint d'un coup : modern/life.ts le raconte en une fois.)
    if (m.works) continue;
    t.work = -1;
    if (m.built > 0.3) left.set(t, [...(left.get(t) ?? []), m.name]);
  }
  // Une ville qui se vide laisse vingt ouvrages d'un coup : une seule phrase pour tous.
  for (const [t, names] of left)
    chronicle.add(tick, `Plus personne ne vit au pied ${of(names[0])}${names.length > 2 ? `, ni des ${names.length - 1} autres ouvrages de ceux qui l’ont bâti` : names.length > 1 ? `, ni ${of(names[1])}` : ''}. L'herbe pousse entre les pierres, mais elles tiennent debout.`, t.id);
  for (const t of p.tribes) {
    if (t.population <= 0 || !isVillage(t) || (day + t.id * 19) % 30) continue;
    benefits(p, t, rng);
    bringAshore(p, world, t);
    if (t.work >= 0) {
      // Porter des pierres pour un autre finit par lasser.
      if (t.rule === 'chef' && building(t)) t.grudge = Math.min(1, t.grudge + 0.006);
      continue;
    }
    if (!t.city || t.hall < 0.9 || t.population < 140 || t.grain < 25 * t.population || t.atWar.length || t.besieged >= 0 || tick - t.workAt < 15 * YEAR || monumentsOf(p, t).length >= MOST || !rng.chance(0.03)) continue;
    const wishes = wish(p, t);
    const spot = wishes.length ? ground(p, world, t) : null;
    if (!spot) continue;
    const w = wishes[rng.int(wishes.length)];
    t.work = p.monuments.length;
    t.workAt = tick;
    let form = formFor(w.kind, countryAt(world, t.campX, t.campY), t.culture, t.id);
    if (form === 'moais' && !seaside(world, spot[0], spot[1])) form = 'tetes';
    const name = `${lookOf(form)[0]} de ${w.to}`;
    p.monuments.push({ kind: w.kind, form, tribe: t.id, x: spot[0], y: spot[1], built: 0, began: tick, done: 0, name, who: w.who, culture: dressOf(form, t.culture), wonder: false, closed: false, ruin: false });
    chronicle.add(tick, `${w.why}. Le chantier ${of(name)} commence : il faudra des années.`, t.id);
  }
}

/** « du tombeau », « des totems », « de la bibliothèque ». */
export const of = (name: string) => (name.startsWith('le ') ? `du ${name.slice(3)}` : name.startsWith('les ') ? `des ${name.slice(4)}` : `de ${name}`);

function benefits(p: People, t: Tribe, rng: Rng): void {
  for (const m of monumentsOf(p, t)) {
    if (m.built < 1) continue;
    // On vient voir une merveille de loin, et l'on paie son repas.
    if (m.wonder) t.silver += 0.02 * t.population * (0.3 + t.market);
    if (m.kind === 'theatre' || m.kind === 'stade') for (const i of p.members[t.id] ?? []) (p.loneliness[i] *= 0.5), (p.boredom[i] *= 0.5);
    if (m.kind === 'bibliotheque') {
      // Ce qui est écrit ne meurt pas avec celui qui savait : un curieux le retrouve.
      const list = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] > 12 && p.know.writing[i] > 0.3);
      if (!list.length) continue;
      const i = list[rng.int(list.length)];
      const lost = SKILLS.filter((s) => skill(p, s)[i] < 0.4 && t.found.includes(s as never));
      if (lost.length) skill(p, lost[rng.int(lost.length)])[i] = 0.6;
    }
  }
}
