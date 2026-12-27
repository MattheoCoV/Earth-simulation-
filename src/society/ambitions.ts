import { FireFirst, dist, type People, type Tribe } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import { AGES } from '../mind/inventions';
import { FEATS } from '../modern/feats';
import { bygone, openTown, useOf } from '../modern/state';
import { basesOf, spell } from '../moon/state';
import { marvelsOf } from '../modern/wonders';
import { atPlace } from '../veins/kinds';
import { RATION } from './ration';
import { isVillage } from './cohesion';
import { renownOf } from './figures';
import { rivalOf } from './rivals';
import { LAUREL_IDS, LAURELS, holds } from './laurels';
import { monumentsOf } from './monuments';
import { vassalsOf } from './realm';
import { coloniesOf } from './seafaring';

/**
 * Les ambitions que l'on peut nourrir pour son peuple (voir chosen.ts).
 *
 * Une ambition ne change rien au monde : c'est une chose que l'on espère, et que l'on regarde arriver ou non. Elle n'est proposée que si
 * elle a un sens ce jour-là (on ne rêve pas de rails avant la vapeur, ni de paix quand personne ne se bat).
 * En ajouter une : une ligne de ce tableau.
 */
export type AmbitionKind = 'vivre' | 'richesse' | 'force' | 'savoir' | 'monde';
/** Ce que l'on vise : `of` dit qui ou quoi (une tribu, un gisement, un âge, une couronne), `from` d'où l'on part, `to` où l'on veut aller. */
export interface Aimed {
  of: number;
  from: number;
  to: number;
}
export interface Ambition {
  kind: AmbitionKind;
  icon: string;
  /** Combien d'années on se donne, et le souffle que l'on y gagne. */
  years: number;
  breath: number;
  title: (p: People, t: Tribe, a: Aimed) => string;
  /** Pourquoi, et comment on verra que c'est fait. */
  about: (p: People, t: Tribe, a: Aimed) => string;
  /** Vaut-elle d'être proposée aujourd'hui ? */
  offer: (p: People, t: Tribe, W: number, tick: number) => Partial<Aimed> | null;
  value: (p: People, t: Tribe, a: Aimed, tick: number) => number;
  /** Ce qui se compte (« habitants »), ou rien quand cela arrive d'un coup. */
  unit?: string;
  /** Elle n'arrivera plus. */
  lost?: (p: People, t: Tribe, a: Aimed) => boolean;
  /** Ce qui change en chemin (une paix qui se brise repart de zéro). */
  tend?: (p: People, t: Tribe, a: Aimed, tick: number) => void;
  /** Ce qu'en dit la chronique le jour où c'est fait. `c` : la ville, ou « la tribu X ». */
  tales: ((c: string, p: People, t: Tribe, a: Aimed) => string)[];
}

const nice = (n: number) => { const s = n < 60 ? 5 : n < 200 ? 10 : n < 1000 ? 50 : 100; return Math.ceil(n / s) * s; };
const flag = (t: Tribe, f: FireFirst) => (t.fireFirsts & f) !== 0;
const alive = (p: People) => p.tribes.filter((o) => o.population > 0);
const friends = (p: People, t: Tribe) => alive(p).filter((o) => o !== t && (t.relations[o.id] ?? 0) >= 0.6).length;
const met = (p: People, t: Tribe) => alive(p).filter((o) => o !== t && t.relations[o.id] !== undefined).length;
const known = (t: Tribe) => (bygone(t) ? Object.keys(t.modern.known).length : t.found.length);
const rails = (p: People, t: Tribe) => p.lines.filter((l) => l.kind === 'rail' && l.built >= 1 && !l.cut && (l.a === t.id || l.b === t.id)).length;
const feats = (p: People, t: Tribe) => p.feats.filter((f) => f.tribe === t.id).length;
/** Ceux qui vivent dans ses bases de la Lune. */
const upThere = (p: People, t: Tribe) => basesOf(p, t).reduce((n, b) => n + b.crew.length, 0);
const sights = (p: People, t: Tribe) => monumentsOf(p, t).filter((m) => m.built >= 1).length;
const oldest = (p: People, but: Tribe) => Math.max(0, ...alive(p).filter((o) => o !== but).map((o) => o.age));
const nameOf = (o: Tribe | undefined) => (o ? o.city || `la tribu ${o.name}` : '');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « la Renaissance », « l'âge du bronze » : le nom de l'âge dans une phrase. */
const era = (k: number) => {
  const n = AGES[k] ?? '', small = `${n.charAt(0).toLowerCase()}${n.slice(1)}`;
  return n === 'Renaissance' ? `la ${n}` : /^Rév/.test(n) ? `la ${small}` : /^Âge/.test(n) ? `l’${small}` : n === 'Antiquité' ? `l’${n}` : /^Siècle/.test(n) ? `le ${small}` : `le ${n}`;
};
/** « au Moyen Âge », « dans l'âge du bronze ». */
const inEra = (k: number) => (era(k).startsWith('le ') ? `au ${era(k).slice(3)}` : `dans ${era(k)}`);

export const AMBITION_IDS = [
  'feu', 'village', 'bouches', 'nom', 'pain', 'rempart', 'amies', 'terres', 'bannieres', 'trouvailles', 'premiere', 'rattraper', 'couronne', 'siecle', 'gisement',
  'mer', 'rails', 'pierres', 'merveille', 'paix', 'victoire', 'liberte', 'coffres', 'ciel', 'exploit', 'genie', 'fille', 'figure', 'rivale', 'lune',
] as const;
export type AmbitionId = (typeof AMBITION_IDS)[number];

export const AMBITIONS: Record<AmbitionId, Ambition> = {
  feu: {
    kind: 'vivre', icon: 'flame', years: 60, breath: 2,
    title: () => 'Garder un feu', about: () => 'La foudre en donne, la pluie en reprend. Il faut le nourrir plusieurs jours de suite.',
    offer: (_, t) => (flag(t, FireFirst.Kept) ? null : { to: 1 }), value: (_, t) => (flag(t, FireFirst.Kept) ? 1 : 0),
    tales: [(c) => `Cette nuit, personne n’a dormi dans le noir chez ${c}. On l’espérait depuis longtemps, sans savoir à qui le demander.`, (c) => `Le feu de ${c} a passé la nuit, puis une autre. Les enfants lui ont donné un nom.`],
  },
  village: {
    kind: 'vivre', icon: 'house', years: 90, breath: 3,
    title: () => 'Cesser de marcher', about: () => 'Des champs, des réserves, et un matin où l’on ne défait pas les tentes. Il faut fonder un village.',
    offer: (_, t) => (flag(t, FireFirst.Kept) && !flag(t, FireFirst.Village) && t.population >= 15 ? { to: 1 } : null), value: (_, t) => (flag(t, FireFirst.Village) ? 1 : 0),
    tales: [(c) => `Le jour du départ, rien n’est prêt, et personne n’en parle. C’est ainsi que ${c} a décidé de rester.`, (c) => `Quelqu’un a planté un arbre devant sa porte. Chez ${c}, on a compris que l’on ne repartirait pas.`],
  },
  bouches: {
    kind: 'vivre', icon: 'users', years: 25, breath: 2, unit: 'habitants',
    title: (_, __, a) => `Atteindre ${a.to.toLocaleString('fr-FR')} habitants`, about: () => 'Des enfants qui grandissent, des familles qui arrivent, et assez de pain pour qu’elles restent.',
    offer: (_, t) => (t.population >= 10 ? { to: nice(t.population * (bygone(t) ? 1.15 : t.population > 400 ? 1.25 : 1.4)) } : null), value: (_, t) => t.population,
    tales: [(c, _, __, a) => `On compte, on recompte, et l’on tombe d’accord : ils sont ${a.to.toLocaleString('fr-FR')} chez ${c}. Le dernier est né ce matin, et ne sait pas pourquoi tout le monde vient le voir.`, (c, _, __, a) => `${a.to.toLocaleString('fr-FR')} habitants chez ${c}. Les vieux disent que l’on ne connaît plus personne, et c’est la première fois qu’ils le disent avec fierté.`],
  },
  nom: {
    kind: 'vivre', icon: 'landmark', years: 50, breath: 3,
    title: () => 'Un nom sur les cartes', about: () => 'Un village a des habitants, une ville a un nom. Il lui faut du monde, des métiers, et de quoi les nourrir.',
    offer: (_, t) => (flag(t, FireFirst.Village) && !t.city && t.population >= 70 ? { to: 1 } : null), value: (_, t) => (t.city ? 1 : 0),
    tales: [(c) => `On ne dit plus « là-bas, au grand village ». On dit ${c}, et les gens savent où c’est.`, (c) => `Un voyageur demande son chemin pour ${c}, sans rien ajouter. Celui qui lui répond y pense toute la journée.`],
  },
  pain: {
    kind: 'vivre', icon: 'wheat', years: 20, breath: 2, unit: 'jours de grain',
    title: (_, __, a) => `${a.to} jours de grain d’avance`, about: () => 'De quoi rire d’une mauvaise récolte. Il faut des champs, des greniers, et que personne ne vienne les vider.',
    offer: (_, t) => { const d = days(t); return flag(t, FireFirst.Village) && d < 90 && t.population >= 25 ? { to: d < 35 ? 60 : 120 } : null; }, value: (_, t) => Math.floor(days(t)),
    tales: [(c) => `Le grenier de ${c} ferme mal, tant il est plein. On se couche sans compter les sacs, et l’on dort mieux que l’on n’a jamais dormi.`, (c) => `Chez ${c}, on a nourri les oiseaux cet hiver. C’est à cela que l’on reconnaît une bonne année.`],
  },
  rempart: {
    kind: 'force', icon: 'castle', years: 20, breath: 2, unit: '% bâti',
    title: () => 'Fermer le rempart', about: () => 'Un mur que l’on n’a jamais eu besoin de défendre est un mur qui a bien travaillé.',
    offer: (_, t) => (flag(t, FireFirst.Village) && !bygone(t) && t.population >= 40 && t.wall < 0.6 ? { to: 100 } : null), value: (_, t) => Math.floor(t.wall * 100 + 0.01),
    tales: [(c) => `On pose la dernière pierre du rempart de ${c}, et l’on s’aperçoit que l’architecte est resté dehors. On rit, on lui ouvre, on referme.`, (c) => `Ce soir, pour la première fois, on ferme une porte sur ${c} tout entière. Les chiens ne comprennent pas, et les mères très bien.`],
  },
  amies: {
    kind: 'monde', icon: 'handshake', years: 20, breath: 2, unit: 'amies',
    title: (_, __, a) => `${a.to} tribus amies`, about: () => 'Des visites, des échanges, une main tendue les mauvaises années. Une amitié se compte à ce qu’elle a coûté.',
    offer: (p, t) => { const n = friends(p, t); return met(p, t) >= n + 2 && n < 9 ? { to: n + 2 } : null; }, value: friends,
    tales: [(c) => `À la fête d’automne de ${c}, il a fallu ajouter des bancs, puis des tables, puis une langue. On n’avait jamais eu autant d’amis.`, (c) => `Il y a maintenant plus de chemins qui arrivent à ${c} que de chemins qui en partent. Personne ne s’explique ce prodige, sauf l’aubergiste.`],
  },
  terres: {
    kind: 'force', icon: 'map', years: 25, breath: 2, unit: 'cases',
    title: () => 'Un pays plus grand', about: (_, __, a) => `Des champs, des chasses et des chemins à soi, sur ${a.to} cases.`,
    offer: (_, t) => (flag(t, FireFirst.Village) && !bygone(t) && t.land >= 12 ? { to: Math.ceil(t.land * 1.3) } : null), value: (_, t) => t.land,
    tales: [(c) => `Le garde qui fait le tour du pays de ${c} partait le matin et rentrait le soir. Maintenant il emporte une couverture.`, (c) => `On a déplacé la dernière borne de ${c} jusqu’à la rivière. De l’autre côté, quelqu’un regarde, et rentre prévenir les siens.`],
  },
  bannieres: {
    kind: 'force', icon: 'flag', years: 35, breath: 3, unit: 'vassales',
    title: (p, t) => (vassalsOf(p, t).length ? 'Une bannière de plus' : 'Qu’on lui jure fidélité'), about: () => 'Par la force ou parce que l’on préfère être de son côté. Il faut une vassale de plus, et garder les autres.',
    offer: (p, t) => (t.overlord < 0 && t.population >= 80 && t.age >= 3 && met(p, t) > vassalsOf(p, t).length ? { to: vassalsOf(p, t).length + 1 } : null), value: (p, t) => vassalsOf(p, t).length,
    tales: [(c) => `Un genou à terre, une phrase apprise par cœur, un repas un peu trop long. ${cap(c)} compte une fidèle de plus.`, (c) => `On a cousu un écusson de plus sur la grande bannière de ${c}. Il est de travers, et personne n’ose le dire.`],
  },
  trouvailles: {
    kind: 'savoir', icon: 'lightbulb', years: 25, breath: 3, unit: 'savoirs',
    title: (_, __, a) => `Apprendre ${a.to - a.from} choses`, about: () => 'Ce que l’on trouve, ce que l’on copie, ce que l’on comprend enfin. Peu importe d’où cela vient.',
    offer: (_, t) => { const n = known(t); return { from: n, to: n + (bygone(t) ? 4 : t.population < 40 ? 3 : 5) }; }, value: (_, t) => known(t),
    tales: [(c) => `Une vieille de ${c} dit que, de son temps, on en savait moins et que l’on était plus heureux. Puis elle demande qu’on lui montre encore une fois comment cela marche.`, (c) => `Chez ${c}, les enfants apprennent à leurs parents des choses que les parents n’avaient pas apprises. On ne sait plus qui doit se taire à table.`],
  },
  premiere: {
    kind: 'savoir', icon: 'milestone', years: 60, breath: 4,
    title: (_, __, a) => `Ouvrir ${era(a.to)}`, about: () => 'La première du monde à changer d’époque. Les autres suivront, et diront qu’elles y pensaient aussi.',
    offer: (p, t) => (t.age >= 1 && t.age >= oldest(p, t) && t.age < AGES.length - 1 ? { from: t.age, to: t.age + 1 } : null), value: (_, t, a) => (t.age >= a.to ? a.to : a.from),
    lost: (p, t, a) => t.age < a.to && oldest(p, t) >= a.to,
    tales: [(c, _, __, a) => `Personne ne s’est levé ce matin en se disant que l’époque avait changé. C’est pourtant à ${c} que commence ${era(a.to)}, et nulle part ailleurs.`, (c, _, __, a) => `Plus tard, quand on voudra dater ${era(a.to)}, on cherchera une ville, puis une année. On trouvera ${c}, et celle-ci.`],
  },
  rattraper: {
    kind: 'savoir', icon: 'gauge', years: 50, breath: 3,
    title: () => 'Rattraper les premières', about: (p, t, a) => { const o = alive(p).filter((x) => x !== t && x.age >= a.to)[0]; return `${o ? `${cap(nameOf(o))} vit déjà ${inEra(a.to)}` : `D’autres vivent déjà ${inEra(a.to)}`}. On regarde, on copie, on fait mieux.`; },
    offer: (p, t) => { const top = oldest(p, t); return top > t.age && t.age >= 1 ? { from: t.age, to: top } : null; }, value: (_, t) => t.age, unit: 'âges',
    tales: [(c) => `On n’envoie plus personne « voir comment font les autres ». À ${c}, on fait pareil, et l’on commence à dire que c’était notre idée.`, (c) => `Un visiteur raconte à ${c} les merveilles de chez lui. On l’écoute poliment, puis on lui montre les mêmes.`],
  },
  couronne: {
    kind: 'monde', icon: 'crown', years: 45, breath: 4, unit: '%',
    title: (_, __, a) => `Devenir ${LAURELS[LAUREL_IDS[a.of]].name} du monde`,
    about: (p, _, a) => { const by = p.laurels.crowns[LAUREL_IDS[a.of]].by; return `${by >= 0 ? `La couronne est à ${nameOf(p.tribes[by])}. ` : ''}Il faut la dépasser nettement, et le rester toute une année.`; },
    offer: (p, t) => {
      if (!t.city || t.population < 100) return null;
      let best = -1, top = 0.4;
      LAUREL_IDS.forEach((id, k) => { const by = p.laurels.crowns[id].by; if (by < 0 || by === t.id) return; const s = share(p, t, k); if (s > top) (top = s), (best = k); });
      return best < 0 ? null : { of: best, to: 100 };
    },
    value: (p, t, a) => (holds(p, t, LAUREL_IDS[a.of]) ? 100 : Math.min(99, Math.round(100 * share(p, t, a.of)))),
    tales: [(c) => `Les cloches de ${c} sonnent sans que personne n’en ait donné l’ordre. On l’a voulue, cette couronne, et l’on se demande déjà où la poser.`, (c) => `À ${c}, le crieur annonce la nouvelle trois fois : une fois pour ceux qui l’espéraient, une fois pour ceux qui n’y croyaient pas, une fois pour les voisins.`],
  },
  siecle: {
    kind: 'monde', icon: 'trophy', years: 60, breath: 5, unit: 'couronnes',
    title: () => 'Les trois couronnes', about: () => 'La plus riche, la plus forte et la plus savante à la fois. Un siècle portera peut-être son nom.',
    offer: (p, t) => (LAUREL_IDS.filter((id) => holds(p, t, id)).length === 2 ? { to: 3 } : null), value: (p, t) => LAUREL_IDS.filter((id) => holds(p, t, id)).length,
    tales: [(c) => `Il ne reste rien à envier à personne, et les gens de ${c} ne savent pas quoi faire de leur soirée.`, (c) => `Trois couronnes, une seule ville. À ${c}, on cherche ce que l’on pourrait bien vouloir maintenant.`],
  },
  gisement: {
    kind: 'richesse', icon: 'pickaxe', years: 25, breath: 3,
    title: (p, _, a) => `Tenir ${p.lodes.list[a.of]?.name ?? 'ce gisement'}`,
    about: (p, t, a) => { const v = p.lodes.list[a.of]; return v && v.owner >= 0 && v.owner !== t.id ? `C’est ${nameOf(p.tribes[v.owner])} qui y creuse. On peut acheter, demander, ou se battre.` : 'Personne n’y creuse encore. Le premier arrivé plantera son drapeau.'; },
    offer: (p, t, W) => {
      if (!flag(t, FireFirst.Village) || t.population < 50) return null;
      let best = -1, top = 0;
      p.lodes.list.forEach((v, k) => {
        if (v.found < 0 || !v.known.includes(t.id) || v.owner === t.id || v.left < 0.3 * v.full) return;
        const s = (v.owner < 0 ? 1 : 0.5) / (4 + dist(t.campX, t.campY, v.x, v.y, W));
        if (s > top) (top = s), (best = k);
      });
      return best < 0 ? null : { of: best, to: 1 };
    },
    value: (p, t, a) => (p.lodes.list[a.of]?.owner === t.id ? 1 : 0), lost: (p, _, a) => (p.lodes.list[a.of]?.left ?? 0) <= 0,
    tales: [(c, p, _, a) => `Le drapeau de ${c} flotte ${atPlace(p.lodes.list[a.of]?.name ?? 'la mine')}. Il y fait froid, il y a du vent, et tout le monde voulait être sur le premier chariot.`, (c, p, _, a) => `Les premiers chargements reviennent ${atPlace(p.lodes.list[a.of]?.name ?? 'la mine').replace(/^au /, 'du ').replace(/^aux /, 'des ').replace(/^à /, 'de ')}. À ${c}, on les pèse deux fois, pour le plaisir.`],
  },
  mer: {
    kind: 'richesse', icon: 'ship', years: 30, breath: 3, unit: '% des quais',
    title: () => 'Aller chercher la mer', about: () => 'La ville est née dans les terres. Il lui faut une plage, des ingénieurs, et une route jusqu’aux quais.',
    offer: (_, t) => (bygone(t) && t.city && t.harbour < 0 && t.population >= 220 ? { to: 100 } : null), value: (_, t) => (t.harbour >= 0 ? 100 : Math.floor(100 * t.modern.outport.built)),
    tales: [(c) => `Un enfant de ${c} rentre du port avec du sel sur les genoux et un crabe dans son chapeau. La ville a la mer.`, (c) => `Le poisson de ce midi, à ${c}, n’a pas eu le temps de vieillir. On en parle comme d’une victoire.`],
  },
  rails: {
    kind: 'richesse', icon: 'train', years: 25, breath: 3, unit: 'lignes',
    title: (_, __, a) => (a.to > 1 ? `${a.to} lignes de chemin de fer` : 'Une première voie ferrée'), about: () => 'Du charbon, du fer, des ponts, et une voisine assez patiente pour que l’on creuse chez elle.',
    offer: (p, t) => (useOf(t, 'locomotive') >= 0.12 && rails(p, t) < 6 ? { to: rails(p, t) + 1 } : null), value: rails,
    tales: [(c) => `On a mis des fleurs sur la locomotive, un ruban sur la voie, et les notables de ${c} dans le premier wagon. Ils arrivent noirs comme des fours, et enchantés.`, (c) => `Il part, il siffle, et tout ${c} court le long du quai sans savoir pourquoi. On s’arrête quand il n’y a plus de quai.`],
  },
  pierres: {
    kind: 'monde', icon: 'landmark', years: 35, breath: 3, unit: 'monuments',
    title: () => 'Une pierre que l’on vienne voir', about: () => 'Un temple, une statue, une arche : quelque chose de trop grand pour être utile.',
    offer: (p, t) => (t.city && !bygone(t) ? { to: sights(p, t) + 1 } : null), value: sights,
    tales: [(c) => `Des gens font trois jours de marche pour s’asseoir en face, et ne rien dire. ${cap(c)} a son monument.`, (c) => `Le maître d’œuvre recule, recule encore, et tombe dans le fossé. À ${c}, c’est resté le meilleur endroit pour regarder.`],
  },
  merveille: {
    kind: 'monde', icon: 'trophy', years: 45, breath: 5, unit: 'merveilles',
    title: () => 'Une merveille du monde', about: () => 'Il n’en existera qu’une de chaque. D’autres villes y pensent aussi, et les chantiers sont des courses.',
    offer: (p, t) => (openTown(t) && t.city && t.overlord < 0 && t.population >= 300 ? { to: marvelsOf(p, t).length + 1 } : null), value: (p, t) => marvelsOf(p, t).length,
    tales: [(c) => `Dans cent ans, il ne restera peut-être de ${c} que cela. À la voir ce soir, tout illuminée, on se dit que ce serait déjà bien.`, (c) => `Les concurrentes ont envoyé des fleurs. À ${c}, on les a mises au pied du chantier, et l’on a lu les cartes à voix haute.`],
  },
  paix: {
    kind: 'monde', icon: 'flower-2', years: 40, breath: 3, unit: 'ans de paix',
    title: (_, __, a) => `${a.to} ans sans guerre`, about: () => 'Assez longtemps pour que des enfants grandissent sans savoir ce que veut dire la cloche de nuit.',
    offer: (_, t, __, tick) => (t.atWar.length || tick - t.attackedAt < 12 * TICKS_PER_YEAR ? { from: tick, to: 15 } : null), value: (_, t, a, tick) => (t.atWar.length ? 0 : Math.floor((tick - a.from) / TICKS_PER_YEAR)),
    tend: (_, t, a, tick) => void (t.atWar.length && (a.from = tick)),
    tales: [(c) => `Les lances de ${c} servent à tenir les tomates. Un vieux soldat trouve cela honteux, et vient chaque matin voir si elles rougissent.`, (c) => `Un enfant de ${c} demande ce qu’est un siège. On lui montre une chaise, et tout le monde est d’accord pour en rester là.`],
  },
  victoire: {
    kind: 'force', icon: 'swords', years: 20, breath: 4,
    title: (p, _, a) => `L’emporter sur ${nameOf(p.tribes[a.of])}`, about: () => 'La guerre est là, on ne l’a pas forcément voulue. Autant que ce soit l’autre qui demande la paix.',
    offer: (p, t) => { const o = t.atWar.map((k) => p.tribes[k]).filter((x) => x.population > 0).sort((x, y) => y.population - x.population)[0]; return o ? { of: o.id, to: 1 } : null; },
    // Tant que l'on se bat, `from` retient de quel côté elle penche.
    tend: (_, t, a) => void (t.atWar.includes(a.of) && (a.from = t.tally[a.of] ?? 0)),
    value: (p, t, a) => (!t.atWar.includes(a.of) && (a.from > 0.2 || p.tribes[a.of].overlord === t.id || p.tribes[a.of].population <= 0) ? 1 : 0), lost: (p, t, a) => !t.atWar.includes(a.of) && a.from <= 0.2 && p.tribes[a.of].overlord !== t.id && p.tribes[a.of].population > 0,
    tales: [(c, p, _, a) => `C’est ${nameOf(p.tribes[a.of])} qui a demandé la paix, et ${c} qui a fait attendre la réponse. Une nuit seulement, par politesse.`, (c) => `On danse sur la place de ${c}, sauf devant quelques portes où l’on passe en silence. La guerre est gagnée.`],
  },
  liberte: {
    kind: 'force', icon: 'feather', years: 40, breath: 4,
    title: (p, t) => `Ne plus obéir à ${nameOf(p.tribes[t.overlord])}`, about: () => 'Un serment qui s’use, un tribut que l’on oublie de porter, et un matin où personne ne vient le réclamer.',
    offer: (_, t) => (t.overlord >= 0 && t.population >= 25 ? { of: t.overlord, to: 1 } : null), value: (_, t) => (t.overlord < 0 ? 1 : 0),
    tales: [(c) => `Le collecteur du tribut trouve porte close chez ${c}, et un mot dessus. Il ne sait pas lire, mais il a compris.`, (c) => `On a rendu les clefs, le sceau et le portrait. ${cap(c)} ne doit plus rien à personne, et ne sait pas encore par quoi commencer.`],
  },
  coffres: {
    kind: 'richesse', icon: 'coins', years: 20, breath: 2, unit: 'd’argent',
    title: () => 'Remplir les coffres', about: (_, __, a) => `Des étals, des caravanes, des gens honnêtes ou presque. Il faut ${a.to.toLocaleString('fr-FR')} poids d’argent.`,
    offer: (_, t) => (t.city && t.silver >= 40 && !t.modern.open ? { to: nice(t.silver * 1.8) } : t.city && t.silver >= 40 ? { to: nice(t.silver * 1.4) } : null), value: (_, t) => Math.floor(t.silver),
    tales: [(c) => `Le trésorier de ${c} demande un coffre de plus, puis une pièce de plus, puis une serrure de plus. On lui accorde tout, sauf une clef de plus.`, (c) => `On a fini de compter à ${c}. Il a fallu trois jours, deux comptables, et un troisième pour les réconcilier.`],
  },
  ciel: {
    kind: 'vivre', icon: 'wind', years: 25, breath: 3, unit: '% de ciel clair',
    title: () => 'Revoir les étoiles', about: () => 'Les cheminées ont fait la fortune de la ville, et le linge ne sèche plus blanc. Il faut des filtres, des arbres, et d’autres énergies.',
    offer: (_, t) => (t.modern.open && t.modern.smog > 0.3 ? { to: 90 } : null), value: (_, t) => Math.round(100 * (1 - t.modern.smog)),
    tales: [(c) => `Panne de courant à ${c}, une nuit d’été. Personne ne râle : tout le monde est dehors, la tête en l’air.`, (c) => `Une lessive blanche, à ${c}, est restée blanche. La voisine est venue vérifier.`],
  },
  fille: {
    kind: 'monde', icon: 'footprints', years: 30, breath: 4,
    title: () => 'Une ville qui parle notre langue', about: () => 'Quand les rues se serrent, des familles partent bâtir plus loin. Il faut une ville nombreuse, en paix, des greniers pleins, et une terre à personne.',
    offer: (p, t) => (isVillage(t) && t.population >= 300 && t.age >= 6 && t.overlord < 0 && t.cradle < 0 ? { to: coloniesOf(p, t).length + 1 } : null), value: (p, t) => coloniesOf(p, t).length,
    tales: [(c) => `Une lettre arrive à ${c}, écrite dans une ville qui n’existait pas l’an dernier. On y demande des graines, des clous, et des nouvelles du chat.`, (c) => `Loin de ${c}, des enfants jouent dans une rue qui porte le même nom que la nôtre. Ils croient que la leur est la vraie.`],
  },
  figure: {
    kind: 'monde', icon: 'users', years: 35, breath: 3, unit: '% du chemin',
    title: () => 'Quelqu’un que l’on connaît partout', about: () => 'Un capitaine, une savante, un peintre : il faut avoir fait plusieurs choses dont on parle, et vivre assez longtemps pour en faire une de plus.',
    offer: (_, t) => (t.population >= 40 && t.age >= 4 ? { to: 100 } : null), value: renownOf,
    tales: [
      (c) => `Un voyageur demande à ${c} la maison de quelqu’un, sans dire de qui. Tout le monde lui montre la même porte.`,
      (c) => `« Vous êtes de ${c} ? Alors vous connaissez… » On les connaît tous, maintenant, ceux qui commencent ainsi. Et l’on répond oui, même quand c’est faux.`,
    ],
  },
  rivale: {
    kind: 'monde', icon: 'eye', years: 35, breath: 3, unit: '% de ses habitants',
    title: (p, _, a) => `Dépasser ${nameOf(p.tribes[a.of])}`, about: () => 'On la voit de sa fenêtre, et elle est un peu plus grande. Un peu. Il faut des maisons, du pain, et ne pas se battre pour un tabouret.',
    offer: (p, t) => { const r = rivalOf(p, t), O = r && p.tribes[r.a === t.id ? r.b : r.a]; return O && O.population > t.population ? { of: O.id, to: 101 } : null; },
    value: (p, t, a) => Math.floor((100 * t.population) / Math.max(1, p.tribes[a.of].population)), lost: (p, _, a) => p.tribes[a.of].population <= 0,
    tales: [
      (c) => `On a refait le compte trois fois, puis on a demandé à quelqu’un d’ailleurs de le refaire. ${cap(c)} est la plus grande des deux. On l’annonce fenêtres ouvertes, du côté où l’on nous entend.`,
      (c) => `Depuis toujours, on disait à ${c} que la taille ne compte pas. On vient de changer d’avis : on est les plus nombreux.`,
    ],
  },
  exploit: {
    kind: 'savoir', icon: 'rocket', years: 30, breath: 4, unit: 'exploits',
    title: () => 'Ce que personne n’a fait', about: () => 'Voler, plonger, faire le tour du monde ou en sortir. Il faut les machines, et quelqu’un d’assez fou.',
    offer: (p, t) => (openTown(t) && t.population >= 200 && p.feats.length < FEATS.length ? { to: feats(p, t) + 1 } : null), value: feats,
    tales: [(c) => `Il y a maintenant à ${c} une rue, une école et un fromage qui portent le même nom. La famille trouve que le fromage est de trop.`, (c) => `Tout ${c} dira qu’il y était. Il aurait fallu une place vingt fois plus grande.`],
  },
  lune: {
    kind: 'monde', icon: 'moon', years: 20, breath: 4, unit: 'personnes là-haut',
    title: (_, __, a) => `Être ${spell(a.to)} sur la Lune`, about: () => 'Il faut des fusées, des chambres, de l’eau, et des gens qui acceptent de ne plus entendre la pluie pendant deux ans.',
    offer: (p, t) => (basesOf(p, t).length ? { to: Math.min(20, 6 + 4 * Math.floor(upThere(p, t) / 4)) } : null), value: upThere, lost: (_, t) => !openTown(t),
    tales: [
      (c) => `Le soir, à ${c}, on éteint les lampes de la place et l’on compte : tant là-haut, tant ici. Il y a maintenant assez de monde sur la Lune pour y perdre une clé, et pour accuser quelqu’un.`,
      (c) => `La Lune a désormais son quartier de ${c}, avec ses habitudes et ses fâchés. On a même envoyé un deuxième ouvre-boîte.`,
    ],
  },
  genie: {
    kind: 'monde', icon: 'gem', years: 40, breath: 3,
    title: () => 'Être connu pour quelque chose', about: () => 'Ses marins, ses mines, ses livres ou ses chevaux : un peuple devient ce qu’il fait tous les jours.',
    offer: (_, t) => (flag(t, FireFirst.Village) && !t.genius.has.length && t.population >= 50 ? { to: 1 } : null), value: (_, t) => Math.min(1, t.genius.has.length),
    tales: [(c) => `Loin d’ici, quelqu’un qui n’a jamais vu ${c} en parle comme s’il y était né. C’est cela, une réputation.`, (c) => `Un étranger demande à voir « ce que vous savez faire ». À ${c}, on n’a pas eu besoin de demander quoi.`],
  },
};
/** Ce que vaut son score face à celle qui porte la couronne, avec la marge qu'il faut. */
function share(p: People, t: Tribe, k: number): number {
  const id = LAUREL_IDS[k], d = LAURELS[id], by = p.laurels.crowns[id].by;
  return by < 0 ? 0 : d.score(p, t) / Math.max(1, d.lead * d.score(p, p.tribes[by]));
}
/** Combien de jours tout le monde mangerait sur le grain. */
function days(t: Tribe): number {
  return t.grain / (RATION * Math.max(1, t.population));
}
