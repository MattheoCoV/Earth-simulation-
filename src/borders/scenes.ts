import { dist, tileAt, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { anew, worthTelling } from '../events/news';
import { rivalry } from '../modern/concert';
import { bygone } from '../modern/state';
import { atWar, remember } from '../society/diplomacy';
import { honor } from '../society/prestige';
import { moveHome } from '../society/realm';
import { between } from '../society/rivals';
import { Biome } from '../world/biomes';
import type { World } from '../world/world';
import { atPost, nameOf, ofPost } from './ranks';
import { awake, note, sendHome, type Post } from './state';

/**
 * Ce qui arrive dans une tour où il n'arrive rien.
 *
 * Chaque ligne du tableau est une petite histoire, avec ce qu'elle change pour de vrai. En ajouter une : une ligne ici, son nom dans
 * SCENE_IDS, et un morceau de phrase dans ui/border-moments.ts.
 */
export const SCENE_IDS = ['alerte', 'fromage', 'deserteur', 'contrebande', 'espion', 'noces', 'foudre', 'brume', 'gravure', 'neige', 'oies', 'partie', 'sardines', 'naufrage', 'sirene', 'brigand', 'marchand'] as const;
export type SceneId = (typeof SCENE_IDS)[number];

export interface Night {
  p: People;
  world: World;
  /** La tour, ceux qui la tiennent, et ceux d'en face. */
  o: Post;
  T: Tribe;
  /** (La ville elle-même quand la tour ne regarde personne : ces histoires-là n'en parlent pas.) */
  O: Tribe;
  who: number;
  tick: number;
  rng: Rng;
}
interface Scene {
  name: string;
  /** De quel rang à quel rang de tour, et devant quoi : quelqu'un (`face`), la mer, la forêt, ou n'importe où (rien). */
  ranks: [number, number];
  before?: 'face' | 'cote' | 'route';
  weight: number;
  /** Plusieurs façons de le raconter, ou rien si cela ne pouvait pas arriver ici. */
  act: (c: Night) => string[] | null;
}

const YEAR = 360 * TICKS_PER_DAY;
/** Une petite histoire à la fois : par tour, et pour toute la planète. */
const REST = 2 * YEAR, HUSH = 100 * TICKS_PER_DAY;

const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const e = (p: People, i: number) => (p.sex[i] ? '' : 'e');
/** L'humeur entre les deux camps, des deux côtés, et la rivalité s'il y en a une. */
function warm(c: Night, v: number, heat = 0): void {
  const { p, T, O } = c;
  T.relations[O.id] = Math.max(-1, Math.min(1, (T.relations[O.id] ?? 0) + v));
  O.relations[T.id] = Math.max(-1, Math.min(1, (O.relations[T.id] ?? 0) + v));
  for (const r of [between(p, T, O), rivalry(p, T, O)]) if (r) r.heat = Math.max(0, Math.min(1, r.heat + heat));
}
/** Quelqu'un d'en face, qui n'a rien de mieux à faire. */
const across = (c: Night, ok: (i: number) => boolean) => {
  const { p, O } = c, list = (p.members[O.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] < 45 && p.army[i] < 0 && i !== O.chief && i !== O.ruler && !O.posted.includes(i) && ok(i));
  return list.length ? list[c.rng.int(list.length)] : -1;
};

export const SCENES: Record<SceneId, Scene> = {
  alerte: {
    name: 'Une fausse alerte', ranks: [0, 2], before: 'face', weight: 1.2,
    act: (c) => {
      // On découvre, à cette occasion, qu'il manque la moitié des lances.
      const { p, o, T, O, who, tick } = c, n = Math.max(2, Math.round(0.03 * T.population)), have = Math.min(n, Math.floor(T.wood));
      T.wood -= have;
      T.kit.spears += have;
      o.lit = tick + TICKS_PER_DAY;
      return [
        `Le feu ${ofPost(o)} s’allume en pleine nuit. Toute ${the(T)} sort en chemise avec ce qu’elle a trouvé : des lances, des fourches, une marmite. C’était un troupeau de moutons. Au matin, on taille ${have || 'quelques'} lances de plus, sans rire.`,
        `${p.names[who]} a pris la lune pour l’armée de ${the(O)}. Le temps qu’on lui explique, ${the(T)} était debout, et l’on avait compté les lances : il en manquait beaucoup. ${cap(atPost(o))}, on ne prononce plus le mot « lune ».`,
      ];
    },
  },
  fromage: {
    name: 'Du fromage contre du sel', ranks: [0, 3], before: 'face', weight: 1.4,
    act: (c) => {
      const { p, o, T, O, who } = c, y = across(c, () => true);
      if (y < 0 || atWar(T, O)) return null;
      warm(c, 0.12, -0.06);
      return [
        `Chaque soir, ${p.names[who]} pose un fromage sur une pierre, à mi-chemin entre ${nameOf(o)} et la frontière. Chaque matin, il y a du sel à la place. Au bout d’un an, ${p.names[y]}, de ${the(O)}, vient chercher le fromage en plein jour, et reste dîner.`,
        `Il ne faut pas parler à ceux d’en face. Alors ${p.names[who]} joue de la flûte ${atPost(o)}, et ${p.names[y]}, de ${the(O)}, répond de l’autre côté du ravin. Les deux camps dorment mieux. Personne n’a rien dit aux chefs.`,
      ];
    },
  },
  deserteur: {
    name: 'Un garde de moins', ranks: [0, 3], before: 'face', weight: 0.8,
    act: (c) => {
      const { p, o, T, O } = c, i = o.men.slice(1).find((k) => p.partner[k] < 0 && !p.job[k]) ?? -1;
      if (i < 0 || p.caution[i] > 0.6) return null;
      sendHome(p, o, [i]);
      moveHome(p, i, T, O);
      return [
        `${p.names[i]} regardait ${the(O)} du haut des murs depuis six mois. Un matin, son manteau est resté pendu au clou, ${atPost(o)}, avec un mot : « On y mange mieux. »`,
        `Il manque quelqu’un ${atPost(o)}. On a suivi les pas de ${p.names[i]} dans la rosée. Ils vont tout droit chez ${the(O)}, sans hésiter, et font même un petit saut au-dessus du ruisseau.`,
      ];
    },
  },
  contrebande: {
    name: 'Ce qu’il y avait dans le foin', ranks: [1, 3], before: 'face', weight: 1,
    act: (c) => {
      const { p, o, T, O, who } = c, y = across(c, (i) => p.caution[i] < 0.6);
      if (y < 0 || O.silver < 5) return null;
      const fine = Math.min(0.05 * O.silver, 0.3 * T.population);
      O.silver -= fine;
      T.silver += fine;
      remember(O, T, 'refus', -0.06, 'ils ont fouillé nos charrettes', c.tick, 0.4);
      return [
        `Une charrette de foin qui tinte. ${p.names[who]} y plonge le bras, ${atPost(o)}, et en sort ${p.names[y]}, de ${the(O)}, deux jambons et un sac de pièces. L’amende est pour ${the(T)}, et les jambons ne sont inscrits nulle part.`,
        `« Rien à déclarer », dit ${p.names[y]}, de ${the(O)}, assis${e(p, y)} sur un tonneau qui sent l’eau-de-vie. ${p.names[who]} le fait rouler jusqu’${atPost(o)}. ${cap(the(T))} garde l’argent, et goûte, pour être sûre.`,
      ];
    },
  },
  espion: {
    name: 'Quelqu’un qui comptait ses pas', ranks: [1, 4], before: 'face', weight: 0.9,
    act: (c) => {
      const { p, o, T, O, who } = c, y = across(c, (i) => p.curiosity[i] > 0.45);
      if (y < 0) return null;
      warm(c, -0.08, 0.06);
      honor(p, who, 0.12, `a arrêté un espion ${atPost(o)}`);
      const late = o.rank >= 3;
      return late ? [
        `${p.names[y]}, de ${the(O)}, photographiait les fleurs, toujours du côté ${ofPost(o)}. ${p.names[who]} fait développer la pellicule : il n’y a pas une seule fleur. ${cap(the(T))} écrit une lettre très froide.`,
        `Un touriste de ${the(O)} demande où se trouve l’entrée ${ofPost(o)}, combien de marches il y a, et si l’on dort bien. ${p.names[who]} lui montre une chambre, et ferme la porte à clef. C’était ${p.names[y]}, et ce n’était pas un touriste.`,
      ] : [
        `${p.names[y]}, de ${the(O)}, fait le tour des murs en comptant ses pas à voix basse. À quatre-vingts, ${p.names[who]} lui tape sur l’épaule. On trouve un dessin ${ofPost(o)} dans sa botte, plutôt réussi. ${cap(the(T))} le garde, et rend la botte.`,
        `Un colporteur vend des aiguilles ${atPost(o)}, mais regarde surtout la porte. ${p.names[who]} achète toutes les aiguilles, et trouve le plan au fond du sac. ${p.names[y]} rentre à pied chez ${the(O)}, sans sac.`,
      ];
    },
  },
  noces: {
    name: 'La fille d’en face', ranks: [0, 4], before: 'face', weight: 0.7,
    act: (c) => {
      const { p, o, T, O } = c, x = o.men.find((i) => p.partner[i] < 0 && p.age[i] < 36) ?? -1;
      if (x < 0 || atWar(T, O)) return null;
      const y = across(c, (i) => p.partner[i] < 0 && p.sex[i] !== p.sex[x] && p.age[i] < 36);
      if (y < 0) return null;
      moveHome(p, y, O, T);
      p.partner[x] = y;
      p.partner[y] = x;
      warm(c, 0.1, -0.06);
      sendHome(p, o, [x]);
      return [
        `${p.names[x]} signalait tous les soirs un mouvement suspect de l’autre côté. C’était ${p.names[y]}, de ${the(O)}, qui agitait un mouchoir. On les marie ${atPost(o)}, avec les deux garnisons, et une seule échelle pour cent invités.`,
        `Cela fait trois fois que ${p.names[x]} demande à rester ${atPost(o)}. ${cap(the(T))} trouve cela très courageux, jusqu’au jour où l’on rencontre ${p.names[y]}, de ${the(O)}. La noce dure quatre jours, et l’on relève la garde.`,
      ];
    },
  },
  foudre: {
    name: 'La foudre', ranks: [0, 1], weight: 0.5,
    act: (c) => {
      const { p, o, T, who, tick } = c;
      o.built = o.rank ? 0.6 : 0.3;
      o.lit = tick + TICKS_PER_DAY;
      note(o, 'foudre', tick);
      return [
        `Le plus haut point du pays attire aussi l’orage. La foudre tombe sur ${nameOf(o)} pendant la soupe. ${p.names[who]} en sort les cheveux droits, et ${the(T)} remet du bois neuf, avec une pointe de fer un peu plus loin.`,
        `Un éclair, et ${nameOf(o)} flambe mieux que pour l’alarme. Chez ${the(T)}, on prend les armes, puis des seaux. ${p.names[who]} dit que l’on a bien vu, cette nuit-là, jusqu’à la mer.`,
      ];
    },
  },
  brume: {
    name: 'Un enfant dans la brume', ranks: [0, 2], before: 'face', weight: 1,
    act: (c) => {
      const { p, o, T, O, who } = c, kid = (p.members[O.id] ?? []).find((i) => p.alive[i] && p.age[i] >= 5 && p.age[i] < 11) ?? -1;
      if (kid < 0) return null;
      remember(O, T, 'bonte', 0.35, 'ils nous ont ramené un enfant', c.tick, 0.8);
      warm(c, 0.08, -0.08);
      honor(p, who, 0.2, `a ramené un enfant perdu ${atPost(o)}`);
      return [
        `Trois jours de brume. Au quatrième, quelqu’un de tout petit frappe en bas : c’est ${p.names[kid]}, de ${the(O)}, qui cherchait sa chèvre. ${p.names[who]} descend ${ofPost(o)}, l’enfant sur le dos, et passe la frontière sans arme. En face, on ouvre toutes les portes.`,
        `${p.names[kid]}, de ${the(O)}, s’est perdu${e(p, kid)} dans la brume, et n’a vu qu’un feu : celui ${ofPost(o)}. ${p.names[who]} l’a nourri${e(p, kid)}, puis ramené${e(p, kid)}, et a dû dîner dans sept maisons.`,
      ];
    },
  },
  gravure: {
    name: 'Ce que l’on fait quand on s’ennuie', ranks: [0, 3], weight: 0.9,
    act: (c) => {
      const { p, o, T, who } = c;
      honor(p, who, 0.2, `a sculpté les murs ${ofPost(o)}, en faisant rire tout le monde`);
      return [
        `En un hiver, ${p.names[who]} a sculpté toutes les poutres ${ofPost(o)} : la garnison, le cuisinier, et le chef de ${the(T)} en canard. On vient de loin pour les voir, et le chef a ri, un peu tard.`,
        `Il pleut depuis un mois ${atPost(o)}. ${p.names[who]} a peint un paysage à l’intérieur, face à la fenêtre : le même, avec du soleil. ${cap(the(T))} envoie des couleurs, et demande une copie.`,
      ];
    },
  },
  neige: {
    name: 'Coupés du monde par la neige', ranks: [1, 3], weight: 1.1,
    act: (c) => {
      const { p, o, T, who, world } = c, b = world.biome[tileAt(world, o.x, o.y)];
      if (b !== Biome.Mountain && b !== Biome.Tundra && b !== Biome.Taiga) return null;
      for (const i of o.men) p.health[i] = Math.max(0.3, p.health[i] - 0.15);
      honor(p, who, 0.15, 'a nourri les siens avec trois sacs de farine, sous la neige');
      return [
        `La neige a fermé le chemin ${ofPost(o)} pendant sept semaines. ${p.names[who]} a coupé le pain en parts si minces que l’on voyait à travers. Au dégel, ${the(T)} monte chercher des morts, et trouve ${o.men.length} personnes très maigres, qui jouent aux osselets.`,
        `On ne voit plus que le haut ${ofPost(o)}. Pour sortir, on passe par la fenêtre du deuxième. ${p.names[who]} raconte la même histoire chaque soir, en changeant la fin, et quand ${the(T)} arrive avec des pelles, on lui demande d’attendre un peu.`,
      ];
    },
  },
  oies: {
    name: 'Des oies sur l’écran', ranks: [4, 4], before: 'face', weight: 2,
    act: (c) => {
      const { p, o, T, O, who } = c, calm = p.caution[who] > 0.35;
      if (calm) {
        honor(p, who, 0.9, `a gardé son sang-froid ${atPost(o)}`);
        warm(c, 0.05, -0.05);
        return [
          `Quarante points verts viennent de chez ${the(O)}, droit sur la ville. Le règlement dit d’appuyer. ${p.names[who]}, seul${e(p, who)} ${atPost(o)}, trouve qu’ils volent bien lentement, et se ressert du café. C’étaient des oies. Le lendemain, chez ${the(T)}, on déplace le bouton.`,
          `L’écran ${ofPost(o)} annonce la fin du monde à trois heures douze. ${p.names[who]} le regarde dans les yeux et dit : « Non. » À trois heures vingt, il n’y a plus rien sur l’écran. Des oies, ou le soleil. ${cap(the(T))} l’apprendra bien plus tard, et aura froid dans le dos.`,
        ];
      }
      warm(c, -0.12, 0.12);
      return [
        `Quarante points verts viennent de chez ${the(O)}. ${p.names[who]} donne l’alerte, et ${the(T)} fait décoller tout ce qui vole. Ils trouvent des oies, très surprises. En face, on a vu décoller les avions, et l’on ne trouve pas cela drôle.`,
        `Une panne de deux minutes, ${atPost(o)}, et ${p.names[who]} croit voir cent avions de ${the(O)}. On réveille les ministres de ${the(T)}, dont un en pyjama à pois. L’affaire finit dans les journaux des deux côtés, surtout le pyjama.`,
      ];
    },
  },
  partie: {
    name: 'Une partie qui n’en finit pas', ranks: [2, 4], before: 'face', weight: 1,
    act: (c) => {
      const { p, o, T, O, who } = c, y = across(c, (i) => p.curiosity[i] > 0.4);
      if (y < 0 || atWar(T, O)) return null;
      warm(c, 0.08, -0.05);
      const wire = bygone(T) && bygone(O);
      return wire ? [
        `Un appel par nuit, un seul coup par appel. ${p.names[who]}, ${atPost(o)}, joue aux échecs avec ${p.names[y]}, de ${the(O)}, sur la ligne réservée aux déclarations de guerre. La partie dure deux ans. ${cap(the(T))} perd un fou, et personne d’autre.`,
        `Les écoutes de ${the(T)} ont trouvé un code : « cavalier, f6 ». On y met les meilleurs savants. C’est ${p.names[who]}, ${atPost(o)}, qui joue avec ${p.names[y]}, de ${the(O)}, et qui est en train de perdre.`,
      ] : [
        `Un trait à la craie sur la barrière, et deux tabourets. ${p.names[who]} et ${p.names[y]}, de ${the(O)}, jouent aux dames par-dessus la frontière, ${atPost(o)}. Quand un inspecteur passe, chacun regarde l’autre très méchamment.`,
        `${cap(atPost(o))}, un boulet a servi de boule. En face, on a répondu avec un autre. ${p.names[who]}, pour ${the(T)}, et ${p.names[y]}, pour ${the(O)}, en sont à quatre cent douze parties, et l’on n’a toujours pas trouvé qui balaiera la route.`,
      ];
    },
  },
  sardines: {
    name: 'Le banc du siècle', ranks: [0, 3], before: 'cote', weight: 1.6,
    act: (c) => {
      const { p, o, T, who } = c;
      T.store += 1.2 * Math.min(T.population, 400);
      honor(p, who, 0.12, `a fait nourrir les siens tout un mois, d’un seul cri ${atPost(o)}`);
      return [
        `« La mer bout ! » crie ${p.names[who]} ${atPost(o)}. Elle ne bout pas : ce sont des sardines, une île de sardines. ${cap(the(T))} sort tous ses bateaux, puis ses baignoires. Il y en aura au petit déjeuner pendant un mois.`,
        `${p.names[who]} a tourné si vite les bras ${atPost(o)} que l’on a cru à des pirates. Les pêcheurs de ${the(T)} rentrent avec de l’eau au ras du bord, et les chats de toute la côte ont déménagé.`,
      ];
    },
  },
  naufrage: {
    name: 'Ceux que la mer a rendus', ranks: [0, 4], before: 'cote', weight: 1,
    act: (c) => {
      const { p, o, T, who, tick, rng } = c, list = p.tribes.filter((t) => t !== T && t.population > 30 && t.ships >= 1 && t.harbour >= 0 && T.relations[t.id] !== undefined && !atWar(T, t));
      if (!list.length) return null;
      const X = list[rng.int(list.length)], n = 2 + rng.int(6);
      X.ships = Math.max(0, X.ships - 1);
      remember(X, T, 'bonte', 0.4, 'ils ont sorti nos marins de l’eau', tick, 1);
      X.relations[T.id] = Math.min(1, (X.relations[T.id] ?? 0) + 0.1);
      honor(p, who, 0.35, `a sorti ${n} marins de l’eau, une nuit de tempête, comme on soigne les siens`);
      return [
        `Une lanterne qui danse où il ne devrait pas y en avoir. ${p.names[who]} réveille tout le monde ${atPost(o)}, puis entre dans l’eau, attaché${e(p, who)} à une corde. On en ramène ${n}, des marins de ${the(X)}, bleus et vivants. ${cap(the(T))} leur donne des couvertures, et n’en revoit aucune.`,
        `Un navire de ${the(X)} s’ouvre en deux sous les yeux ${ofPost(o)}. ${cap(the(T))} fait une chaîne dans les vagues, de la plage à l’épave. ${n} marins, un perroquet. ${p.names[who]} garde le perroquet, qui ne parle qu’en jurons étrangers.`,
      ];
    },
  },
  sirene: {
    name: 'Ce que l’on a vu dans les rochers', ranks: [0, 2], before: 'cote', weight: 0.7,
    act: (c) => {
      const { p, o, T, who } = c;
      honor(p, who, 0.12, `a vu une sirène ${atPost(o)}, en faisant rire toute la côte`);
      return [
        `${p.names[who]} jure avoir vu une dame à queue de poisson sous ${nameOf(o)}. Tout ${the(T)} vient regarder. C’est un phoque, mais assez élégant.`.replace('Tout la tribu', 'Toute la tribu'),
        `Quelque chose chante la nuit, au pied ${ofPost(o)}. Les gardes de ${the(T)} se bouchent les oreilles avec de la cire. ${p.names[who]} descend voir : c’est le vent dans une bouteille. On garde la bouteille.`,
      ];
    },
  },
  brigand: {
    name: 'La route est à nous', ranks: [0, 3], before: 'route', weight: 1.6,
    act: (c) => {
      const { p, o, T, who } = c, one = T.outlaws[T.outlaws.length - 1] ?? -1;
      if (one < 0 || T.outlaws.length < 3) return null;
      T.outlaws = T.outlaws.filter((i) => i !== one);
      T.grudge = Math.max(0, T.grudge - 0.02);
      honor(p, who, 0.15, `a arrêté un brigand ${atPost(o)}`);
      return [
        `Un moine très barbu demande à passer ${atPost(o)}. ${p.names[who]} tire sur la barbe : c’est ${p.names[one]}, de la bande de la forêt. ${cap(the(T))} lui donne à choisir entre la corde et le curage des fossés. Les fossés n’ont jamais été aussi propres.`,
        `On cherchait ${p.names[one]} depuis des années. ${p.names[who]} l’a trouvé${e(p, one)} sous le plancher ${ofPost(o)}, où ${p.sex[one] ? 'il' : 'elle'} dormait tous les soirs, parce qu’il y faisait chaud. Chez ${the(T)}, on en rit encore, sauf les gardes.`,
      ];
    },
  },
  marchand: {
    name: 'Une nuit chez les gardes', ranks: [0, 3], before: 'route', weight: 1,
    act: (c) => {
      const { p, o, T, who } = c;
      T.silver += 0.05 * T.population;
      return [
        `Il pleut, la nuit tombe, et un marchand frappe ${atPost(o)}. ${p.names[who]} lui vend une place sur la paille et une soupe. La semaine suivante, ils sont six. ${cap(the(T))} découvre que sa tour est aussi une auberge, et demande sa part.`.replace('sa tour est', o.rank === 1 ? 'sa tour est' : 'son poste est'),
        `Les marchands ont pris l’habitude de laisser un petit quelque chose ${atPost(o)}, « pour la soupe ». ${p.names[who]} inscrit tout dans un cahier. C’est ${the(T)} qui a acheté le cahier, et qui le relit.`,
      ];
    },
  },
};

/** Tous les cinq jours : arrive-t-il quelque chose quelque part ? */
export function scene(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const B = p.borders;
  if (tick - B.told < HUSH) return;
  const list = B.list.filter((o) => awake(o) && o.foe < 0 && tick - o.last > REST && tick - o.began > 0.5 * YEAR && (o.over < 0 || p.tribes[o.over].population > 0) && dist(p.x[o.men[0]], p.y[o.men[0]], o.x, o.y, world.width) < 0.6);
  if (!list.length || !rng.chance(0.05 + 0.02 * list.length)) return;
  play(p, list[rng.int(list.length)], world, rng, chronicle, tick);
}
export function play(p: People, o: Post, world: World, rng: Rng, chronicle: Chronicle, tick: number, only?: SceneId): boolean {
  const T = p.tribes[o.tribe], c: Night = { p, world, o, T, O: p.tribes[o.over] ?? T, who: o.men[0], tick, rng };
  const recent = o.past.filter((n) => n.what === 'scene').map((n) => n.n), front = (id: SceneId) => SCENES[id].before === undefined || (SCENES[id].before === 'face' ? o.over >= 0 : o.why === SCENES[id].before), left = SCENE_IDS.filter((id) => (only ? id === only : front(id) && o.rank >= SCENES[id].ranks[0] && o.rank <= SCENES[id].ranks[1] && !recent.includes(SCENE_IDS.indexOf(id))));
  for (let n = 0; n < 5 && left.length; n++) {
    let u = rng.next() * left.reduce((s, id) => s + SCENES[id].weight, 0);
    const [id] = left.splice(Math.max(0, left.findIndex((k) => (u -= SCENES[k].weight) <= 0)), 1), ways = SCENES[id].act(c);
    if (!ways) continue;
    o.last = tick;
    if (id !== 'foudre') note(o, 'scene', tick, o.over, SCENE_IDS.indexOf(id));
    if (!worthTelling(p, T)) return true;
    p.borders.told = tick;
    chronicle.add(tick, anew(p, `tour-${id}`, ways), T.id);
    return true;
  }
  return false;
}
export const sceneName = (n: number) => SCENES[SCENE_IDS[n]]?.name ?? '';
