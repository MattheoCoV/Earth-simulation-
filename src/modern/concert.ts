import { EDIFICES } from './edifices';
import { leaderOf, type People, type Tribe } from '../agents/people';
import { hash } from '../core/hash';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { allied, atWar, balance, declareWar, remember, strength } from '../society/diplomacy';
import { shake, title, will } from '../society/polity';
import { honor } from '../society/prestige';
import { free, realmOf, sameRealm, submit, vassalHelp } from '../society/realm';
import { laneBetween, sails, wayTo } from '../society/seafaring';
import { routeTo } from '../society/war';
import { atPlace, capital, VEINS, VEIN_KINDS } from '../veins/kinds';
import { hunger, open } from '../veins/monthly';
import { dreams } from './freedom';
import { record } from '../veins/state';
import type { World } from '../world/world';
import { armedForDoom, supply } from './army';
import { TECH_IDS, type TechId } from './ids';
import { regimeOf } from './regimes';
import { knows, useOf } from './state';
import { mainFaith } from '../society/faith';
import { TECHS } from './techs';
import { dread, talksFirst } from './warfare';
import { chases } from '../society/laurels';
import { anew } from '../events/news';
import { toldDeath } from '../events/telling';

/**
 * Le concert des puissances.
 *
 * Un village en veut à son voisin. Une grande puissance, elle, regarde toute la planète, et y trouve toujours quelqu'un qui la gêne.
 *
 * Lois du monde :
 * - deux puissances n'ont pas besoin de se toucher pour se détester : il suffit qu'elles aient besoin des mêmes choses ;
 * - on ne passe pas de la paix à la guerre. Entre les deux, il y a des crises : un rien les allume, et deux orgueils les règlent ;
 * - céder coûte l'honneur, et l'on s'en souvient à la crise suivante. S'entendre ne coûte que du temps ;
 * - la bombe rend les crises plus longues et les guerres plus rares ;
 * - une paix qui humilie prépare la guerre d'après.
 */
const DAY = 24, YEAR = 360 * DAY;
/** Ce qu'il faut de monde derrière soi pour compter, et combien on en retient. */
const WEIGHT = 300, MOST = 6;
/** Depuis la Renaissance, on a des ambassadeurs, des navires qui reviennent, et de quoi se fâcher très loin de chez soi. */
const FIRST = 9;
/** En dessous, il ne se passe rien entre elles. */
const COLD = 0.35;
/** Au-delà de tant de jours de route, une armée n'arrive pas. (Au temps des voiles, on partait pour deux mois sans trouver cela long.) */
const MARCH = 45, SAIL_MARCH = 75;

export type Cause = 'foi' | 'mines' | 'frontiere' | 'armes' | 'mers' | 'regime' | 'rancune' | 'taille' | 'merveille' | 'couronne';
/** Pourquoi elles s'en veulent, pour l'écran : « Elles… ». */
export const CAUSE_WORDS: Record<Cause, string> = {
  foi: 'on n’y prie pas de la même façon',
  mines: 'il leur faut les mêmes mines',
  frontiere: 'leurs terres se touchent',
  armes: 'chacune compte les fusils de l’autre',
  mers: 'leurs navires et leurs avions se croisent partout',
  regime: 'on n’y est pas gouverné de la même façon',
  rancune: 'de vieux comptes ne sont pas réglés',
  taille: 'l’une des deux devient trop grande',
  merveille: 'elles bâtissent la même merveille, et il n’y en aura qu’une',
  couronne: 'l’une est en train de prendre la première place à l’autre',
};

export type CrisisId = 'salut' | 'fenetre' | 'dot' | 'oreille' | 'couloir' | 'carte' | 'filon' | 'cargo' | 'protege' | 'espion' | 'attentat' | 'avion' | 'fusees' | 'match';
export type How = 'cede' | 'accord' | 'guerre' | 'paix';
/** Ce sur quoi porte une crise : un gisement, un village, une technique, une personne (`id`), et son nom. */
export interface Stake {
  id: number;
  what: string;
}
export interface Crisis {
  kind: CrisisId;
  /** Celle qui demande quelque chose à l'autre. */
  by: number;
  stake: Stake;
  since: number;
  end: number;
}
export interface Page {
  what: CrisisId | 'guerre';
  tick: number;
  how: How;
  /** Qui en est sorti gagnant (-1 : personne). */
  won: number;
}
export interface Rivalry {
  a: number;
  b: number;
  /** De 0 (on se salue) à 1 (un mot de trop suffirait). */
  heat: number;
  why: Cause[];
  crisis: Crisis | null;
  last: number;
  /** La dernière fois qu'elles ont armé les autres. */
  lent: number;
  /** Un traité les calme jusque-là. */
  until: number;
  /** Elles se battent depuis (-1 : non), et qui l'emporte (plus de 0 : a). */
  war: number;
  tally: number;
  past: Page[];
}
/** Une guerre où presque tout le monde est entré. */
export interface GreatWar {
  name: string;
  tick: number;
  end: number;
  a: number;
  b: number;
  cities: number;
}
export const freshConcert = () => ({ pairs: [] as Rivalry[], wars: [] as GreatWar[], told: {} as Record<string, number> });
export type Concert = ReturnType<typeof freshConcert>;

const placeOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const Place = (t: Tribe) => capital(placeOf(t));
/** « à Tartur », « chez la tribu Vewe ». */
export const at = (t: Tribe) => (t.city ? `à ${t.city}` : `chez la tribu ${t.name}`);
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const domain = (p: People, t: Tribe) => realmOf(p, t).reduce((s, o) => s + o.population, 0);

/** Celles qui comptent, de la plus grande à la plus petite. */
export function powersOf(p: People): Tribe[] {
  return p.tribes.filter((t) => t.population > 0 && t.overlord < 0 && t.age >= FIRST && !!t.city)
    .map((t): [Tribe, number] => [t, domain(p, t)]).filter(([, n]) => n >= WEIGHT).sort((a, b) => b[1] - a[1]).slice(0, MOST).map(([t]) => t);
}
/** À quel point quelqu'un l'inquiète (0..1). Un vassal a les ennemis de sa suzeraine. */
export function tension(p: People, t: Tribe): number {
  if (!p.concert.pairs.length) return 0;
  let top = t;
  for (let k = 0; k < 8 && top.overlord >= 0; k++) top = p.tribes[top.overlord];
  let v = 0;
  for (const r of p.concert.pairs) if (r.a === top.id || r.b === top.id) v = Math.max(v, r.crisis || r.war >= 0 ? 1 : r.heat);
  return v;
}
export const rivalry = (p: People, A: Tribe, B: Tribe): Rivalry | undefined => p.concert.pairs.find((r) => (r.a === A.id && r.b === B.id) || (r.a === B.id && r.b === A.id));

// --- Ce qui les oppose ---

const FREE = new Set(['constitution', 'republique', 'democratie']);
/** Où en est chaque raison de s'en vouloir. */
export function causesOf(p: People, A: Tribe, B: Tribe, W: number, tick: number): [Cause, number][] {
  let ore = 0;
  for (const k of VEIN_KINDS) {
    const a = hunger(A, k), b = hunger(B, k), crown = p.lodes.crowns[k];
    if (a > 0.2 && b > 0.2) ore += 0.12 * Math.min(a, b);
    if ((crown === B.id && a > 0.2) || (crown === A.id && b > 0.2)) ore += 0.09;
  }
  if ([[A, B], [B, A]].some(([X, Y]) => (X.veins.shut[Y.id] ?? 0) > tick)) ore += 0.12;
  const near = Math.min(...realmOf(p, A).filter((t) => t.population >= 60).flatMap((X) => realmOf(p, B).filter((t) => t.population >= 60).map((Y) => wayTo(p, X, Y, W))));
  const drilled = Math.min(useOf(A, 'regiments'), useOf(B, 'regiments'));
  const far = (t: Tribe) => t.modern.reach >= 0.4 || (sails(t) && t.ships >= 6);
  const one = regimeOf(p, A), two = regimeOf(p, B);
  const grief = balance(A, B).grief + balance(B, A).grief, a = domain(p, A), b = domain(p, B);
  let all = 0;
  for (const t of p.tribes) all += Math.max(0, t.population);
  const dream = (t: Tribe) => p.monuments.find((m) => m.tribe === t.id && m.works && m.built < 1 && !m.ruin && EDIFICES[m.works.id].wonder)?.works!.id;
  const mine = dream(A), pray = mainFaith(A), pray2 = mainFaith(B);
  return ([
    // On s'est battu cent ans pour cela, puis on a trouvé d'autres raisons.
    ['foi', pray >= 0 && pray2 >= 0 && pray !== pray2 ? (Math.max(A.age, B.age) <= 11 ? 0.16 : Math.max(A.age, B.age) <= 13 ? 0.05 : 0) : 0],
    ['mines', Math.min(0.34, ore)],
    ['frontiere', 0.22 * clamp(1 - near / 20)],
    ['armes', drilled > 0.3 ? 0.06 + 0.1 * Math.min(supply(A), supply(B)) : 0],
    ['mers', far(A) && far(B) ? 0.08 : 0],
    ['regime', one && two && FREE.has(one) !== FREE.has(two) ? (Math.min(A.age, B.age) >= 13 ? 0.22 : 0.14) : 0],
    ['rancune', 0.24 * Math.min(1.4, grief)],
    ['merveille', mine && mine === dream(B) ? 0.12 : 0],
    ['couronne', chases(p, A, B) ? 0.1 : 0],
    ['taille', Math.max(a, b) > 0.42 * all && Math.max(a, b) > 1.4 * Math.min(a, b) ? 0.14 : 0],
  ] as [Cause, number][]).sort((x, y) => y[1] - x[1]);
}
/** Et ce qui les rapproche. */
function bondsOf(p: People, A: Tribe, B: Tribe, r: Rivalry, tick: number): number {
  const trade = [[A, B], [B, A]].some(([X, Y]) => Object.values(X.modern.from).includes(Y.id) || Object.values(X.veins.from).includes(Y.id));
  const good = Math.min(balance(A, B).good, balance(B, A).good);
  return (trade || laneBetween(A, B) > 0.3 ? 0.1 : 0) + 0.2 * Math.min(1.5, good) + (tick < r.until ? 0.22 : 0) + (allied(A, B) ? 0.3 : 0) + (p.nations >= 0 ? 0.06 : 0);
}

// --- Les crises ---

interface Ctx {
  p: People;
  world: World;
  /** Celle qui demande, et celle à qui l'on demande. */
  A: Tribe;
  B: Tribe;
  tick: number;
  rng: Rng;
}
interface CrisisKind {
  name: string;
  from: number;
  to: number;
  weight: number;
  /** Combien cela échauffe les esprits. */
  stir: number;
  /** Faut-il que cela arrive ici ? null : rien ne s'y prête. */
  spark: (c: Ctx) => Stake | null;
  begin: (c: Ctx, s: Stake) => string;
  /** W l'emporte, L ravale son discours. */
  won: (c: Ctx, s: Stake, W: Tribe, L: Tribe) => string;
  deal: (c: Ctx, s: Stake) => string;
  /** La raison, dans la phrase de la guerre. */
  why: (c: Ctx, s: Stake) => string;
}
const nobody = (id = -1): Stake => ({ id, what: '' });
/** Celle de ses vassales qui est la plus proche d'une autre puissance, et assez grande pour que l'on se la dispute. */
const nearest = (p: People, B: Tribe, A: Tribe, W: number, from = 30) => realmOf(p, B).filter((t) => t !== B && t.overlord === B.id && t.population >= from && !t.atWar.length).sort((a, b) => wayTo(p, a, A, W) - wayTo(p, b, A, W))[0];
/** Un sac d'argent qui change de coffre. */
const pays = (from: Tribe, to: Tribe, share: number) => { const coins = share * from.silver; (from.silver -= coins), (to.silver += coins); };
/** La plus malheureuse de celles qui obéissent à B, assez grande pour que l'on en parle. */
const unhappy = (p: People, B: Tribe) => realmOf(p, B).filter((t) => t !== B && t.population >= 40 && t.overlord === B.id && (t.strain > 0.28 || t.bond === 'conquête') && !t.atWar.length).sort((a, b) => b.strain * Math.sqrt(b.population) - a.strain * Math.sqrt(a.population))[0];

export const CRISES: Record<CrisisId, CrisisKind> = {
  salut: {
    name: 'Le salut en mer', from: 9, to: 12, weight: 1, stir: 0,
    spark: ({ A, B }) => (sails(A) && sails(B) && A.ships >= 2 && B.ships >= 2 ? nobody() : null),
    begin: ({ A, B }) => `En pleine mer, un navire de ${placeOf(A)} croise celui de ${placeOf(B)} et attend son salut : trois coups de canon, et le pavillon un peu plus bas. ${Place(B)} tire bien trois coups. Les trois touchent.`,
    won: ({ A, B }, _, W, L) => {
      if (W === A) return pays(B, A, 0.05), `${Place(B)} paie les planches, le mât et la perruque de l’amiral. Ses capitaines salueront désormais les premiers, les dents serrées.`;
      return `L’amiral de ${placeOf(L)} attendait un salut. Il l’attend encore, et ses navires font maintenant un détour quand ils aperçoivent ceux de ${placeOf(W)}.`;
    },
    deal: () => 'On convient que les deux navires se salueront exactement en même temps. Il faut pour cela deux horloges, un traité de trente pages, et beaucoup de bonne volonté par temps de brume.',
    why: ({ A }) => `ils n’ont pas baissé leur pavillon devant ${placeOf(A)}`,
  },
  fenetre: {
    name: 'Trois envoyés par la fenêtre', from: 9, to: 11, weight: 1.3, stir: 0.12,
    spark: ({ A, B }) => { const a = mainFaith(A), b = mainFaith(B); return a >= 0 && b >= 0 && a !== b ? nobody() : null; },
    begin: ({ A, B }) => `Trois envoyés de ${placeOf(A)} viennent parler de religion au palais de ${placeOf(B)}. La discussion est courte : on les jette par la fenêtre. Ils tombent de dix-sept mètres dans un tas de fumier, et se relèvent. ${Place(A)} dit que c’est un miracle. ${Place(B)} dit que c’est du fumier.`,
    won: ({ A, B }, _, W) => (W === A ? `${Place(B)} fait des excuses, et poser des grilles à ses fenêtres. Le tas de fumier reste où il est : on vient de loin pour le toucher.` : `${Place(A)} anoblit ses trois envoyés, et n’en parle plus. L’un d’eux s’appellera désormais monsieur de Haute-Chute.`),
    deal: () => 'Chacun priera chez soi comme il l’entend. Un article ajouté à la main précise que l’on négociera toujours au rez-de-chaussée.',
    why: () => 'leurs envoyés sont sortis par la fenêtre',
  },
  dot: {
    name: 'La dot', from: 9, to: 11, weight: 1.2, stir: 0.04,
    spark: ({ p, world, A, B }) => { const V = A.rule === 'chef' && B.rule === 'chef' ? nearest(p, B, A, world.width) : undefined; return V ? { id: V.id, what: placeOf(V) } : null; },
    begin: ({ A, B }, s) => `Le mariage avait été superbe. La dot, c’était ${s.what}. Trois ans plus tard, ${placeOf(B)} n’a toujours pas envoyé les clefs, et ${placeOf(A)} fait relire le contrat à voix haute devant l’ambassadeur, deux fois.`,
    won: ({ p, A, B, tick }, s, W) => {
      if (W !== A) return `On retrouve enfin la dernière page du contrat, au fond d’un coffre de ${placeOf(B)} : la dot, c’était six tapisseries et un cheval. ${Place(A)} remercie pour le cheval.`;
      submit(p, p.tribes[s.id], A, 'serment', tick);
      return `${capital(s.what)} change de maître un mardi, entre la soupe et le fromage. On décroche un blason, on en cloue un autre, celui de ${placeOf(A)}, et l’on demande si les impôts changent aussi. Non.`;
    },
    deal: ({ p }, s) => ((p.tribes[s.id].franchise = true), `Les notaires trouvent une issue : ${s.what} ira au premier enfant du couple. En attendant, elle choisit ses échevins toute seule. Le couple ne se parle plus depuis deux ans.`),
    why: ({ B }, s) => `${s.what} était dans la dot, et ${placeOf(B)} garde les clefs`,
  },
  oreille: {
    name: 'L’oreille du capitaine', from: 10, to: 12, weight: 1.1, stir: 0.06,
    spark: ({ A, B }) => (sails(A) && A.ships >= 2 && B.harbour >= 0 ? nobody() : null),
    begin: ({ A, B }) => `Un capitaine pose un bocal sur la table du conseil de ${placeOf(A)}. Dedans, il y a son oreille. Les gardes-côtes de ${placeOf(B)} l’ont coupée sept ans plus tôt, en cherchant du sucre de contrebande. Personne ne demande pourquoi il a attendu sept ans.`,
    won: ({ A, B }, _, W) => {
      if (W === A) return pays(B, A, 0.06), `${Place(B)} paie l’oreille au prix du sucre. Le capitaine garde le bocal, et plus personne ne le laisse payer à boire.`;
      return `Quelqu’un pense enfin à soulever la perruque du capitaine : il a ses deux oreilles. À ${placeOf(A)}, on range le bocal et l’on parle d’autre chose. À ${placeOf(B)}, on fouille désormais les navires deux fois.`;
    },
    deal: () => 'On s’entend sur le nombre de navires que chacun peut fouiller, et sur ce que l’on n’a plus le droit de couper. La liste est plus longue que prévu.',
    why: () => 'ils coupent les oreilles des capitaines',
  },
  couloir: {
    name: 'Le couloir', from: 13, to: 15, weight: 1.2, stir: 0.12,
    spark: ({ p, world, A, B }) => { const V = nearest(p, B, A, world.width, 40); return V ? { id: V.id, what: placeOf(V) } : null; },
    begin: ({ A, B }, s) => `${Place(A)} demande un couloir : une route et une voie ferrée à travers ${s.what}, qui est à ${placeOf(B)}, « pour rendre visite à de la famille ». Sur la carte du ministre, le couloir est plus large que le pays.`,
    won: ({ p, A, B, tick }, s, W) => {
      if (W !== A) return `Le couloir ne sera pas percé. À ${placeOf(A)}, on découvre que la famille peut très bien venir par le train de nuit, et que l’on n’avait pas tellement envie de la voir.`;
      submit(p, p.tribes[s.id], A, 'conquête', tick);
      return `Quatre messieurs signent dans une ville d’eaux, sans inviter ${s.what}, qu’ils donnent à ${placeOf(A)}. Celui de ${placeOf(B)} agite un papier en descendant de l’avion : « C’est la paix pour toute notre vie. » On change les plaques des rues le lendemain.`;
    },
    deal: (_, s) => `Un seul train passera, une fois par semaine, portes plombées et rideaux baissés. À ${s.what}, les enfants lui font de grands signes quand même.`,
    why: (_, s) => `il leur faut un couloir à travers ${s.what}`,
  },
  carte: {
    name: 'L’affaire de l’atlas', from: 9, to: 13, weight: 0.7, stir: -0.12,
    spark: ({ p, B }) => { const V = realmOf(p, B).filter((t) => t !== B && t.population >= 30).sort((a, b) => a.population - b.population)[0]; return V ? { id: V.id, what: placeOf(V) } : null; },
    begin: ({ A, B }, s) => `Le nouvel atlas de ${placeOf(A)} est magnifique : douze cartes, coloriées à la main. Sur la septième, ${s.what} est de la couleur de ${placeOf(A)}. À ${placeOf(B)}, on en achète un seul exemplaire, et l’on rappelle l’ambassadeur.`,
    won: ({ A }, s, W, L) => (W === A ? `La septième carte ne sera pas corrigée. ${Place(L)} fait savoir qu’elle n’a jamais bien su lire une carte, et qu’il y a plus grave.` : `Trois cents atlas repartent chez l’imprimeur. On y colle à la main un petit papier : ${s.what} est à ${placeOf(W)}. Chez les collectionneurs, un exemplaire sans papier vaut déjà une maison.`),
    deal: (_, s) => `Après six semaines de lettres, on trouve la solution : dans la prochaine édition, ${s.what} sera dessinée en blanc, avec la légende « voir note ». Il n’y a pas de note.`,
    why: (_, s) => `${s.what} n’est pas de cette couleur-là`,
  },
  filon: {
    name: 'La course au filon', from: 10, to: 16, weight: 1.5, stir: 0,
    spark: ({ p, A, B }) => {
      let best = -1, top = 0.35;
      p.lodes.list.forEach((v, k) => {
        const h = Math.min(hunger(A, v.kind), hunger(B, v.kind)) + 0.1 * v.size;
        if (v.owner < 0 && v.lord < 0 && v.left > 0.2 * v.full && v.known.includes(A.id) && v.known.includes(B.id) && h > top) (top = h), (best = k);
      });
      return best < 0 ? null : { id: best, what: p.lodes.list[best].name };
    },
    begin: ({ p, A, B }, s) => `Des arpenteurs de ${placeOf(A)} plantent leurs piquets ${atPlace(s.what)}, et en trouvent d’autres, peints aux couleurs de ${placeOf(B)}. Il y a là-dessous ${VEINS[p.lodes.list[s.id].kind].some}, et les deux villes en manquent. On se salue, on arrache les piquets des autres, puis chacun envoie quelqu’un demander des ordres.`,
    won: ({ p, world, tick }, s, W, L) => {
      open(p, world, p.lodes.list[s.id], W, tick);
      return `${Place(L)} rappelle ses arpenteurs, « pour raisons de santé ». Le lendemain, un seul drapeau flotte ${atPlace(s.what)}, celui de ${placeOf(W)}, et les foreuses arrivent.`;
    },
    deal: ({ p, world, tick, A, B }, s) => {
      const v = p.lodes.list[s.id], [near, other] = distTo(A, v, world.width) <= distTo(B, v, world.width) ? [A, B] : [B, A];
      open(p, world, v, near, tick);
      v.lord = other.id;
      v.share = 0.45;
      record(v, 'concession', tick, near.id, other.id);
      return `On partage ${s.what} sur une carte, avec une règle. ${Place(near)} creusera, ${placeOf(other)} prendra presque la moitié. Sur place, on découvre que le trait passe au milieu de la cantine.`;
    },
    why: ({ p }, s) => `il n’y a pas assez ${VEINS[p.lodes.list[s.id].kind].of} ${atPlace(s.what)} pour deux`,
  },
  cargo: {
    name: 'Le cargo arraisonné', from: 11, to: 16, weight: 1, stir: 0,
    spark: ({ A, B }) => ((A.modern.reach >= 0.4 || sails(A)) && (B.harbour >= 0 || B.modern.reach >= 0.4) && A.modern.stock.armes > 8 ? nobody() : null),
    begin: ({ A, B }) => `Au large, ${placeOf(B)} arrête un cargo de ${placeOf(A)} qui transportait des machines à coudre. Les machines à coudre ont un canon et une crosse. ${Place(A)} exige son navire, sa cargaison et des excuses, dans cet ordre.`,
    won: ({ A, B }, _, W, L) => {
      if (W === A) {
        const coins = 0.08 * B.silver;
        (B.silver -= coins), (A.silver += coins);
        return `Le cargo rentre à ${placeOf(A)}, repeint à neuf aux frais de ${placeOf(B)}, avec un sac d’argent dans la cabine du capitaine et un mot : « Une erreur de nos douanes ».`;
      }
      const guns = 0.3 * A.modern.stock.armes;
      (A.modern.stock.armes -= guns), (B.modern.stock.armes += guns);
      return `${Place(L)} explique qu’elle n’a jamais eu de cargo de ce nom. ${Place(W)} garde les machines à coudre, et ses soldats apprennent à s’en servir.`;
    },
    deal: () => 'Le cargo repart vide, l’équipage bronzé. On crée une commission des douanes, qui se réunira tous les ans dans une ville d’eaux.',
    why: ({ A, B }) => `on n’arrête pas un navire de ${placeOf(A)} parce que l’on s’appelle ${placeOf(B)}`,
  },
  protege: {
    name: 'La lettre', from: 10, to: 16, weight: 1.4, stir: 0.08,
    spark: ({ p, B }) => { const V = unhappy(p, B); return V ? { id: V.id, what: placeOf(V) } : null; },
    begin: ({ A, B }, s) => `Une lettre sans signature arrive à ${placeOf(A)}. Elle vient de ${s.what}, qui obéit à ${placeOf(B)} et ne l’a pas choisi : « Vous qui parlez si bien des peuples, venez. » On la lit au balcon, et la foule applaudit. À ${placeOf(B)}, on demande de quoi l’on se mêle.`,
    won: ({ p, A, B, tick }, s, W) => {
      const V = p.tribes[s.id];
      if (W !== A) {
        V.strain = Math.min(1, V.strain + 0.12);
        remember(V, A, 'abandon', -0.4, 'ils avaient promis de venir', tick, 0.8);
        return `${Place(A)} répond à ${s.what} qu’elle pense beaucoup à elle. La garnison de ${placeOf(B)} est doublée, et l’on cherche, maison par maison, qui sait si bien écrire.`;
      }
      free(V);
      remember(V, A, 'liberte', 0.9, 'c’est grâce à eux que nous sommes libres', tick, 1.4);
      remember(V, B, 'joug', -0.3, 'ils nous ont tenus', tick, 0.8);
      if (V.relations[A.id] === undefined) V.relations[A.id] = A.relations[V.id] = 0.5;
      return `En une nuit, ${placeOf(B)} retire sa garnison de ${s.what} et laisse les clefs sur la table. Au matin, ${s.what} est libre. Elle s’aperçoit aussi qu’elle a maintenant une très grande amie.`;
    },
    deal: ({ p, B }, s) => {
      const V = p.tribes[s.id];
      V.franchise = true;
      V.strain = Math.max(0, V.strain - 0.25);
      return `On s’entend sans demander son avis à ${s.what} : elle restera à ${placeOf(B)}, mais aura son conseil, son journal, et le droit de mettre son drapeau à côté de l’autre, un peu plus bas.`;
    },
    why: ({ B }, s) => `${s.what} appelle au secours, et ${placeOf(B)} n’entend rien`,
  },
  espion: {
    name: 'Le faux comptable', from: 11, to: 16, weight: 1, stir: -0.05,
    spark: ({ A, B }) => { const id = TECH_IDS.find((k) => knows(B, k) && !knows(A, k) && TECHS[k].era >= A.age - 1 && TECHS[k].era <= A.age + 1 && ['armée', 'sciences', 'industrie', 'énergie'].includes(TECHS[k].field) && TECHS[k].needs.every((n) => knows(A, n))); return id ? { id: TECH_IDS.indexOf(id), what: TECHS[id].name } : null; },
    begin: ({ A, B }, s) => `À l’arsenal de ${placeOf(B)}, le nouveau comptable posait beaucoup de questions et ne savait pas compter. Dans la doublure de son manteau, on trouve les plans de ce que ${placeOf(A)} cherche depuis des années : ${s.what}. ${Place(A)} réclame son touriste.`,
    won: ({ A }, s, W, L) => {
      if (W !== A) return `${Place(A)} n’a jamais entendu parler de ce monsieur. Il écrira ses mémoires en prison, où il apprend enfin à compter.`;
      steal(A, TECH_IDS[s.id]);
      return `${Place(L)} remet le faux comptable à la frontière, avec son manteau. Personne n’a pensé à vérifier l’autre doublure : à ${placeOf(W)}, les ingénieurs passent une très bonne semaine.`;
    },
    deal: ({ B }) => `Un pont, avant l’aube, dans le brouillard. Deux hommes partent en même temps de chaque bout et se croisent au milieu sans se regarder. ${Place(B)} avait, elle aussi, un comptable à récupérer.`,
    why: ({ A }) => `un « touriste » de ${placeOf(A)} dort en prison`,
  },
  attentat: {
    name: 'Deux coups de feu', from: 11, to: 14, weight: 0.8, stir: 0.22,
    spark: ({ p, A }) => {
      const chief = leaderOf(p, A), who = (p.members[A.id] ?? []).filter((i) => p.alive[i] && i !== chief && p.army[i] < 0 && p.age[i] >= 22 && p.age[i] <= 65 && p.health[i] > 0.3).sort((a, b) => p.prestige[b] - p.prestige[a])[0];
      return who === undefined || p.prestige[who] < 0.8 ? null : { id: who, what: p.names[who] };
    },
    begin: ({ p, A, B, tick }, s) => {
      toldDeath(p, s.id, tick);
      return `La voiture s’est trompée de rue et fait marche arrière. Deux coups de feu. ${s.what}, que tout ${placeOf(A)} connaissait, meurt sur la banquette. Celui qui a tiré a dix-neuf ans, et dans sa poche un billet acheté à ${placeOf(B)}. ${Place(A)} donne dix jours à ${placeOf(B)} pour s’expliquer.`;
    },
    won: ({ A, B }, s, W) => (W === A ? `${Place(B)} accepte tout : l’enquête, les excuses, et une rue ${s.what} dans son plus beau quartier. Les vieux généraux rangent leurs cartes, déçus.` : `L’enquête conclut au geste d’un fou, ce qui arrange tout le monde sauf la famille. ${Place(A)} enterre ${s.what} et ne dit plus rien. On s’inquiète justement de cela.`),
    deal: (_, s) => `Neuf jours, et autant de nuits blanches. Au dixième, on nomme des juges des deux villes, on se serre la main devant la tombe de ${s.what}, et les réservistes rentrent faire les foins.`,
    why: (_, s) => `${s.what} a été tué${/a$|e$/.test(s.what) ? 'e' : ''} sous leurs yeux`,
  },
  avion: {
    name: 'Le photographe de nuages', from: 13, to: 16, weight: 1, stir: 0.02,
    spark: ({ A, B }) => (useOf(A, 'avion') > 0.35 && A.modern.stock.avions >= 1 && B.age >= 12 ? nobody() : null),
    begin: ({ A, B }) => `Un avion de ${placeOf(A)} se pose en catastrophe dans un champ de betteraves, à deux pas de ${placeOf(B)}. Le pilote photographiait des nuages. On développe la pellicule : elle est très nette, et il n’y a pas un nuage dessus.`,
    won: ({ A, B }, _, W) => {
      if (W === A) return `${Place(B)} rend le pilote, avec un panier de betteraves. Les photographies restent, mais ${placeOf(A)} avait un deuxième avion, plus haut.`;
      A.modern.stock.avions = Math.max(0, A.modern.stock.avions - 1);
      return `${Place(A)} reconnaît que l’on peut confondre une usine et un nuage. ${Place(B)} démonte l’avion vis par vis, et en remonte deux.`;
    },
    deal: () => 'Le pilote rentre chez lui par le train. On signe un papier où chacun promet de ne plus voler au-dessus de l’autre, et où personne ne dit rien de ce qui vole beaucoup plus haut.',
    why: ({ A }) => `les avions de ${placeOf(A)} se croient chez eux partout`,
  },
  fusees: {
    name: 'Les treize jours', from: 14, to: 16, weight: 1.3, stir: 0.12,
    spark: ({ p, world, A, B }) => {
      if (useOf(B, 'fusee') < 0.3) return null;
      const V = realmOf(p, B).filter((t) => t !== B && t.population >= 40).sort((a, b) => wayTo(p, a, A, world.width) - wayTo(p, b, A, world.width))[0];
      return V ? { id: V.id, what: placeOf(V) } : null;
    },
    begin: ({ p, A, B }, s) => `Des bâches, des camions sans phares, et un matin six fusées debout ${at(p.tribes[s.id])}, le nez tourné vers ${placeOf(A)}. ${Place(B)} assure que c’est pour la météo. ${Place(A)} lui donne treize jours. Dans les deux villes, on fait des réserves de sucre.`,
    won: ({ p, A, B }, s, W) => (W === A ? `Au treizième jour, les camions reviennent sans phares, et ${s.what} retrouve ses vaches. ${Place(B)} annonce que la saison des tempêtes est finie.` : `Le treizième jour passe, puis le quatorzième. Les fusées sont toujours ${at(p.tribes[s.id])}. À ${placeOf(A)}, les enfants apprennent à se cacher sous les tables, et les adultes font semblant d’y croire.`),
    deal: ({ p, A, B }, s) => `Pendant treize jours, personne ne dort. Puis ${placeOf(B)} démonte ses fusées ${at(p.tribes[s.id])}, et ${placeOf(A)}, sans le dire à personne, démonte les siennes, qu’elle avait posées de l’autre côté. Depuis, les deux palais s’envoient une carte au Nouvel An. Personne n’y parle de l’affaire.`,
    why: () => 'on ne dort pas avec six fusées devant sa fenêtre',
  },
  match: {
    name: 'Le but refusé', from: 13, to: 16, weight: 0.6, stir: -0.15,
    spark: ({ A, B }) => (A.population >= 250 && B.population >= 250 ? nobody() : null),
    begin: ({ A, B }) => `Finale à ${placeOf(B)}. Dernière minute, un partout, ${placeOf(A)} marque, et l’arbitre dit non. Il est de ${placeOf(B)}. Dans la nuit, on brûle deux tramways et une ambassade. Personne ne parle plus de football, et tout le monde ne pense qu’à cela.`,
    won: ({ A }, _, W, L) => (W === A ? `Le match sera rejoué. L’arbitre ouvre un café loin d’ici, où l’on ne parle que de cartes. ${Place(L)} perd trois à zéro.` : `Le but reste refusé. À ${placeOf(L)}, on en montre la photographie aux enfants, comme d’autres montrent un champ de bataille.`),
    deal: () => 'On donne la coupe aux deux villes, six mois chacune. Elle disparaît au premier déménagement, et chacune jure que c’est l’autre.',
    why: () => 'il y avait but',
  },
};
export const CRISIS_IDS = Object.keys(CRISES) as CrisisId[];

const distTo = (t: Tribe, v: { x: number; y: number }, W: number) => {
  let dx = t.campX - v.x;
  dx -= Math.round(dx / W) * W;
  return Math.hypot(dx, t.campY - v.y);
};
/** Des plans dans une doublure : il ne reste plus qu'à comprendre. */
function steal(t: Tribe, id: TechId): void {
  if (t.modern.study !== id) (t.modern.study = id), (t.modern.done = 0);
  t.modern.done = Math.max(t.modern.done, 0.6 * TECHS[id].effort);
}

// --- Une fois par jour ---

export function dailyConcert(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  if (day % 30 === 19) assess(p, world, rng, chronicle, tick);
  for (const r of [...p.concert.pairs]) {
    const A = p.tribes[r.a], B = p.tribes[r.b];
    if (atWar(A, B)) {
      if (r.war < 0) (r.war = tick), (r.crisis = null), (r.tally = A.tally[B.id] ?? 0);
      if (day % 10 === 3) spreads(p, r, chronicle, tick);
    } else if (r.war >= 0) conclude(p, r, chronicle, tick);
    else if (r.crisis && tick >= r.crisis.end) resolve({ p, world, A: p.tribes[r.crisis.by], B: r.crisis.by === r.a ? B : A, tick, rng }, r, chronicle);
  }
}

/** Une fois par mois : qui compte, qui s'en veut, et ce qui pourrait mettre le feu. */
function assess(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number): void {
  const powers = powersOf(p), C = p.concert;
  C.pairs = C.pairs.filter((r) => {
    const A = p.tribes[r.a], B = p.tribes[r.b];
    return A.population > 0 && B.population > 0 && !sameRealm(p, A, B) && ((powers.includes(A) && powers.includes(B)) || r.war >= 0);
  });
  for (const A of powers) for (const B of powers) {
    if (A.id >= B.id || A.relations[B.id] === undefined || rivalry(p, A, B)) continue;
    C.pairs.push({ a: A.id, b: B.id, heat: 0.15, why: [], crisis: null, last: tick - YEAR, lent: -1e9, until: -1, war: -1, tally: 0, past: [] });
  }
  for (const r of C.pairs) if (r.heat > 0.5 && r.war < 0) (blocs(p, r, rng, chronicle, tick), proxies(p, r, rng, chronicle, tick));
  for (const t of p.tribes) if (t.overlord >= 0 && t.modern.open && t.population > 0) dreams(p, t, rng, chronicle, tick);
  for (const r of C.pairs) {
    const A = p.tribes[r.a], B = p.tribes[r.b], causes = causesOf(p, A, B, world.width, tick);
    r.why = causes.filter(([, v]) => v > 0.05).slice(0, 3).map(([k]) => k);
    r.heat += (clamp(0.08 + causes.reduce((s, [, v]) => s + v, 0) - bondsOf(p, A, B, r, tick)) - r.heat) * 0.08;
    if (r.war >= 0 || r.crisis || r.heat < COLD || tick - r.last < 1.5 * YEAR || C.pairs.some((o) => o.crisis)) continue;
    if (rng.chance(0.02 + 0.1 * (r.heat - COLD))) ignite(p, world, r, rng, chronicle, tick);
  }
  for (const t of p.tribes) if (t.modern.open) t.modern.alarm = tension(p, t);
}

/** Quand deux grandes se fâchent, les autres sont priées de choisir une chaise. */
function blocs(p: People, r: Rivalry, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const [a, b] of [[r.a, r.b], [r.b, r.a]]) {
    const A = p.tribes[a], B = p.tribes[b];
    if (tick - A.modern.wooed < 3 * YEAR || !rng.chance(0.08)) continue;
    // Celle qui l'aime mieux que l'autre, ou qui a ses propres raisons d'en vouloir à l'autre.
    const lean = (t: Tribe) => (t.relations[A.id] ?? -1) - (t.relations[B.id] ?? 0) + (rivalry(p, t, B)?.heat ?? 0) - (rivalry(p, t, A)?.heat ?? 0);
    const C = p.tribes.filter((t) => t !== A && t !== B && t.population >= 120 && t.overlord < 0 && t.modern.open && !!t.city && !t.atWar.length && !allied(t, A) && !allied(t, B) && t.relations[A.id] !== undefined && lean(t) > 0.25).sort((x, y) => lean(y) - lean(x))[0];
    if (!C || A.atWar.length) continue;
    A.modern.wooed = tick;
    (A.allies.push(C.id), C.allies.push(A.id));
    // Une alliance qui ne repose que sur un ennemi s'oublierait au premier printemps.
    remember(A, C, 'pacte', 0.45, 'nous avons signé le même pacte', tick, 0.9);
    remember(C, A, 'pacte', 0.45, 'nous avons signé le même pacte', tick, 0.9);
    r.heat = clamp(r.heat + 0.05);
    chronicle.add(tick, anew(p, 'pacte', [
      `${Place(A)} et ${placeOf(C)} signent un pacte d’amitié. Il compte quarante articles, et pas un ne dit contre qui. À ${placeOf(B)}, on le lit deux fois, et l’on commande des canons.`,
      `Grandes manœuvres communes de ${placeOf(A)} et de ${placeOf(C)}, « purement défensives », face à une colline qui ressemble beaucoup à ${placeOf(B)}. Les deux villes sont maintenant alliées.`,
      `Un dîner, trois toasts, une signature entre le fromage et le dessert : ${placeOf(C)} se range derrière ${placeOf(A)}. L’ambassadeur de ${placeOf(B)}, assis en bout de table, a tout compris au changement des petits cartons.`,
      `${Place(C)} change ses fusils pour ceux de ${placeOf(A)}, puis ses boutons, puis ses cartes, où ${placeOf(B)} est maintenant en rouge. On dit « le bloc » en parlant d’elles deux.`,
    ]), A.id);
    return;
  }
}

/** Se battre sans se battre : la guerre de deux autres, avec ses fusils à soi. */
function proxies(p: People, r: Rivalry, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (tick - r.lent < 2 * YEAR || !rng.chance(0.15)) return;
  const A = p.tribes[r.a], B = p.tribes[r.b], powers = new Set(p.concert.pairs.flatMap((o) => [o.a, o.b]));
  const likes = (t: Tribe) => (t.relations[A.id] ?? 0) - (t.relations[B.id] ?? 0) + (allied(t, A) ? 0.5 : 0) - (allied(t, B) ? 0.5 : 0);
  let best: [Tribe, Tribe] | null = null, top = 0.3;
  for (const X of p.tribes) if (X.population >= 40 && X.overlord < 0 && !powers.has(X.id)) for (const id of X.atWar) {
    const Y = p.tribes[id], gap = likes(X) - likes(Y);
    if (Y.population >= 40 && Y.overlord < 0 && !powers.has(id) && gap > top && !atWar(A, X) && !atWar(B, Y)) (top = gap), (best = [X, Y]);
  }
  if (!best) return;
  r.lent = tick;
  const [X, Y] = best;
  for (const [from, to, foe] of [[A, X, B], [B, Y, A]] as const) {
    const guns = Math.min(0.2 * from.modern.stock.armes, 0.5 * to.population);
    from.modern.stock.armes -= guns;
    if (to.modern.open) to.modern.stock.armes += guns;
    else to.kit.muskets += Math.round(guns);
    remember(to, from, 'aide', 0.4, 'leurs fusils sont arrivés quand il le fallait', tick, 1);
    remember(foe, from, 'caisses', -0.15, 'ils arment les ennemis de nos amis', tick, 0.8);
  }
  r.heat = clamp(r.heat + 0.05);
  chronicle.add(tick, anew(p, 'proxy', [
    `Dans la guerre entre ${placeOf(X)} et ${placeOf(Y)}, les fusils des uns sortent tout neufs des usines de ${placeOf(A)}, et ceux des autres de ${placeOf(B)}. Les deux grandes villes déplorent ensemble que l’on se batte encore.`,
    `${Place(A)} envoie des « conseillers » ${at(X)}. ${Place(B)} envoie des « ingénieurs agronomes » ${at(Y)}. Ils ont le même âge, la même coupe de cheveux, et se saluent de loin.`,
    `Un photographe suit la guerre entre ${placeOf(X)} et ${placeOf(Y)}. Sur ses images, on lit très bien le nom de ${placeOf(A)} sur les caisses de gauche, et celui de ${placeOf(B)} sur celles de droite.`,
  ]), X.id);
}

/** Un rien. Le monde fournit toujours de quoi. */
function ignite(p: People, world: World, r: Rivalry, rng: Rng, chronicle: Chronicle, tick: number): void {
  // Ni celles que ces deux-là ont déjà eues, ni celle que tout le monde vient de lire dans les gazettes à propos de deux autres.
  const recent = [...r.past.slice(-3).map((o) => o.what), ...p.concert.pairs.filter((o) => o !== r).flatMap((o) => [o.crisis?.kind, ...o.past.filter((q) => tick - q.tick < 4 * YEAR).map((q) => q.what)])];
  const list: { kind: CrisisId; c: Ctx; stake: Stake; w: number }[] = [];
  for (const [a, b] of [[r.a, r.b], [r.b, r.a]]) {
    const c: Ctx = { p, world, A: p.tribes[a], B: p.tribes[b], tick, rng };
    for (const kind of CRISIS_IDS) {
      const d = CRISES[kind], age = Math.min(c.A.age, c.B.age);
      if (age < d.from || Math.max(c.A.age, c.B.age) > d.to || recent.includes(kind) || (d.stir > 0.15 && r.heat < 0.5)) continue;
      const stake = d.spark(c);
      if (stake) list.push({ kind, c, stake, w: d.weight * (0.7 + 0.6 * (1 - will(p, c.A).caution)) });
    }
  }
  if (!list.length) return;
  let u = rng.next() * list.reduce((s, o) => s + o.w, 0);
  const { kind, c, stake } = list.find((o) => (u -= o.w) <= 0) ?? list[list.length - 1];
  r.crisis = { kind, by: c.A.id, stake, since: tick, end: tick + (14 + rng.int(20)) * DAY };
  r.heat = clamp(r.heat + 0.12);
  chronicle.add(tick, CRISES[kind].begin(c, stake), c.A.id);
}

/** Ce qu'elle a dans le ventre, ces jours-là. */
export function nerve(p: People, X: Tribe, Y: Tribe, r: Rivalry, stir: number): number {
  const might = (t: Tribe) => Math.max(1, strength(p, t) + vassalHelp(p, t));
  // Qui a cédé la dernière fois n'a plus envie de recommencer.
  const shy = r.past.slice(-2).filter((o) => o.how === 'cede' && o.won === Y.id).length;
  return 0.25 + 0.55 * (1 - will(p, X).caution) + 0.3 * clamp(might(X) / might(Y) - 1, -0.6, 0.6) + 0.25 * r.heat + stir + 0.12 * shy - 0.17 * dread(p, X, Y) - 0.5 * talksFirst(p, X, Y) - (X.atWar.length ? 0.25 : 0) - 0.2 * X.crisis;
}

/** Un général en robe de chambre regarde la carte : y a-t-il seulement un chemin ? */
function canMeet(p: People, world: World, A: Tribe, B: Tribe): boolean {
  return [[A, B], [B, A]].some(([X, Y]) => (routeTo(p, world, X, Y)?.days ?? Infinity) < (X.age < 12 ? SAIL_MARCH : MARCH));
}

/** Le délai est passé. L'une cède, on s'entend, ou l'on n'a plus le choix. */
function resolve(c: Ctx, r: Rivalry, chronicle: Chronicle): void {
  const { p, A, B, tick, rng } = c, { kind, stake } = r.crisis!, d = CRISES[kind];
  const a = nerve(p, A, B, r, d.stir) + 0.3 * (rng.next() - 0.5), b = nerve(p, B, A, r, d.stir) + 0.3 * (rng.next() - 0.5);
  r.crisis = null;
  r.last = tick;
  const page = (how: How, won: number) => (r.past.push({ what: kind, tick, how, won }), r.past.splice(0, r.past.length - 8));
  if (Math.min(a, b) > 0.5 && Math.max(a, b) > 0.76 && !A.atWar.length && leaderOf(p, A) >= 0 && canMeet(p, c.world, A, B)) {
    page('guerre', -1);
    r.heat = 1;
    declareWar(p, A, B, leaderOf(p, A), [d.why(c, stake)], p.tribes.filter((t) => t.population > 0), chronicle, tick, '', 'puissance');
    return;
  }
  // Les fusées et le filon d'une crise peuvent avoir changé de mains entre-temps.
  if (kind === 'filon' && p.lodes.list[stake.id].owner >= 0) return;
  if ((kind === 'protege' || kind === 'fusees') && p.tribes[stake.id].population <= 0) return;
  if ((kind === 'dot' || kind === 'couloir') && (p.tribes[stake.id].population <= 0 || p.tribes[stake.id].overlord !== B.id)) return;
  if (Math.abs(a - b) > 0.2) {
    const [W, L] = a > b ? [A, B] : [B, A], chief = leaderOf(p, W);
    chronicle.add(tick, d.won(c, stake, W, L), W.id);
    page('cede', W.id);
    remember(L, W, 'humiliation', -0.35, 'il a fallu baisser la tête devant eux', tick, 1.1);
    if (chief >= 0) honor(p, chief, 0.4, `a fait céder ${placeOf(L)}`);
    shake(L, 0.12);
    r.heat = clamp(r.heat - 0.1);
    return;
  }
  chronicle.add(tick, d.deal(c, stake), A.id);
  page('accord', -1);
  for (const [X, Y] of [[A, B], [B, A]]) remember(X, Y, 'accord', 0.25, 'nous avons su nous arrêter à temps', tick, 0.8);
  r.until = tick + (4 + rng.int(4)) * YEAR;
  r.heat = clamp(r.heat - 0.25);
}

// --- La guerre, quand elle vient ---

const NTH = ['la Grande Guerre', 'la Deuxième Grande Guerre', 'la Troisième Grande Guerre', 'la Quatrième Grande Guerre'];
/** Ce qu'il faut de batailles d'avance pour dicter la paix. */
const CLEAR = 1.4;
/** X l'emporte sur Y : dans la guerre des grandes, tout compte, même la bataille d'une vassale au bout du monde. */
export function scored(p: People, X: Tribe, Y: Tribe, v: number): void {
  for (const r of p.concert.pairs) {
    const A = p.tribes[r.a], B = p.tribes[r.b];
    if (!atWar(A, B)) continue;
    const side = (t: Tribe) => (t === A || (atWar(t, B) && !atWar(t, A)) ? 1 : t === B || (atWar(t, A) && !atWar(t, B)) ? -1 : 0);
    const one = side(X);
    if (one && side(Y) === -one) r.tally = clamp(r.tally + one * v, -9, 9);
  }
}
/** Une affaire entre deux villes, puis tout le monde y est. */
function spreads(p: People, r: Rivalry, chronicle: Chronicle, tick: number): void {
  const C = p.concert, A = p.tribes[r.a], B = p.tribes[r.b];
  // (Il faut le temps d'oublier : deux guerres mondiales en deux ans, c'est la même.)
  if (tick - r.war < 20 * DAY || C.wars.some((w) => w.end < 0 || tick - w.end < 7 * YEAR) || C.wars.length >= NTH.length) return;
  const camp = (X: Tribe, Y: Tribe) => p.tribes.filter((t) => t.population >= 120 && t.modern.open && (t === X || atWar(t, Y)));
  const one = camp(A, B), two = camp(B, A), n = one.length + two.length;
  if (n < 5) return;
  const name = NTH[C.wars.length];
  C.wars.push({ name, tick, end: -1, a: r.a, b: r.b, cities: n });
  chronicle.add(tick, C.wars.length === 1
    ? `On avait dit : « Rentrés pour les moissons. » Elle engage maintenant ${n} villes, de ${placeOf(A)} à ${placeOf(B)}, et des gens qui n’auraient pas su trouver l’une ou l’autre sur une carte. Les gazettes cherchent un mot plus grand que « guerre », et n’en trouvent pas. On l’appelle la Grande Guerre.`
    : `Il a fallu mettre un numéro. ${n} villes se battent, derrière ${placeOf(A)} ou derrière ${placeOf(B)}, et les vieux qui avaient fait l’autre regardent partir leurs petits-fils sur le même quai. C’est ${name}.`, A.id);
}

/** Les armes se taisent. Ce que l'on écrit ce jour-là décide de la suite. */
function conclude(p: People, r: Rivalry, chronicle: Chronicle, tick: number): void {
  const A = p.tribes[r.a], B = p.tribes[r.b], great = p.concert.wars.find((w) => w.end < 0 && w.a === r.a && w.b === r.b), t = r.tally;
  r.war = -1;
  r.tally = 0;
  r.last = tick;
  r.heat = 0.2;
  r.until = tick + 9 * YEAR;
  if (great) great.end = tick;
  // Une ville prise n'a plus rien à signer : on ne lui demande que ses clefs.
  if (A.population <= 0 || B.population <= 0 || A.overlord >= 0 || B.overlord >= 0) return;
  const [W, L] = t >= 0 ? [A, B] : [B, A], clear = Math.abs(t) >= CLEAR;
  r.past.push({ what: 'guerre', tick, how: 'paix', won: clear ? W.id : -1 });
  if (!clear) {
    if (great) chronicle.add(tick, `À onze heures, partout à la fois, les canons s’arrêtent, et l’on entend les oiseaux. ${capital(great.name)} n’a pas de vainqueur. On rend les prisonniers, on garde les frontières, et chaque village fait graver une pierre avec beaucoup trop de noms.`, A.id);
    return;
  }
  // Ceux que le vaincu tenait sans leur demander leur avis : on les lui retire.
  const freed = realmOf(p, L).filter((v) => v !== L && v.overlord === L.id && v.population >= 25 && (v.strain > 0.25 || v.bond === 'conquête' || v.population >= 150)).sort((a, b) => b.population - a.population).slice(0, great ? 4 : 2);
  for (const v of freed) (free(v), remember(v, W, 'liberte', 0.5, 'leur victoire nous a rendus libres', tick, 1.2));
  remember(L, W, 'humiliation', -0.7, 'ils nous ont fait signer à genoux', tick, 1.4);
  shake(L, 0.35);
  if (!great && !freed.length) return;
  const names = freed.map(placeOf), list = names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0];
  const boy = (p.members[L.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 14 && p.age[i] <= 24).sort((a, b) => p.drive[b] - p.drive[a])[0];
  chronicle.add(tick, `La paix se signe chez ${W.rule === 'chef' ? title(p, W).replace(/^L/, 'l') : `les vainqueurs, à ${placeOf(W)}`}, dans une salle toute en miroirs. Deux cents articles.${names.length ? ` ${Place(L)} perd ${list}, qui ${names.length > 1 ? 'deviennent libres' : 'devient libre'}.` : ''} Elle paiera pendant des années.${boy !== undefined && hash(boy, tick) < 0.7 ? ` Dans le couloir, ${p.names[boy]}, qui gardait les manteaux de la délégation, a tout entendu, et n’oubliera pas.` : ''}`, W.id);
}

/** Une puissance qui a la bombe en face d'une autre qui l'a : la guerre froide a sa ligne dans la fiche. */
export const frozen = (p: People, r: Rivalry): boolean => armedForDoom(p.tribes[r.a]) && armedForDoom(p.tribes[r.b]);
/** « On se salue », « On se surveille »… */
export const moodOf = (heat: number): string => (heat < 0.22 ? 'On se salue' : heat < COLD ? 'On se surveille' : heat < 0.52 ? 'On s’arme' : heat < 0.72 ? 'On ne se parle plus' : 'Un mot de trop suffirait');

// --- Ce que l'affichage montre ---

export interface RivalryView {
  a: number;
  b: number;
  heat: number;
  why: Cause[];
  mood: string;
  cold: boolean;
  /** La crise en cours : laquelle, qui demande, sur quoi, et combien de jours il reste. */
  crisis: { name: string; by: number; what: string; days: number } | null;
  war: number;
  past: Page[];
}
export interface PowerView {
  id: number;
  /** Tout son domaine : combien de gens, combien de villages. */
  folk: number;
  villages: number;
  might: number;
}
export interface ConcertView {
  powers: PowerView[];
  pairs: RivalryView[];
  wars: GreatWar[];
}
const seen = new WeakMap<People, { day: number; view: ConcertView }>();
/** Refait une fois par jour : compter les domaines et les forces n'est pas gratuit. */
export function concertView(p: People, tick: number): ConcertView {
  const day = Math.floor(tick / DAY), old = seen.get(p);
  if (old && old.day === day) return old.view;
  const powers = powersOf(p);
  const view: ConcertView = {
    powers: powers.map((t) => ({ id: t.id, folk: domain(p, t), villages: realmOf(p, t).length - 1, might: Math.round(strength(p, t) + vassalHelp(p, t)) })),
    pairs: p.concert.pairs.map((r) => ({
      a: r.a, b: r.b, heat: r.heat, why: r.why, mood: r.war >= 0 ? 'En guerre' : moodOf(r.heat), cold: frozen(p, r), war: r.war, past: r.past,
      crisis: r.crisis && { name: CRISES[r.crisis.kind].name, by: r.crisis.by, what: r.crisis.stake.what, days: Math.max(0, Math.ceil((r.crisis.end - tick) / DAY)) },
    })),
    wars: p.concert.wars,
  };
  seen.set(p, { day, view });
  return view;
}
