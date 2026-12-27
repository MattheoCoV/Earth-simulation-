import type { People, Tribe } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import { named } from './nations';
import { anew } from './news';

/**
 * Ce qui revient souvent, dit autrement chaque fois.
 * Sur une vieille planète, le même feu s'éteint quatre-vingts fois en seize ans : une phrase toute faite finit par ne plus rien dire.
 * (Rien ne change dans le monde, seulement ce que l'on en raconte. Les façons de dire tournent, voir `anew`.)
 */

/** Une mort que l'on vient de raconter, ou qui doit rester un mystère : elle n'a pas droit à une deuxième ligne (voir Cause.Told). */
export function toldDeath(p: People, i: number, tick: number): void {
  p.health[i] = 0;
  p.woundedAt[i] = tick + TICKS_PER_YEAR;
}

const since = (days: number): string => (days < 720 ? `${days} jours` : `${Math.floor(days / 360)} ans`);

/** Le foyer d'une tribu qui ne sait pas le rallumer. */
export const coldHearth = (p: People, t: Tribe, days: number): string => {
  const who = `la tribu ${t.name}`, old = since(days);
  return anew(p, 'foyer', [
    `Le feu du camp de ${who} s'est éteint, après ${old}. Il faudra attendre la foudre…`,
    `Un matin, il ne reste que des cendres froides au camp de ${who}. Ce feu avait ${old}, et personne ne sait en faire un autre.`,
    `On a veillé chacun son tour pendant ${old}. Cette nuit, chacun a cru que c’était le tour d’un autre : ${who} n’a plus de feu.`,
    `Plus de fumée au-dessus du camp de ${who}. On mange cru, on dort serrés, et l’on regarde les nuages avec un intérêt nouveau.`,
    `Trois braises, puis deux, puis une vieille à genoux qui souffle pour rien : le feu de ${who} est mort. Il avait ${old}.`,
    `${cap(who)} a perdu son feu, vieux de ${old}. Les enfants demandent quand il revient, comme on le demande d’un chien.`,
  ]);
};

/** La foudre met le feu à un pays. */
export const thunder = (p: People, woods: string, near: Tribe[]): string => {
  const many = near.length > 1, where = named(near);
  return anew(p, 'orage', [
    `Un orage éclate : la foudre met le feu ${many ? 'en plusieurs endroits ' : ''}(${woods}) non loin d${many ? where.slice(1) : `u camp de la tribu ${near[0].name}`}.`,
    `De l’orage, on n’a eu que les éclairs. Le feu prend (${woods}), et chez ${where}, on regarde de quel côté va la fumée.`,
    `Un coup de tonnerre, un arbre fendu, puis une ligne rouge dans la nuit (${woods}) : chez ${where}, personne ne se recouche.`,
    `La foudre tombe sur du bois sec (${woods}). Chez ${where}, on sent la fumée avant de la voir.`,
    `L’orage passe sans une goutte et laisse derrière lui un pays qui brûle (${woods}). Chez ${where}, les bêtes ont compris les premières.`,
  ]);
};

/** Un feu de forêt entre dans un camp. `lost` : ce qui part en fumée (« les abris et le champ »). */
export const campBurns = (p: People, t: Tribe, lost: string): string => {
  const who = `la tribu ${t.name}`;
  if (!lost) return `L'incendie atteint le camp de ${who}, qui fuit devant les flammes.`;
  return anew(p, 'brasier', [
    `L'incendie atteint le camp de ${who} : ${lost} en fumée.`,
    `Le vent tourne, et l'incendie atteint le camp de ${who}. On sauve les enfants et les outils ; ${lost} en fumée.`,
    `L'incendie atteint le camp de ${who} avant l’aube. Une heure plus tard, ${lost} en fumée, et l’on se compte dans la rivière.`,
    `On avait dit que le feu s’arrêterait au ruisseau. L'incendie atteint le camp de ${who} : ${lost} en fumée.`,
  ]);
};

/** Un même feu a brûlé plusieurs villages : on le raconte une fois, quand il est éteint. */
export const greatFire = (p: People, burnt: Tribe[], days: number, year: number): string => {
  const who = named(burnt), n = burnt.length, long = days < 2 ? 'une nuit et un jour' : `${days} jours`;
  if (n < 3)
    return anew(p, 'grand-feu', [
      `Le feu a couru ${long}. Il a aussi brûlé chez ${who}. On se prête des peaux, des jarres, et des bras.`,
      `Quand la fumée se lève, on voit ce que le même feu a pris ailleurs : ${who}. On y mange chez les voisins, quand les voisins ont encore un toit.`,
    ]);
  return anew(p, 'immense-feu', [
    `Le feu a couru ${long}. Derrière lui, ${n} autres villages sont noirs, chez ${who}. On l’appelle déjà le Grand Feu de l’an ${year}.`,
    `De colline en colline, ${long} durant, le même feu a pris ${n} autres villages, chez ${who}. Les vieux diront « avant le Grand Feu » et « après », et l’an ${year} suffira pour dire lequel.`,
    `Il a fallu la rivière, des haches et ${long} pour l’arrêter. Le Grand Feu de l’an ${year} a brûlé ${n} autres villages, chez ${who}. Sur la cendre, l’herbe est déjà verte ; les maisons, elles, ne repoussent pas.`,
  ]);
};

/** Un village qui a déjà brûlé garde une bande de terre nue entre lui et les bois : cette fois, elle a servi. */
export const spared = (p: People, t: Tribe, year: number): string =>
  anew(p, 'coupe-feu', [
    `Depuis l’incendie de l’an ${year}, la tribu ${t.name} garde autour du village une bande de terre nue, large de trente pas. Les flammes arrivent, cherchent un passage, et s’en vont ailleurs.`,
    `Tous les automnes, on râlait d’aller arracher l’herbe autour du village. Cette nuit, le feu s’est arrêté là où commence la terre nue, et la tribu ${t.name} ne râle plus.`,
    `La tribu ${t.name} n’a pas oublié l’an ${year}. Autour des maisons, plus un buisson : l’incendie passe au large.`,
  ]);

/** Une ville choisit qui la mène pour un an. */
export const election = (p: People, city: string, name: string, m: boolean): string =>
  anew(p, 'scrutin', [
    `Les citoyens de ${city} élisent ${name} pour un an.`,
    `On compte les cailloux deux fois, parce que ${name} ne l’emporte que de onze. À ${city}, ${m ? 'il' : 'elle'} mène les affaires de tous pour un an.`,
    `À ${city}, ${name} a promis un puits, un pont et moins d’impôts. On ${m ? 'le' : 'la'} choisit pour un an, et l’on verra pour le pont.`,
    `Le vote de ${city} dure jusqu’au soir et finit en musique : ${name} mènera la ville pour un an.`,
    `${city} ne voulait plus de personne. À force d’écarter tout le monde, les citoyens élisent ${name}, qui n’avait rien demandé.`,
    `« Un an, dit ${name}, c’est court. » À ${city}, c’est justement pour cela qu’on ${m ? 'l’a élu' : 'l’a élue'}.`,
  ]);

/** Plus d'une maison sur deux porte un toit de tuiles. */
export const redRoofs = (p: People, t: Tribe): string => {
  const who = `la tribu ${t.name}`;
  return anew(p, 'tuiles', [
    `Du haut de la colline, le village de ${who} n'est plus jaune mais rouge : plus d'une maison sur deux porte un toit de tuiles.`,
    `Le bruit de la pluie a changé chez ${who} : elle tombait sans bruit sur la paille, elle tape sur la tuile. Plus d’une maison sur deux en est couverte.`,
    `Le couvreur de paille apprend à poser la tuile, à son âge, et le dit à qui veut l’entendre. Chez ${who}, plus d’une maison sur deux porte un toit rouge.`,
    `On dort mieux les nuits de vent chez ${who} : plus d’une maison sur deux porte un toit de tuiles, et une étincelle n’y trouve rien à brûler.`,
  ]);
};

const STEPS = ['', 'le Paléolithique moyen', 'le Paléolithique supérieur', 'le Mésolithique', 'le Néolithique', 'le Chalcolithique', "l'âge du bronze", "l'Antiquité", 'le Moyen Âge', 'la Renaissance'];
/** Entrer dans un âge que d'autres ont quitté depuis longtemps ; `ahead` : qui est le plus loin devant. */
export const lateAge = (p: People, t: Tribe, age: number, ahead: Tribe): string => {
  const who = `la tribu ${t.name}`, there = `la tribu ${ahead.name}`, step = STEPS[age];
  return anew(p, 'retard', [
    `À son tour, ${who} entre dans ${step}. Chez ${there}, on a rangé ces outils-là au grenier depuis longtemps.`,
    `C’est un jour immense : ${who} entre dans ${step}. Un marchand de ${there}, de passage, a la politesse de paraître étonné.`,
    `On n’a rien inventé, on a bien regardé les voisins : ${who} entre dans ${step}.`,
    `Ailleurs, cette époque est déjà finie, et personne ici ne trouve que cela compte : ${who} entre dans ${step}.`,
    `Les anciens disent que c’est trop, les enfants que c’est trop tard. ${cap(who)} entre dans ${step}.`,
  ]);
};

/** Des vassaux jurent le même jour à la même personne. */
export const oaths = (p: People, who: Tribe[], lord: string, land: string): string =>
  who.length === 1
    ? anew(p, 'serment', [
      `La tribu ${who[0].name} jure fidélité à ${lord}, qui guide désormais ${land}.`,
      `Le serment meurt avec celui qui l’a reçu : il faut recommencer. La tribu ${who[0].name} jure fidélité à ${lord}, qui guide désormais ${land}.`,
      `Une main sur la pierre, l’autre levée, et les mêmes mots que la dernière fois : la tribu ${who[0].name} jure fidélité à ${lord}, qui guide désormais ${land}.`,
    ])
    : anew(p, 'serments', [
      `${cap(number(who.length))} peuples jurent fidélité à ${lord}, qui guide désormais ${land} : ${named(who)}.`,
      `Ils arrivent par ${number(who.length)} routes et repartent par la même taverne. Chez ${named(who)}, on jure fidélité à ${lord}, qui guide désormais ${land}.`,
      `${cap(number(who.length))} fois le même serment dans la même journée : à la fin, ${lord}, qui guide désormais ${land}, le dit en même temps qu’eux. On jure fidélité chez ${named(who)}.`,
    ]);

const NUMBERS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze'];
const number = (n: number): string => NUMBERS[n] ?? `${n}`;
const cap = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());
