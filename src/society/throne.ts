import { dist, leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { knights } from './castles';
import { isFree } from './bondage';
import { isVillage } from './cohesion';
import { allied, atWar, declareWar, remember, startWar, strength } from './diplomacy';
import { faithName, mainFaith } from './faith';
import { markets } from './money';
import { shake, title, will } from './polity';
import { honor } from './prestige';
import { sameRealm } from './realm';
import { hasWork } from './works';
import { bygone } from '../modern/state';

/**
 * Autour du trône : ce qui se joue entre deux batailles.
 *
 * Lois du monde :
 * - un roi peut mourir en laissant un enfant. Quelqu'un gouverne en attendant : un **régent**. Le jour où il est grand, il rend la couronne,
 *   ou il découvre qu'elle lui va bien (les princes de la Tour, 1483) ;
 * - la guerre coûte plus que l'impôt ne rapporte. Des marchands d'une ville riche prêtent, contre un intérêt et une faveur : la **banque**.
 *   Un roi qui ne rend rien ruine toute une ville (les Bardi et les Peruzzi, vers 1345) ;
 * - quand personne n'a rien vu, on demande au ciel : un fer rouge dans la main, et l'on regarde la plaie au bout de trois jours. L'**ordalie**
 *   disparaît quand la foi n'en veut plus (1215) et que l'on préfère douze voisins qui jurent : le **jury** ;
 * - personne ne dit la vérité à un roi, sauf celui qui est payé pour faire rire : le **bouffon** ;
 * - une relique volée n'est pas une affaire de village. Toute une foi peut se lever pour aller la reprendre.
 */
const YEAR = 360 * TICKS_PER_DAY;
/** L'âge où l'on règne soi-même. */
const OF_AGE = 18;
/** Au bout de tant d'années, le prêteur ne croit plus les promesses. */
const PATIENCE = 5 * YEAR;

export function freshThrone() {
  return {
    /** L'enfant pour qui l'on gouverne (-1 : personne), et qui gouverne à sa place. */
    minor: -1,
    regent: -1,
    /** Ce que la couronne doit, à quelle ville, et depuis quand. */
    owed: 0,
    lender: -1,
    owedAt: -1e9,
    /** Une maison qui prête aux rois, et ce que les faillites ont appris. */
    bank: false,
    ruinedAt: -1e9,
    /** Comment on juge : au fer rouge, ou à douze. */
    justice: '' as '' | 'ordalie' | 'jury',
    trials: 0,
    jester: -1,
    jesterAt: -1e9,
    /** La relique qu'on lui a prise, et par qui. */
    stolen: '',
    thief: -1,
    calledAt: -1e9,
  };
}

const childOf = (p: People, i: number, parent: number) => parent >= 0 && (p.mother[i] === parent || p.father[i] === parent);
const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const him = (p: People, i: number, m: string, f: string) => (p.sex[i] ? m : f);

export function dailyThrone(p: People, W: number, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) {
      t.minor = t.regent = t.jester = -1;
      continue;
    }
    if (t.minor >= 0) regency(p, t, rng, chronicle, tick);
    if ((day + t.id * 29) % 30) continue;
    if (!isVillage(t)) {
      t.bank = false;
      continue;
    }
    bank(p, t, rng, chronicle, tick);
    borrow(p, t, rng, chronicle, tick);
    if (bygone(t)) {
      t.jester = -1;
      continue;
    }
    judge(p, t, rng, chronicle, tick);
    fool(p, t, rng, chronicle, tick);
    call(p, t, W, rng, chronicle, tick);
  }
}

// --- L'enfant roi ---

/** Le seigneur vient de mourir (voir crown.ts) : son aîné est trop jeune, et quelqu'un d'autre s'assied. Vrai si l'on gouverne pour un enfant. */
export function childHeir(p: People, t: Tribe, dead: number, now: number, chronicle: Chronicle, tick: number): boolean {
  if ((t.rank !== 'royaume' && t.rank !== 'duché' && t.rank !== 'comté') || t.rule !== 'chef' || childOf(p, now, dead)) return false;
  const kids = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 2 && p.age[i] < 17 && childOf(p, i, dead)).sort((a, b) => p.age[b] - p.age[a]);
  if (!kids.length) return false;
  const kid = kids[0];
  t.minor = kid;
  t.regent = now;
  shake(t, 0.12);
  chronicle.add(tick, `${p.names[dead]} est ${him(p, dead, 'mort', 'morte')}, et son enfant ${p.names[kid]} a ${Math.floor(p.age[kid])} ans. On pose la couronne sur un coussin, trop grande pour une si petite tête. ${p.names[now]} gouvernera ${nameOf(t)} en attendant : c’est ${him(p, now, 'le régent', 'la régente')}.`, t.id);
  return true;
}

function regency(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const kid = t.minor, L = leaderOf(p, t), end = () => void (t.minor = t.regent = -1);
  if (!p.alive[kid] || p.tribe[kid] !== t.id || t.rule !== 'chef' || (t.rank === '' && !isVillage(t))) return end();
  if (L < 0) return;
  if (L === kid) return end();
  // Un autre a pris la place du régent : il garde l'enfant avec le trône.
  if (L !== t.regent) t.regent = L;
  // On obéit moins bien à qui n'est là que pour un temps.
  t.crisis = Math.max(t.crisis, 0.1);
  if (p.age[kid] < OF_AGE) return;
  const soul = will(p, t), reign = 0.25 + 0.75 * soul.generosity + 0.25 * soul.caution;
  if (rng.next() < reign) {
    crown(p, t, kid, L);
    honor(p, L, 0.8, 'a rendu une couronne');
    chronicle.add(tick, `${p.names[kid]} a ${OF_AGE} ans. Devant toute la cour, ${p.names[L]} s’agenouille, tend les clés de ${nameOf(t)} et va s’asseoir plus bas. On n’avait jamais vu quelqu’un rendre le pouvoir aussi facilement.`, t.id);
    return end();
  }
  shake(t, 0.35);
  t.grudge = Math.min(1, t.grudge + 0.2);
  // Ses fidèles l'emmènent, ou bien personne ne sait ce qui lui est arrivé.
  const friends = (p.members[t.id] ?? []).filter((i) => p.alive[i] && i !== kid && i !== L && p.age[i] >= 18 && p.generosity[i] > 0.55 && p.caution[i] < 0.45).length;
  if (rng.chance(Math.min(0.7, 0.08 * friends))) {
    crown(p, t, kid, L);
    p.prestige[L] *= 0.2;
    p.health[L] = Math.min(p.health[L], 0.5);
    honor(p, kid, 0.6, 'a repris sa couronne');
    chronicle.add(tick, `${p.names[L]} avait fait mettre un verrou à la chambre de ${p.names[kid]}. Une nuit, quelqu’un le tire. À l’aube, ${p.names[kid]} entre dans la grande salle de ${nameOf(t)} avec des chevaliers derrière ${him(p, kid, 'lui', 'elle')}, et demande qui est assis à sa place.`, t.id);
  } else {
    p.health[kid] = 0;
    p.sick[kid] = Math.max(p.sick[kid], 1);
    breakTrust(p, t, tick);
    chronicle.add(tick, `On ne voit plus ${p.names[kid]} jouer dans la cour, puis plus à la fenêtre. ${p.names[L]} dit que c’est une fièvre, et garde la couronne. À ${nameOf(t)}, personne ne pose la question à voix haute.`, t.id);
  }
  end();
}

function crown(p: People, t: Tribe, kid: number, old: number): void {
  for (const i of p.members[t.id] ?? []) if (p.alive[i] && i !== kid) p.prestige[kid] = Math.max(p.prestige[kid], p.prestige[i] + 2);
  p.prestige[old] *= 0.6;
  t.chief = t.ruler = t.crowned = kid;
}
/** On sait très bien, ailleurs, ce qui s'est passé. */
const breakTrust = (p: People, t: Tribe, tick: number) => {
  for (const o of p.tribes) if (o.population > 0 && o !== t && o.overlord === t.id) (o.strain = Math.min(1, o.strain + 0.15)), remember(o, t, 'régent', -0.2, 'on sait ce qu’il a fait de l’enfant', tick, 0.4);
};

// --- La banque ---

function bank(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.bank) {
    if (t.silver < 0.15 * t.population || !t.found.includes('writing')) t.bank = false;
    return;
  }
  if (!t.credit || t.market < 0.45 || t.silver < 1.5 * t.population || tick - t.ruinedAt < 20 * YEAR || !rng.chance(0.04)) return;
  t.bank = true;
  const first = !p.tribes.some((o) => o !== t && (o.bank || o.ruinedAt > 0));
  chronicle.add(tick, first
    ? `À ${nameOf(t)}, une famille de marchands ne vend plus rien : elle garde l’argent des uns et le prête aux autres, sur un banc, au bord du marché. Quand elle ne peut plus rendre, on casse le banc. C’est la première banque.`
    : bygone(t) ? `${cap(nameOf(t))} a maintenant sa banque : un guichet, un coffre plus gros que la porte, et une horloge qui avance de cinq minutes.`
    : `${cap(nameOf(t))} a maintenant sa banque, et des princes attendent leur tour dans l’escalier.`, t.id);
}

function borrow(p: People, K: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (K.owed > 0) return repay(p, K, rng, chronicle, tick);
  if (K.rule !== 'chef' || K.rank === '' || K.rank === 'seigneurie' || K.chartered || K.silver > (K.atWar.length || K.standing ? 1.2 : 0.35) * K.population || leaderOf(p, K) < 0 || tick - K.owedAt < 4 * YEAR || !rng.chance(K.atWar.length ? 0.4 : 0.1)) return;
  const B = markets(p, K).map(([o]) => o).filter((o) => o.bank && !atWar(o, K) && (K.lender !== o.id || o.ruinedAt < K.owedAt)).sort((a, b) => b.silver - a.silver)[0];
  if (!B) return;
  const sum = Math.min(0.35 * B.silver, 2 * K.population);
  if (sum < 0.3 * K.population) return;
  const again = K.owedAt > 0;
  B.silver -= sum;
  K.silver += sum;
  K.owed = 1.4 * sum;
  K.lender = B.id;
  K.owedAt = tick;
  if (!again) chronicle.add(tick, `${title(p, K)} ${K.atWar.length ? 'n’a plus de quoi payer sa guerre' : 'a un train de roi et un coffre de paysan'}. Des banquiers de ${nameOf(B)} apportent ${Math.round(sum)} pièces dans des tonneaux marqués « poisson », et repartent avec une signature.`, K.id);
}

function repay(p: People, K: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const B = p.tribes[K.lender];
  if (!B || B.population <= 0) return void ((K.owed = 0), (K.lender = -1));
  // On rend quand on peut : quand il en reste assez pour soi.
  const spare = Math.max(0, K.silver - 0.25 * K.population), back = Math.min(K.owed, 0.12 * spare);
  if (!atWar(K, B)) (K.silver -= back), (B.silver += back), (K.owed -= back);
  if (K.owed < 1) {
    K.owed = 0;
    remember(B, K, 'prêt', 0.25, 'leur roi a rendu ce qu’il devait', tick, 0.6);
    return;
  }
  if (tick - K.owedAt < PATIENCE || (!atWar(K, B) && !rng.chance(0.08))) return;
  const honest = will(p, K).generosity, sum = K.owed;
  K.owed = 0;
  if (honest > 0.55 && !atWar(K, B)) {
    // Faute d'argent, une faveur : des marchés sans droits à payer.
    B.market = Math.min(1, B.market + 0.1);
    K.market *= 0.9;
    remember(B, K, 'prêt', 0.15, 'leur roi a payé en faveurs', tick, 0.5);
    chronicle.add(tick, `${title(p, K)} ne peut pas rendre ${Math.round(sum)} pièces. À la place, les marchands de ${nameOf(B)} ne paieront plus rien sur ses routes, et ce sont eux qui compteront ses moutons. Ils n’ont pas l’air mécontents.`, K.id);
    return;
  }
  remember(B, K, 'prêt', -0.7, 'leur roi nous a ruinés', tick, 1.2);
  if (B.bank) {
    B.bank = false;
    B.ruinedAt = tick;
    B.silver *= 0.35;
    B.market *= 0.6;
    B.grudge = Math.min(1, B.grudge + 0.25);
    shake(B, 0.2);
    chronicle.add(tick, `${title(p, K)} fait savoir qu’${him(p, leaderOf(p, K), 'il', 'elle')} ne rendra rien. À ${nameOf(B)}, on se bat devant la banque avant midi, on casse le banc avant le soir, et des veuves qui n’avaient jamais vu un roi ont tout perdu à cause d’un seul.`, B.id);
  }
}

// --- Juger ---

function judge(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.population < 100 || !t.found.includes('iron') || mainFaith(t) < 0 || t.pest || t.besieged >= 0 || !(t.rank !== '' || t.chartered || t.guilds.length)) return;
  if (t.justice === 'ordalie' && t.trials >= 2 && t.found.includes('writing') && (t.university || t.chartered || t.pledged || markets(p, t).some(([o]) => o.justice === 'jury')) && rng.chance(0.02)) {
    t.justice = 'jury';
    t.grudge *= 0.85;
    const first = !p.tribes.some((o) => o !== t && o.justice === 'jury');
    if (first) chronicle.add(tick, `À ${nameOf(t)}, un prêtre refuse de bénir le fer rouge : ${faithName(p.faiths[mainFaith(t)])} n’est pas un témoin que l’on convoque. On fait asseoir douze voisins sur un banc, on leur fait jurer de dire vrai, et ils discutent jusqu’à la nuit. C’est le premier jury.`, t.id);
    return;
  }
  if (!rng.chance(0.02)) return;
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 17 && p.age[i] < 60 && i !== t.chief && i !== t.ruler && p.army[i] < 0 && isFree(p, i) && p.pregnantSince[i] < 0);
  if (folk.length < 20) return;
  // Le plus audacieux de quelques-uns : ce n'est pas toujours lui.
  const who = [0, 1, 2].map(() => folk[rng.int(folk.length)]).reduce((a, b) => (p.caution[b] < p.caution[a] ? b : a)), guilty = rng.chance(0.75 - 0.5 * p.generosity[who]);
  if (!t.justice) t.justice = 'ordalie';
  t.trials++;
  const world = p.tribes.reduce((s, o) => s + o.trials, 0), tell = t.trials === 1 && world <= 3 || rng.chance(0.12), il = him(p, who, 'il', 'elle');
  if (t.justice === 'jury') {
    if (guilty) p.prestige[who] *= 0.5;
    t.grudge = Math.max(0, t.grudge - 0.015);
    if (tell) chronicle.add(tick, `On accuse ${p.names[who]} d’avoir déplacé une borne, la nuit. Douze voisins de ${nameOf(t)} vont voir le champ, mesurent avec leurs pieds, se disputent, et ${guilty ? `${him(p, who, 'le', 'la')} condamnent à rendre un sillon et à payer à boire` : `découvrent que la borne n’a jamais bougé`}.`, t.id);
    return;
  }
  // Le fer ne sait rien : la plaie guérit ou non, selon la santé que l'on a.
  const clean = rng.next() < 0.3 + 0.4 * p.health[who];
  p.health[who] -= 0.15;
  if (!clean) (p.prestige[who] *= 0.3), (p.health[who] = Math.max(0.15, p.health[who] - 0.2));
  t.grudge = Math.max(0, Math.min(1, t.grudge + (clean === guilty ? 0.04 : -0.01)));
  if (tell) chronicle.add(tick, `On accuse ${p.names[who]} d’avoir volé, et personne n’a rien vu. À ${nameOf(t)}, ${il} porte un fer rouge sur neuf pas, et l’on bande sa main. Trois jours après, ${clean ? `la plaie est propre : ${il} n’a rien fait` : `la plaie est noire : ${il} est coupable`}. ${clean === guilty ? 'Ce n’était pas vrai, et quelqu’un le sait' : 'Cette fois, le fer avait raison'}.`, t.id);
}

// --- Le bouffon ---

function fool(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const j = t.jester, L = leaderOf(p, t);
  if (j >= 0 && (!p.alive[j] || p.tribe[j] !== t.id || p.army[j] >= 0 || t.rule !== 'chef' || j === L || t.rank === '')) t.jester = -1;
  if (L < 0 || t.rule !== 'chef') return;
  if (t.jester < 0) {
    if ((t.rank !== 'royaume' && t.rank !== 'duché' && t.rank !== 'comté') || t.hall < 0.7 || t.pest || t.besieged >= 0 || t.silver < 0.3 * t.population || !rng.chance(0.03)) return;
    const who = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 16 && p.age[i] < 50 && !p.job[i] && i !== L && p.army[i] < 0 && isFree(p, i) && !t.outlaws.includes(i) && !t.roamers.some((r) => r.who === i) && !t.lepers.includes(i)).sort((a, b) => p.sociability[b] - p.caution[b] - p.sociability[a] + p.caution[a])[0];
    if (who === undefined) return;
    t.jester = who;
    const first = !p.tribes.some((o) => o !== t && o.jesterAt > 0);
    t.jesterAt = tick;
    if (first) chronicle.add(tick, `${p.names[who]} imite si bien ${title(p, t).replace(/^./, (c) => c.toLowerCase())} que toute la salle retient son souffle. ${him(p, L, 'Le seigneur rit le premier', 'La dame rit la première')}. ${p.names[who]} mangera désormais au bout de sa table, avec des grelots et le droit de tout dire : c’est ${him(p, who, 'un bouffon', 'une bouffonne')}.`, t.id);
    return;
  }
  p.boredom[L] = 0;
  if (t.grudge < 0.45 || t.levy < 0.08 || tick - t.jesterAt < 3 * YEAR || !rng.chance(0.12)) return;
  t.jesterAt = tick;
  // La seule voix que l'on écoute sans se fâcher ; presque toujours.
  if (will(p, t).generosity + 0.3 * rng.next() > 0.45) {
    t.levy *= 0.7;
    t.grudge *= 0.6;
    honor(p, t.jester, 0.4, 'a dit la vérité en faisant rire');
    chronicle.add(tick, `À table, ${p.names[t.jester]} mange son propre chapeau. « C’est la recette de vos paysans », dit-${him(p, t.jester, 'il', 'elle')}. Personne ne rit. Le lendemain, ${title(p, t).replace(/^./, (c) => c.toLowerCase())} baisse l’impôt.`, t.id);
  } else {
    chronicle.add(tick, `${p.names[t.jester]} a fait une plaisanterie sur l’impôt, et ${title(p, t).replace(/^./, (c) => c.toLowerCase())} ne l’a pas trouvée drôle. ${him(p, t.jester, 'Le bouffon', 'La bouffonne')} de ${nameOf(t)} rend ses grelots, et retourne aux champs.`, t.id);
    t.jester = -1;
  }
}

// --- Reprendre la relique ---

/** Le sanctuaire vient d'être pillé (voir cloister.ts). */
export function robbedOf(B: Tribe, A: Tribe, what: string): void {
  B.stolen = what;
  B.thief = A.id;
}

function call(p: People, t: Tribe, W: number, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!t.stolen) return;
  const R = p.tribes[t.thief], f = mainFaith(t);
  // Reprise les armes à la main : takeRelic l'a remise dans un coffre des nôtres.
  if (t.relic === t.stolen) {
    chronicle.add(tick, `${cap(t.stolen)} : on la rapporte à ${nameOf(t)} sous une pluie de fleurs, et des gens ont marché dix jours pour la voir passer.`, t.id);
    return void ((t.stolen = ''), (t.thief = -1));
  }
  const holder = p.tribes.find((o) => o.population > 0 && o.relic === t.stolen);
  if (!holder || !R || f < 0) return void ((t.stolen = ''), (t.thief = -1));
  t.thief = holder.id;
  // Des mains de même foi : on la rend.
  if (mainFaith(holder) === f && tick - t.calledAt < 6 * YEAR && rng.chance(0.15)) {
    holder.relic = '';
    if (!t.relic) t.relic = t.stolen;
    remember(t, holder, 'relique', 0.6, 'ils nous ont rendu la relique', tick, 1);
    return;
  }
  if (mainFaith(holder) === f || tick - t.calledAt < 15 * YEAR || t.besieged >= 0 || t.pest || !hasWork(p, t, 'sanctuaire') || !rng.chance(0.06)) return;
  const all = p.tribes.filter((o) => o !== holder && o.population >= 60 && isVillage(o) && mainFaith(o) === f && !o.atWar.length && o.besieged < 0 && !o.pest && leaderOf(p, o) >= 0 && !sameRealm(p, o, holder) && !allied(o, holder) && !((holder.truce[o.id] ?? 0) > tick) && dist(o.campX, o.campY, holder.campX, holder.campY, W) < 22 && o.grain > 8 * o.population);
  const come = all.filter((o) => o === t || knights(p, o) > 0 || rng.chance(0.4)).sort((a, b) => strength(p, b) - strength(p, a));
  if (come.length < 3 || come.reduce((s, o) => s + 0.6 * strength(p, o), 0) < strength(p, holder)) return;
  t.calledAt = tick;
  const [A, ...rest] = come, first = !p.tribes.some((o) => o !== t && o.calledAt > 0);
  chronicle.add(tick, `Sur les marches du sanctuaire de ${nameOf(t)}, on montre à la foule une boîte vide : ${t.stolen} est toujours chez les autres, à ${nameOf(holder)}. Des chevaliers cousent un signe sur leur manteau. ${come.length} villes qui prient ${faithName(p.faiths[f])} partiront ensemble la reprendre${first ? ' : c’est la première guerre qu’une foi déclare, et non un roi' : ''}.`, t.id);
  declareWar(p, A, holder, leaderOf(p, A), ['ils gardent une relique volée', 'toute la foi appelle à la reprendre'], p.tribes.filter((o) => o.population > 0), chronicle, tick, '', 'vengeance');
  for (const o of rest) if (!atWar(o, holder)) startWar(o, holder, tick);
  for (const o of come) for (const q of come) if (o !== q) remember(o, q, 'serment', 0.1, 'nous avons pris la route ensemble pour notre foi', tick, 0.5);
}

/** Une relique reprise chez le voleur revient au sanctuaire d'où elle vient, si celui qui la tient prie comme elle. */
export function giveBack(p: People, A: Tribe, robbed: Tribe): void {
  if (!A.relic) return;
  const home = p.tribes.find((o) => o.population > 0 && o !== A && o !== robbed && o.stolen === A.relic && mainFaith(o) === mainFaith(A) && !atWar(A, o));
  if (!home || home.relic) return;
  home.relic = A.relic;
  A.relic = '';
}

export interface ThroneView {
  minor: string;
  minorAge: number;
  owed: number;
  lender: string;
  bank: boolean;
  justice: '' | 'ordalie' | 'jury';
  jester: string;
  stolen: string;
  thief: string;
}
export const NO_THRONE: ThroneView = { minor: '', minorAge: 0, owed: 0, lender: '', bank: false, justice: '', jester: '', stolen: '', thief: '' };
export const throneView = (p: People, t: Tribe): ThroneView =>
  t.minor < 0 && !t.owed && !t.bank && !t.justice && t.jester < 0 && !t.stolen ? NO_THRONE : {
    minor: t.minor >= 0 ? p.names[t.minor] : '', minorAge: t.minor >= 0 ? Math.floor(p.age[t.minor]) : 0, owed: t.owed, lender: t.owed > 0 && t.lender >= 0 ? nameOf(p.tribes[t.lender]) : '',
    bank: t.bank, justice: t.justice, jester: t.jester >= 0 ? p.names[t.jester] : '', stolen: t.stolen, thief: t.stolen && t.thief >= 0 ? nameOf(p.tribes[t.thief]) : '',
  };
