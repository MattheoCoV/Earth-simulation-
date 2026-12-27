import { FireFirst, type People, type Tribe } from '../agents/people';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import type { Invention } from '../mind/invention-ids';
import type { Simulation } from '../core/simulation';
import type { EdificeId, TechId } from '../modern/ids';
import { warmth } from '../modern/life';
import { ART_LIST, artSteps } from './scholars';
import { isGrand } from './monuments';
import type { Figure } from './figures';
import { LAUREL_IDS } from './laurels';

/**
 * Le carnet : ce qu'une planète peut offrir de voir. Rien n'est provoqué, on regarde seulement si c'est arrivé.
 * Chaque page remplie donne du souffle, avec lequel on peut agir sur la nature (voir powers.ts).
 */
export type DeedGroup = 'vivre' | 'savoir' | 'batir' | 'monde';
export interface DeedDef {
  id: string;
  group: DeedGroup;
  title: string;
  /** Ce qu'il faut voir, tant que ce n'est pas arrivé. */
  hint: string;
  icon: string;
  /** La tribu chez qui c'est arrivé (-1 : la planète entière), ou null. */
  test: (s: Simulation) => number | null;
}

/** Une page remplie : quand, et par qui. */
export interface Deed {
  id: string;
  tick: number;
  tribe: number;
  name: string;
}

const alive = (p: People) => p.tribes.filter((t) => t.population > 0);
const some = (ok: (t: Tribe, p: People) => boolean) => (s: Simulation) => alive(s.people).find((t) => ok(t, s.people))?.id ?? null;
const first = (f: keyof typeof FireFirst) => some((t) => (t.fireFirsts & FireFirst[f]) !== 0);
const found = (...ids: Invention[]) => some((t) => ids.some((i) => t.found.includes(i)));
const tech = (id: TechId) => some((t) => (t.modern.known[id] ?? 0) > 0.1);
/** Une grande figure comme celle-là. */
const figure = (ok: (f: Figure) => boolean) => (s: Simulation) => s.people.figures.list.find(ok)?.tribe ?? null;
const built = (id: EdificeId) => (s: Simulation) => s.people.monuments.find((m) => m.works?.id === id && m.built >= 1)?.tribe ?? null;
const people = (n: number) => (s: Simulation) => (alive(s.people).reduce((sum, t) => sum + t.population, 0) >= n ? -1 : null);
const person = (ok: (p: People, i: number) => boolean) => (s: Simulation) => {
  const p = s.people;
  for (const t of alive(p)) for (const i of p.members[t.id] ?? []) if (p.alive[i] && ok(p, i)) return t.id;
  return null;
};

export const DEEDS: DeedDef[] = [
  { id: 'peche', group: 'vivre', title: 'À mains nues', hint: 'Une tribu apprend à pêcher.', icon: 'fish', test: found('fish') },
  { id: 'feu', group: 'vivre', title: 'Le feu apprivoisé', hint: 'Un feu est gardé au camp plusieurs jours.', icon: 'flame', test: first('Kept') },
  { id: 'etincelle', group: 'vivre', title: 'L’étincelle', hint: 'Quelqu’un fait naître le feu sans attendre la foudre.', icon: 'flame-kindling', test: first('Made') },
  { id: 'vetement', group: 'vivre', title: 'Une seconde peau', hint: 'On s’habille contre le froid.', icon: 'shirt', test: first('Clothes') },
  { id: 'abri', group: 'vivre', title: 'Un toit', hint: 'Une tribu bâtit son premier abri.', icon: 'tent', test: first('Shelter') },
  { id: 'soins', group: 'vivre', title: 'Feuilles amères', hint: 'Une tribu a ses guérisseurs.', icon: 'leaf', test: some((t) => t.healers > 0) },
  { id: 'chien', group: 'vivre', title: 'Le premier ami', hint: 'Des loups restent près du feu, et deviennent des chiens.', icon: 'paw-print', test: some((t) => t.dogs >= 1) },
  { id: 'cheval', group: 'vivre', title: 'Au galop', hint: 'Une tribu dresse des chevaux.', icon: 'gauge', test: some((t) => t.horses >= 4) },
  { id: 'ancien', group: 'vivre', title: 'Mémoire vivante', hint: 'Quelqu’un atteint quatre-vingts ans.', icon: 'hourglass', test: person((p, i) => p.age[i] >= 80) },
  { id: 'lignee', group: 'vivre', title: 'Dix générations', hint: 'Une famille arrive à sa dixième génération.', icon: 'users', test: person((p, i) => p.generation[i] >= 9) },
  { id: 'cent', group: 'vivre', title: 'Deux cents', hint: 'La planète compte 200 habitants.', icon: 'users', test: people(200) },
  { id: 'mille', group: 'vivre', title: 'Mille voix', hint: 'La planète compte 1 000 habitants.', icon: 'users', test: people(1000) },

  { id: 'glace', group: 'vivre', title: 'Un été sans été', hint: 'Un âge de glace commence.', icon: 'mountain-snow', test: (s) => (s.ice && s.ice.told > 0 ? -1 : null) },
  { id: 'degel', group: 'vivre', title: 'Ils l’ont traversé', hint: 'Un peuple voit le début et la fin d’un âge de glace.', icon: 'droplet', test: (s) => (s.ice?.over ? (alive(s.people).find((t) => s.ice!.folk.includes(t.id))?.id ?? null) : null) },

  { id: 'outil', group: 'savoir', title: 'L’éclat qui coupe', hint: 'On taille la première pierre.', icon: 'pickaxe', test: first('Tool') },
  { id: 'musique', group: 'savoir', title: 'Une flûte dans la nuit', hint: 'On joue de la musique.', icon: 'music', test: found('music') },
  { id: 'peinture', group: 'savoir', title: 'Mains sur la paroi', hint: 'On peint avec de l’ocre.', icon: 'palette', test: found('ochre') },
  { id: 'tombe', group: 'savoir', title: 'Ne pas oublier', hint: 'On enterre un mort avec ses affaires.', icon: 'flower-2', test: found('burial') },
  { id: 'arc', group: 'savoir', title: 'La corde et le bois', hint: 'Une tribu chasse à l’arc.', icon: 'target', test: found('bow') },
  { id: 'poterie', group: 'savoir', title: 'Terre cuite', hint: 'On cuit une poterie.', icon: 'amphora', test: found('pottery') },
  { id: 'roue', group: 'savoir', title: 'La roue', hint: 'Quelque chose roule.', icon: 'circle-dot', test: found('wheel') },
  { id: 'cuivre', group: 'savoir', title: 'La pierre qui fond', hint: 'On fond le premier métal.', icon: 'gem', test: found('copper', 'bronze', 'iron') },
  { id: 'fer', group: 'savoir', title: 'L’âge du fer', hint: 'Une forge travaille le fer.', icon: 'swords', test: found('iron') },
  { id: 'ecriture', group: 'savoir', title: 'Des signes sur l’argile', hint: 'Une tribu invente l’écriture.', icon: 'feather', test: found('writing') },
  { id: 'savant', group: 'savoir', title: 'Lever les yeux', hint: 'Un savant fait une découverte.', icon: 'telescope', test: some((t) => ART_LIST.some((a) => artSteps(t, a) > 0)) },

  { id: 'champ', group: 'batir', title: 'La première récolte', hint: 'On récolte ce que l’on a semé.', icon: 'wheat', test: first('Harvest') },
  { id: 'village', group: 'batir', title: 'Rester', hint: 'Une tribu fonde un village.', icon: 'house', test: first('Village') },
  { id: 'grandvillage', group: 'batir', title: 'Trop de monde pour se connaître', hint: 'Un village dépasse 150 habitants.', icon: 'house', test: some((t) => t.population >= 150) },
  { id: 'moulin', group: 'batir', title: 'L’eau travaille', hint: 'Un moulin tourne au bord d’une rivière.', icon: 'circle-dot', test: some((t) => t.mill >= 0.7) },
  { id: 'charrue', group: 'batir', title: 'La terre retournée', hint: 'Une charrue lourde ouvre les terres humides.', icon: 'wheat', test: found('plough') },
  { id: 'port', group: 'batir', title: 'Prendre la mer', hint: 'Une tribu a un port et des navires.', icon: 'sailboat', test: some((t) => t.port >= 0.7 && t.ships > 0) },
  { id: 'rempart', group: 'batir', title: 'Derrière le mur', hint: 'Un village s’entoure d’un rempart.', icon: 'shield', test: some((t) => t.wall >= 0.7) },
  { id: 'cite', group: 'batir', title: 'La cité', hint: 'Un village devient une cité.', icon: 'landmark', test: some((t) => t.city !== '') },
  { id: 'aqueduc', group: 'batir', title: 'L’eau sur des arches', hint: 'Un aqueduc arrive en ville.', icon: 'landmark', test: some((t) => t.aqueduct >= 0.7) },
  { id: 'chateau', group: 'batir', title: 'Tout en haut de la butte', hint: 'Un seigneur a son château.', icon: 'shield', test: some((t) => t.keep >= 1) },
  { id: 'donjon', group: 'batir', title: 'Pierre sur pierre', hint: 'Un château de bois est refait en pierre ou en brique.', icon: 'landmark', test: some((t) => t.keep === 2) },
  { id: 'vent', group: 'batir', title: 'Le vent travaille', hint: 'Un moulin à vent tourne au-dessus des champs.', icon: 'circle-dot', test: some((t) => t.windmills > 0) },
  { id: 'beffroi', group: 'batir', title: 'Une cloche à nous', hint: 'Une ville libre achève sa tour.', icon: 'landmark', test: (s) => s.people.monuments.find((m) => m.kind === 'beffroi' && m.built >= 1)?.tribe ?? null },
  { id: 'monastere', group: 'batir', title: 'Le silence et la bêche', hint: 'Un monastère est achevé.', icon: 'leaf', test: (s) => s.people.monuments.find((m) => m.kind === 'monastere' && m.built >= 1)?.tribe ?? null },
  { id: 'sanctuaire', group: 'batir', title: 'Une génération plus tard', hint: 'Une ville achève son grand sanctuaire.', icon: 'landmark', test: (s) => s.people.monuments.find((m) => m.kind === 'sanctuaire' && m.built >= 1)?.tribe ?? null },
  { id: 'etages', group: 'batir', title: 'L’atelier en bas, le lit en haut', hint: 'Une famille refait sa maison en hauteur.', icon: 'house', test: some((t) => t.storeys >= 1) },
  { id: 'muraille', group: 'batir', title: 'On ferme la nuit', hint: 'Une ville remplace son rempart par une muraille à tours.', icon: 'shield', test: some((t) => t.masonry >= 1) },
  { id: 'pavage', group: 'batir', title: 'De la boue en moins', hint: 'Une ville pave ses rues.', icon: 'house', test: some((t) => t.paved >= 1) },
  { id: 'forge', group: 'batir', title: 'Le bruit du marteau', hint: 'Un village bâtit sa forge.', icon: 'hammer', test: some((t) => t.shops.forge >= 1) },
  { id: 'fonderie', group: 'batir', title: 'Une fosse profonde', hint: 'Une ville bâtit sa fonderie.', icon: 'flame', test: some((t) => t.shops.fonderie >= 1) },
  { id: 'marteaux', group: 'batir', title: 'Le moulin qui tape', hint: 'L’eau soulève des marteaux à la place des bras.', icon: 'hammer', test: some((t) => t.hammers >= 1) },
  { id: 'halle', group: 'batir', title: 'À l’abri de la pluie', hint: 'Des marchands ont leur halle.', icon: 'coins', test: (s) => s.people.monuments.find((m) => m.kind === 'halle' && m.built >= 1)?.tribe ?? null },
  { id: 'hospice', group: 'batir', title: 'Un lit pour qui n’a personne', hint: 'Une ville ouvre une maison pour ses malades.', icon: 'heart-pulse', test: (s) => s.people.monuments.find((m) => m.kind === 'hospice' && m.built >= 1)?.tribe ?? null },
  { id: 'bains', group: 'batir', title: 'On y vient pour les nouvelles', hint: 'Une ville ouvre des bains.', icon: 'droplet', test: (s) => s.people.monuments.find((m) => m.kind === 'bains' && m.built >= 1)?.tribe ?? null },
  { id: 'college', group: 'batir', title: 'Une cloche pour les élèves', hint: 'Des maîtres et leurs élèves ont leurs murs.', icon: 'feather', test: (s) => s.people.monuments.find((m) => m.kind === 'college' && m.built >= 1)?.tribe ?? null },
  { id: 'monument', group: 'batir', title: 'Pour qu’on s’en souvienne', hint: 'Un monument est achevé.', icon: 'landmark', test: (s) => s.people.monuments.find((m) => m.built >= 1 && !m.ruin && isGrand(m))?.tribe ?? null },

  { id: 'troc', group: 'monde', title: 'Contre quelques peaux', hint: 'Deux tribus font du troc.', icon: 'handshake', test: some((t) => Object.values(t.trades).some((n) => n > 0)) },
  { id: 'dix', group: 'monde', title: 'Dix peuples', hint: 'Dix tribus vivent en même temps.', icon: 'globe', test: (s) => (alive(s.people).length >= 10 ? -1 : null) },
  { id: 'alliance', group: 'monde', title: 'Parole donnée', hint: 'Deux tribus s’allient.', icon: 'handshake', test: some((t) => t.allies.length > 0) },
  { id: 'guerre', group: 'monde', title: 'Le premier sang', hint: 'Une guerre éclate.', icon: 'swords', test: some((t) => t.atWar.length > 0) },
  { id: 'dieu', group: 'monde', title: 'Un nom pour le ciel', hint: 'Une tribu croit à un esprit.', icon: 'cloud-lightning', test: some((t) => t.beliefs.length > 0) },
  { id: 'loi', group: 'monde', title: 'Écrit pour tous', hint: 'Une cité grave sa première loi.', icon: 'scale', test: some((t) => t.laws.length > 0) },
  { id: 'monnaie', group: 'monde', title: 'Ça se compte', hint: 'Une cité frappe sa monnaie.', icon: 'coins', test: some((t) => t.coin === t.id) },
  { id: 'ruee', group: 'monde', title: 'Des pioches et des lances', hint: 'Une tribu tient un grand gisement.', icon: 'pickaxe', test: (s) => s.people.lodes.list.find((v) => v.owner >= 0)?.owner ?? null },
  { id: 'veineprise', group: 'monde', title: 'Les mêmes mineurs, un autre drapeau', hint: 'Un gisement change de mains par la guerre.', icon: 'swords', test: (s) => s.people.lodes.list.find((v) => v.past.some((n) => n.what === 'pris' || n.what === 'cede'))?.owner ?? null },
  { id: 'filon', group: 'monde', title: 'La dernière lampe', hint: 'Un grand gisement s’épuise.', icon: 'pickaxe', test: (s) => s.people.lodes.list.find((v) => v.past.some((n) => n.what === 'epuise'))?.past.find((n) => n.what === 'epuise')?.by ?? null },
  { id: 'couronne-sol', group: 'monde', title: 'Une couronne sans or', hint: 'Une tribu tire du sol plus d’une ressource que toutes les autres.', icon: 'crown', test: (s) => Object.values(s.people.lodes.crowns)[0] ?? null },
  { id: 'royaume', group: 'monde', title: 'Une couronne', hint: 'Un royaume réunit plusieurs villages.', icon: 'crown', test: some((t) => t.kingdom) },
  { id: 'duche', group: 'monde', title: 'Le vassal du roi', hint: 'Un duc reçoit le serment d’autres seigneurs.', icon: 'crown', test: some((t) => t.rank === 'duché') },
  { id: 'chevalier', group: 'monde', title: 'Une épée au matin', hint: 'Un seigneur fait un chevalier.', icon: 'swords', test: person((p, i) => p.job[i] === 12) },
  { id: 'arbalete', group: 'monde', title: 'Un mois pour apprendre', hint: 'Des gens à pied s’arment d’arbalètes.', icon: 'target', test: some((t) => t.kit.crossbows >= 4) },
  { id: 'trebuchet', group: 'monde', title: 'Des pierres dans le ciel', hint: 'Un trébuchet tire sur un rempart.', icon: 'swords', test: (s) => s.people.armies.find((a) => a.engine)?.tribe ?? null },
  { id: 'charte', group: 'monde', title: 'Un parchemin et un sceau', hint: 'Une ville obtient sa charte.', icon: 'scale', test: some((t) => t.chartered) },
  { id: 'guilde', group: 'monde', title: 'Sept ans apprenti', hint: 'Des gens d’un même métier fondent une guilde.', icon: 'users', test: some((t) => t.guilds.length > 0) },
  { id: 'foire', group: 'monde', title: 'L’ours qui danse', hint: 'Une foire réunit des marchands de loin.', icon: 'coins', test: some((t) => t.fairs > 0) },
  { id: 'paix', group: 'monde', title: 'La foule crie « Paix ! »', hint: 'Une foi interdit la guerre une partie de l’année.', icon: 'handshake', test: (s) => s.people.faiths.find((f) => f.peace)?.from ?? null },
  { id: 'exclu', group: 'monde', title: 'On éteint les lampes', hint: 'Une foi exclut un seigneur ou un roi.', icon: 'zap', test: some((t) => t.outcast >= 0) },
  { id: 'universite', group: 'savoir', title: 'Du bruit la nuit', hint: 'Une ville a son université.', icon: 'feather', test: some((t) => t.university) },
  { id: 'serf', group: 'monde', title: 'Les mains entre les siennes', hint: 'Un paysan donne son champ contre la protection d’un château.', icon: 'handshake', test: some((t) => t.serfs > 0) },
  { id: 'tournoi', group: 'monde', title: 'Des lances sans fer', hint: 'Des chevaliers joutent devant toute une ville.', icon: 'flag', test: some((t) => t.joust > 0) },
  { id: 'peste', group: 'monde', title: 'Des rats morts', hint: 'Une maladie inconnue suit les marchands.', icon: 'biohazard', test: some((t) => t.pest > 0) },
  { id: 'quarantaine', group: 'monde', title: 'Quarante jours', hint: 'Une ville ferme ses portes à la peste.', icon: 'shield', test: some((t) => t.shut > 0) },
  { id: 'fourches', group: 'monde', title: 'Où était le seigneur ?', hint: 'Des serfs montent au château.', icon: 'users', test: some((t) => t.revoltAt > 0) },
  { id: 'assemblee', group: 'monde', title: 'Assis avec les siens', hint: 'Un royaume réunit son assemblée.', icon: 'users', test: some((t) => t.diets > 0) },
  { id: 'charte-roi', group: 'monde', title: 'Le roi signe', hint: 'Des seigneurs font promettre quelque chose à leur roi, par écrit.', icon: 'scale', test: some((t) => t.pledged) },
  { id: 'canon', group: 'monde', title: 'Une cloche couchée', hint: 'Un canon tire pour la première fois.', icon: 'flame', test: some((t) => t.kit.cannons >= 1) },
  { id: 'blason', group: 'monde', title: 'Le signe sur le bouclier', hint: 'Une maison noble choisit son blason.', icon: 'shield', test: some((t) => t.crest !== null) },
  { id: 'chasse', group: 'monde', title: 'Les cors avant l’aube', hint: 'Un seigneur court le cerf dans sa forêt.', icon: 'target', test: some((t) => t.huntAt > 0) },
  { id: 'guet', group: 'monde', title: 'L’heure, criée dans le noir', hint: 'Une ville a son guet de nuit.', icon: 'lightbulb', test: some((t) => t.watch) },
  { id: 'carnaval', group: 'monde', title: 'Le roi des fous', hint: 'Une ville met le monde à l’envers.', icon: 'crown', test: some((t) => t.carnivals > 0) },
  { id: 'brigands', group: 'monde', title: 'Trois fois son nom', hint: 'Une bande de hors-la-loi vit dans la forêt.', icon: 'target', test: some((t) => t.outlaws.length > 0) },
  { id: 'peage', group: 'monde', title: 'La chaîne sous le château', hint: 'Un seigneur dépouille les marchands qui passent.', icon: 'link', test: some((t) => t.robber) },
  { id: 'hanse', group: 'monde', title: 'Dans l’arrière-salle', hint: 'Des villes se jurent aide, sans demander à personne.', icon: 'handshake', test: some((t) => t.hansa >= 0) },
  { id: 'mendiants', group: 'monde', title: 'Une porte sans clé', hint: 'Des frères mendiants s’installent dans une ville.', icon: 'heart-pulse', test: some((t) => t.friars) },
  { id: 'voyageur', group: 'monde', title: 'Avant l’hiver', hint: 'Quelqu’un revient d’un très long voyage, et le raconte.', icon: 'compass', test: some((t) => t.travels > 0) },
  { id: 'troubadour', group: 'monde', title: 'Une rime en marchant', hint: 'Un troubadour va de cour en cour.', icon: 'feather', test: some((t) => t.roamers.some((r) => r.kind === 'poete')) },
  { id: 'mysteres', group: 'monde', title: 'Le diable est applaudi', hint: 'Des guildes jouent des mystères sur leurs chariots.', icon: 'flag', test: some((t) => t.playAt > 0) },
  { id: 'alchimiste', group: 'savoir', title: 'Presque de l’or', hint: 'Un seigneur paie un alchimiste.', icon: 'flame', test: some((t) => t.alchemyAt > 0) },
  { id: 'lepre', group: 'monde', title: 'Une cloche à la main', hint: 'Une ville conduit un lépreux hors de ses murs.', icon: 'biohazard', test: some((t) => t.leperTold) },
  { id: 'regent', group: 'monde', title: 'Une couronne trop grande', hint: 'On gouverne à la place d’un enfant.', icon: 'crown', test: some((t) => t.minor >= 0) },
  { id: 'banque', group: 'monde', title: 'Sur un banc', hint: 'Une ville a sa banque.', icon: 'coins', test: some((t) => t.bank) },
  { id: 'jury', group: 'monde', title: 'Douze sur un banc', hint: 'Une ville ne juge plus au fer rouge.', icon: 'scale', test: some((t) => t.justice === 'jury') },
  { id: 'bouffon', group: 'monde', title: 'Des grelots au bout de la table', hint: 'Un seigneur nourrit quelqu’un qui se moque de lui.', icon: 'users', test: some((t) => t.jester >= 0) },
  { id: 'boite-vide', group: 'monde', title: 'La boîte vide', hint: 'Toute une foi part reprendre sa relique.', icon: 'swords', test: some((t) => t.calledAt > 0) },
  { id: 'ambassade', group: 'monde', title: 'Trois coffres et un ours', hint: 'Une ville envoie quelqu’un parler à une autre.', icon: 'users', test: some((t) => t.embassies > 0) },
  { id: 'secret', group: 'savoir', title: 'La canne creuse', hint: 'Un espion rapporte un secret.', icon: 'feather', test: some((t) => t.secrets > 0) },
  { id: 'complot', group: 'monde', title: 'Une arête de poisson', hint: 'Un complot va jusqu’au bout, ou presque.', icon: 'skull', test: some((t) => t.plots > 0) },
  { id: 'vigne', group: 'monde', title: 'Aigre, et déjà fini', hint: 'Une ville a ses premières vignes.', icon: 'leaf', test: some((t) => t.vines >= 1) },
  { id: 'poisson', group: 'monde', title: 'Les tonneaux d’hiver', hint: 'Un port mange le poisson qu’il a gardé.', icon: 'fish', test: some((t) => t.fishTold) },
  { id: 'compte', group: 'savoir', title: 'Pas un bœuf d’oublié', hint: 'Un roi fait compter toutes ses terres.', icon: 'feather', test: some((t) => t.survey !== null) },
  { id: 'boussole', group: 'savoir', title: 'Le nord dans un bol', hint: 'Des marins suivent une aiguille aimantée.', icon: 'compass', test: found('compass') },
  { id: 'lunettes', group: 'savoir', title: 'Relire enfin', hint: 'Un vieux savant porte des lunettes.', icon: 'eye', test: found('glasses') },
  { id: 'horloge', group: 'savoir', title: 'Un cœur de fer', hint: 'Quelqu’un monte une horloge.', icon: 'hourglass', test: found('clock') },
  { id: 'imprimerie', group: 'savoir', title: 'Cent fois la même page', hint: 'Une ville imprime ses livres.', icon: 'book-open', test: found('press') },
  { id: 'caravelle', group: 'savoir', title: 'Contre le vent', hint: 'Un peuple bâtit des navires qui peuvent revenir.', icon: 'sailboat', test: found('caravel') },
  { id: 'terre', group: 'monde', title: 'Une odeur d’herbe', hint: 'Des marins trouvent une terre dont personne n’avait entendu parler.', icon: 'telescope', test: (s) => s.people.lands[0]?.by ?? null },
  { id: 'rencontre-mer', group: 'monde', title: 'Un miroir, un oiseau', hint: 'Deux mondes qui s’ignoraient se rencontrent sur une plage.', icon: 'handshake', test: some((t) => t.scourgeAt > 0) },
  { id: 'tour', group: 'monde', title: 'Par l’autre côté', hint: 'Un navire fait le tour de la planète.', icon: 'globe', test: some((t) => t.girdled > 0) },
  { id: 'patate', group: 'vivre', title: 'Bon pour les cochons', hint: 'Une plante d’un autre continent finit dans la soupe.', icon: 'leaf', test: (s) => alive(s.people).find((t) => t.boon > 1.04)?.id ?? null },
  { id: 'citron', group: 'savoir', title: 'Ceux qui ont encore leurs dents', hint: 'On comprend ce qui tue les marins.', icon: 'heart-pulse', test: some((t) => t.lemons) },
  { id: 'compagnie', group: 'monde', title: 'Une part chacun', hint: 'Cent personnes paient ensemble un navire.', icon: 'coins', test: some((t) => t.company !== null) },
  { id: 'nouveau-monde', group: 'monde', title: 'La porte dans le sable', hint: 'Des familles s’installent de l’autre côté de l’océan.', icon: 'house', test: some((t) => t.metropolis >= 0 && t.atlas !== null && t.found.includes('caravel')) },
  { id: 'arquebuse', group: 'monde', title: 'Quinze jours pour apprendre', hint: 'Des soldats portent des armes à feu.', icon: 'target', test: some((t) => t.kit.arquebuses + t.kit.muskets >= 5) },
  { id: 'etoile', group: 'batir', title: 'Pas un angle mort', hint: 'Une ville s’entoure d’un fort en étoile.', icon: 'castle', test: some((t) => t.bastions) },
  { id: 'courtisan', group: 'monde', title: 'L’armure sur la cheminée', hint: 'Un chevalier apprend à danser.', icon: 'crown', test: some((t) => t.courtiers > 0) },
  { id: 'signature', group: 'batir', title: 'Dans un coin du mur', hint: 'Un artiste signe son œuvre.', icon: 'palette', test: some((t) => t.masterpieces.length > 0) },
  { id: 'theatre-bois', group: 'batir', title: 'Une lune en papier', hint: 'On joue une pièce dans un vrai théâtre.', icon: 'clapperboard', test: some((t) => t.plays > 0) },
  { id: 'soleil', group: 'savoir', title: 'Et pourtant', hint: 'Quelqu’un ose dire que la Terre tourne.', icon: 'telescope', test: some((t) => t.sun > 0) },
  { id: 'porte', group: 'monde', title: 'Une page sur la porte', hint: 'Une foi se coupe en deux.', icon: 'landmark', test: (s) => s.people.faiths.find((f) => f.branch !== undefined)?.from ?? null },
  { id: 'edit', group: 'monde', title: 'Les mêmes cimetières', hint: 'Une ville laisse chacun prier comme il veut.', icon: 'scale', test: some((t) => t.edict > 0) },
  { id: 'essayons', group: 'savoir', title: '« Essayons »', hint: 'Une ville vérifie ce que disent les anciens livres.', icon: 'atom', test: tech('methode') },
  { id: 'vapeur', group: 'savoir', title: 'Le feu qui pompe', hint: 'Une machine à vapeur se met en marche.', icon: 'flame', test: tech('vapeur') },
  { id: 'usine', group: 'batir', title: 'Le sifflet remplace la cloche', hint: 'Une ville a sa première usine.', icon: 'factory', test: built('usine') },
  { id: 'train', group: 'batir', title: 'Un clou doré', hint: 'Un train relie deux villes.', icon: 'train', test: (s) => s.people.lines.find((l) => l.kind === 'rail' && l.a !== l.b && l.built >= 1)?.a ?? null },
  { id: 'depeche', group: 'monde', title: 'Au prix du mot', hint: 'Deux villes se parlent par un fil.', icon: 'link', test: (s) => s.people.lines.find((l) => l.kind === 'fil' && l.built >= 1)?.a ?? null },
  { id: 'vieille-prison', group: 'monde', title: 'Sept personnes dedans', hint: 'Un peuple renvoie son maître.', icon: 'flag', test: some((t) => t.modern.told.includes('revolution')) },
  { id: 'urne', group: 'monde', title: 'Une boîte avec une fente', hint: 'Un parlement siège.', icon: 'scale', test: built('parlement') },
  { id: 'greve', group: 'monde', title: 'Le matin où personne n’est venu', hint: 'Des ouvriers croisent les bras.', icon: 'users', test: some((t) => t.modern.told.includes('greve')) },
  { id: 'jeudi', group: 'monde', title: 'Un jeudi', hint: 'Une bourse s’affole, et tout s’arrête.', icon: 'trending-down', test: some((t) => t.modern.told.includes('krach')) },
  { id: 'ecole-partout', group: 'savoir', title: 'Tous les enfants, même les filles', hint: 'Une ville envoie tous ses enfants à l’école.', icon: 'book-open', test: tech('ecole') },
  { id: 'ampoule', group: 'batir', title: 'D’un seul doigt', hint: 'Une ville s’éclaire à l’électricité.', icon: 'lightbulb', test: built('centrale') },
  { id: 'sans-cheval', group: 'savoir', title: 'Elle roule toute seule', hint: 'Une automobile passe, et fait peur aux poules.', icon: 'gauge', test: tech('automobile') },
  { id: 'voler', group: 'savoir', title: 'Douze secondes', hint: 'Quelqu’un vole.', icon: 'plane', test: tech('avion') },
  { id: 'moisissure', group: 'vivre', title: 'Une assiette oubliée', hint: 'On ne meurt plus d’une écorchure.', icon: 'heart-pulse', test: tech('antibiotiques') },
  { id: 'atome', group: 'savoir', title: 'Un gramme de métal', hint: 'Une ville tire son courant de l’atome.', icon: 'atom', test: built('nucleaire') },
  { id: 'lune', group: 'savoir', title: 'Un petit pas', hint: 'Quelqu’un marche sur la Lune.', icon: 'moon', test: (s) => s.people.feats.find((f) => f.id === 'lune')?.tribe ?? null },
  { id: 'internet', group: 'savoir', title: 'Surtout des chats', hint: 'Toutes les bibliothèques tiennent dans une poche.', icon: 'cpu', test: tech('internet') },
  { id: 'jaune', group: 'monde', title: 'Le brouillard jaune', hint: 'Une ville étouffe dans sa propre fumée.', icon: 'wind', test: some((t) => t.modern.smog > 0.55) },
  { id: 'un-degre', group: 'monde', title: 'Plus un hiver comme avant', hint: 'La planète a gagné un degré.', icon: 'thermometer-sun', test: (s) => (warmth(s.people) >= 1 ? -1 : null) },
  { id: 'etudiants', group: 'savoir', title: 'Tout regarder, tout noter', hint: 'Une ville en retard envoie ses jeunes étudier au loin.', icon: 'book-open', test: some((t) => t.modern.mission !== null || t.modern.sent > 0) },
  { id: 'bout-du-monde', group: 'monde', title: 'Une côte laissée en blanc', hint: 'Un vapeur ou un avion trouve une ville que personne ne connaissait.', icon: 'globe', test: some((t) => t.modern.told.includes('bout du monde')) },
  { id: 'urnes', group: 'monde', title: 'La queue sous la pluie', hint: 'Une ville vote pour choisir ce que l’on fera.', icon: 'scale', test: some((t) => t.modern.told.includes('urnes')) },
  { id: 'fenetres', group: 'vivre', title: 'À huit heures, aux fenêtres', hint: 'Une ville entière reste chez elle.', icon: 'heart-pulse', test: some((t) => t.modern.told.includes('confinement')) },
  { id: 'promesse', group: 'monde', title: '« Devrait »', hint: 'Plusieurs peuples promettent de moins salir le ciel.', icon: 'globe', test: (s) => (s.people.accord >= 0 ? -1 : null) },
  { id: 'elles-reviennent', group: 'vivre', title: 'Elles reviennent', hint: 'Une ville rend sa place à la forêt.', icon: 'tree', test: tech('renaturation') },
  { id: 'etoile-anneau', group: 'savoir', title: 'Une étoile dans un anneau', hint: 'On allume un petit soleil, et il tient.', icon: 'zap', test: tech('fusion') },
  { id: 'metropole', group: 'batir', title: 'Des voisins sans nom', hint: 'Une ville passe deux mille habitants.', icon: 'house', test: some((t) => t.population >= 2000) },
  { id: 'talent', group: 'monde', title: 'Né au sec', hint: 'Un peuple devient connu pour ce qu’il fait mieux que les autres.', icon: 'flag', test: some((t) => t.genius.has.length > 0) },
  { id: 'troupe', group: 'monde', title: 'La même cape', hint: 'Une troupe se fait un nom sur les champs de bataille.', icon: 'shield', test: some((t) => t.genius.corps >= 0 && t.genius.fame >= 0.5) },
  { id: 'mot-de-trop', group: 'monde', title: 'Un mot de trop', hint: 'Deux grandes puissances se fâchent pour un rien.', icon: 'triangle-alert', test: (s) => s.people.concert.pairs.find((r) => r.crisis || r.past.length)?.a ?? null },
  { id: 'a-temps', group: 'monde', title: 'Au dernier jour', hint: 'Deux grandes puissances au bord de la guerre s’arrêtent à temps.', icon: 'handshake', test: (s) => s.people.concert.pairs.find((r) => r.past.some((o) => o.how === 'accord'))?.a ?? null },
  { id: 'grande-guerre', group: 'monde', title: 'Rentrés pour les moissons', hint: 'Une guerre où presque tout le monde est entré.', icon: 'swords', test: (s) => s.people.concert.wars[0]?.a ?? null },
  { id: 'port-ferme', group: 'monde', title: 'L’horizon gris', hint: 'Une flotte d’acier ferme le port d’une ville.', icon: 'ship', test: some((t) => t.modern.navy.by >= 0) },
  { id: 'un-pays', group: 'monde', title: 'Il manque un hymne', hint: 'Une ville soumise devient un pays.', icon: 'flag', test: some((t) => t.modern.freed > 0 && t.overlord < 0) },
  { id: 'page-sept', group: 'monde', title: 'En page sept', hint: 'La ville la plus riche, la plus forte ou la plus savante du monde cède sa place.', icon: 'coins', test: (s) => LAUREL_IDS.map((id) => s.people.laurels.crowns[id]).find((c) => c.past.length && c.by >= 0)?.by ?? null },
  { id: 'siecle', group: 'monde', title: 'Jusqu’à ses chapeaux', hint: 'Une seule ville est la première en tout, et donne son nom à son siècle.', icon: 'crown', test: (s) => s.people.laurels.centuries.at(-1)?.by ?? null },
  { id: 'un-nom', group: 'monde', title: 'Un nom dans la foule', hint: 'Quelqu’un se fait connaître pour ce qu’il a fait.', icon: 'users', test: figure((f) => f.rank >= 1 && f.since > 0 && f.deeds.some((d) => d.tick >= 0)) },
  { id: 'eleve', group: 'savoir', title: 'Ce que l’on transmet', hint: 'L’élève d’une grande figure en devient une à son tour.', icon: 'book-open', test: figure((f) => f.rank >= 1 && f.master >= 0) },
  { id: 'salut', group: 'monde', title: 'Ils se sont salués', hint: 'Deux capitaines se retrouvent sur un champ de bataille.', icon: 'swords', test: (s) => { const k = Object.entries(s.people.figures.duels).find(([, n]) => n >= 2)?.[0]; return k ? s.people.tribe[Number(k.split('-')[0])] : null; } },
  { id: 'legende', group: 'monde', title: 'À trois portes de là', hint: 'Quelqu’un devient une légende, et l’on peut encore aller lui parler.', icon: 'trophy', test: figure((f) => f.rank >= 3) },
  { id: 'fenetre', group: 'monde', title: 'Par la fenêtre', hint: 'Deux villes voisines se comparent, et n’aiment pas ce qu’elles voient.', icon: 'eye', test: (s) => s.people.rivals.list.find((r) => r.past.length)?.a ?? null },
  { id: 'cloche', group: 'monde', title: 'Le vol dont on rit', hint: 'Une ville rentre chez elle avec ce dont sa rivale était le plus fière.', icon: 'moon', test: (s) => s.people.rivals.list.find((r) => r.trophy)?.trophy!.by ?? null },
  { id: 'sans-rancune', group: 'monde', title: 'Sans rancune', hint: 'Deux villes rivales se réconcilient.', icon: 'handshake', test: (s) => s.people.rivals.ended.find((e) => e.how === 'amies')?.a ?? null },
  { id: 'lune-maison', group: 'savoir', title: 'La porte se ferme de l’intérieur', hint: 'Quelqu’un dort sur la Lune, et compte y dormir demain.', icon: 'moon', test: (s) => s.people.moon.bases.find((b) => b.crew.length)?.tribe ?? null },
  { id: 'lune-place', group: 'monde', title: 'Il reste une assiette', hint: 'Une base de la Lune n’a plus de courant, et des voisins viennent la chercher.', icon: 'users', test: (s) => s.people.moon.bases.find((b) => b.past.some((n) => n.what === 'secours'))?.tribe ?? null },
  { id: 'lune-ne', group: 'vivre', title: 'Né loin de tout', hint: 'Un enfant vient au monde ailleurs que sur le monde.', icon: 'heart', test: (s) => s.people.moon.bases.find((b) => b.born > 0)?.tribe ?? null },
  { id: 'lune-traite', group: 'monde', title: 'À personne', hint: 'Les villes qui vivent sur la Lune signent un papier qui dit à qui elle est.', icon: 'handshake', test: (s) => (s.people.moon.pact >= 0 ? -1 : null) },
  { id: 'lune-ville', group: 'batir', title: 'Un maire et pas de rue', hint: 'Les bases de la Lune se donnent un seul nom.', icon: 'landmark', test: (s) => (s.people.moon.town ? -1 : null) },
  { id: 'empire', group: 'monde', title: 'L’empire', hint: 'Un peuple en gouverne beaucoup d’autres.', icon: 'crown', test: some((t) => t.empire !== '') },
];

export const DEED = new Map(DEEDS.map((d) => [d.id, d]));

/** Le souffle : ce qu'il faut pour agir sur la nature. */
export const BREATH_START = 4;
export const BREATH_MAX = 12;
/** Ce que donne une page du carnet ; dix années qui passent donnent autant. */
export const BREATH_PER_PAGE = 1;
const YEARS_PER_BREATH = 10;
const LOOK_EVERY = 5 * TICKS_PER_DAY;

export function giveBreath(s: Simulation, n: number): void {
  s.breath = Math.min(BREATH_MAX, s.breath + n);
}

/** Tous les cinq jours : quelque chose de nouveau est-il arrivé quelque part ? Ne touche jamais au hasard de la partie. */
export function watchDeeds(s: Simulation): void {
  if (s.tick % (YEARS_PER_BREATH * TICKS_PER_YEAR) === 0) giveBreath(s, 1);
  if (s.tick % LOOK_EVERY) return;
  // Une planète gardée d'avant le carnet : ce qu'elle a déjà vécu s'écrit d'un coup, sans donner de souffle.
  const old = !s.deeds.length && s.tick > TICKS_PER_YEAR;
  for (const d of DEEDS) {
    if (s.deeds.some((x) => x.id === d.id)) continue;
    const tribe = d.test(s);
    if (tribe === null) continue;
    s.deeds.push({ id: d.id, tick: old ? -1 : s.tick, tribe, name: s.people.tribes[tribe]?.name ?? '' });
    if (!old) giveBreath(s, BREATH_PER_PAGE);
  }
}
