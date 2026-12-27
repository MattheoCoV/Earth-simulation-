import { openTown } from '../modern/state';
import { LATER } from '../modern/later';
import { formToday } from '../modern/renewal';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { enjoys } from './goods';
import { cures } from './table';
import { isVillage } from './cohesion';
import type { MonumentForm } from './monuments';
import { Job, countJob } from './trades';
import { beginWork, hasWork, workForm, worksOf, type SuburbKind } from './works';

/**
 * Les faubourgs : ce qu'une ville du Moyen Âge bâtit pour tout le monde, et non pour un dieu ou pour un roi.
 *
 * Lois du monde :
 * - quand les étals ne tiennent plus sous des toiles, on les met à l'abri : une **halle** (celles de Paris datent de 1183, les souks couverts
 *   et les bazars à coupoles font le même travail plus au sud) ;
 * - des moines, ou une peste, apprennent qu'un malade seul meurt plus vite : un **hospice** (l'Hôtel-Dieu, le bimaristan de Damas,
 *   les 102 hôpitaux du roi khmer Jayavarman VII) ;
 * - se laver est un plaisir que l'on prend ensemble : des **bains** (étuves, hammams, saunas, bassins à degrés) ;
 * - des élèves venus de loin dorment dans les greniers : un **collège** (Oxford, les madrasas, Tombouctou, Nalanda) ;
 * - un marchand marche huit heures par jour, puis il lui faut un mur et de l'eau : un **relais** (auberge, caravansérail) ;
 * - seul le seigneur a le droit d'élever des pigeons : un **colombier**. Ils mangent les semailles des autres, et leur fiente engraisse ses champs ;
 * - des maîtres qui s'entendent veulent une salle pour s'entendre : la **maison des guildes** ;
 * - une ville qui sait faire une **horloge** veut que tout le monde l'entende, et un livre gravé une fois se vend cent fois : l'**imprimerie**.
 */
export function freshSuburb() {
  return {
    /** Le bâtiment du faubourg en chantier, dans la liste de ce qui est bâti (-1 : aucun). */
    yard: -1,
  };
}

/** Un bâtiment de plus pour tant de gens. */
const PER_HOUSE = 40;
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

const upper = (s: string) => s[0].toUpperCase() + s.slice(1);

interface Wish {
  kind: SuburbKind;
  want: number;
  /** La première fois au monde, puis les fois suivantes. */
  first: string;
  then: string;
}

function wishes(p: People, world: World, t: Tribe): Wish[] {
  const out: Wish[] = [], n = t.population, place = nameOf(t);
  const roads = Object.values(t.roads).filter((r) => r > 0.25).length;
  if (n >= 110 && t.market >= 0.4 && (t.fairs > 0 || t.guilds.length > 0 || countJob(p, t, Job.Merchant) >= 3))
    out.push({ kind: 'halle', want: 0.9, first: `Il a plu sur le drap trois jours de marché de suite. ${place} met ses marchands sous un même toit, avec des poids que l’on ne peut plus truquer.`, then: `Les marchands de ${place} vendent maintenant à l’abri.` });
  if (n >= 110 && (t.pests > 0 || hasWork(p, t, 'monastere') || hasWork(p, t, 'sanctuaire')))
    out.push({ kind: 'hospice', want: t.pests ? 1 : 0.6, first: `${place} ouvre une maison pour les malades qui n’ont personne. On les lave, on les nourrit, et beaucoup guérissent rien que de cela.`, then: `Les malades de ${place} ont maintenant une maison à eux.` });
  if (t.city && n >= 130 && t.found.includes('iron') && (t.aqueduct >= 0.7 || t.well || t.canal > 0.3))
    out.push({ kind: 'bains', want: 0.45, first: `${place} ouvre des bains. On y vient pour se laver, on y reste pour les nouvelles.`, then: `On chauffe l’eau tous les matins aux bains de ${place}.` });
  if (t.university) out.push({ kind: 'college', want: 1, first: `Fini de louer des greniers : maîtres et élèves de ${place} ont leurs murs, leur cloche et leur bibliothèque.`, then: `Les élèves de ${place} ont maintenant leur collège.` });
  if (n >= 80 && roads >= 2 && t.market >= 0.25)
    out.push({ kind: 'relais', want: 0.5 + 0.1 * Math.min(4, roads), first: `Près de ${place}, quelqu’un ouvre sa porte à qui passe, contre une pièce : un lit, une soupe, ${t.found.includes('wheel') || t.found.includes('horse') ? 'du foin pour la bête' : 'un abri pour les ballots, que l’on porte ici sur le dos'}. Les marchands s’en parlent jusque très loin.`, then: `Un relais attend maintenant les voyageurs près de ${place}.` });
  if (t.rank !== '' && !t.chartered && t.keep > 0)
    out.push({ kind: 'colombier', want: 0.5, first: `Le seigneur de ${place} fait bâtir une tour pour ses pigeons. Lui seul en a le droit. Ils se nourrissent dans les champs de tout le monde.`, then: `Le seigneur de ${place} a maintenant son colombier, et les paysans surveillent leurs semis.` });
  if (t.guilds.length >= 2 && (t.chartered || t.rule !== 'chef'))
    out.push({ kind: 'maisonguilde', want: 0.8, first: `Les guildes de ${place} ont leur maison, avec leurs outils sculptés sur la façade. On y goûte la bière, on y juge les mauvais ouvrages.`, then: `Les guildes de ${place} ont maintenant leur maison.` });
  if (t.found.includes('clock') && n >= 130)
    out.push({ kind: 'horloge', want: 0.7, first: `${place} fait bâtir une tour pour son horloge. Le travail commençait au soleil et finissait à la nuit ; il commence maintenant quand elle sonne.`, then: `${place} a maintenant son horloge, qui n’est jamais tout à fait d’accord avec les autres.` });
  if (t.found.includes('press') && n >= 130 && t.school >= 0.3)
    out.push({ kind: 'imprimerie', want: 0.9, first: `Un livre coûtait le prix d’une maison. À l’imprimerie de ${place}, il coûte celui d’un bon manteau, et des gens qui n’en avaient jamais touché en achètent un.`, then: `${place} a maintenant son imprimerie, et l’on y lit de tout, même ce qu’il ne faudrait pas.` });
  if (t.lepers.length >= 2)
    out.push({ kind: 'leproserie', want: 0.8, first: `On ne peut pas les laisser dormir contre le mur. ${place} bâtit pour ses lépreux une maison à l’écart, avec un puits, un jardin, et des voisins qui ont la même cloche.`, then: `Les lépreux de ${place} ont maintenant une maison à eux.` });
  if (t.bank) out.push({ kind: 'banque', want: 0.8, first: `Les banquiers de ${place} quittent leur banc pour une maison. Les barreaux sont pour les voleurs, les fauteuils pour les rois.`, then: `Les banquiers de ${place} ont maintenant leur maison.` });
  if (t.alchemist >= 0) out.push({ kind: 'laboratoire', want: 0.8, first: `Les voisins se plaignent de l’odeur : l’alchimiste de ${place} travaillera maintenant à l’écart, dans une tour qui supporte le feu.`, then: `L’alchimiste de ${place} a maintenant ses fourneaux, un peu plus loin des toits de paille.` });
  if (n >= 90 && t.found.includes('iron') && t.market >= 0.2 && (enjoys(t, 'bière') || enjoys(t, 'vin')))
    out.push({ kind: 'taverne', want: 0.7, first: `Une veuve de ${place} vend sa bière par la fenêtre, puis met un banc, puis un toit sur le banc. C’est la première taverne, et l’on y est déjà venu quatre fois chercher quelqu’un.`, then: `${place} a maintenant sa taverne. On y parle surtout de ceux qui ne sont pas là.` });
  if (n >= 80 && cures(t, world))
    out.push({ kind: 'saurisserie', want: 0.8, first: `Un poisson pourrit en trois jours. À ${place}, on en pend des milliers dans la fumée, on les couche dans des tonneaux, et l’hiver n’a plus la même figure.`, then: `${place} garde maintenant son poisson pour l’hiver, et cela se sent de loin.` });
  if (t.patron >= 0 && n >= 130)
    out.push({ kind: 'palais', want: 0.9, first: `La maison ${t.house} se fait bâtir une maison. À ${place}, on s’arrête devant l’échafaudage pour compter les fenêtres. Il y en a une pour chaque jour du mois, et derrière chacune un mur à peindre.`, then: `La maison ${t.house} a maintenant son palais, à ${place}.` });
  if (t.found.includes('perspective') && n >= 150 && t.silver > 0.4 * n)
    out.push({ kind: 'scene', want: 0.7, first: `Les acteurs de ${place} jouaient dans les cours d’auberge, et partaient avant le propriétaire. Ils ont maintenant leur maison : une scène, une trappe, une lune en papier, et du monde tous les soirs où il ne pleut pas.`, then: `${place} a maintenant son théâtre.` });
  if (t.found.includes('spyglass') && t.school >= 0.3 && n >= 130)
    out.push({ kind: 'observatoire', want: 0.8, first: `Pour bien voir la nuit, il faut être loin des lampes et des questions. ${place} bâtit une tour pour ceux qui dorment le jour.`, then: `${place} a maintenant son observatoire.` });
  // Une ville d'usines ne bâtit plus de colombier ni de relais : elle a la poste et la gare.
  return openTown(t) ? out.filter((w) => STILL.has(w.kind)) : out;
}
const STILL: ReadonlySet<string> = new Set(['halle', 'bains', 'college', 'imprimerie', 'banque', 'taverne', 'scene', 'observatoire']);

/** Une fois par mois : ce que les faubourgs rendent, et ce que l'on y bâtit. */
export function dailySuburb(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.yard >= 0 && (t.population <= 0 || p.monuments[t.yard]?.ruin)) t.yard = -1;
    if (t.population <= 0 || !isVillage(t) || (day + t.id * 13) % 30) continue;
    const mine = p.monuments.filter((m) => m.tribe === t.id && !m.ruin && KINDS.has(m.kind as SuburbKind));
    for (const m of mine) if (m.built >= 1) use(p, t, m.kind as SuburbKind);
    if (t.yard >= 0 || t.besieged >= 0 || t.atWar.length || t.hall < 0.7 || t.grain < 12 * t.population || mine.length >= Math.floor(t.population / PER_HOUSE)) continue;
    const w = wishes(p, world, t).filter((o) => !worksOf(p, t, o.kind).length);
    if (!w.length || !rng.chance(0.12)) continue;
    let pick = w[0], top = 0;
    for (const o of w) {
      const k = o.want * (0.6 + 0.8 * rng.next());
      if (k > top) (top = k), (pick = o);
    }
    const today = formToday(t, pick.kind), form = today ?? workForm(world, t, pick.kind), before = p.monuments.some((m) => (today ? m.form === today : m.kind === pick.kind));
    beginWork(p, world, t, pick.kind, (what) => `${what} de ${nameOf(t)}`, today ? (before ? LATER[today].said : LATER[today].first(nameOf(t))) : upper(before ? pick.then : `${pick.first} ${FIRST[form] ?? ''}`.trim()), chronicle, tick);
  }
}
const KINDS: ReadonlySet<SuburbKind> = new Set(['halle', 'hospice', 'bains', 'college', 'relais', 'colombier', 'maisonguilde', 'horloge', 'imprimerie', 'leproserie', 'banque', 'laboratoire', 'taverne', 'saurisserie', 'palais', 'scene', 'observatoire']);
/** Ce que l'on voit, la première fois. */
const FIRST: Partial<Record<MonumentForm, string>> = {
  caravanserail: 'Une seule porte, assez haute pour un chameau chargé, et on la ferme le soir.',
  madrasa: 'Sa porte est couverte d’étoiles de terre vernie.',
  hammam: 'Le jour y tombe du plafond, par des trous en étoile.',
  sankore: 'Des bouts de bois sortent de sa tour : c’est l’échelle de ceux qui la réparent.',
};

function use(p: People, t: Tribe, kind: SuburbKind): void {
  const folk = p.members[t.id] ?? [];
  switch (kind) {
    case 'halle':
      // À l'abri, on vend aussi les jours de pluie, et la ville prend sa part.
      if (t.market > 0.1) t.market = Math.min(1, t.market + 0.02);
      t.silver += 0.006 * t.population;
      break;
    case 'bains':
      for (const i of folk) (p.loneliness[i] *= 0.6), (p.boredom[i] *= 0.6);
      break;
    case 'relais':
      t.silver += 0.012 * t.population * t.market;
      break;
    case 'colombier':
      // Pour le seigneur, de la viande et de l'engrais ; pour les autres, des semis picorés.
      t.grain += 0.12 * t.population;
      t.grudge = Math.min(1, t.grudge + 0.003);
      break;
    case 'horloge':
      // Des journées réglées : on se retrouve, on finit ensemble (voir engineering dans scholars.ts).
      for (const i of folk) p.loneliness[i] *= 0.9;
      break;
    case 'imprimerie':
      t.silver += 0.008 * t.population;
      break;
    case 'taverne':
      for (const i of folk) if (p.age[i] >= 16) (p.loneliness[i] *= 0.7), (p.boredom[i] *= 0.7);
      break;
    case 'banque':
      if (t.bank) t.silver += 0.01 * t.population * t.market;
      break;
    case 'observatoire':
      if (t.arts.ciel) t.arts.ciel = Math.min(1, t.arts.ciel + 0.002);
      break;
    case 'maisonguilde':
      t.grudge *= 0.98;
      break;
  }
}

/** Des lits et des soins : on meurt moins de la fièvre et de la peste. */
export const nursed = (p: People, t: Tribe) => (hasWork(p, t, 'hospice') ? 0.8 : 1);
