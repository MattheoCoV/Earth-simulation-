import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { anew } from '../events/news';
import { rivalry } from '../modern/concert';
import { atWar } from '../society/diplomacy';
import { honor } from '../society/prestige';
import { moveHome } from '../society/realm';
import { between } from '../society/rivals';
import { de, siteAway } from './ground';
import { MODULES } from './modules';
import { above, helped, him } from './life';
import { count, lift, note, openBases, siteOf, spell, yieldOf, type Base, type Hand } from './state';

/**
 * Ce qui arrive dans une maison où l'on ne peut pas ouvrir la fenêtre.
 *
 * Chaque ligne du tableau est une petite histoire, avec ce qu'elle change pour de vrai, là-haut ou en bas.
 * En ajouter une : son nom dans MOON_SCENE_IDS, et sa ligne ici. tests/moon.test.ts les joue toutes.
 */
export const MOON_SCENE_IDS = ['trou', 'nuit', 'lettre', 'match', 'trait', 'guerre', 'genoux', 'caillou', 'battement', 'pate', 'chat', 'anneau', 'poussiere', 'greve', 'noces', 'photo', 'pommier', 'faux'] as const;
export type MoonSceneId = (typeof MOON_SCENE_IDS)[number];

export interface Evening {
  p: People;
  b: Base;
  T: Tribe;
  /** La base d'à côté, si elle est à quelqu'un d'autre, et sa ville (sinon la même). */
  o: Base | null;
  O: Tribe;
  /** Quelqu'un d'ici (un adulte), et quelqu'un de là-bas (-1 : personne). */
  who: number;
  other: number;
  rng: Rng;
  tick: number;
}
interface Scene {
  /** Dans l'histoire de la base. */
  name: string;
  weight: number;
  /** Une seule fois sur toute la Lune. */
  once?: boolean;
  sign?: string;
  act: (c: Evening) => string[] | null;
}
const YEAR = 360 * 24;
const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const q = (b: Base) => `« ${b.name} »`;
function warm(c: Evening, v: number, heat = 0): void {
  const { p, T, O } = c;
  if (T === O) return;
  for (const [X, Y] of [[T, O], [O, T]]) X.relations[Y.id] = Math.max(-1, Math.min(1, (X.relations[Y.id] ?? 0) + v));
  for (const r of [between(p, T, O), rivalry(p, T, O)]) if (r) r.heat = Math.max(0, Math.min(1, r.heat + heat));
}
const adults = (b: Base): Hand[] => b.crew.filter((h) => h.role !== 'enfant');

export const MOON_SCENES: Record<MoonSceneId, Scene> = {
  trou: {
    name: 'Une pierre du ciel traverse le toit', weight: 1.1, sign: 'triangle-alert',
    act: ({ p, b, T, who, rng }) => {
      if (rng.chance(1 - 1 / yieldOf(p, b, 'abri'))) return null;
      b.water *= 0.7;
      b.food *= 0.85;
      p.health[who] = Math.max(0.35, p.health[who] - 0.2);
      return [
        `Une pierre grosse comme un pois traverse le toit de ${q(b)} à la vitesse d’un obus. ${p.names[who]} met le pouce sur le trou, et attend que quelqu’un trouve le ruban adhésif. Il était rangé à sa place : cela prend quarante minutes.`,
        `Un petit bruit, puis un sifflement, puis toutes les feuilles de papier qui se mettent à voler dans la même direction. À ${q(b)}, ${p.names[who]} suit les feuilles, trouve le trou, et s’assoit dessus. ${cap(the(T))} reçoit un rapport très court.`,
      ];
    },
  },
  nuit: {
    name: 'Les batteries lâchent, la deuxième nuit', weight: 1.2, sign: 'moon',
    act: (c) => {
      const { p, b, T, o, O, who, other, tick, rng } = c;
      if (count(b, 'pile') || count(b, 'panneaux') > 2 || yieldOf(p, b, 'soleil') > 2 || rng.chance(0.4)) return null;
      b.dark = tick + 14 * 24;
      if (!o || other < 0) {
        b.food *= 0.8;
        return [
          `La nuit tombe sur ${q(b)}, pour quatorze jours, et les batteries lâchent le deuxième. On dort à ${spell(b.crew.length)} dans une cabine faite pour ${b.crew.length > 2 ? 'deux' : 'un'}, avec les bottes. Quand le soleil revient enfin, ${p.names[who]} pleure, et dit que c’est la poussière.`,
        ];
      }
      helped(p, b, o, tick);
      honor(p, other, 0.7, 'a sauvé une base de la Lune, la nuit');
      note(o, 'secours', tick, `${p.names[other]} roule toute la nuit jusqu’à ${q(b)}`);
      const foes = atWar(T, O) || (T.relations[O.id] ?? 0) < 0.1;
      return foes ? [
        `Les batteries de ${q(b)} lâchent au début de la nuit, qui dure quatorze jours. ${cap(the(T))} et ${the(O)} ne se parlent plus depuis longtemps. ${p.names[other]} roule quand même jusqu’au matin, tous phares allumés, avec des câbles, du chocolat, et aucune question.`,
        `Plus de courant à ${q(b)}, et treize nuits d’affilée devant soi. Le seul rover assez proche est celui de ${the(O)}. En bas, les ministres se demandent s’il faut demander. En haut, ${p.names[other]} est déjà parti${him(p, other, '', 'e')}.`,
      ] : [
        `Le froid entre à ${q(b)} par les murs, et l’aiguille des batteries ne bouge plus. Vers minuit, si ce mot veut encore dire quelque chose, deux phares : ${p.names[other]}, de ${the(O)}, a traversé ${p.moon.names[o.site]} avec un groupe électrogène et une soupe.`,
        `« Vous avez du sucre ? » C’est par cette phrase que ${p.names[who]} a appelé la base de ${the(O)}, parce qu’il est difficile de dire que l’on a peur du noir. ${p.names[other]} a compris, et a pris les câbles.`,
      ];
    },
  },
  lettre: {
    name: 'Une lettre est lue à l’école d’en bas', weight: 1, sign: 'feather',
    act: ({ p, b, T, who }) => {
      let n = 0;
      for (const i of p.members[T.id] ?? []) if (n < 25 && p.alive[i] && p.age[i] >= 7 && p.age[i] < 13) (n++, (p.curiosity[i] = Math.min(1, p.curiosity[i] + 0.08)));
      if (!n) return null;
      return [
        `On lit à l’école une lettre de ${p.names[who]}, écrite à ${q(b)}. « Ici, on ne casse jamais rien : tout ce qui tombe met si longtemps qu’on a le temps de le rattraper. » Chez ${the(T)}, ce soir-là, il y a beaucoup de vaisselle par terre.`,
        `« Chers enfants, vous me demandez si la Lune est loin. C’est juste au bout du couloir, mais le couloir est long. » La lettre de ${p.names[who]} fait le tour des écoles de ${the(T)}, et revient avec quatre cents dessins de fusées.`,
        `Une classe de ${the(T)} a demandé à ${p.names[who]} ce que l’on voit de ${q(b)}. Réponse : « Vous. » La maîtresse a dû s’asseoir.`,
      ];
    },
  },
  match: {
    name: 'Un match de ballon entre deux bases', weight: 1, sign: 'trophy',
    act: (c) => {
      const { p, b, o, O, T, who } = c;
      if (!o || adults(b).length < 4 || adults(o).length < 4 || atWar(T, O)) return null;
      warm(c, 0.1, -0.08);
      return [
        `Premier match de la saison entre ${q(b)} et ${q(o)}, en combinaison, sur un terrain grand comme une ville. À la dixième minute, ${p.names[who]} tape de toutes ses forces. On attend que le ballon redescende pour siffler la mi-temps.`,
        `${cap(the(T))} et ${the(O)} jouent au ballon sur la Lune. Score final : un gardien retrouvé derrière une colline, et deux ballons partis pour toujours. Tout le monde se dit vainqueur, et personne n’a la preuve du contraire.`,
      ];
    },
  },
  trait: {
    name: 'Un trait dans la poussière', weight: 1, sign: 'swords',
    act: (c) => {
      const { p, b, o, O, T, who, other } = c;
      if (!o || other < 0 || p.moon.pact >= 0 || ((T.relations[O.id] ?? 0) > 0.35 && !(between(p, T, O)?.heat || rivalry(p, T, O)?.heat))) return null;
      warm(c, -0.08, 0.06);
      return [
        `Quelqu’un de ${the(O)} a tracé un trait dans la poussière, du bout de la botte, entre ${q(o)} et ${q(b)}. Sans vent, il sera encore là dans un million d’années. ${p.names[who]} le regarde longtemps, puis dessine une marelle de l’autre côté.`,
        `On se dispute une colline. Elle n’a ni eau, ni métal, ni vue. Mais ${p.names[other]} y a planté un piquet pour ${the(O)}, et ${p.names[who]} en a planté un autre, plus haut, pour ${the(T)}. À la fin de la semaine, il y a plus de piquets que de colline.`,
      ];
    },
  },
  guerre: {
    name: 'En bas, c’est la guerre ; en haut, on dîne', weight: 6, sign: 'handshake',
    act: (c) => {
      const { p, o, O, T, who } = c;
      if (!o || !atWar(T, O)) return null;
      warm(c, 0.18);
      T.grudge = Math.min(1, T.grudge + 0.03);
      O.grudge = Math.min(1, O.grudge + 0.03);
      return [
        `En bas, ${the(T)} et ${the(O)} sont en guerre. En haut, chacun a reçu l’ordre de ne plus parler à l’autre. On en a discuté tous ensemble, en dînant. ${p.names[who]} a répondu à la Terre que la liaison était très mauvaise.`,
        `« Rompez tout contact avec ${q(o)}. » ${p.names[who]} lit le message à voix haute, dans la cuisine de ${q(o)}, justement. Quelqu’un ouvre une boîte de pêches. D’ici, dit-on, on ne voit pas la frontière, et l’on a bien cherché.`,
      ];
    },
  },
  genoux: {
    name: 'Quelqu’un défait son sac', weight: 0.8, sign: 'heart',
    act: ({ p, b, T, rng }) => {
      const old = b.crew.filter((h) => !h.stay && p.age[h.who] > 46);
      if (!old.length || !count(b, 'serre')) return null;
      const h = old[rng.int(old.length)], i = h.who;
      h.stay = true;
      p.health[i] = 1;
      return [
        `${p.names[i]}, ${Math.floor(p.age[i])} ans, devait rentrer ce mois-ci chez ${the(T)}. Mais ici, on pèse six fois moins, et ses genoux ne lui font plus mal. ${him(p, i, 'Il', 'Elle')} a monté l’escalier de ${q(b)} en courant, deux fois, pour vérifier, puis a défait son sac.`,
        `La fusée attend. ${p.names[i]} aussi, assis${him(p, i, '', 'e')} sur sa valise, dans la serre de ${q(b)}. « J’ai semé des haricots, dit-${him(p, i, 'il', 'elle')}. On ne part pas quand on a semé des haricots. » La fusée rentre chez ${the(T)} avec un siège vide.`,
      ];
    },
  },
  caillou: {
    name: 'Une pierre verte', weight: 0.8, sign: 'gem',
    act: ({ p, b, T, who }) => {
      const gift = 0.3 * T.population;
      T.silver += gift;
      T.modern.done += 12;
      for (const o of p.tribes) if (o !== T && o.modern.open && o.population > 0 && T.relations[o.id] !== undefined && !atWar(T, o)) o.relations[T.id] = Math.min(1, (o.relations[T.id] ?? 0) + 0.03);
      return [
        `Tout est gris, depuis le début. Et puis ${p.names[who]} retourne une pierre, près de ${q(b)}, et elle est verte. Elle est plus vieille que la mer. Tous les musées du monde la veulent : ${the(T)} la prête, un mois à chacun, avec des gants.`,
        `${p.names[who]} rapporte à ${q(b)} un caillou ${de('le cratère')} d’à côté : une goutte de verre orange, tombée d’un volcan éteint avant les premiers poissons. ${cap(the(T))} l’expose sous une lampe, et la queue fait le tour du musée.`,
      ];
    },
  },
  battement: {
    name: 'Un battement dans le ciel', weight: 3, once: true, sign: 'telescope',
    act: ({ p, b, T, who }) => {
      if (!count(b, 'oreille')) return null;
      T.modern.done += 60;
      honor(p, who, 1, 'a entendu une étoile battre');
      return [
        `La grande oreille de ${q(b)} entend quelque chose. Un battement, toutes les une virgule trois seconde, sans jamais se tromper. On réveille tout le monde, on pleure, on se tait. C’est une étoile morte qui tourne sur elle-même. ${p.names[who]} dit n’être pas déçu${him(p, who, '', 'e')}, et remet le casque.`,
      ];
    },
  },
  pate: {
    name: 'Le pain touche le plafond', weight: 0.8, sign: 'wheat',
    act: ({ p, b, who }) => {
      if (!count(b, 'serre')) return null;
      for (const h of b.crew) p.health[h.who] = Math.min(1, p.health[h.who] + 0.1);
      return [
        `${p.names[who]} fait du pain à ${q(b)} avec le premier blé de la serre. La pâte pèse six fois moins, et ne sait plus quand s’arrêter : elle double, triple, soulève le torchon et touche le plafond. On la coupe à l’échelle. Il en reste pour la semaine.`,
        `On fête à ${q(b)} l’anniversaire de ${p.names[who]}. Les bougies refusent de brûler en pointe et font de petites boules bleues. Il faut souffler très doucement, sinon le gâteau s’en va.`,
      ];
    },
  },
  chat: {
    name: 'Le chat était dans la soute', weight: 1.4, once: true, sign: 'paw-print',
    act: ({ p, b, T, who }) => {
      for (const h of b.crew) p.sociability[h.who] = Math.min(1, p.sociability[h.who] + 0.05);
      return [
        `On cherchait depuis trois jours d’où venait ce bruit dans la soute. C’est le chat de ${p.names[who]}, qui a fait tout le voyage dans une botte. ${cap(q(b))} passe au vote : il reste. Il traverse maintenant le réfectoire d’un seul bond, sans jamais toucher le sol, et ${the(T)} imprime un timbre.`,
      ];
    },
  },
  anneau: {
    name: 'La Terre éteint le soleil', weight: 0.7, sign: 'globe',
    act: ({ p, b, T, who }) => {
      T.grudge *= 0.9;
      return [
        `Sur Terre, on regarde la Lune devenir rouge. À ${q(b)}, c’est la Terre qui passe devant le soleil. Tout autour d’elle s’allume un anneau mince : tous les couchers de soleil du monde, en même temps. ${p.names[who]} avait préparé une phrase pour ${the(T)}, et ne l’a pas dite.`,
      ];
    },
  },
  poussiere: {
    name: 'La poussière gagne', weight: 1, sign: 'wind',
    act: ({ p, b, who, rng }) => {
      const parts = b.parts.filter((x) => x.built >= 1 && (x.id === 'mine' || x.id === 'moisson' || x.id === 'catapulte' || x.id === 'panneaux'));
      if (!parts.length) return null;
      const x = parts[rng.int(parts.length)];
      x.built = 0.7;
      const one = MODULES[x.id].names[0];
      return [
        `La poussière de la Lune n’a jamais connu la pluie : chaque grain coupe comme du verre, et elle entre partout. À ${q(b)}, elle a arrêté ${one}. ${p.names[who]} démonte tout, et nettoie à la brosse à dents. La sienne.`,
        `Un grincement, une odeur de poudre brûlée, puis rien : ${one} de ${q(b)} ne marche plus. ${p.names[who]} en sort un plein seau de poussière grise, fine comme de la farine, et une moufle que l’on cherchait depuis l’hiver.`,
      ];
    },
  },
  greve: {
    name: 'On retourne la caméra vers le mur', weight: 4, sign: 'flag',
    act: ({ p, b, T, who, tick }) => {
      const late = b.crew.filter((h) => !h.stay && tick - h.since > 2.1 * YEAR);
      if (late.length < 2) return null;
      T.silver = Math.max(0, T.silver - 0.1 * T.population);
      b.food += 10;
      for (const h of late) h.since -= YEAR;
      return [
        `On leur avait dit un an. Cela fait plus de deux. À ${q(b)}, on a posé les outils, et retourné la caméra vers le mur. ${p.names[who]} lit une seule revendication : du fromage, et une date. ${cap(the(T))} envoie les deux.`,
      ];
    },
  },
  noces: {
    name: 'Un mariage à mi-chemin', weight: 1.6, sign: 'heart',
    act: (c) => {
      const { p, b, o, O, T, tick } = c;
      if (!o || T === O || atWar(T, O)) return null;
      const free = (x: Base) => adults(x).filter((h) => p.partner[h.who] < 0 && p.age[h.who] < 50);
      for (const x of free(b)) for (const y of free(o)) {
        if (p.sex[x.who] === p.sex[y.who] || Math.abs(p.age[x.who] - p.age[y.who]) > 12) continue;
        p.partner[x.who] = y.who;
        p.partner[y.who] = x.who;
        // On s'installe chez qui a le pommier.
        const [from, to, h, F, G] = count(o, 'coupole') && !count(b, 'coupole') ? [b, o, x, T, O] : [o, b, y, O, T];
        from.crew = from.crew.filter((z) => z !== h);
        F.modern.aloft = F.modern.aloft.filter((z) => z !== h.who);
        moveHome(p, h.who, F, G);
        lift(p, G, h.who);
        to.crew.push({ who: h.who, role: h.role, since: tick, stay: true });
        warm(c, 0.14, -0.1);
        return [
          `${p.names[x.who]}, de ${q(b)}, épouse ${p.names[y.who]}, de ${q(o)}. La cérémonie a lieu à mi-chemin, en plein soleil et en combinaison. Au moment du baiser, on cogne les casques, et toute la radio l’entend. ${cap(the(T))} et ${the(O)} envoient chacune une cloche, qui ne sonne pas.`,
          `Il allait trop souvent emprunter une clé de douze à la base d’à côté. ${p.names[x.who]} et ${p.names[y.who]} se marient, et c’est la première noce entre ${the(T)} et ${the(O)} où personne ne peut jeter de riz : il ne retomberait pas avant le dessert.`,
        ];
      }
      return null;
    },
  },
  photo: {
    name: 'Une photo de la Terre entière', weight: 2.4, once: true, sign: 'globe',
    act: ({ p, b, T, who }) => {
      for (const t of p.tribes) if (t.population > 0) t.grudge *= 0.85;
      honor(p, who, 0.8, 'a photographié la Terre depuis la Lune');
      return [
        `${p.names[who]} tourne l’appareil dans l’autre sens, pour finir la pellicule. Sur la photo, prise de ${q(b)}, il y a une bille bleue, toute seule, et tous les gens qui ont jamais vécu, sauf ${spell(b.crew.length)}. ${cap(the(T))} l’affiche à la mairie. Tout le monde y cherche sa maison, et personne ne la trouve.`,
      ];
    },
  },
  pommier: {
    name: 'La première pomme', weight: 2.6, once: true, sign: 'leaf',
    act: ({ p, b, T, who, tick }) => {
      if (!b.parts.some((x) => x.id === 'coupole' && x.built >= 1 && tick - x.at > 2 * YEAR)) return null;
      return [
        `Le pommier de ${q(b)} a donné une pomme. Une seule. On s’assoit tous dessous, exprès, pour la regarder tomber. Elle met si longtemps que ${p.names[who]} a le temps de tendre la main, de changer d’avis, et de la laisser toucher l’herbe. ${cap(the(T))} replante le pépin.`,
      ];
    },
  },
  faux: {
    name: 'Des gens d’en bas n’y croient pas', weight: 0.8, sign: 'eye',
    act: ({ p, b, T, who }) => [
      `Une gazette de ${the(T)} l’affirme : ${q(b)} n’existe pas, tout est filmé dans un hangar. ${p.names[who]} répond en direct, lâche un marteau et une plume, et les regarde toucher le sol ensemble. Le lendemain, la gazette demande où est ce hangar sans air.`,
      `Un monsieur de ${the(T)} écrit chaque semaine à ${q(b)} pour dire que la Lune est plate. ${p.names[who]} lui a envoyé une photo du bord, avec une flèche. Il a répondu que la flèche était très bien dessinée.`,
    ],
  },
};
export const sceneName = (id: MoonSceneId) => MOON_SCENES[id].name;

/** Une petite histoire à la fois : par base, et pour toute la Lune. */
const REST = 1.6 * YEAR, HUSH = 0.42 * YEAR;
export function moonScenes(p: People, b: Base, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = p.moon;
  if (tick - b.told < REST || tick - m.last < HUSH || !rng.chance(0.3)) return;
  playMoon(p, b, rng, chronicle, tick);
}
/** Joue une histoire ici, ce soir (`only` : celle-là, pour les essais). Rend son nom, ou rien. */
export function playMoon(p: People, b: Base, rng: Rng, chronicle: Chronicle, tick: number, only?: MoonSceneId): MoonSceneId | '' {
  const m = p.moon, T = p.tribes[b.tribe], hands = adults(b);
  if (!hands.length) return '';
  const o = openBases(p).filter((x) => x.tribe !== b.tribe && adults(x).length).sort((x, y) => siteAway(siteOf(p, b), siteOf(p, x)) - siteAway(siteOf(p, b), siteOf(p, y)))[0] ?? null;
  const c: Evening = { p, b, T, o, O: o ? p.tribes[o.tribe] : T, who: hands[rng.int(hands.length)].who, other: o ? adults(o)[rng.int(adults(o).length)].who : -1, rng, tick };
  const bag = only ? [only] : MOON_SCENE_IDS.filter((id) => !(MOON_SCENES[id].once && m.told[id]) && tick - (m.told[`${id}:${b.id}`] ?? -1e9) > 9 * YEAR && tick - (m.told[id] ?? -1e9) > 2.5 * YEAR);
  while (bag.length) {
    let at = rng.next() * bag.reduce((s, id) => s + MOON_SCENES[id].weight, 0), k = 0;
    while (k < bag.length - 1 && (at -= MOON_SCENES[bag[k]].weight) > 0) k++;
    const id = bag.splice(k, 1)[0], s = MOON_SCENES[id], ways = s.act(c);
    if (!ways) continue;
    b.told = m.last = tick;
    m.told[id] = m.told[`${id}:${b.id}`] = tick;
    note(b, 'scene', tick, s.name);
    chronicle.add(tick, anew(p, `lune-${id}`, ways), T.id, above(c.who, b.id, s.sign ?? 'moon'));
    return id;
  }
  return '';
}

/** Une fois par mois, tous ensemble : un traité, puis, un jour, une seule mairie. */
export function togetherness(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = p.moon, open = openBases(p), towns = [...new Set(open.map((b) => b.tribe))].map((k) => p.tribes[k]);
  if (towns.length < 2) return;
  if (m.pact < 0) {
    // On signe après avoir eu peur ensemble, ou parce qu'un Conseil des nations sait déjà écrire ce genre de papier.
    if (!rng.chance((m.told.secours ? 0.06 : 0.008) + (p.nations >= 0 ? 0.012 : 0))) return;
    const b = open.reduce((x, y) => (y.crew.length > x.crew.length ? y : x)), who = adults(b)[0]?.who;
    if (who === undefined) return;
    m.pact = tick;
    for (const x of open) note(x, 'traite', tick, 'On signe : la Lune n’est à personne');
    const names = towns.slice(0, 5).map(the);
    chronicle.add(tick, `${cap(names.slice(0, -1).join(', '))} et ${names[names.length - 1]} signent un traité de onze lignes, à « ${b.name} », parce que c’est à mi-chemin de tout le monde. La Lune n’est à personne. On n’y monte pas d’arme. Et celui qui manque d’air frappe à la porte la plus proche. On a signé avec des gants, et cela se voit.`, b.tribe, above(who, b.id, 'handshake', 11));
    return;
  }
  // Ce que l'on se promet là-haut finit par compter en bas.
  for (const A of towns) for (const B of towns) if (A !== B && !atWar(A, B)) A.relations[B.id] = Math.min(1, (A.relations[B.id] ?? 0) + (m.town ? 0.005 : 0.002));
  if (m.town) return;
  const folk = open.reduce((n, b) => n + b.crew.length, 0), heart = open.filter((b) => count(b, 'coupole')).sort((x, y) => y.crew.length - x.crew.length)[0];
  if (folk < 48 || !heart || tick - m.pact < 2 * YEAR || !rng.chance(0.06)) return;
  const old = adults(heart).filter((h) => h.stay && p.age[h.who] >= 30), mayor = (old.length ? old : adults(heart)).reduce((x, y) => (p.prestige[y.who] + p.sociability[y.who] > p.prestige[x.who] + p.sociability[x.who] ? y : x)).who;
  const name = TOWN[rng.int(TOWN.length)];
  m.town = { name, since: tick, mayor };
  for (const x of open) note(x, 'mairie', tick, `Toutes les bases ne font plus qu’une ville : ${name}`);
  honor(p, mayor, 2, 'a mis toute la Lune d’accord');
  chronicle.add(tick, `Cela a commencé par une question bête : qui appelle-t-on quand le toit d’un autre fuit ? Ils sont ${folk}, venus de ${spell(towns.length)} villes qui ne se sont pas toujours aimées, à voter à main levée sous la coupole de « ${heart.name} ». Il n’y a plus qu’une mairie sur la Lune, et une seule ville : ${name}. ${p.names[mayor]} en est maire, et demande d’abord que l’on mette toutes les montres à la même heure.`, heart.tribe, above(mayor, heart.id, 'landmark', 13));
}
const TOWN = ['Claire-Terre', 'Port-Silence', 'La Commune du Clair', 'Bourg-la-Lune', 'Villeneuve-d’en-Haut'];
