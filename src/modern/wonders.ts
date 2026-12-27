import { leaderOf, type People, type Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { remember } from '../society/diplomacy';
import { honor } from '../society/prestige';
import type { World } from '../world/world';
import { rivalry } from './concert';
import { EDIFICES } from './edifices';
import { EDIFICE_IDS, type EdificeId, type Pull } from './ids';
import { pullOf } from './needs';
import type { Load } from './recipes';
import { buildingsOf, bygone, inSlump, useOf, type Building } from './state';
import { begin, have, possible, put, room } from './yards';
import { anew } from '../events/news';

/**
 * Les merveilles des temps modernes.
 *
 * Loi du monde : une très grande ville finit toujours par bâtir quelque chose de bien trop grand pour elle. Il n'y aura qu'une tour de fer,
 * et tout le monde se souviendra de la ville qui l'a finie la première ; personne ne se souviendra de la deuxième. Alors on se presse,
 * on s'espionne, et il arrive que des échafaudages brûlent. Celle qui perd la course n'a pas tout perdu : ses fondations serviront à autre chose.
 * Une merveille travaille comme les autres bâtiments (voir edifices.ts), et elle attire : des visiteurs, des familles, et des jaloux.
 */
export const WONDER_IDS = EDIFICE_IDS.filter((id) => EDIFICES[id].wonder);
export interface Marvel {
  id: EdificeId;
  /** Le premier coup de pioche au monde, la ville qui l'a finie (-1 : personne encore), et quand. */
  began: number;
  by: number;
  done: number;
  /** Celles qui ont perdu la course. */
  lost: number[];
  /** Ce que l'on a déjà raconté de la course : 1 on se surveille, 2 un incendie. */
  told: number;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const bare = (s: string) => s.replace(/^(l’|la |le |les )/, '');
const cityOf = (t: Tribe) => t.city || t.name;
export const isWonder = (b: { works?: { id: EdificeId } }): boolean => !!b.works && !!EDIFICES[b.works.id].wonder;
/** Les merveilles que cette ville a finies. */
export const marvelsOf = (p: People, t: Tribe): Marvel[] => p.marvels.filter((m) => m.by === t.id);
const marvel = (p: People, id: EdificeId) => p.marvels.find((m) => m.id === id);
/** Toutes les villes qui bâtissent celle-ci, la plus avancée d'abord. */
const racers = (p: People, id: EdificeId): [Tribe, Building][] =>
  p.monuments.filter((m) => m.works?.id === id && m.built < 1 && !m.ruin && p.tribes[m.tribe].population > 0).map((m): [Tribe, Building] => [p.tribes[m.tribe], m as Building]).sort((a, b) => b[1].built - a[1].built);

/** Ce que dit la ville en commençant, et à quoi serviront les fondations si une autre finit avant. */
const TALES: Partial<Record<EdificeId, { begin: (c: string) => string; fall: EdificeId[] }>> = {
  palaisverre: { fall: ['grandmagasin', 'gare', 'filature'], begin: (c) => `${c} veut inviter le monde entier, et lui montrer une machine par pays. Il faut un toit assez grand : on commence un palais de verre, et l’on commande toutes les vitres des environs.` },
  tourfer: { fall: ['telegraphe', 'gare', 'antenne', 'grandmagasin'], begin: (c) => `Un ingénieur pose sur la table du conseil un dessin tout en hauteur, sans murs, sans pièces et sans aucune utilité. On lui demande deux fois à quoi cela sert. Puis on vote les crédits : ${c} aura sa tour de fer.` },
  geante: { fall: ['chantier', 'conserverie', 'terminal'], begin: (c) => `On coule à ${c} un pied grand comme une maison. Le reste suivra, morceau par morceau : une géante, debout sur le port, pour accueillir ceux qui arrivent par la mer.` },
  tournuages: { fall: ['bureaux', 'cinema', 'grandmagasin'], begin: (c) => `À ${c}, un banquier a dit à un autre banquier : « Plus haut. » On creuse jusqu’au rocher pour la plus haute tour du monde.` },
  voiles: { fall: ['cinema', 'supermarche', 'bureaux'], begin: (c) => `Un concours, deux cents projets, et le jury repêche dans la corbeille un dessin que personne ne sait construire. ${c} aura un opéra en forme de voiles, dès que l’on aura trouvé comment.` },
  oreille: { fall: ['antenne', 'recherche', 'aeroport'], begin: (c) => `Les physiciens de ${c} demandent un grand creux, beaucoup d’acier, et du silence à dix lieues à la ronde. C’est pour écouter. On leur demande quoi. « Justement. »` },
  anneau: { fall: ['recherche', 'serveurs', 'solaire'], begin: (c) => `On creuse sous les champs de ${c} un tunnel qui ne mène nulle part : il fait le tour, et revient. Les paysans du dessus ont reçu une lettre de quarante pages, et une bouteille.` },
  foretverre: { fall: ['serrehaute', 'supermarche', 'solaire'], begin: (c) => `${c} achète des graines dans le monde entier avant qu’il soit trop tard, et commence trois bulles de verre pour les y planter.` },
  echelle: { fall: ['recherche', 'solaire', 'eoliennes', 'serveurs'], begin: (c) => `On a d’abord cru à une erreur d’unité dans le dossier. Non : le câble fera bien cent mille kilomètres. À ${c}, le chantier de l’échelle du ciel commence, comme les autres, par un trou.` },
};

/** Une fois par mois : rêver plus grand que soi, surveiller les autres, et recevoir les visiteurs. */
export function dareWonders(p: People, world: World, t: Tribe, pulls: Record<Pull, number>, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!bygone(t) || !t.city) return;
  welcome(p, t);
  const mine = buildingsOf(p, t), site = mine.find((b) => isWonder(b) && b.built < 1);
  if (site) return compete(p, t, site, rng, chronicle, tick);
  // Une ville qui obéit à une autre, qui se bat ou qui compte ses sacs de grain a d'autres rêves.
  if (t.overlord >= 0 || t.atWar.length || t.besieged >= 0 || inSlump(t, tick) || t.population < 300 || t.grain < 10 * t.population || marvelsOf(p, t).length >= 1 + Math.floor(t.population / 800)) return;
  let best: EdificeId | '' = '', top = 0;
  for (const id of WONDER_IDS) {
    const e = EDIFICES[id];
    // On ne bâtit pas un palais de verre au temps des fusées.
    if ((marvel(p, id)?.by ?? -1) >= 0 || t.age < e.era || t.age > e.era + 2 || t.population < e.from || !possible(world, t, id)) continue;
    if ((Object.entries(e.cost) as [Load, number][]).some(([s, n]) => have(t, s) < 0.08 * n)) continue;
    const score = (0.3 + pullOf(pulls, e.pull)) * (racers(p, id).length ? 1.4 : 1) * (0.8 + 0.4 * rng.next());
    if (score > top) (top = score), (best = id);
  }
  if (!best) return;
  // Rien ne donne envie d'une tour comme la tour du voisin.
  const envy = p.marvels.some((m) => m.by >= 0 && m.by !== t.id && (rivalry(p, t, p.tribes[m.by])?.heat ?? 0) > 0.25) ? 0.5 : 0;
  if (!rng.chance(0.007 * (0.5 + top + envy + (t.modern.program === 'grandeur' ? 0.6 : 0)))) return;
  const others = racers(p, best), e = EDIFICES[best];
  if (!begin(p, world, t, best, null, tick)) return;
  if (!marvel(p, best)) p.marvels.push({ id: best, began: tick, by: -1, done: -1, lost: [], told: 0 });
  if (!others.length) return chronicle.add(tick, TALES[best]!.begin(cityOf(t)), t.id);
  const o = cityOf(others[0][0]);
  chronicle.add(tick, anew(p, 'course', [
    `${cityOf(t)} commence ${e.names[1]} à son tour. À ${o}, où le chantier est déjà bien avancé, on fait semblant de ne pas l’avoir appris, et l’on embauche une équipe de nuit.`,
    `Deux chantiers, et il n’y aura qu’un seul record : ${cityOf(t)} se lance aussi dans ${e.names[1]}, et promet de finir avant ${o}.`,
    `Les plans de ${o} ont voyagé dans la doublure d’un manteau. ${cityOf(t)} commence ${e.names[1]}, « sans rapport aucun ».`,
  ]), t.id);
}

const SHARES: [number, string][] = [[0.2, 'aux fondations'], [0.3, 'au quart'], [0.42, 'au tiers'], [0.58, 'à la moitié'], [0.72, 'aux deux tiers'], [0.88, 'aux trois quarts'], [2, 'aux finitions']];
const shareOf = (b: Building) => SHARES.find(([most]) => b.built < most)![1];

/** Deux villes, un seul record : on se compte les étages, et parfois l'on craque une allumette. */
function compete(p: People, t: Tribe, site: Building, rng: Rng, chronicle: Chronicle, tick: number): void {
  const m = marvel(p, site.works.id);
  if (!m || m.by >= 0) return;
  const rest = racers(p, m.id).filter(([o]) => o !== t);
  if (!rest.length) return;
  const [o, other] = rest[0], e = EDIFICES[m.id];
  if (!(m.told & 1) && site.built > 0.2 && shareOf(site) !== shareOf(other) && rng.chance(0.2)) {
    m.told |= 1;
    chronicle.add(tick, `On se surveille à la lunette. À ${cityOf(t)}, ${e.names[0]} en est ${shareOf(site)} ; à ${cityOf(o)}, ${shareOf(other)}. Les gazettes des deux villes publient les mêmes chiffres, mais à l’envers.`, t.id);
  }
  // Celle qui est derrière, et qui la déteste déjà, a parfois de mauvaises idées.
  const r = rivalry(p, t, o);
  if (m.told & 2 || !r || r.heat < 0.35 || site.built < 0.3 || site.built < other.built + 0.08 || !rng.chance(0.03 + 0.05 * r.heat)) return;
  m.told |= 2;
  site.built = Math.max(0.1, site.built - 0.15);
  r.heat = Math.min(1, r.heat + 0.12);
  remember(t, o, 'incendie', -0.35, `ils ont mis le feu à ${site.name}`, tick, 1);
  chronicle.add(tick, `Le feu prend la nuit dans les échafaudages : ${site.name} perd six mois de travail. Sous une bâche, on retrouve un bidon, une casquette, et un billet de retour pour ${cityOf(o)}. On ne parle plus de course, mais d’affront.`, t.id);
}

/** Des gens qui viennent de loin, qui paient leur repas, et qui rentrent chez eux en parlant de cette ville. */
function welcome(p: People, t: Tribe): void {
  const n = buildingsOf(p, t).filter((b) => isWonder(b) && b.built >= 1 && b.works.run > 0.2).length;
  if (!n) return;
  t.silver += 0.025 * n * t.population * (0.4 + t.market);
  for (const o of p.tribes) {
    const r = o.relations[t.id];
    if (o !== t && o.population > 0 && r !== undefined && r > -0.2 && r < 0.5 && !o.atWar.includes(t.id)) o.relations[t.id] = r + 0.002 * n;
  }
}

/** La dernière pierre est posée. Est-ce la première ville du monde à y arriver ? */
export function crown(p: People, t: Tribe, b: Building, chronicle: Chronicle, tick: number): void {
  const id = b.works.id, e = EDIFICES[id];
  let m = marvel(p, id);
  if (!m) p.marvels.push((m = { id, began: b.began, by: -1, done: -1, lost: [], told: 0 }));
  b.wonder = true;
  if (m.by >= 0) return chronicle.add(tick, `Pièce par pièce, et de mémoire quand les plans manquaient, on a tout remonté : ${b.name} est de nouveau debout. Ceux qui l’avaient vue tomber ne disent rien, et restent longtemps.`.replace('l’avaient vue', /^(la |l’é)/.test(e.names[0]) ? 'l’avaient vue' : 'l’avaient vu'), t.id);
  m.by = t.id;
  m.done = tick;
  const chief = leaderOf(p, t);
  if (chief >= 0) honor(p, chief, 0.6, `a fini ${b.name}`);
  chronicle.add(tick, e.first(cityOf(t)), t.id);
  for (const [o, site] of racers(p, id)) if (o !== t) concede(p, o, site, t, m, chronicle, tick);
}

/** Une autre a fini avant : on revend la moitié de l'acier, et les fondations serviront à autre chose. */
function concede(p: People, t: Tribe, site: Building, winner: Tribe, m: Marvel, chronicle: Chronicle, tick: number): void {
  const e = EDIFICES[m.id], c = cityOf(t), w = cityOf(winner);
  for (const [s, n] of Object.entries(e.cost) as [Load, number][]) put(t, s, 0.5 * n * site.built);
  m.lost.push(t.id);
  remember(t, winner, 'devance', -0.12, `ils ont fini ${e.names[0]} avant nous`, tick, 0.6);
  const mine = buildingsOf(p, t), next = TALES[m.id]!.fall.find((id) => useOf(t, EDIFICES[id].tech) > 0.15 && (!EDIFICES[id].coast || t.harbour >= 0) && mine.filter((b) => b.works.id === id).length < Math.max(1, room(t, id)));
  if (!next) {
    site.ruin = true;
    return chronicle.add(tick, `Trop tard : ${w} a fini avant. À ${c}, les ouvriers rendent leurs casques un mardi. La carcasse ${m.id === 'palaisverre' || m.id === 'foretverre' ? 'sans vitres ' : ''}restera là, et les enfants joueront dedans.`, t.id);
  }
  const f = EDIFICES[next];
  Object.assign(site, { form: next, built: Math.min(0.6, 0.2 + 0.5 * site.built), began: tick, done: 0, name: `${f.names[0]} de ${c}`, works: { id: next, men: Object.keys(f.staff).map(() => 0), full: Object.values(f.staff).reduce((a, b) => a + b, 0), hours: 0, run: 0, wear: 0, stop: '' } });
  chronicle.add(tick, anew(p, 'devance', [
    `Trop tard : ${w} a fini avant. À ${c}, on descend les échafaudages sans musique, et ce qui était déjà debout deviendra ${f.names[1]}.`,
    `Être la deuxième ville du monde à avoir ${e.names[1]} n’intéresse personne. ${c} garde les fondations, change les plans, et aura ${f.names[1]}.`,
    `Le conseil de ${c} lit le télégramme de ${w}, puis le relit. On revend l’acier à moitié prix, et le rez-de-chaussée servira pour ${f.names[1]}.`,
  ]), t.id);
}

/** Ce que l'écran en montre. */
export interface MarvelView {
  id: EdificeId;
  name: string;
  began: number;
  by: number;
  done: number;
  /** Elle n'est plus debout. */
  fallen: boolean;
  /** Les chantiers en cours : la ville, et où elle en est. */
  sites: [number, number][];
  lost: number[];
}
export const marvelViews = (p: People): MarvelView[] =>
  p.marvels.map((m) => ({
    id: m.id,
    name: cap(bare(EDIFICES[m.id].names[0])),
    began: m.began,
    by: m.by,
    done: m.done,
    fallen: m.by >= 0 && !p.monuments.some((o) => o.works?.id === m.id && o.built >= 1 && !o.ruin),
    sites: racers(p, m.id).map(([t, b]): [number, number] => [t.id, b.built]),
    lost: m.lost,
  }));
