import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { jobNames } from '../modern/oldjobs';
import type { TechId } from '../modern/ids';
import { TECH_IDS } from '../modern/ids';
import { TECHS } from '../modern/techs';
import { atPlace, ofPlace } from '../veins/kinds';
import { figureOf } from './figures';
import { isFree } from './bondage';
import { cedeLand } from './pacts';
import { shake } from './polity';
import { honor } from './prestige';
import { moveHome } from './realm';
import { JOB_NAMES } from './trades';
import { rides } from './war';

/**
 * Ce que deux villes rivales se font l'une à l'autre, avant d'en venir aux armes, ou au lieu d'y venir.
 *
 * Chaque ligne du tableau est une petite affaire : quand elle peut arriver, ce qu'elle change pour de vrai (une borne, une bourse, un œil
 * au beurre noir, un artisan de moins), et plusieurs façons de la raconter. En ajouter une : une ligne ici, et son nom dans STUNT_IDS.
 */
export const STUNT_IDS = ['borne', 'cloche', 'debauche', 'foire', 'octroi', 'grange', 'lampes', 'clocher', 'champion', 'plans', 'match', 'gazette', 'travaux', 'noces', 'secours'] as const;
export type StuntId = (typeof STUNT_IDS)[number];

/** A s'en prend à B (ou lui tend la main). */
export interface Case {
  p: People;
  A: Tribe;
  B: Tribe;
  W: number;
  heat: number;
  /** Ce que l'une a déjà pris à l'autre : la cloche, le drapeau… */
  trophy: Trophy | null;
  tick: number;
  rng: Rng;
}
export interface Trophy {
  by: number;
  what: string;
}
export interface Outcome {
  ways: string[];
  /** Qui l'emporte (-1 : personne). */
  won: number;
  /** Ce que B en retient, comme B le dirait. */
  grief?: string;
  trophy?: Trophy | null;
}
interface Stunt {
  /** Dans la liste de leurs affaires. */
  name: string;
  /** De quel âge à quel âge, et à partir de quelle humeur. */
  ages: [number, number];
  heat: [number, number];
  /** Ce que cela ajoute à la rivalité (ou lui enlève). */
  stir: number;
  weight: number;
  act: (c: Case) => Outcome | null;
}

const the = (t: Tribe) => `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const late = (c: Case) => Math.min(c.A.age, c.B.age) >= 11;

/** Des gens de cette ville, chez eux, libres, en bonne santé. */
export const folk = (p: People, t: Tribe, from: number, to: number, ok: (i: number) => boolean = () => true): number[] =>
  (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= from && p.age[i] < to && p.army[i] < 0 && p.health[i] > 0.5 && i !== t.chief && isFree(p, i) && ok(i));
const most = (list: number[], of: (i: number) => number): number => list.reduce((a, b) => (a < 0 || of(b) > of(a) ? b : a), -1);
const jobOf = (p: People, i: number, t: Tribe): string => { const [m, f] = jobNames(p.job[i], t.age) ?? JOB_NAMES[p.job[i] as keyof typeof JOB_NAMES]; return p.sex[i] ? m : f; };
const pay = (from: Tribe, to: Tribe, share: number) => { const coins = share * from.silver; (from.silver -= coins), (to.silver += coins); };
const bruise = (p: People, i: number, by: Tribe, tick: number) => ((p.health[i] = Math.max(0.3, p.health[i] - 0.25)), (p.woundedAt[i] = tick), (p.woundedBy[i] = by.id));

/** Ce dont une ville est fière, et qui tient sur une charrette. */
const PRIDE: [number, string][] = [[13, 'la mascotte du club'], [11, 'la statue du fondateur'], [8, 'la bannière'], [6, 'la cloche du marché'], [0, 'le grand masque']];

export const STUNTS: Record<StuntId, Stunt> = {
  borne: {
    name: 'La borne qui marche', ages: [4, 99], heat: [0.25, 1], stir: 0.07, weight: 1.2,
    act: (c) => {
      if (!cedeLand(c.p, c.A, c.B, 0.05, c.W)) return null;
      return {
        won: c.A.id, grief: 'ils ont déplacé la borne',
        ways: late(c) ? [
          `Le nouveau cadastre de ${the(c.A)} est très beau, très précis, et contient un pré de ${the(c.B)}. On parle d’une erreur d’impression. Les vaches, elles, sont déjà dedans.`,
          `Un géomètre de ${the(c.A)} mesure le chemin trois fois, et trouve chaque fois un peu plus long. ${cap(the(c.B))} y perd un bois et deux champs.`,
        ] : [
          `Au matin, la borne a fait trente pas toute seule, et du même côté que l’an dernier. ${cap(the(c.A))} y mène déjà ses bêtes. Chez ${the(c.B)}, on cherche le vieux qui se souvenait de la bonne place.`,
          `« Elle a toujours été là », dit-on chez ${the(c.A)} en s’appuyant sur la borne. Chez ${the(c.B)}, on montre le trou, trente pas plus loin, encore frais.`,
          `${cap(the(c.A))} plante des pommiers au bord de ses champs. Le bord se trouve chez ${the(c.B)}.`,
        ],
      };
    },
  },
  cloche: {
    name: 'Le vol dont on rit', ages: [4, 99], heat: [0.15, 0.85], stir: 0.06, weight: 1,
    act: (c) => {
      const { p, A, B } = c, who = most(folk(p, A, 15, 27), (i) => p.drive[i] - p.caution[i]);
      if (who < 0 || c.trophy?.by === A.id) return null;
      const n = p.names[who], back = c.trophy?.by === B.id ? c.trophy.what : '', what = back || PRIDE.find(([age]) => B.age >= age)![1];
      honor(p, who, 0.12);
      for (const i of p.members[A.id] ?? []) p.boredom[i] *= 0.6;
      shake(B, 0.03);
      return {
        won: A.id, grief: back ? `ils sont venus reprendre ${what}` : `ils nous ont pris ${what}`, trophy: back ? null : { by: A.id, what },
        ways: back ? [
          `${n} rentre chez ${the(A)} avec ${what}, que ${the(B)} gardait depuis des années. Toute la ville vient vérifier que rien n’a changé. Rien n’a changé, sauf une petite moustache, dessinée au charbon.`,
          `Une nuit, trois ombres, une charrette aux roues graissées. Au matin, ${what} est de retour chez ${the(A)}, et ${n} dort debout.`,
        ] : [
          `${n} et deux autres rentrent chez ${the(A)} avant l’aube, avec ${what} de ${the(B)} sur une charrette, et un fou rire qui dure jusqu’à midi.`,
          `Chez ${the(B)}, il manque ${what}. On fouille partout, sauf chez ${the(A)}, d’où l’on entend pourtant rire ${n}.`,
          `Chez ${the(B)}, à la place de ${what}, on trouve un âne très calme, avec un ruban autour du cou. ${n}, de ${the(A)}, jure n’avoir jamais vu cet âne.`,
        ],
      };
    },
  },
  debauche: {
    name: 'Un artisan de moins', ages: [5, 99], heat: [0.2, 1], stir: 0.06, weight: 1.1,
    act: (c) => {
      const { p, A, B } = c, who = most(folk(p, B, 19, 50, (i) => p.job[i] > 0 && p.partner[i] < 0 && !figureOf(p, i)?.rank), (i) => p.curiosity[i] - p.sociability[i]);
      if (who < 0) return null;
      const n = p.names[who], job = jobOf(p, who, B), il = p.sex[who] ? 'il' : 'elle';
      moveHome(p, who, B, A);
      return {
        won: A.id, grief: `ils nous ont pris ${n}, avec ses outils`,
        ways: late(c) ? [
          `Un meilleur salaire, un logement avec balcon, et un titre trop long pour la porte : ${n}, ${job} chez ${the(B)}, travaille maintenant pour ${the(A)}. ${cap(il)} jure que c’est pour le balcon.`,
          `${n} était ${job} chez ${the(B)}. ${cap(il)} fait maintenant la même chose chez ${the(A)}, un peu mieux payé${p.sex[who] ? '' : 'e'}, et évite de passer par la gare.`,
        ] : [
          `On a promis à ${n} un toit neuf et une place près du four. ${cap(il)} était ${job} chez ${the(B)}, ${il} l’est maintenant chez ${the(A)}, et l’on en parle plus fort que d’un mariage.`,
          `On trouve la maison de ${n} vide, et la clef sous la pierre. ${cap(the(B))} perd ${p.sex[who] ? 'un' : 'une'} ${job}, ${the(A)} en gagne ${p.sex[who] ? 'un' : 'une'}. Sur la porte, quelqu’un a écrit un mot qui ne se répète pas.`,
          `« On m’a promis un four à pain et un chien », explique ${n} en faisant son sac. ${cap(the(B))} n’avait que le four. ${cap(the(A))} a ${p.sex[who] ? 'un' : 'une'} ${job} de plus, et le chien porte déjà le nom de quelqu’un d’ici.`,
        ],
      };
    },
  },
  foire: {
    name: 'La foire aux tabourets', ages: [4, 99], heat: [0.2, 1], stir: 0.05, weight: 1.1,
    act: (c) => {
      const { p, A, B, tick } = c, hot = (i: number) => p.drive[i] - p.caution[i] - 0.3 * p.generosity[i], x = most(folk(p, A, 18, 50), hot), y = most(folk(p, B, 18, 50), hot);
      if (x < 0 || y < 0) return null;
      bruise(p, x, B, tick), bruise(p, y, A, tick);
      for (const t of [A, B]) t.silver *= 0.98;
      return {
        won: -1, grief: `${p.names[x]} a commencé`,
        ways: late(c) ? [
          `Au comice, le jury donne le premier prix à la vache de ${the(A)}. ${p.names[y]}, de ${the(B)}, demande à voir la vache. ${p.names[x]} lui montre autre chose. On finit la soirée chez le même médecin.`,
          `Dans le dernier train, ${p.names[x]}, de ${the(A)}, chante. ${p.names[y]}, de ${the(B)}, n’aime pas la chanson. Le contrôleur ferme la porte du wagon et attend que cela passe.`,
        ] : [
          `Tout est parti d’un prix, ou d’un chapeau, personne n’est d’accord. À la fin de la foire, ${p.names[x]}, de ${the(A)}, et ${p.names[y]}, de ${the(B)}, ont chacun un œil noir, et l’on a vendu très peu de fromage.`,
          `On devait danser chez ${the(B)}. ${p.names[x]}, de ${the(A)}, a dit quelque chose de la musique. ${p.names[y]} a répondu avec un tabouret.`,
          `Deux étals, une seule place à l’ombre. ${p.names[x]}, de ${the(A)}, et ${p.names[y]}, de ${the(B)}, l’ont gagnée tous les deux, l’un après l’autre, à coups de poing, jusqu’à la nuit. Le lendemain, il pleuvait.`,
        ],
      };
    },
  },
  octroi: {
    name: 'Le péage', ages: [6, 99], heat: [0.3, 1], stir: 0.06, weight: 1,
    act: (c) => {
      if (c.B.silver < 20) return null;
      pay(c.B, c.A, 0.06);
      return {
        won: c.A.id, grief: 'ils nous font payer le chemin',
        ways: late(c) ? [
          `${cap(the(c.A))} met un droit de douane sur tout ce qui vient de ${the(c.B)}. La liste fait onze pages, et commence par les œufs.`,
          `Un camion de ${the(c.B)} attend six jours à l’entrée du marché de ${the(c.A)}, pour un tampon. Il transportait des tampons.`,
        ] : [
          `${cap(the(c.A))} double le péage, mais seulement pour les charrettes de ${the(c.B)}. On les reconnaît, paraît-il, à leur air.`,
          `À la porte de ${the(c.A)}, on pèse le sel de ${the(c.B)} avec une balance un peu fatiguée. Elle penche toujours du même côté.`,
          `Chez ${the(c.A)}, il y a maintenant un droit pour passer le pont, un autre pour en descendre, et un troisième pour s’en plaindre. Cela ne concerne que ${the(c.B)}.`,
        ],
      };
    },
  },
  grange: {
    name: 'La grange brûlée', ages: [4, 11], heat: [0.55, 1], stir: 0.12, weight: 1,
    act: (c) => {
      const { A, B } = c, lost = 0.08 * B.grain;
      if (lost < 10) return null;
      B.grain -= lost;
      B.reserved = Math.min(B.reserved, B.grain);
      return {
        won: A.id, grief: 'ils ont brûlé notre grain',
        ways: [
          `Une nuit sans lune, le feu prend dans une grange de ${the(B)}. On retrouve une torche, des pas, et une seule chaussure, cousue comme on les coud chez ${the(A)}.`,
          `${rides(A) ? 'Des cavaliers' : 'Une vingtaine de gens'} de ${the(A)} traversent les champs mûrs de ${the(B)}, au pas, en bavardant. Il faudra acheter du grain cet hiver.`,
        ],
      };
    },
  },
  lampes: {
    name: 'La mine arrêtée', ages: [5, 99], heat: [0.4, 1], stir: 0.09, weight: 1.6,
    act: (c) => {
      const { p, A, B, tick } = c, v = p.lodes.list.filter((o) => o.owner === B.id && o.left > 0 && o.known.includes(A.id) && o.cut < tick).sort((x, y) => y.dug - x.dug)[0];
      if (!v) return null;
      v.cut = tick + 90 * 24;
      return {
        won: A.id, grief: `ils ont arrêté le travail ${atPlace(v.name)}`,
        ways: [
          `${cap(atPlace(v.name))}, toutes les lampes s’éteignent le même matin. Quelqu’un a mis de l’eau dans l’huile. ${cap(the(B))} remonte ses mineurs, et ${the(A)} demande des nouvelles avec beaucoup de gentillesse.`,
          `Le chemin ${ofPlace(v.name)} est coupé : un pont démonté, planche par planche, et rangé proprement sur le côté. ${cap(the(B))} attendra son chargement trois mois. ${cap(the(A))} n’a rien vu.`,
          `Quarante charrettes de fumier barrent l’entrée ${ofPlace(v.name)}. ${cap(the(A))} parle d’un cadeau, pour les champs. ${cap(the(B))} ne creusera plus avant trois mois, mais ses choux n’ont jamais été aussi beaux.`,
        ],
      };
    },
  },
  clocher: {
    name: 'Le plus haut toit', ages: [6, 99], heat: [0.15, 1], stir: 0.03, weight: 1.2,
    act: (c) => {
      const { p, A, B } = c, m = p.monuments.find((o) => o.tribe === A.id && !o.ruin && o.built > 0.05 && o.built < 0.9 && !o.works), theirs = p.monuments.some((o) => o.tribe === B.id && !o.ruin && o.built >= 1);
      if (!m || !theirs) return null;
      m.built = Math.min(0.98, m.built + 0.08);
      A.grain *= 0.97;
      A.reserved = Math.min(A.reserved, A.grain);
      return {
        won: A.id, grief: 'ils bâtissent plus haut que nous, exprès',
        ways: [
          `${cap(m.name)} devait s’arrêter là. Mais ${the(A)} vient d’apprendre la hauteur de ce que ${the(B)} a chez elle, et l’on remonte les échafaudages.`,
          `Chez ${the(A)}, on travaille maintenant la nuit pour finir ${m.name} avant que les gens de ${the(B)} ne reviennent au marché.`,
        ],
      };
    },
  },
  champion: {
    name: 'Une affaire de champions', ages: [4, 99], heat: [0.1, 0.8], stir: -0.03, weight: 1,
    act: (c) => {
      const { p, A, B, rng } = c, fit = (i: number) => p.health[i] + 0.8 * p.drive[i] - 0.01 * Math.abs(p.age[i] - 26), x = most(folk(p, A, 17, 40), fit), y = most(folk(p, B, 17, 40), fit);
      if (x < 0 || y < 0) return null;
      const first = rng.chance(0.5 + 0.8 * (fit(x) - fit(y))), [w, l] = first ? [x, y] : [y, x], [W, L] = first ? [A, B] : [B, A];
      honor(p, w, 0.35, `a battu ${p.names[l]} devant tout le monde`);
      return {
        won: W.id,
        ways: [
          `Une table, deux tonneaux, et le pays entier autour. ${p.names[w]} couche le bras de ${p.names[l]}, et ${the(W)} gagne le droit d’en parler à ${the(L)} pendant un an.`,
          `On court de chez ${the(A)} à chez ${the(B)}, on touche la porte, on revient. ${p.names[w]} arrive, boit un seau d’eau, salue, et regarde arriver ${p.names[l]}. La journée est pour ${the(W)}.`,
          `${p.names[l]} n’avait jamais perdu à la lutte. ${p.names[w]}, de ${the(W)}, non plus. Il a fallu choisir, et cela a pris tout l’après-midi. ${cap(the(L))} dit que l’herbe était mouillée.`,
        ],
      };
    },
  },
  plans: {
    name: 'La deuxième valise', ages: [9, 99], heat: [0.3, 1], stir: 0.07, weight: 1.1,
    act: (c) => {
      const { A, B } = c;
      if (!A.modern.open || !B.modern.open) return null;
      const id = TECH_IDS.filter((k: TechId) => (B.modern.known[k] ?? 0) > 0.25 && !A.modern.known[k] && TECHS[k].era <= A.age).sort((x, y) => TECHS[x].effort - TECHS[y].effort)[0];
      if (!id) return null;
      if (A.modern.study !== id) (A.modern.study = id), (A.modern.done = 0);
      A.modern.done = Math.max(A.modern.done, 0.5 * TECHS[id].effort);
      return {
        won: A.id, grief: 'ils ont copié nos plans',
        ways: [
          `On monte chez ${the(A)} une machine très semblable à celle de ${the(B)}. Même le défaut est au même endroit.`,
          `Un étudiant de ${the(A)} rentre de chez ${the(B)} avec deux valises. La deuxième est pleine de plans, et il ne se souvient pas de l’avoir faite.`,
        ],
      };
    },
  },
  match: {
    name: 'Le derby', ages: [13, 99], heat: [0.1, 1], stir: 0.02, weight: 1.6,
    act: (c) => {
      const { p, A, B, rng } = c, [W, L] = rng.chance(0.5) ? [A, B] : [B, A];
      for (const i of p.members[W.id] ?? []) p.boredom[i] *= 0.5;
      shake(L, 0.02);
      return {
        won: W.id,
        ways: [
          `Trois à deux, dont un but que personne n’a vu, sauf l’arbitre. ${cap(the(W))} bat ${the(L)}, et l’on repeint une gare pendant la nuit.`,
          `${cap(the(W))} gagne le derby contre ${the(L)}. On klaxonne jusqu’à l’aube chez les uns. Chez les autres, on découvre que l’herbe était trop haute.`,
          `Zéro à zéro pendant deux heures, puis un poteau, un genou, et le ballon est au fond. ${cap(the(L))} demande que l’on rejoue. ${cap(the(W))} demande pourquoi.`,
        ],
      };
    },
  },
  gazette: {
    name: 'Page quatre-vingt-quatorze', ages: [11, 99], heat: [0.15, 1], stir: 0.04, weight: 1.2,
    act: (c) => {
      const { p, A, B } = c, gone = folk(p, B, 18, 28, (i) => p.partner[i] < 0 && p.curiosity[i] > 0.5).sort((x, y) => p.curiosity[y] - p.curiosity[x]).slice(0, 1 + Math.floor(B.population / 250));
      for (const i of gone) moveHome(p, i, B, A);
      const left = gone.length ? ` Dans l’année, ${gone.length > 1 ? `${gone.length} jeunes de ${the(B)} s’installent` : `${p.names[gone[0]]} fait ses bagages et s’installe`} chez ${the(A)}.` : '';
      return {
        won: A.id, grief: 'ils se moquent de nous dans leurs journaux',
        ways: [
          `La gazette de ${the(A)} publie le guide des plus belles villes du pays. ${cap(the(B))} est page quatre-vingt-quatorze, au chapitre « Où changer de train ».${left}`,
          `Un comédien de ${the(A)} fait rire toute une salle pendant une heure avec un seul sujet : ${the(B)}. On demande des excuses, et l’on reçoit des places gratuites.${left}`,
        ],
      };
    },
  },
  travaux: {
    name: 'La route fermée', ages: [5, 99], heat: [0.35, 1], stir: 0.06, weight: 1,
    act: (c) => {
      const { A, B } = c, [lo, hi] = A.id < B.id ? [A, B] : [B, A], use = lo.roads[hi.id] ?? 0;
      if (use < 0.15) return null;
      lo.roads[hi.id] = 0.55 * use;
      return {
        won: -1, grief: 'ils ont fermé la route',
        ways: late(c) ? [
          `La route entre ${the(A)} et ${the(B)} ferme pour travaux. Les travaux consistent en deux gardes et une chaise.`,
          `${cap(the(A))} change le sens d’une rue, puis d’une autre. On ne peut plus sortir vers ${the(B)} qu’en marche arrière.`,
        ] : [
          `Un arbre est tombé en travers du chemin de ${the(B)}, juste après la borne de ${the(A)}. Il est tombé avec ses branches déjà coupées.`,
          `${cap(the(A))} laisse pousser les ronces sur le chemin de ${the(B)}. On ne ferme rien, on ne taille plus, voilà tout.`,
        ],
      };
    },
  },
  noces: {
    name: 'Une noce entre les deux', ages: [4, 99], heat: [0.1, 0.75], stir: -0.14, weight: 0.5,
    act: (c) => {
      const { p, A, B } = c, free = (t: Tribe, sex: number) => most(folk(p, t, 18, 34, (i) => p.partner[i] < 0 && p.sex[i] === sex), (i) => p.sociability[i] - p.caution[i]);
      const x = free(A, 0), y = free(B, 1);
      if (x < 0 || y < 0) return null;
      moveHome(p, x, A, B);
      p.partner[x] = y;
      p.partner[y] = x;
      return {
        won: -1,
        ways: [
          `${p.names[x]}, de ${the(A)}, épouse ${p.names[y]}, de ${the(B)}. Les deux familles sont venues, chacune avec ses couteaux et ses tartes. On ne s’est servi que des tartes.`,
          `${p.names[y]}, de ${the(B)}, a traversé quatre fois la nuit pour voir ${p.names[x]}, de ${the(A)}. La cinquième fois, on lui ouvre la porte, et l’on parle de date.`,
        ],
      };
    },
  },
  secours: {
    name: 'Des chariots que personne n’attendait', ages: [4, 99], heat: [0.1, 1], stir: -0.3, weight: 12,
    act: (c) => {
      const { p, A, B } = c, struck = B.hardship.length > 0 || B.pest > 0;
      if (!struck || A.hardship.length || A.grain < 12 * A.population || p.generosity[A.chief] < 0.45) return null;
      const load = 0.08 * A.grain;
      A.grain -= load;
      A.reserved = Math.min(A.reserved, A.grain);
      B.grain += load;
      return {
        won: -1, trophy: null,
        ways: [
          `Personne ne les attendait. Des chariots de ${the(A)} s’arrêtent devant chez ${the(B)}, on décharge le grain sans un mot, et l’on repart. Le lendemain, quelqu’un a remis la borne à sa place.`,
          `Chez ${the(B)}, tout va mal, et l’on ferme les volets pour ne pas voir rire les voisins. On frappe. C’est ${the(A)}, avec des couvertures, du grain, et rien à dire.`,
        ],
      };
    },
  },
};
