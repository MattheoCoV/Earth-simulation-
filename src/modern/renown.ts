import type { People, Tribe } from '../agents/people';
import type { Chronicle } from '../events/chronicle';
import type { EdificeId } from './ids';
import { buildingsOf, type Building } from './state';

/**
 * Ce pour quoi une ville est connue.
 * Quand le même métier occupe longtemps une grande part des ouvriers, les pères l'apprennent aux fils, les outils viennent d'à côté,
 * et l'on y travaille mieux qu'ailleurs : la ville garde ce métier, et les autres achètent chez elle. Personne ne le choisit.
 * Quand il s'en va, il laisse des mains qui ne savent rien faire d'autre.
 */
export type Calling = 'mines' | 'drap' | 'metal' | 'machines' | 'chimie' | 'quais' | 'armes' | 'savoir' | 'argent' | 'puces' | 'courant';

export interface CallingDef {
  by: readonly EdificeId[];
  /** « la ville des filatures ». */
  city: string;
  /** Ce qu'on en dit, dans la fiche. */
  what: string;
  /** La première ville à le devenir, puis ce qu'il en reste quand le métier s'en va. */
  first: (place: string) => string;
  gone: string;
}

export const CALLINGS: Record<Calling, CallingDef> = {
  mines: {
    by: ['mine', 'derrick'], city: 'la ville des mines',
    what: 'On y descend de père en fils, et l’on y reconnaît le bon filon à l’odeur',
    first: (c) => `À ${c}, on compte les gens par équipes et les heures par remontées. Le dimanche, les mains restent noires malgré le savon. Partout ailleurs, on dit maintenant « la ville des mines ».`,
    gone: 'Le chevalet ne tourne plus. Des hommes de quarante ans savent creuser, et rien d’autre',
  },
  drap: {
    by: ['manufacture', 'filature'], city: 'la ville du drap',
    what: 'Les métiers battent dans chaque rue, et les autres villes se disputent ses étoffes',
    first: (c) => `On reconnaît quelqu’un de ${c} à sa façon de pincer une étoffe entre deux doigts avant même de dire bonjour. C’est devenu la ville du drap : on y file mieux qu’ailleurs, et chacun le sait.`,
    gone: 'Les métiers se sont tus. Les étoffes viennent d’ailleurs, moins chères, et les fileuses n’ont plus que leurs doigts habiles',
  },
  metal: {
    by: ['hautfourneau', 'acierie'], city: 'la ville de l’acier',
    what: 'Le ciel y est rouge la nuit, et ses fondeurs jugent une coulée à sa couleur',
    first: (c) => `La nuit, on voit ${c} de très loin : le ciel y est rouge quand les fours s’ouvrent. Des fondeurs viennent de partout apprendre à lire la couleur d’une coulée. C’est la ville de l’acier.`,
    gone: 'Les fours sont froids. On a éteint le dernier un vendredi, et il a fallu une semaine pour que le silence se remarque',
  },
  machines: {
    by: ['usine', 'usineauto', 'usineauto2', 'electromenager'], city: 'la ville des machines',
    what: 'On y répare tout, on y invente des outils pour faire des outils',
    first: (c) => `À ${c}, un enfant à qui l’on offre une montre la démonte d’abord, puis demande l’heure. On y fait des machines, et des machines pour faire des machines. Le nom lui est resté.`,
    gone: 'Les chaînes sont parties ailleurs. Restent des halles vides, et des gens qui réparent encore tout ce qui passe',
  },
  chimie: {
    by: ['usinechimique', 'raffinerie', 'gazometre', 'cimenterie'], city: 'la ville de la chimie',
    what: 'Selon le vent, cela sent l’amande ou l’œuf, et l’on y gagne bien sa vie',
    first: (c) => `L’eau de la rivière change de couleur avec les jours, et l’on devine la mode de l’année en regardant le fossé. ${c} est devenue la ville de la chimie : on y gagne bien sa vie, et l’on ouvre peu les fenêtres.`,
    gone: 'Les cuves sont vides. Rien ne pousse encore sur le terrain, et l’on a mis une clôture',
  },
  quais: {
    by: ['chantier', 'terminal'], city: 'le grand port',
    what: 'Tout ce qui vient de loin passe d’abord par ses quais',
    first: (c) => `Tout ce qui vient de loin passe d’abord par ${c}. On y entend dix langues avant midi, on y mange des fruits dont personne ne sait le nom. Quand quelqu’un dit « le port », on ne demande plus lequel.`,
    gone: 'Les grues ne bougent plus. Les navires passent au large, et vont décharger plus loin',
  },
  armes: {
    by: ['arsenal', 'caserne', 'silo'], city: 'la ville de l’arsenal',
    what: 'Tout le monde y vit de la guerre des autres, et préfère ne pas y penser',
    first: (c) => `À ${c}, une famille sur trois vit de l’arsenal. On y parle peu de la guerre, sauf pour dire qu’en temps de paix le travail manque. On l’appelle maintenant ainsi : la ville de l’arsenal.`,
    gone: 'L’arsenal a fermé avec la paix. Personne n’ose s’en plaindre tout haut',
  },
  savoir: {
    by: ['academie', 'recherche'], city: 'la ville des savants',
    what: 'On y vient étudier de loin, et les cafés y ferment tard',
    first: (c) => `Dans les cafés de ${c}, on se dispute sur la nature de la lumière, et le serveur a un avis. On y vient de loin pour étudier, on y reste pour discuter : c’est la ville des savants.`,
    gone: 'Les meilleurs sont partis là où l’on trouve encore du papier et de l’argent. Les bibliothèques ferment à cinq heures',
  },
  argent: {
    by: ['bourse', 'grandmagasin', 'supermarche', 'bureaux', 'parlement'], city: 'la place d’argent',
    what: 'On y décide du prix de choses que personne n’y a jamais vues',
    first: (c) => `À ${c}, des gens qui n’ont jamais vu un mouton décident du prix de la laine. Le monde entier y a une dette ou un compte. Les autres villes disent « la place », tout court.`,
    gone: 'Les comptes sont partis dans une autre ville, en une nuit. Les plaques de cuivre sont encore sur les portes',
  },
  puces: {
    by: ['fabpuces', 'serveurs', 'antenne'], city: 'la ville des machines qui calculent',
    what: 'On y travaille en chaussons blancs, dans des salles sans une poussière',
    first: (c) => `Des gens en combinaison blanche y gravent des dessins que l’œil ne peut pas voir. Dans le monde entier, on tient dans sa main un petit morceau de ${c}, et presque personne ne le sait.`,
    gone: 'La salle blanche est à louer. Ceux qui y travaillaient ont suivi les machines',
  },
  courant: {
    by: ['centrale', 'barrage', 'nucleaire', 'solaire', 'eoliennes', 'reacteur'], city: 'la ville de la lumière',
    what: 'Ses voisins s’éclairent grâce à elle',
    first: (c) => `Quand on allume une lampe à trois villes de là, c’est à ${c} que quelqu’un regarde bouger une aiguille. On l’appelle la ville de la lumière.`,
    gone: 'Les turbines sont arrêtées, et l’on a coupé la lumière dans la ville de la lumière',
  },
};
export const CALLING_IDS = Object.keys(CALLINGS) as Calling[];
const OF = Object.fromEntries(CALLING_IDS.flatMap((c) => CALLINGS[c].by.map((e) => [e, c]))) as Partial<Record<EdificeId, Calling>>;

/** Combien d'ouvriers il faut pour que l'on parle d'un métier de ville, quelle part des ouvriers il doit occuper, et combien de fois plus qu'ailleurs. */
const FEW = 12, SHARE = 0.11, ALONE = 0.27, MORE = 1.4;
/** Ce que gagne un atelier dans une ville dont c'est le métier depuis longtemps. */
const EDGE = 0.25;

/** Un métier que l'on tient bien appelle d'autres ateliers du même genre : les ouvriers sont là, et les acheteurs aussi. */
export const drawn = (t: Tribe, id: EdificeId): number => (t.modern.calling && OF[id] === t.modern.calling ? t.modern.renown : 0);
export const edge = (t: Tribe, id: EdificeId): number => (t.modern.calling && OF[id] === t.modern.calling ? 1 + EDGE * t.modern.renown : 1);

type Hands = { all: number; men: Partial<Record<Calling, number>> };
function handsOf(list: Building[]): Hands {
  const men: Hands['men'] = {};
  let all = 0;
  for (const b of list) {
    if (b.built < 1) continue;
    const n = b.works.men.reduce((a, c) => a + c, 0), c = OF[b.works.id];
    all += n;
    if (c) men[c] = (men[c] ?? 0) + n;
  }
  return { all, men };
}

/** Une fois par mois : de quoi vit-on ici, plus que chez les autres ? */
export function callingOf(p: People, t: Tribe, list: Building[], chronicle: Chronicle, tick: number): void {
  const m = t.modern, { all, men } = handsOf(list), others = p.tribes.filter((o) => o !== t && o.population > 0 && o.modern.staff >= 20).map((o) => handsOf(buildingsOf(p, o)));
  const place = t.city || `la tribu ${t.name}`, part = (c: Calling) => (all ? (men[c] ?? 0) / all : 0);
  const usual = (c: Calling) => others.reduce((s, o) => s + (o.men[c] ?? 0), 0) / Math.max(1, others.reduce((s, o) => s + o.all, 0));
  const floor = (c: Calling) => (others.length ? Math.max(SHARE, MORE * usual(c)) : ALONE);
  if (m.calling) {
    const mine = part(m.calling), few = (men[m.calling] ?? 0) < FEW / 2, need = floor(m.calling);
    m.renown = Math.max(0, Math.min(1, m.renown + (few ? -0.02 : mine < need / 2 ? -0.01 : mine < need * 0.75 ? 0 : 0.012)));
    if (m.renown > 0 && !(few && m.renown < 0.4)) return;
    // Le métier est parti : des gens habiles, et rien à faire.
    const c = CALLINGS[m.calling], proud = m.told.includes(`metier-${m.calling}`);
    if (proud && all > 0) {
      t.grudge = Math.min(1, t.grudge + 0.12);
      chronicle.add(tick, `${place[0].toUpperCase()}${place.slice(1)} n’est plus ${c.city}. ${c.gone}.`, t.id);
      m.told = m.told.filter((k) => k !== `metier-${m.calling}`);
    }
    m.calling = '';
    m.renown = 0;
    return;
  }
  let best: Calling | '' = '', top = 0;
  for (const c in men) {
    const k = c as Calling, over = men[k]! >= FEW ? part(k) / floor(k) : 0;
    if (over >= 1 && over > top) (top = over), (best = k);
  }
  if (!best) return;
  m.calling = best;
  m.renown = 0.05;
}

/** Au bout de quelques années, le nom lui reste. */
export function sayCalling(p: People, t: Tribe, chronicle: Chronicle, tick: number): void {
  const m = t.modern;
  if (!m.calling || !t.city || m.renown < 0.5 || m.told.includes(`metier-${m.calling}`)) return;
  const first = !p.tribes.some((o) => o.modern.told.includes(`metier-${m.calling}`));
  m.told.push(`metier-${m.calling}`);
  if (first) chronicle.add(tick, CALLINGS[m.calling].first(t.city || `la tribu ${t.name}`), t.id);
}
