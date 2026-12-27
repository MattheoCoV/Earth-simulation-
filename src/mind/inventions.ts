import { boost } from '../society/genius';
import { bygone, eraSeen } from '../modern/state';
import { ERAS, anyMet, keysMet } from '../modern/eras';
import { Action, FireFirst, dist, type People, type Tribe } from '../agents/people';
import { isVillage } from '../society/cohesion';
import { atHome } from '../society/country';
import type { Climate } from '../climate/climate';
import type { Rng } from '../core/rng';
import { note } from '../events/ledger';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { honor } from '../society/prestige';
import { GUILD, INVENTION_IDS, type Invention } from './invention-ids';
import { chain, reborn, worthTelling } from '../events/news';
import { trafficOf } from '../society/seafaring';
import { meadow } from '../society/war';
import { dryness } from '../society/water';
import { singed } from '../society/cityfire';
import { KNOWS, learn, skill, teach, type Skill } from './learning';
import { describeTraits } from './personality';
import { crowned } from '../society/laurels';
import { gift } from '../society/figures';
import { spur } from '../society/rivals';
import { heeded } from '../society/wishes';
import { lateAge } from '../events/telling';

export { INVENTION_IDS, type Invention };

/**
 * La longue préhistoire : beaucoup de petites découvertes, chacune née d'un geste ordinaire.
 *
 * Les lois du monde sont simples : une fibre tordue tient mieux, un poisson se laisse attraper dans l'eau
 * peu profonde, l'argile près du feu durcit, une pierre frottée devient lisse… Personne ne sait au départ
 * qu'on peut en faire quelque chose. Il faut :
 * - savoir déjà ce qui précède (on ne fait pas d'arc sans corde ni pointe) ;
 * - être au bon endroit (de l'argile au bord de l'eau, une rivière pour pêcher) ;
 * - être en train de faire le bon geste (cueillir, chasser, boire, veiller au feu) ;
 * - et le remarquer : les curieux remarquent plus.
 * Ensuite le savoir se montre, se raconte, s'échange entre tribus et se perd s'il n'est plus transmis,
 * comme tous les autres (voir learning.ts). Les découvertes profondes demandent donc des générations.
 */

interface Ctx {
  p: People;
  i: number;
  tribe: Tribe;
  world: World;
  climate: Climate;
  tile: number;
  tick: number;
  W: number;
}

interface Def {
  id: Invention;
  /** Ce qu'on dit de celui qui sait (« sait … »). */
  verb: string;
  /** Le nom de la chose, pour la fiche de tribu. */
  thing: string;
  /** Ce qu'il faut déjà savoir. */
  needs: (Skill | Invention)[];
  /** Les gestes pendant lesquels l'idée peut venir (et qu'on pratique ensuite). */
  during: (keyof typeof Action)[];
  /** L'endroit s'y prête-t-il ? 0..1. */
  where: (c: Ctx) => number;
  /** Chance par heure de geste, avant la curiosité : très petite. */
  rate: number;
  /** Ce qu'on retient de celui qui l'a trouvé. */
  deed: string;
  /** La chronique, la première fois dans une tribu. */
  first: (who: string, tribe: string) => string;
  /** La même chose apprise très tard, quand la poudre est déjà là : on ne raconte plus un tronc pendu à des cordes. */
  late?: (who: string, tribe: string) => string;
  lost: string;
}

const atCamp = (c: Ctx) => atHome(c.p, c.i, c.tribe, c.W);
const river = (c: Ctx) => (c.climate.water[c.tile] >= 80 ? 1 : c.climate.water[c.tile] >= 45 ? 0.3 : 0);
const plants = (c: Ctx) => (c.world.plants[c.tile] / 255) * c.climate.plants[c.tile];
const stone = (c: Ctx) => c.world.stone[c.tile] / 255;
const coast = (c: Ctx) => {
  const { world, tile, W } = c;
  for (const d of [1, -1, W, -W]) if (world.elevation[tile + d] < 0) return 1;
  return 0;
};

/** Job.Potter, Job.Smith et Job.Sailor (voir trades.ts). */
const POTTER = 2, SMITH = 3, SAILOR = 7, SOLDIER = 8, SCRIBE = 6, SCHOLAR = 11, KNIGHT = 12, MONK = 13;
const metal = (c: Ctx) => c.tribe.found.includes('copper') || c.tribe.found.includes('bronze') || c.tribe.found.includes('iron');
const knownHere = (c: Ctx, s: Invention) => c.tribe.found.includes(s);
/** Une cité, ou des gens qui écrivent : assez de monde et de loisir pour changer une façon de labourer vieille de mille ans. */
const learned = (c: Ctx) => (c.tribe.city || knownHere(c, 'writing') ? 1 : 0.05);
/** Un métier du feu (potier ou artisan), ou quelqu'un qui n'a pas de métier et fait un peu de tout. Voir Job dans trades.ts. */
const atKiln = (c: Ctx) => c.p.job[c.i] === 0 || c.p.job[c.i] === 2 || c.p.job[c.i] === 3;

export const INVENTIONS: Def[] = [
  {
    id: 'cord',
    verb: 'tresser des cordes',
    thing: 'des cordes en fibres',
    needs: [],
    during: ['Gather'],
    where: (c) => plants(c),
    rate: 1e-05,
    deed: 'a tressé la première corde',
    first: (w, t) => `${w} tord des fibres de plantes entre ses doigts et s'aperçoit qu'elles tiennent bon : la tribu ${t} sait faire des cordes.`,
    lost: 'tresser des cordes',
  },
  {
    id: 'fish',
    verb: 'pêcher',
    thing: 'la pêche',
    needs: [],
    during: ['Drink'],
    where: (c) => river(c) + coast(c) * 0.6,
    rate: 8e-06,
    deed: 'a attrapé le premier poisson',
    first: (w, t) => `En buvant, ${w} attrape à mains nues un poisson dans l'eau peu profonde : la tribu ${t} découvre la pêche.`,
    lost: 'pêcher',
  },
  {
    id: 'spear',
    verb: 'durcir des épieux au feu',
    thing: 'des épieux durcis au feu',
    needs: ['knap', 'feed'],
    during: ['Hunt'],
    where: () => 1,
    rate: 5e-05,
    deed: 'a durci le premier épieu au feu',
    first: (w, t) => `${w} passe la pointe d'un bâton dans les braises : elle devient dure comme la pierre. La tribu ${t} chasse avec des épieux.`,
    lost: 'durcir des épieux',
  },
  {
    id: 'basket',
    verb: 'tresser des paniers',
    thing: 'des paniers tressés',
    needs: ['cord'],
    during: ['Gather'],
    where: (c) => plants(c),
    rate: 4e-06,
    deed: 'a tressé le premier panier',
    first: (w, t) => `${w} entrecroise des tiges souples et fait un panier : la tribu ${t} rapporte bien plus de cueillette.`,
    lost: 'tresser des paniers',
  },
  {
    id: 'jewel',
    verb: 'faire des parures',
    thing: 'des parures de dents et de coquillages',
    needs: ['knap', 'cord'],
    during: ['Socialize', 'Idle'],
    where: (c) => (atCamp(c) ? 1 : 0.3),
    rate: 4e-06,
    deed: 'a porté la première parure',
    first: (w, t) => `${w} perce une dent de bête et l'enfile sur une corde, autour du cou : dans la tribu ${t}, on commence à se parer.`,
    lost: 'faire des parures',
  },
  {
    id: 'ochre',
    verb: 'peindre avec l’ocre',
    thing: 'des peintures sur les parois',
    needs: ['make'],
    during: ['WarmByFire', 'Socialize', 'Idle'],
    where: (c) => (atCamp(c) && c.tribe.campFire > 0 ? 0.3 + stone(c) : 0),
    rate: 4e-06,
    deed: 'a peint les premières bêtes',
    first: (w, t) => `À la lueur du feu, ${w} écrase de la terre rouge et peint des bêtes sur la paroi. La tribu ${t} vient les regarder et se raconte la chasse.`,
    lost: 'peindre avec l’ocre',
  },
  {
    id: 'music',
    verb: 'faire de la musique',
    thing: 'des chants et des flûtes en os',
    needs: ['knap'],
    during: ['WarmByFire', 'Socialize', 'Idle'],
    where: (c) => (atCamp(c) ? 1 : 0.2),
    rate: 1e-06,
    deed: 'a joué la première flûte',
    first: (w, t) => `${w} souffle dans un os creux percé de trous : un son en sort. Le soir, la tribu ${t} chante autour du feu.`,
    lost: 'faire de la musique',
  },
  {
    id: 'burial',
    verb: 'enterrer les morts',
    thing: 'des sépultures',
    needs: [],
    during: [],
    where: () => 1,
    rate: 0,
    deed: 'a creusé la première tombe',
    first: (w, t) => `${w} ne laisse pas le corps aux bêtes : on le couche dans la terre avec ses affaires. La tribu ${t} enterre désormais ses morts.`,
    lost: 'enterrer les morts',
  },
  {
    id: 'needle',
    verb: 'coudre avec une aiguille en os',
    thing: 'des aiguilles en os',
    needs: ['wear', 'knap'],
    during: ['MakeClothes'],
    where: () => 1,
    rate: 4e-04,
    deed: 'a taillé la première aiguille',
    first: (w, t) => `${w} taille un éclat d'os très fin et le perce : avec cette aiguille, les vêtements de la tribu ${t} tiennent bien plus chaud.`,
    lost: 'coudre avec une aiguille',
  },
  {
    id: 'net',
    verb: 'pêcher au filet',
    thing: 'des filets',
    needs: ['cord', 'fish'],
    during: ['Drink'],
    where: (c) => river(c) + coast(c) * 0.6,
    rate: 3e-06,
    deed: 'a noué le premier filet',
    first: (w, t) => `${w} noue des cordes en un grand filet et le tend dans l'eau : la tribu ${t} prend des poissons par dizaines.`,
    lost: 'pêcher au filet',
  },
  {
    id: 'bow',
    verb: 'chasser à l’arc',
    thing: 'des arcs',
    needs: ['cord', 'spear'],
    during: ['Hunt'],
    where: () => 1,
    rate: 1.5e-05,
    deed: 'a tiré la première flèche',
    first: (w, t) => `${w} tend une corde sur une branche souple et lance une petite lance bien plus loin qu'à la main : la tribu ${t} invente l'arc.`,
    lost: 'chasser à l’arc',
  },
  {
    id: 'pottery',
    verb: 'faire des poteries',
    thing: 'des poteries',
    needs: ['feed', 'basket'],
    during: ['WarmByFire', 'FeedFire', 'Idle'],
    where: (c) => (atCamp(c) && c.tribe.campFire > 0 ? Math.min(1, c.world.freshwater[c.tile] / 90) : 0),
    rate: 4e-06,
    deed: 'a cuit le premier pot',
    first: (w, t) => `${w} remarque qu'une boule d'argile tombée dans le feu est devenue dure comme une pierre. La tribu ${t} façonne des pots pour l'eau et les réserves.`,
    lost: 'faire des poteries',
  },
  {
    id: 'polish',
    verb: 'polir la pierre',
    thing: 'des haches en pierre polie',
    needs: ['knap'],
    during: ['Knap'],
    where: (c) => stone(c),
    rate: 1.2e-04,
    deed: 'a poli la première hache',
    first: (w, t) => `${w} frotte longtemps une pierre contre une autre, avec du sable et de l'eau : elle devient lisse et tranchante. La tribu ${t} a des haches qui ne s'émoussent plus.`,
    lost: 'polir la pierre',
  },
  {
    id: 'grind',
    verb: 'moudre le grain',
    thing: 'des meules',
    needs: ['sow'],
    during: ['Harvest'],
    where: (c) => 0.3 + stone(c),
    rate: 2e-05,
    deed: 'a moulu le premier grain',
    first: (w, t) => `${w} écrase des graines entre deux pierres et en fait une farine : la récolte de la tribu ${t} nourrit beaucoup plus.`,
    lost: 'moudre le grain',
  },
  {
    id: 'count',
    verb: 'compter les lunes',
    thing: 'un calendrier d’encoches',
    needs: ['ochre', 'knap'],
    during: ['WarmByFire', 'Socialize', 'Idle'],
    where: (c) => (atCamp(c) ? 1 : 0),
    rate: 6e-07,
    deed: 'a compté les lunes',
    first: (w, t) => `${w} grave une encoche sur un os à chaque nouvelle lune. La tribu ${t} sait maintenant quand reviendront les beaux jours.`,
    lost: 'compter les lunes',
  },
  {
    id: 'boat',
    verb: 'creuser des pirogues',
    thing: 'des pirogues',
    needs: ['polish', 'cord'],
    during: ['Drink', 'Explore'],
    where: (c) => (coast(c) || c.climate.water[c.tile] >= 120 ? 1 : 0) * (c.world.wood[c.tile] > 60 ? 1 : 0.3),
    rate: 6e-06,
    deed: 'a creusé la première pirogue',
    first: (w, t) => `${w} creuse un tronc avec sa hache polie et le pousse sur l'eau : il flotte et la porte. La tribu ${t} a ses premières pirogues.`,
    lost: 'creuser des pirogues',
  },
  {
    id: 'sail',
    verb: 'naviguer à la voile',
    thing: 'des navires à voile',
    needs: ['boat', 'cord'],
    // Il faut passer ses journées sur les bateaux pour remarquer que le vent pousse.
    during: ['Work'],
    where: (c) => (c.p.job[c.i] === SAILOR && c.tribe.port >= 0.5 ? 1 : 0),
    rate: 2e-05,
    deed: 'a hissé la première voile',
    first: (w, t) => `Le vent gonfle la natte que ${w} avait tendue contre le soleil, et la pirogue avance sans pagayer. La tribu ${t} a ses premières voiles : elle peut quitter la côte des yeux.`,
    lost: 'naviguer à la voile',
  },
  {
    id: 'copper',
    verb: 'travailler le cuivre',
    thing: 'des outils en cuivre',
    needs: ['polish', 'pottery', 'feed'],
    // Qui taille des pierres en ramasse de drôles ; les potiers et les artisans du village ont des fours bien chauds toute l'année.
    during: ['Knap', 'Work'],
    // Des pierres vertes dans les collines : le cuivre affleure là où la roche est à nu.
    where: (c) => (atKiln(c) ? 1 : 0) * stone(c) * (c.world.elevation[c.tile] > 800 ? 1 : 0.25),
    rate: 1e-05,
    deed: 'a fondu le premier cuivre',
    first: (w, t) => `${w} jette dans le feu de la poterie des pierres vertes ramassées dans les collines : il en coule un métal rouge qu'on peut marteler. La tribu ${t} découvre le cuivre.`,
    lost: 'travailler le cuivre',
  },
  {
    id: 'bronze',
    verb: 'couler le bronze',
    thing: 'des lames de bronze',
    needs: ['copper'],
    during: ['Knap', 'FeedFire', 'Work'],
    // Il faut une autre pierre, plus rare, mêlée au cuivre : l'étain des montagnes, qu'on trouve sur place ou qui arrive par les chemins et par la mer.
    where: (c) => (atKiln(c) ? 1 : 0) * (stone(c) > 0.5 && c.world.elevation[c.tile] > 800 ? 1 : trafficOf(c.p, c.tribe) > 0.3 ? 0.3 : 0.06),
    rate: 8e-06,
    deed: 'a coulé le premier bronze',
    first: (w, t) => `${w} fond le cuivre avec une pierre grise des montagnes : le métal qui en sort est bien plus dur. La tribu ${t} entre dans le temps du bronze.`,
    lost: 'couler le bronze',
  },
  {
    id: 'iron',
    verb: 'forger le fer',
    thing: 'des outils et des armes de fer',
    needs: ['copper'],
    // Il faut un feu bien plus chaud que pour le cuivre, et du charbon de bois par brassées : c'est l'affaire d'un forgeron nourri par le grenier.
    during: ['Work'],
    // Le minerai est presque partout ; ce qui manque longtemps, c'est l'idée d'un métal qui ne coule pas et qu'il faut battre.
    where: (c) => (c.p.job[c.i] === SMITH ? 1 : 0) * (0.4 + 0.6 * stone(c)) * (c.world.wood[c.tile] > 60 ? 1 : 0.5) * (c.tribe.found.includes('bronze') ? 1 : 0.3),
    rate: 5e-06,
    deed: 'a forgé le premier fer',
    first: (w, t) => `${w} bat et rebat au feu une pierre rouge des marais, qui refuse de couler : il en reste un métal gris et dur. La tribu ${t} sait travailler le fer, et ce minerai-là se trouve partout.`,
    lost: 'forger le fer',
  },
  {
    id: 'horse',
    verb: 'monter à cheval',
    thing: 'des chevaux dressés',
    needs: ['herd'],
    during: ['Tend'],
    // Les chevaux sauvages vivent dans les prairies ; qui garde déjà des bêtes à côté finit par en attraper.
    where: (c) => meadow(c.world, c.tribe.campX, c.tribe.campY),
    rate: 1.5e-05,
    deed: 'a monté le premier cheval',
    first: (w, t) => `${w} s'accroche au dos d'un cheval de la prairie jusqu'à ce qu'il se laisse faire. La tribu ${t} dresse ses premiers chevaux : le monde devient plus petit.`,
    lost: 'monter à cheval',
  },
  {
    id: 'ram',
    verb: 'construire des béliers et des échelles',
    thing: 'des béliers et des échelles de siège',
    needs: ['build', 'cord'],
    during: ['Besiege'],
    where: () => 1,
    rate: 1.2e-05,
    deed: 'a construit le premier bélier',
    first: (w, t) => `Las d'attendre devant un rempart, ${w} fait pendre un tronc à des cordes et frappe la porte avec : l'armée de la tribu ${t} a son premier bélier.`,
    late: (w, t) => `Las d’attendre devant un rempart, ${w} fait couper cent échelles à la même hauteur et remplir mille sacs de terre pour combler le fossé. L’armée de la tribu ${t} sait maintenant passer par-dessus un mur.`,
    lost: 'construire des béliers',
  },
  {
    id: 'seal',
    verb: 'marquer les jarres d’un sceau',
    thing: 'des sceaux',
    needs: ['pottery', 'count'],
    during: ['Work'],
    // Il faut des réserves gardées, et assez de monde pour ne plus savoir qui a pris quoi.
    where: (c) => (c.tribe.granary > 0.5 && c.tribe.population >= 70 ? Math.min(1, c.tribe.grain / 2000) : 0),
    rate: 4e-06,
    deed: 'a gravé le premier sceau',
    first: (w, t) => `Du grain disparaît, et personne ne sait qui l'a pris. ${w} ferme les jarres d'un peu d'argile et y presse une pierre gravée : la tribu ${t} a ses premiers sceaux.`,
    lost: 'se servir des sceaux',
  },
  {
    id: 'writing',
    verb: 'écrire',
    thing: 'l’écriture',
    needs: ['seal'],
    during: ['Work'],
    // L'écriture naît du stock : trop de grain, de bêtes et de gens pour s'en souvenir de tête.
    where: (c) => (c.tribe.population >= 100 ? Math.min(1, c.tribe.grain / 3000) * Math.min(1, c.tribe.population / 150) : 0),
    rate: 5e-06,
    deed: 'a tracé les premiers signes',
    first: (w, t) => `Il y a trop de grain et trop de bêtes pour s'en souvenir de tête. ${w} trace dans l'argile un signe pour chaque chose et une encoche pour chaque mesure : la tribu ${t} invente l'écriture.`,
    lost: 'écrire',
  },
  {
    id: 'potwheel',
    verb: 'tourner les pots',
    thing: 'le tour de potier',
    needs: ['pottery'],
    during: ['Work'],
    // Il faut faire des pots toute la journée pour se lasser de tourner autour. Qui a déjà vu une roue y pense plus vite.
    where: (c) => (c.p.job[c.i] === POTTER ? 1 : 0) * (knownHere(c, 'wheel') ? 2 : 1),
    rate: 8e-06,
    deed: 'a tourné le premier pot',
    first: (w, t) => `À force de tourner autour de son pot, ${w} finit par le poser sur un plateau qui tourne : l'argile monte toute seule entre les mains. La tribu ${t} a son premier tour de potier.`,
    lost: 'se servir du tour de potier',
  },
  {
    id: 'wheel',
    verb: 'faire des roues et des charrettes',
    thing: 'des charrettes à roues pleines',
    // Des bêtes pour tirer, de quoi tailler une planche et ajuster un moyeu.
    needs: ['polish', 'build', 'herd'],
    during: ['Tend', 'Work'],
    // Sans terrain ouvert une roue ne sert à rien : l'idée ne prend ni dans la jungle ni en montagne. Un outil de métal fait un bien meilleur moyeu.
    where: (c) => (atKiln(c) && c.tribe.herd >= 4 && c.tribe.rolling > 0.15 ? c.tribe.rolling : 0) * (c.world.wood[c.tile] > 30 ? 1 : 0.4) * (metal(c) ? 1 : 0.3) * (knownHere(c, 'potwheel') ? 2 : 1),
    rate: 1.5e-05,
    deed: 'a fait rouler la première charrette',
    first: (w, t) => `${w} faisait glisser une lourde charge sur des rondins. Trois planches taillées en disque, un essieu, deux bœufs devant : la charge roule. La tribu ${t} a inventé la roue.`,
    lost: 'faire des roues',
  },
  {
    id: 'quern',
    verb: 'moudre à la meule tournante',
    thing: 'des meules tournantes',
    needs: ['grind'],
    during: ['Harvest'],
    // Il faut beaucoup de grain à moudre, et tailler deux pierres rondes qui s'emboîtent : le fer aide beaucoup (choix du jeu).
    where: (c) => (c.tribe.population >= 50 ? 0.3 + 0.7 * stone(c) : 0) * (knownHere(c, 'iron') ? 1 : metal(c) ? 0.2 : 0),
    rate: 1.2e-05,
    deed: 'a taillé la première meule tournante',
    first: (w, t) => `Au lieu de pousser une pierre d'avant en arrière, ${w} en pose une ronde sur une autre et la fait tourner avec un manche. Dans la tribu ${t}, on moud en bien moins de temps.`,
    lost: 'tailler des meules tournantes',
  },
  {
    id: 'beastmill',
    verb: 'faire tourner la meule par une bête',
    thing: 'des moulins tournés par des ânes',
    needs: ['quern', 'herd'],
    during: ['Harvest', 'Tend'],
    where: (c) => (c.tribe.population >= 80 && c.tribe.herd >= 3 ? 1 : 0),
    rate: 1e-05,
    deed: 'a attelé une bête à la meule',
    first: (w, t) => `${w} taille une meule trop lourde pour des bras, et y attelle un âne qui marche en rond. La tribu ${t} a son premier moulin.`,
    lost: 'faire tourner la meule par une bête',
  },
  {
    id: 'watermill',
    verb: 'bâtir des moulins à eau',
    thing: 'des moulins à eau',
    // Qui moud à la meule tournante et sait bâtir n'a plus qu'à remarquer que la rivière pousse.
    needs: ['quern', 'build'],
    during: ['Harvest', 'Work'],
    // Il faut avoir déjà vu tourner quelque chose sur un essieu : une charrette surtout, un tour de potier à la rigueur.
    // Le moulin à âne montre qu'une meule peut se passer de bras, et le fer fait un axe qui ne s'use pas : sans eux, l'idée vient rarement.
    where: (c) => (c.tribe.millAt && c.tribe.population >= 80 ? 1 : 0) * (knownHere(c, 'wheel') ? 1 : knownHere(c, 'potwheel') ? 0.4 : 0) * (knownHere(c, 'beastmill') ? 1 : 0.15) * (knownHere(c, 'iron') ? 1 : 0.2),
    rate: 1.2e-05,
    deed: 'a fait moudre la rivière',
    first: (w, t) => `Une roue tombée dans la rivière se met à tourner toute seule. ${w} la regarde longtemps, puis pense à la meule : la tribu ${t} sait bâtir des moulins à eau.`,
    lost: 'bâtir des moulins à eau',
  },
  {
    id: 'canal',
    verb: 'creuser des canaux',
    thing: 'des canaux d’irrigation',
    needs: ['sow'],
    during: ['Sow', 'Harvest'],
    // Une rivière toute proche et des champs qui ont soif : l'idée vient vite au désert, rarement là où il pleut.
    where: (c) => (c.tribe.canalAt && c.tribe.population >= 45 ? 0.05 + 0.95 * dryness(c.world, c.tribe) : 0),
    rate: 1.5e-05,
    deed: 'a mené la rivière jusqu’aux champs',
    first: (w, t) => `Du bout de son bâton, ${w} ouvre une rigole dans la berge : l'eau court jusqu'au pied des épis. La tribu ${t} sait maintenant mener la rivière à ses champs.`,
    lost: 'creuser des canaux',
  },
  {
    id: 'drain',
    verb: 'bâtir des égouts',
    thing: 'des égouts couverts',
    needs: ['build', 'pottery'],
    during: ['Work', 'Build'],
    // Il faut des rues sales, et avoir vu où la fièvre frappe d'abord.
    where: (c) => (c.tribe.city && c.tribe.filth > 0.2 ? c.tribe.filth * (c.tribe.immuneUntil > 0 ? 1 : 0.2) : 0),
    rate: 6e-06,
    deed: 'a couvert les rigoles de la cité',
    first: (w, t) => `La fièvre frappe toujours d'abord les maisons près de la mare aux ordures. ${w} fait creuser une rigole en pente et la couvre de briques : la tribu ${t} sait bâtir des égouts.`,
    lost: 'bâtir des égouts',
  },
  {
    id: 'aqueduct',
    verb: 'bâtir des aqueducs',
    thing: 'des aqueducs',
    needs: ['build'],
    during: ['Work', 'Build', 'Drink'],
    // Une source plus haute que la ville ; qui a déjà creusé des canaux sait suivre une pente, qui sait compter la calcule.
    where: (c) => (c.tribe.city && c.tribe.springAt && c.tribe.population >= 150 ? 1 : 0) * (knownHere(c, 'canal') ? 1 : 0.25) * (knownHere(c, 'writing') ? 1 : 0.3) * (metal(c) ? 1 : 0.3),
    rate: 4e-06,
    deed: 'a fait descendre une source jusqu’à la cité',
    first: (w, t) => `Une source coule là-haut, dans les collines, et la cité boit une eau trouble. ${w} calcule une pente douce d'un bout à l'autre du chemin : la tribu ${t} sait bâtir des aqueducs.`,
    lost: 'bâtir des aqueducs',
  },
  {
    id: 'weave',
    verb: 'tisser',
    thing: 'des étoffes tissées',
    needs: ['cord', 'basket'],
    during: ['MakeClothes', 'Idle', 'Tend'],
    // De la laine sous la main, ou du lin dans les champs, et le temps de rester assis au même endroit.
    where: (c) => (atCamp(c) && isVillage(c.tribe) ? (c.tribe.herd >= 5 ? 1 : c.tribe.field > 5 ? 0.4 : 0) : 0),
    rate: 1e-06,
    deed: 'a tissé la première étoffe',
    first: (w, t) => `${w} tend des fils entre deux bâtons, comme pour un panier, et en croise d'autres au travers : c'est souple, léger et chaud. La tribu ${t} sait tisser.`,
    lost: 'tisser',
  },
  {
    id: 'brew',
    verb: 'faire de la bière et du vin',
    thing: 'de la bière et du vin',
    needs: ['pottery', 'sow'],
    during: ['Harvest', 'Idle', 'Work'],
    // Il faut que du grain traîne assez longtemps dans une jarre.
    where: (c) => (atCamp(c) && isVillage(c.tribe) ? Math.min(1, c.tribe.grain / (15 * Math.max(1, c.tribe.population))) : 0),
    rate: 8e-07,
    deed: 'a bu la première bière',
    first: (w, t) => `Il a plu dans une jarre de grain oubliée, et cela mousse. ${w} goûte, rit, et appelle les autres : la tribu ${t} connaît la bière.`,
    lost: 'faire de la bière',
  },
  {
    id: 'tile',
    verb: 'cuire des tuiles',
    thing: 'des toits de tuiles',
    needs: ['pottery', 'build'],
    during: ['Build', 'Work', 'Idle'],
    // Il faut avoir vu la paille brûler et l'argile cuite rester debout ; on y pense dans les années qui suivent un grand feu.
    where: (c) => (atCamp(c) && atKiln(c) && c.tribe.population >= 60 && isVillage(c.tribe) ? (singed(c.tribe, c.tick) ? 1 : 0) : 0),
    rate: 2e-06,
    deed: 'a posé le premier toit de tuiles',
    first: (w, t) => `Après le feu, dans les cendres, il ne reste debout que le four du potier. ${w} aplatit de l'argile, la cuit, et en couvre un toit : la tribu ${t} sait faire des tuiles.`,
    lost: 'cuire des tuiles',
  },
  {
    id: 'plough',
    verb: 'labourer à la charrue lourde',
    thing: 'des charrues lourdes',
    // Un soc de fer, des bœufs, et un avant-train que l'on imagine mieux quand on a déjà des roues.
    needs: ['iron', 'sow'],
    during: ['Sow', 'Work'],
    where: (c) => (c.tribe.herd >= 6 && c.tribe.population >= 80 ? c.tribe.heavy : 0) * (knownHere(c, 'wheel') ? 1 : 0.2) * learned(c),
    rate: 1.2e-05,
    deed: 'a retourné la terre lourde',
    first: (w, t) => `La terre d'ici colle au soc et se referme derrière. ${w} forge une lame qui coupe, une planche qui retourne, et pose le tout sur des roues : la tribu ${t} laboure enfin ses terres lourdes.`,
    lost: 'labourer à la charrue lourde',
  },
  {
    id: 'collar',
    verb: 'atteler un cheval au collier',
    thing: 'des colliers d’épaule pour les chevaux',
    needs: ['horse', 'cord'],
    during: ['Tend', 'Work'],
    // Il faut avoir vu un cheval s'étrangler dans un harnais fait pour les bœufs.
    where: (c) => (c.tribe.horses >= 4 && isVillage(c.tribe) ? 1 : 0) * (knownHere(c, 'wheel') || knownHere(c, 'plough') ? 1 : 0) * (knownHere(c, 'weave') ? 1 : 0.4) * learned(c),
    rate: 5e-06,
    deed: 'a mis un collier au premier cheval de trait',
    first: (w, t) => `Le cheval s'étrangle dès qu'il tire. ${w} rembourre un cadre de bois et le pose sur ses épaules : dans la tribu ${t}, un cheval fait maintenant plus vite le travail des bœufs.`,
    lost: 'atteler un cheval au collier',
  },
  {
    id: 'rotation',
    verb: 'tourner sur trois champs',
    thing: 'la rotation sur trois champs',
    needs: ['sow'],
    during: ['Sow'],
    // Des pluies d'été pour les pois et l'avoine, des années comptées, et assez de monde pour que la terre au repos fasse envie.
    where: (c) => (c.tribe.population >= 100 && knownHere(c, 'count') && knownHere(c, 'iron') ? c.tribe.summer * Math.min(1, c.tribe.population / Math.max(1, c.tribe.capacity)) * learned(c) : 0),
    rate: 8e-06,
    deed: 'a partagé la terre en trois',
    first: (w, t) => `La moitié des champs dort chaque année. ${w} propose de couper la terre en trois : du blé, puis des pois et de l'avoine, puis du repos. La tribu ${t} récolte plus sans défricher.`,
    lost: 'tourner sur trois champs',
  },
  {
    id: 'mail',
    verb: 'tresser des cottes de mailles',
    thing: 'des cottes de mailles',
    needs: ['iron'],
    during: ['Work'],
    // Des mois d'anneaux rivés un par un : personne ne s'y met sans quelqu'un d'assez riche pour attendre.
    where: (c) => (c.p.job[c.i] === SMITH && isVillage(c.tribe) ? 1 : 0) * (c.tribe.rank || c.tribe.kingdom ? 1 : 0.1) * learned(c),
    rate: 1.2e-05,
    deed: 'a tressé la première cotte de mailles',
    first: (w, t) => `${w} rive un anneau de fer dans quatre autres, et recommence pendant tout un hiver. Au printemps, une lame glisse dessus sans mordre : la tribu ${t} a sa première cotte de mailles.`,
    lost: 'tresser des mailles',
  },
  {
    id: 'crossbow',
    verb: 'faire des arbalètes',
    thing: 'des arbalètes',
    needs: ['bow', 'iron'],
    during: ['Work', 'Defend'],
    // On cherche à percer ce qui arrête les flèches, ou à armer des gens qui n'ont pas appris l'arc.
    where: (c) => (isVillage(c.tribe) && c.tribe.population >= 60 ? 1 : 0) * (c.tribe.atWar.length || c.tick - c.tribe.attackedAt < 24 * 360 * 20 ? 1 : 0.25) * learned(c),
    rate: 3e-06,
    deed: 'a fait la première arbalète',
    first: (w, t) => `${w} couche un arc court et très dur sur un morceau de bois, avec un crochet pour garder la corde tendue. C'est lent, mais un enfant pourrait viser : la tribu ${t} a ses premières arbalètes.`,
    lost: 'faire des arbalètes',
  },
  {
    id: 'pike',
    verb: 'tenir une haie de piques',
    thing: 'des piquiers en rangs serrés',
    needs: ['spear', 'iron'],
    during: ['Defend', 'Fight', 'Work'],
    // Il faut avoir vu venir des chevaux, à pied, et n'avoir nulle part où courir. Ou bien être soldat dans une ville où l'on en parle encore,
    // et s'exercer tous les jours contre ceux du voisin. (Sans cela, personne n'inventait jamais la pique, ni rien de ce qui la suit.)
    where: (c) => (c.p.armies.some((a) => a.tribe !== c.tribe.id && c.tribe.atWar.includes(a.tribe) && a.mounted >= 4 && a.men.some((i) => c.p.job[i] === KNIGHT)) ? 1
      : c.p.job[c.i] === SOLDIER && c.tribe.city && c.tribe.age >= 8 && c.p.tribes.some((o) => o !== c.tribe && o.population > 0 && o.horses >= 6) ? 0.15 : 0),
    rate: 3e-05,
    deed: 'a appris aux siens à tenir devant les chevaux',
    first: (w, t) => `Un cheval ne se jette pas sur une pointe. ${w} fait couper des hampes deux fois plus longues, les plante en terre, épaule contre épaule, et interdit de reculer : les gens à pied de la tribu ${t} peuvent maintenant attendre des chevaliers.`,
    lost: 'tenir une haie de piques',
  },
  {
    id: 'trebuchet',
    verb: 'bâtir des trébuchets',
    thing: 'des trébuchets',
    needs: ['ram', 'build'],
    during: ['Besiege'],
    where: (c) => (knownHere(c, 'iron') ? 1 : 0) * (knownHere(c, 'wheel') ? 1 : 0.3) * (c.tribe.age >= 7 ? 1 : 0.1) * learned(c) * (c.tribe.age >= 9 && c.tribe.found.includes('powder') ? 0 : 1),
    rate: 1.5e-05,
    deed: 'a bâti le premier trébuchet',
    first: (w, t) => `${w} regarde un puits à balancier, puis le rempart. Un long bras, une caisse pleine de terre d'un côté, une fronde de l'autre : l'armée de la tribu ${t} a son premier trébuchet.`,
    lost: 'bâtir des trébuchets',
  },
  {
    id: 'windmill',
    verb: 'bâtir des moulins à vent',
    thing: 'des moulins à vent',
    needs: ['quern', 'build'],
    during: ['Harvest', 'Work'],
    // Il faut connaître la meule et la voile, ou avoir vu tourner un moulin sur l'eau, et ne pas avoir de rivière qui suffise.
    where: (c) => (c.tribe.population >= 90 && isVillage(c.tribe) ? 1 : 0) * (knownHere(c, 'watermill') || knownHere(c, 'sail') ? 1 : 0.15) * (c.tribe.mill >= 0.7 ? 0.3 : 1) * (knownHere(c, 'iron') ? 1 : 0.1) * learned(c),
    rate: 4e-06,
    deed: 'a fait moudre le vent',
    first: (w, t) => `Le vent arrache la toile d'un étal et la fait tourner au bout de sa corde. ${w} en met quatre sur un essieu, et une meule au bout : la tribu ${t} sait bâtir des moulins à vent.`,
    lost: 'bâtir des moulins à vent',
  },
  {
    id: 'powder',
    verb: 'faire de la poudre et des canons',
    thing: 'la poudre à canon',
    needs: ['iron', 'writing'],
    during: ['Work'],
    // Du salpêtre gratté sur les murs, du soufre, du charbon : il faut des savants qui notent, des cloches ou du bronze déjà coulés, et beaucoup d'essais.
    where: (c) => (c.p.job[c.i] === SMITH || c.p.job[c.i] === SCRIBE ? 1 : 0) * (c.tribe.city && c.tribe.age >= 8 && c.tribe.population >= 150 ? 1 : 0) * (knownHere(c, 'bronze') ? 1 : 0.4),
    rate: 1.5e-06,
    deed: 'a fait parler la poudre',
    first: (w, t) => `Du salpêtre gratté sur un vieux mur, du soufre, du charbon. ${w} approche une braise : on retrouve ses sourcils, mais pas le mortier. La tribu ${t} connaît la poudre.`,
    lost: 'faire de la poudre',
  },
  {
    id: 'compass',
    verb: 'suivre une aiguille aimantée',
    thing: 'la boussole',
    needs: ['iron', 'boat'],
    during: ['Work', 'Idle'],
    // Une pierre qui attire le fer, un forgeron qui y a frotté une aiguille, et des marins qui se perdent dès qu'il y a de la brume.
    where: (c) => (c.tribe.port >= 0.5 && isVillage(c.tribe) ? Math.min(1, 0.3 + 0.2 * c.tribe.ships) : 0) * (knownHere(c, 'sail') ? 1 : 0.3) * learned(c),
    rate: 1e-06,
    deed: 'a trouvé le nord dans un bol d’eau',
    first: (w, t) => `${w} frotte une aiguille contre la pierre qui attire le fer, la pose sur un brin de paille et le brin dans un bol. Elle tourne, s'arrête, et montre toujours le même côté du ciel. Les marins de la tribu ${t} peuvent sortir par temps de brume : c'est la boussole.`,
    lost: 'se servir d’une boussole',
  },
  {
    id: 'glasses',
    verb: 'tailler des lunettes',
    thing: 'des lunettes',
    needs: ['writing', 'polish'],
    during: ['Work'],
    // Il faut des gens qui lisent encore quand leurs yeux ne veulent plus, et du cristal que l'on sait déjà polir.
    where: (c) => (c.p.age[c.i] >= 38 && (c.p.job[c.i] === SCRIBE || c.p.job[c.i] === SCHOLAR || c.p.job[c.i] === MONK) ? 1 : 0) * (c.tribe.city && c.tribe.age >= 8 ? 1 : 0) * (c.tribe.school >= 0.5 ? 1 : 0.2),
    rate: 5e-06,
    deed: 'a rendu les livres à ceux qui ne les voyaient plus',
    first: (w, t) => `Depuis deux ans, ${w} ne lit plus qu'à bout de bras. Une boule de cristal posée sur la page grossit les lettres ; il suffit d'en couper deux tranches et de les tenir devant ses yeux. Dans la tribu ${t}, les vieux savants se remettent au travail avec des lunettes sur le nez.`,
    lost: 'tailler des lunettes',
  },
  {
    id: 'clock',
    verb: 'monter une horloge',
    thing: 'des horloges',
    needs: ['iron', 'count'],
    during: ['Work'],
    // Des gens qui doivent se lever à la même heure toutes les nuits, un forgeron patient, et des roues dentées déjà vues au moulin.
    where: (c) => (c.p.job[c.i] === SMITH || c.p.job[c.i] === SCHOLAR || c.p.job[c.i] === MONK ? 1 : 0) * (c.tribe.city && c.tribe.age >= 8 && c.tribe.population >= 130 ? 1 : 0) * (knownHere(c, 'watermill') || knownHere(c, 'windmill') ? 1 : 0.25) * (c.p.monuments.some((m) => m.tribe === c.tribe.id && (m.kind === 'monastere' || m.kind === 'beffroi') && m.built >= 1) ? 1 : 0.3),
    rate: 1.5e-06,
    deed: 'a mis le temps dans une boîte',
    first: (w, t) => `Un poids descend, une roue veut tourner, et une petite pièce de fer la retient puis la lâche, encore et encore. ${w} écoute : on dirait un cœur. La tribu ${t} a sa première horloge, et une heure d'hiver y dure autant qu'une heure d'été.`,
    lost: 'monter des horloges',
  },
  {
    id: 'press',
    verb: 'imprimer',
    thing: 'des livres imprimés',
    needs: ['writing', 'seal'],
    during: ['Work'],
    // Un sceau laisse deux fois la même marque. Il faut des gens qui veulent plus de livres que l'on ne peut en recopier.
    where: (c) => (c.p.job[c.i] === SCRIBE || c.p.job[c.i] === SMITH || c.p.job[c.i] === MONK ? 1 : 0) * (c.tribe.city && c.tribe.age >= 8 && c.tribe.population >= 150 ? 1 : 0) * (c.tribe.university ? 1 : c.tribe.school >= 0.8 ? 0.4 : 0),
    rate: 2e-06,
    deed: 'a fait le même livre cent fois',
    first: (w, t) => `Un sceau laisse toujours la même marque. ${w} grave une page entière à l'envers, l'encre, y pose une feuille et appuie. Puis une autre feuille, et une autre. Avant la nuit, la tribu ${t} a cent fois la même page, et les copistes se regardent sans rien dire.`,
    lost: 'imprimer',
  },
  {
    id: 'matchlock',
    verb: 'faire des arquebuses',
    thing: 'des arquebuses',
    needs: ['powder'],
    during: ['Work', 'Defend', 'Besiege'],
    // Le bâton à feu demande trois mains : une pour tenir, une pour viser, une pour la braise. Il faut un forgeron, ou quelqu'un qui en a assez de rater.
    where: (c) => (c.tribe.city && c.tribe.age >= 8 ? 1 : 0) * (c.tribe.kit.guns >= 3 ? 1 : 0.15) * (c.p.job[c.i] === SMITH ? 1 : c.p.army[c.i] >= 0 ? 0.5 : 0.02) * (c.tribe.atWar.length ? 1.5 : 0.7),
    rate: 1.8e-05,
    deed: 'a donné une détente au bâton à feu',
    first: (w, t) => `${w} fixe la mèche allumée au bout d'une petite pièce courbe : on presse du doigt, elle tombe dans la poudre, et les deux mains restent sur l'arme. Avec une crosse contre l'épaule, on vise enfin. La tribu ${t} a ses premières arquebuses.`,
    lost: 'faire des arquebuses',
  },
  {
    id: 'salvo',
    verb: 'tirer par rangs',
    thing: 'le feu roulant',
    needs: ['matchlock'],
    during: ['Fight', 'Defend', 'Besiege', 'Work'],
    // Recharger prend une minute, et un cheval en met moins. Il faut des soldats qui s'exercent ensemble tous les jours.
    where: (c) => (c.tribe.kit.arquebuses + c.tribe.kit.muskets >= 6 || c.p.armies.some((a) => a.tribe === c.tribe.id && a.kit.arquebuses + a.kit.muskets >= 6) ? 1 : 0) * (c.p.army[c.i] >= 0 ? 1 : c.p.job[c.i] === SOLDIER ? 0.4 : 0) * (c.tribe.standing ? 2 : 1),
    rate: 5e-06,
    deed: 'a appris aux siens à tirer l’un après l’autre',
    first: (w, t) => `Une minute pour recharger, c'est long quand l'ennemi court. ${w} met ses tireurs sur plusieurs rangs : le premier tire, fait demi-tour, passe derrière et recharge pendant que le deuxième tire. On répète cela jusqu'à en rêver. Dans la tribu ${t}, le feu ne s'arrête plus.`,
    lost: 'tirer par rangs',
  },
  {
    id: 'wheellock',
    verb: 'faire des pistolets',
    thing: 'des pistolets à rouet',
    needs: ['matchlock', 'clock'],
    during: ['Work'],
    // Un ressort et une roue dentée : c'est un travail d'horloger.
    where: (c) => (c.p.job[c.i] === SMITH ? 1 : 0) * (c.tribe.city && c.tribe.silver > 0.5 * c.tribe.population ? 1 : 0.1),
    rate: 4e-06,
    deed: 'a caché le feu dans une roue',
    first: (w, t) => `Une petite roue d'horloge, un ressort, un éclat de pyrite : ${w} presse, la roue tourne, une étincelle saute. Plus de mèche qui s'éteint sous la pluie ni qui brille la nuit. La tribu ${t} a des pistolets, assez courts pour être cachés sous un manteau.`,
    lost: 'monter des platines à rouet',
  },
  {
    id: 'musket',
    verb: 'faire des mousquets',
    thing: 'des mousquets',
    needs: ['matchlock'],
    during: ['Work'],
    where: (c) => (c.p.job[c.i] === SMITH ? 1 : 0) * (c.tribe.kit.arquebuses >= 8 ? 1 : 0.1) * (c.tribe.atWar.length || c.tick - c.tribe.attackedAt < 24 * 360 * 20 ? 1 : 0.4),
    rate: 1.2e-05,
    deed: 'a forgé le premier mousquet',
    first: (w, t) => `Un canon plus long, une balle deux fois plus lourde, et une fourche plantée en terre pour porter le tout. ${w} tire sur la meilleure armure de la tribu ${t}, à cent pas. On voit le jour à travers : c'est le mousquet.`,
    lost: 'faire des mousquets',
  },
  {
    id: 'caravel',
    verb: 'bâtir des caravelles',
    thing: 'des caravelles',
    needs: ['sail', 'iron'],
    during: ['Work', 'Idle'],
    // Un port qui vit de ses navires, des marins qui connaissent le nord, et l'envie d'aller plus loin que la dernière côte connue.
    where: (c) => (c.tribe.city && c.tribe.port >= 0.7 && c.tribe.age >= 8 && c.tribe.population >= 130 ? Math.min(1, 0.2 + 0.1 * c.tribe.ships) : 0) * (knownHere(c, 'compass') ? 1 : 0.1) * (c.p.job[c.i] === SAILOR ? 1 : 0.05),
    rate: 5e-06,
    deed: 'a dessiné la première caravelle',
    first: (w, t) => `Une voile carrée ne sait aller que là où va le vent. ${w} en taille une en triangle, sur une coque ronde faite de planches clouées sur des côtes, et le navire remonte presque contre la brise. S'il peut revenir de n'importe où, il peut aller n'importe où : la tribu ${t} a ses caravelles.`,
    lost: 'bâtir des caravelles',
  },
  {
    id: 'gunport',
    verb: 'armer des galions',
    thing: 'des navires à canons',
    needs: ['caravel', 'powder'],
    during: ['Work'],
    where: (c) => (c.p.job[c.i] === SAILOR || c.p.job[c.i] === SMITH ? 1 : 0) * (c.tribe.city && c.tribe.ships >= 3 ? 1 : 0) * (c.tribe.kit.cannons >= 1 ? 1 : 0.1),
    rate: 2e-06,
    deed: 'a percé des fenêtres pour les canons',
    first: (w, t) => `Un canon posé sur le pont fait verser le navire. ${w} les descend tout en bas, près de l'eau, et scie dans la coque des fenêtres à volets. Quand les volets se lèvent ensemble, plus personne ne pense à l'abordage : la tribu ${t} a ses galions.`,
    lost: 'armer des galions',
  },
  {
    id: 'perspective',
    verb: 'peindre en profondeur',
    thing: 'la perspective',
    needs: ['ochre', 'glasses'],
    during: ['Work', 'Idle'],
    // Il faut quelqu'un qui paie, et quelqu'un qui sait mesurer ce qu'il voit.
    where: (c) => (c.tribe.city && c.tribe.age >= 8 && c.tribe.silver > c.tribe.population ? 1 : 0) * ((c.tribe.arts.nombres ?? 0) >= 0.6 ? 1 : 0.1) * (c.p.curiosity[c.i] > 0.6 ? 1 : 0),
    rate: 2e-07,
    deed: 'a ouvert une fenêtre dans un mur',
    first: (w, t) => `${w} tend des fils d'un point du mur à tous les bords d'une place, et peint le long des fils. Les gens de la tribu ${t} s'approchent, et l'un d'eux se cogne : il voulait entrer dans la rue peinte.`,
    lost: 'peindre en profondeur',
  },
  {
    id: 'spyglass',
    verb: 'tailler des longues-vues',
    thing: 'la longue-vue',
    needs: ['glasses'],
    during: ['Work'],
    where: (c) => (c.p.job[c.i] === SMITH || c.p.job[c.i] === SCHOLAR || c.p.job[c.i] === SCRIBE ? 1 : 0) * (c.tribe.city && c.tribe.age >= 9 ? 1 : c.tribe.age === 8 ? 0.05 : 0) * (c.tribe.ships >= 1 || c.tribe.school >= 0.8 ? 1 : 0.3),
    rate: 1.5e-06,
    deed: 'a rapproché le bout du monde',
    first: (w, t) => `Des enfants jouent avec deux verres de lunettes, l'un devant l'autre, et crient que le clocher a bougé. ${w} met les verres dans un tube. La tribu ${t} voit maintenant les voiles une heure avant qu'elles n'arrivent, et bientôt des montagnes sur la lune.`,
    lost: 'tailler des longues-vues',
  },
];

const BY_ID = new Map(INVENTIONS.map((d) => [d.id, d]));
// Construit à la première utilisation (les modules s'importent les uns les autres).
let BY_ACTION: Map<Action, Def[]> | null = null;
function byAction(): Map<Action, Def[]> {
  if (BY_ACTION) return BY_ACTION;
  BY_ACTION = new Map();
  for (const d of INVENTIONS) for (const a of d.during) BY_ACTION.set(Action[a], [...(BY_ACTION.get(Action[a]) ?? []), d]);
  return BY_ACTION;
}

/** Pour chaque geste : les découvertes possibles, avec les tableaux de savoirs déjà prêts. */
let READY: { of: Float32Array; by: ({ d: Def; k: Float32Array; needs: Float32Array[]; shown: boolean }[] | undefined)[] } | null = null;
function ready(p: People) {
  if (READY?.of === p.kWarm) return READY.by;
  READY = { of: p.kWarm, by: [] };
  for (const [a, defs] of byAction())
    READY.by[a] = defs.map((d) => ({ d, k: skill(p, d.id as Skill), needs: d.needs.map((s) => skill(p, s as Skill)), shown: !GUILD.has(d.id) }));
  return READY.by;
}

export const knowsIt = (p: People, i: number, s: Skill | Invention) => skill(p, s as Skill)[i] >= KNOWS;
/** La tribu a-t-elle ce savoir (quelqu'un de vivant le porte) ? Mis à jour une fois par jour. */
export const tribeHas = (t: Tribe, s: Invention) => t.found.includes(s);

function who(p: People, i: number): string {
  const trait = describeTraits(p.traitsOf(i), p.sex[i] === 1)[0];
  return trait ? `${p.names[i]} (${trait})` : p.names[i];
}

/** Une découverte : qui la fait la sait d'un coup ; la première dans la tribu entre dans la chronique. */
function discover(p: People, i: number, tribe: Tribe, d: Def, chronicle: Chronicle, tick: number, rng: Rng): void {
  learn(p, i, d.id as Skill, 0.7);
  if (!GUILD.has(d.id)) teach(p, i, d.id as Skill, rng);
  if (tribe.found.includes(d.id)) return;
  tribe.found.push(d.id);
  // Au temps des usines, un geste d'autrefois ne fait plus une nouvelle : la ville le savait sans le dire.
  if (bygone(tribe) && !d.late) return;
  // Déjà connu ailleurs sans que le registre le dise : une vieille planète. On ne lui invente pas de premier.
  if (!p.tribes.some((o) => o !== tribe && o.found.includes(d.id))) note(p, 'savoir', d.id, tick, tribe.id, i);
  honor(p, i, 0.4, d.deed);
  chronicle.add(tick, ((tribe.age >= 9 && d.late) || d.first)(who(p, i), tribe.name), tribe.id);
}

/**
 * À chaque heure de geste : celui qui sait pratique (et montre), celui qui ne sait pas peut avoir l'idée.
 * Appelé après perform(), pour une heure ou pour plusieurs heures de suite du même geste.
 */
export function inventHour(p: People, i: number, act: Action, tribe: Tribe, world: World, climate: Climate, tile: number, rng: Rng, chronicle: Chronicle, tick: number, hours = 1): void {
  const defs = ready(p)[act];
  if (!defs || p.age[i] < 10) return;
  let c: Ctx | null = null, few = 0;
  all: for (let n = 0; n < defs.length; n++) {
    const { d, k, needs, shown } = defs[n];
    if (k[i] >= KNOWS) {
      // On pratique : on garde la main, et ceux qui regardent apprennent.
      k[i] = Math.min(1, k[i] + 0.002 * hours);
      // (Une fois sur cent, trois leçons d'un coup : on apprend aussi vite, et le jeu cherche trois fois moins souvent qui regarde.
      // Dans une grande ville, le même geste se montre à chaque coin de rue : personne n'attend, même si l'on compte encore moins souvent.)
      // Au temps des usines et des écoles, on regarde encore moins par-dessus l'épaule du voisin.
      few ||= bygone(tribe) ? 24 : tribe.population > 900 ? 6 : tribe.population > 400 ? 3 : 1;
      if (shown && rng.chance((0.01 * hours) / few)) teach(p, i, d.id as Skill, rng, few > 1 ? 6 : 3);
      continue;
    }
    if (!d.rate) continue;
    for (let m = 0; m < needs.length; m++) if (needs[m][i] < KNOWS) continue all;
    c ??= { p, i, tribe, world, climate, tile, tick, W: world.width };
    const w = d.where(c);
    if (w <= 0) continue;
    if (rng.chance(d.rate * w * hours * (0.3 + p.curiosity[i]) * boost(tribe, 'savoir', 0.2) * crowned(p, tribe, 'livre', 0.1) * gift(p, tribe, 'savant', 0.16) * spur(p, tribe) * heeded(p, tribe, 'apprendre', 0.15))) discover(p, i, tribe, d, chronicle, tick, rng);
  }
}

/**
 * Un rêve (voir society/powers.ts) : quelqu'un comprend d'un coup ce que sa tribu était prête à trouver.
 * Rien n'est donné avant l'heure : il faut savoir ce qui précède, et vivre au bon endroit. Renvoie la chose trouvée, ou ''.
 */
export function dreamOf(p: People, tribe: Tribe, world: World, climate: Climate, rng: Rng, chronicle: Chronicle, tick: number): string {
  const W = world.width, tile = Math.floor(tribe.campY) * W + ((Math.floor(tribe.campX) + W) % W);
  const ideas: { d: Def; i: number; w: number }[] = [];
  const grown = (p.members[tribe.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 12);
  for (const d of INVENTIONS) {
    if (!d.rate || tribe.found.includes(d.id)) continue;
    const ready = grown.filter((i) => d.needs.every((n) => skill(p, n as Skill)[i] >= KNOWS)).sort((a, b) => p.curiosity[b] - p.curiosity[a]);
    const i = ready.find((k) => d.where({ p, i: k, tribe, world, climate, tile, tick, W }) > 0);
    if (i !== undefined) ideas.push({ d, i, w: 0.5 + p.curiosity[i] });
  }
  if (!ideas.length) return '';
  let r = rng.next() * ideas.reduce((s, x) => s + x.w, 0);
  const pick = ideas.find((x) => (r -= x.w) <= 0) ?? ideas[ideas.length - 1];
  chronicle.add(tick, `${p.names[pick.i]} se réveille avant l'aube dans la tribu ${tribe.name}, avec un rêve si net qu'il faut l'essayer tout de suite.`, tribe.id);
  discover(p, pick.i, tribe, pick.d, chronicle, tick, rng);
  return pick.d.thing;
}

/** À la mort de quelqu'un, un proche peut avoir l'idée de l'enterrer ; ceux qui savent l'enterrent. */
export function mourn(p: People, dead: number, tribe: Tribe, rng: Rng, chronicle: Chronicle, tick: number, W: number): void {
  for (const j of p.members[tribe.id] ?? []) {
    if (j === dead || !p.alive[j] || p.age[j] < 14) continue;
    if (dist(p.x[j], p.y[j], p.x[dead], p.y[dead], W) > 1) continue;
    if (knowsIt(p, j, 'burial')) {
      learn(p, j, 'burial' as Skill, 0.05);
      teach(p, j, 'burial' as Skill, rng);
      return;
    }
    const close = p.mother[dead] === j || p.father[dead] === j || p.partner[dead] === j || p.mother[j] === dead || p.father[j] === dead;
    // Un proche, ému, qui croit que les anciens veillent… peut refuser de laisser le corps aux bêtes.
    const chance = (close ? 0.003 : 0.0005) * (0.3 + p.sociability[j]) * (tribe.beliefs.some((b) => b.kind === 'ancetres') ? 3 : 1);
    if (rng.chance(chance)) {
      discover(p, j, tribe, BY_ID.get('burial')!, chronicle, tick, rng);
      return;
    }
  }
}

/**
 * Les âges de la préhistoire, puis l'Antiquité (une ville et l'écriture, avec ou sans métal) et le Moyen Âge (une terre mieux travaillée, tenue par serment).
 * Chaque âge a ses conditions ; une tribu peut en sauter un (on cultive sans avoir connu l'arc),
 * et redescendre si elle perd ses savoirs.
 */
interface AgeStep {
  name: string;
  /** Ce qu'il faut avoir, chaque condition avec son nom pour la fiche de tribu. */
  needs: [string, (t: Tribe) => boolean][];
  text: (t: string) => string;
}

const has = (s: Invention) => (t: Tribe) => t.found.includes(s);
// Par son nom : FireFirst n'existe pas encore quand ce module se charge (imports croisés).
const first = (f: keyof typeof FireFirst) => (t: Tribe) => (t.fireFirsts & FireFirst[f]) !== 0;
const countOf = (ids: Invention[]) => (t: Tribe) => ids.filter((s) => t.found.includes(s)).length;

export const AGE_STEPS: AgeStep[] = [
  { name: 'Paléolithique inférieur', needs: [], text: () => '' },
  {
    name: 'Paléolithique moyen',
    needs: [
      ['le feu gardé au camp, ou quatre savoirs', (t) => first('Kept')(t) || first('Made')(t) || t.found.length >= 4],
      ['des outils de pierre taillée', first('Tool')],
    ],
    text: (t) => `Des outils de pierre taillée, et des savoirs que l'on garde : la tribu ${t} entre dans le Paléolithique moyen.`,
  },
  {
    name: 'Paléolithique supérieur',
    needs: [
      ['des épieux durcis au feu', has('spear')],
      ['des vêtements', (t) => first('Clothes')(t) || has('needle')(t)],
      ['l’art ou les rites (2 parmi parures, peintures, musique, sépultures)', (t) => countOf(['jewel', 'ochre', 'music', 'burial'])(t) >= 2],
    ],
    text: (t) => `Parures, chants, peintures ou tombes : la tribu ${t} entre dans le Paléolithique supérieur. Elle ne fait plus seulement survivre, elle se raconte.`,
  },
  {
    name: 'Mésolithique',
    needs: [
      ['l’arc, les filets ou les pirogues', (t) => countOf(['bow', 'net', 'boat'])(t) >= 1],
      ['7 savoirs au moins', (t) => t.found.length >= 7],
    ],
    text: (t) => `Avec l'arc, les filets ou les pirogues, la tribu ${t} entre dans le Mésolithique, où l'on vit mieux de la chasse et de la pêche.`,
  },
  {
    name: 'Néolithique',
    needs: [
      ['des champs semés', first('Sown')],
      ['des maisons', first('Shelter')],
      // Bien des villages du Proche-Orient ont semé et bâti avant de connaître la poterie.
      ['deux savoirs parmi la poterie, la pierre polie, les meules et le tissage', (t) => countOf(['pottery', 'polish', 'grind', 'weave'])(t) >= 2],
    ],
    text: (t) => `Des champs et des maisons où l'on reste : la tribu ${t} entre dans le Néolithique. Elle ne vit plus seulement de ce qu'elle trouve, elle produit.`,
  },
  {
    name: 'Chalcolithique',
    needs: [
      ['un village', first('Village')],
      ['des maisons', first('Shelter')],
      ['le cuivre', has('copper')],
    ],
    text: (t) => `Le premier métal : la tribu ${t} entre dans le Chalcolithique, l'âge du cuivre.`,
  },
  {
    name: 'Âge du bronze',
    needs: [
      ['le bronze', has('bronze')],
      ['des maisons ou des tentes', first('Shelter')],
      ['un calendrier', has('count')],
      ['un troupeau', first('Herd')],
    ],
    text: (t) => `Lames dures, troupeaux et saisons comptées : la tribu ${t} entre dans l'âge du bronze. L'Antiquité n'est plus très loin.`,
  },
  {
    name: 'Antiquité',
    needs: [
      ['une cité', (t) => t.city !== ''],
      ['l’écriture', has('writing')],
    ],
    text: (t) => `Une cité et des signes sur l'argile : la tribu ${t} entre dans l'Antiquité. Ce qu'elle compte, promet et décide peut maintenant durer plus longtemps que ceux qui l'ont vécu.`,
  },
  {
    // Ni une date ni une arme : une terre mieux travaillée, et un pouvoir qui passe par des serments (ou une cité qui s'en passe).
    name: 'Moyen Âge',
    needs: [
      ['le fer', has('iron')],
      ['deux savoirs parmi la charrue lourde, le collier d’épaule, les trois champs et le moulin à eau', (t) => countOf(['plough', 'collar', 'rotation', 'watermill'])(t) >= 2],
      ['une terre tenue par serment (seigneurie, comté, duché ou royaume de seigneurs), ou une cité sans chef qui commande à d’autres villages', (t) => t.rank !== '' || (t.kingdom && t.rule !== 'chef')],
    ],
    text: (t) => `La charrue ou le moulin nourrissent plus de monde, et chacun tient sa place d'un serment ou d'une charte : la tribu ${t} entre dans le Moyen Âge.`,
  },
  {
    // Trois portes s'ouvrent en même temps : l'arme que tout le monde sait tenir, le navire qui revient, et le livre que l'on ne peut plus faire taire.
    name: 'Renaissance',
    needs: [
      ['une cité', (t) => t.city !== ''],
      ['des livres imprimés', has('press')],
      ['des arquebuses ou des caravelles', (t) => countOf(['matchlock', 'caravel'])(t) >= 1],
      ['deux savoirs parmi les lunettes, l’horloge, la boussole et la perspective', (t) => countOf(['glasses', 'clock', 'compass', 'perspective'])(t) >= 2],
    ],
    text: (t) => `Des livres pour tout le monde, des armes que l'on apprend en un mois, des gens qui signent leurs tableaux et d'autres qui regardent la mer autrement : la tribu ${t} entre dans la Renaissance.`,
  },
  // Après la Renaissance, les âges se lisent dans un tableau (voir modern/eras.ts).
  ...ERAS.map((e): AgeStep => ({ name: e.name, needs: [[e.wants[0], (t) => keysMet(t, e)], [e.wants[1], (t) => anyMet(t, e)]], text: e.text })),
];

export const AGES = AGE_STEPS.map((a) => a.name);

const reached = (t: Tribe, a: AgeStep) => a.needs.every(([, ok]) => ok(t));

function ageOf(t: Tribe): number {
  for (let k = AGE_STEPS.length - 1; k > 0; k--) if (reached(t, AGE_STEPS[k])) return k;
  return 0;
}

/** Pour la fiche de tribu : le prochain âge et ce qui lui manque encore. */
export function nextAge(t: Tribe): { name: string; missing: string[]; done: number; total: number } | null {
  const a = AGE_STEPS[t.age + 1];
  if (!a) return null;
  const missing = a.needs.filter(([, ok]) => !ok(t)).map(([n]) => n);
  return { name: a.name, missing, done: a.needs.length - missing.length, total: a.needs.length };
}

/** Une fois par jour : quels savoirs la tribu a encore, dans quel âge elle est. */
export function dailyInventions(p: People, chronicle: Chronicle, tick: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    // Depuis l'encyclopédie, ce qui est écrit ne se perd plus ; et dans un village qu'une ville éclaire, le livre est chez le maître d'école.
    const lost: Invention[] = [];
    if (!eraSeen(t)) for (const id of [...t.found]) {
      const k = skill(p, id as Skill);
      if (members.some((i) => p.alive[i] && k[i] >= KNOWS)) continue;
      t.found = t.found.filter((s) => s !== id);
      lost.push(id as Invention);
    }
    // Quand meurt le dernier qui savait presque tout, on le dit une fois.
    const said = lost.map((id) => BY_ID.get(id)!.lost);
    if (said.length === 1 && worthTelling(p, t)) chronicle.add(tick, `Plus personne dans la tribu ${t.name} ne sait ${said[0]} : ce savoir est perdu.`, t.id);
    else if (said.length > 1) chronicle.add(tick, `Plus personne dans la tribu ${t.name} ne sait ${chain(said.slice(0, 4), 'ni')}${said.length > 4 ? `, et ${said.length > 5 ? `${said.length - 4} autres savoirs sont partis` : 'un autre savoir est parti'} avec` : ' : ces savoirs sont perdus'}.`, t.id);
    // Un savoir appris d'une autre tribu compte aussi.
    for (const d of INVENTIONS) {
      if (t.found.includes(d.id)) continue;
      const k = skill(p, d.id as Skill);
      if (members.some((i) => p.alive[i] && k[i] >= KNOWS)) t.found.push(d.id);
    }
    const age = ageOf(t);
    if (age > t.age) {
      t.age = age;
      // Quand d'autres en sont à l'imprimerie, le cuivre d'un village n'est plus « le premier métal ».
      const ahead = p.tribes.reduce((a, b) => (b.population > 0 && b.age > a.age ? b : a), t);
      // Une ville fondée par une autre refait en deux saisons le chemin de sa mère : ce n'est une nouvelle que si elle va plus loin qu'elle.
      if (reborn(p, t, tick) && p.tribes[t.metropolis].age >= age) continue;
      if (ahead.age < age + 3) chronicle.add(tick, AGE_STEPS[age].text(t.name), t.id);
      else if (worthTelling(p, t)) chronicle.add(tick, lateAge(p, t, age, ahead), t.id);
    } else if (age < t.age) t.age = age;
  }
}

/** Pour la fiche de tribu : ce qu'elle sait faire (les petites découvertes). */
export function foundLine(t: { found: string[] }): string {
  return INVENTIONS.filter((d) => t.found.includes(d.id))
    .map((d) => d.thing)
    .join(', ');
}

/** Pour la fiche de tribu : chaque savoir et la part des siens qui le portent. */
export function tribeSkills(p: People, t: Tribe): { thing: string; share: number }[] {
  const members = (p.members[t.id] ?? []).filter((i) => p.alive[i]);
  if (!members.length) return [];
  const found = new Set<string>(t.found);
  return INVENTIONS.filter((d) => found.has(d.id)).map((d) => {
    const k = skill(p, d.id as Skill);
    let n = 0;
    for (let m = 0; m < members.length; m++) if (k[members[m]] >= KNOWS) n++;
    return { thing: d.thing, share: n / members.length };
  });
}

/** Pour la fiche d'un habitant. */
export function inventionVerbs(p: People, i: number): string[] {
  return INVENTIONS.filter((d) => skill(p, d.id as Skill)[i] >= KNOWS).map((d) => d.verb);
}
