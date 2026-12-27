import { mayDream } from './freedom';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { isFree, release } from '../society/bondage';
import { freeSerfs } from '../society/estates';
import { shake } from '../society/polity';
import { free } from '../society/realm';
import { Job } from '../society/trades';
import type { EdificeId } from './ids';
import { regimeOf } from './regimes';
import { bygone, buildingsOf, over, useOf } from './state';

/**
 * Ce qui finit.
 * Une époque nouvelle n'ajoute pas seulement des machines : elle rend impossibles des choses que l'on croyait éternelles.
 * Chaque ligne dit ce qui la rend impossible ici ; une ville qui n'a pas lu les droits de chacun garde ses serfs à côté de ses usines.
 */
interface End {
  /** Est-ce encore là (et combien) ? */
  still: (p: People, t: Tribe) => number;
  /** Ce qui l'emporte. */
  when: (p: People, t: Tribe) => boolean;
  end: (p: People, t: Tribe) => void;
  /** La première ville du monde, puis les suivantes ('' : cela se fait sans bruit). */
  first: (place: string, n: number) => string;
  again?: (place: string, n: number) => string;
}
const folk = (p: People, t: Tribe) => (p.members[t.id] ?? []).filter((i) => p.alive[i]);
const has = (p: People, t: Tribe, id: EdificeId) => buildingsOf(p, t).some((b) => b.works.id === id && b.built >= 1);
const leaveJob = (p: People, t: Tribe, job: Job) => folk(p, t).filter((i) => p.job[i] === job && p.army[i] < 0).forEach((i) => (p.job[i] = Job.None));
const some = (n: number, one: string, many: string) => (n > 1 ? `${n} ${many}` : `${n === 1 ? 'un' : n} ${one}`);

export const ENDS: Record<string, End> = {
  serfs: {
    still: (p, t) => folk(p, t).filter((i) => p.serf[i]).length,
    when: (_, t) => useOf(t, 'droits') > 0.25 || useOf(t, 'usine') > 0.45,
    end: (p, t) => (freeSerfs(p, t), (t.grudge *= 0.6)),
    first: (c, n) => `On brûle sur la place le registre où l’on notait à qui appartenaient les gens. À ${c}, ${some(n, 'serf est libre', 'serfs sont libres')} de partir, de se marier sans demander et de mourir ailleurs. Le lendemain matin, presque tous sont là, devant le même champ, et se demandent à qui il est.`,
    again: (c, n) => `À ${c}, plus personne n’est attaché à la terre : ${some(n, 'serf devient', 'serfs deviennent')} libres. Beaucoup prennent la route de l’usine.`,
  },
  captifs: {
    still: (p, t) => folk(p, t).filter((i) => !isFree(p, i)).length,
    when: (_, t) => useOf(t, 'droits') > 0.4,
    end: (p, t) => folk(p, t).forEach((i) => !isFree(p, i) && release(p, i)),
    first: (c, n) => `Une loi de trois lignes, à ${c} : personne ne peut posséder quelqu’un. ${n > 1 ? `Les ${n} captifs que l’on gardait encore signent` : 'Le dernier captif signe'} d’une croix un papier qui dit leur nom, et c’est la première chose qui soit à eux.`,
    again: (c) => `${c} abolit à son tour l’esclavage.`,
  },
  guildes: {
    still: (_, t) => t.guilds.length,
    when: (_, t) => useOf(t, 'marche') > 0.35 || useOf(t, 'usine') > 0.35,
    end: (_, t) => (t.guilds = []),
    first: (c) => `N’importe qui peut maintenant ouvrir boutique à ${c}, sans chef-d’œuvre à montrer ni maître à payer. On range les bannières des guildes dans une armoire. Les prix baissent, et les vieux maîtres prédisent que plus rien ne tiendra debout.`,
  },
  epreuve: {
    still: (_, t) => (t.justice === 'ordalie' ? 1 : 0),
    when: (_, t) => useOf(t, 'droits') > 0.15 || useOf(t, 'methode') > 0.6,
    end: (_, t) => (t.justice = 'jury'),
    first: (c) => `« Et si le fer brûle aussi les innocents ? » À ${c}, un juge fait l’essai sur sa propre main, puis fait fondre le fer. On jugera désormais sur des preuves, avec un avocat, qui parlera longtemps.`,
  },
  foret: {
    still: (_, t) => (t.chase >= 0 ? 1 : 0),
    when: (_, t) => useOf(t, 'droits') > 0.35,
    end: (_, t) => (t.chase = -1),
    first: (c) => `On force la grille de la forêt du seigneur. Le dimanche suivant, tout ${c} s’y promène, cherche des champignons, et ne voit pas un cerf : ils sont partis avant.`,
  },
  guet: {
    still: (_, t) => (t.watch ? 1 : 0),
    when: (_, t) => useOf(t, 'gaz') > 0.3 || useOf(t, 'dynamo') > 0.3,
    end: (_, t) => (t.watch = false),
    first: (c) => `Le dernier homme du guet de ${c} fait son dernier tour sous les réverbères, une lanterne à la main dont personne n’a plus besoin. À la caserne d’en face, on essaie la première pompe à incendie.`,
  },
  lepre: {
    still: (_, t) => t.lepers.length,
    when: (_, t) => useOf(t, 'microbes') > 0.45,
    end: (_, t) => (t.lepers = []),
    first: (c) => `Un médecin de ${c} ôte ses gants et serre la main d’un lépreux, devant tout le monde. Le mal vient d’un microbe, il se soigne, et il ne saute pas sur les passants. On rouvre l’enclos. Quelqu’un garde la cloche, pour ne pas oublier.`,
    again: (c) => `À ${c}, l’enclos des lépreux est vide : on les soigne à l’hôpital, avec les autres.`,
  },
  freres: {
    still: (_, t) => (t.friars ? 1 : 0),
    when: (p, t) => useOf(t, 'ecole') > 0.4 && has(p, t, 'hopital'),
    end: (_, t) => (t.friars = false),
    first: (c) => `L’hôpital soigne, l’école nourrit à midi, et les frères mendiants de ${c} n’ont plus grand monde à la porte. Les trois derniers ouvrent une cantine, et s’étonnent d’avoir besoin d’une clé.`,
  },
  moines: {
    still: (p, t) => folk(p, t).filter((i) => p.job[i] === Job.Monk).length,
    // Là où règne encore un trône, il protège ses monastères.
    when: (p, t) => useOf(t, 'droits') > 0.5 && !['absolue', 'constitution', 'eclairee'].includes(regimeOf(p, t)),
    end: (p, t) => leaveJob(p, t, Job.Monk),
    first: (c) => `On ferme le monastère de ${c}. Les livres partent à la bibliothèque, les moines en habits de ville, le potager à qui voudra. La nuit, quelqu’un va encore sonner la cloche, et l’on fait semblant de ne pas savoir qui.`,
  },
  chevaliers: {
    still: (p, t) => folk(p, t).filter((i) => p.job[i] === Job.Knight).length,
    when: (_, t) => useOf(t, 'fusilraye') > 0.25,
    end: (p, t) => leaveJob(p, t, Job.Knight),
    first: (c, n) => `Un fusil tue à mille pas, et un cheval est une très grande cible. À ${c}, ${some(n, 'officier de cavalerie remet son sabre', 'officiers de cavalerie remettent leur sabre')} au clou, dans l’entrée, au-dessus des parapluies.`,
  },
};

const PEERS = 0.3;
/** Une fois par mois : ce qui n'a plus de raison d'être s'arrête, l'un après l'autre. */
export function farewell(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!bygone(t) && useOf(t, 'droits') < 0.2) return;
  const place = t.city || `la tribu ${t.name}`;
  for (const id in ENDS) {
    if (over(t, id)) continue;
    const e = ENDS[id];
    if (!e.when(p, t) || !rng.chance(0.12)) continue;
    const n = e.still(p, t), first = !p.tribes.some((o) => over(o, id));
    // Rien de tel ici : cela n'y viendra plus.
    t.modern.told.push(`fin-${id}`);
    if (!n) continue;
    e.end(p, t);
    const text = first ? e.first(place, n) : e.again?.(place, n);
    if (text) return void chronicle.add(tick, text[0].toUpperCase() + text.slice(1), t.id);
  }
  peers(p, t, rng, chronicle, tick);
}

/** Les vassaux d'hier : une ville qui a ses usines et ses journaux ne prête plus serment à personne, et un empire coûte cher à garder. */
function peers(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (t.overlord < 0 || t.atWar.length || t.besieged >= 0 || t.bond === 'alliance') return;
  const L = p.tribes[t.overlord], place = t.city || `la tribu ${t.name}`, host = L.city || `la tribu ${L.name}`;
  // Une vraie ville, elle, en rêve d'abord, puis le demande (voir freedom.ts).
  if (L.population <= 0 || L.atWar.includes(t.id) || (t.bond !== 'fief' && mayDream(t))) return;
  const own = useOf(t, 'droits'), ask = Math.max(own, 0.6 * useOf(t, 'gazette'), t.modern.open ? 0 : 0.5 * useOf(L, 'radio'));
  const grown = Math.min(1.5, t.population / Math.max(1, L.population)), regime = regimeOf(p, L);
  if (ask < PEERS || (!grown && !own)) return;
  // Un fief entre villes modernes n'a plus de sens. Une province ou un tributaire doit l'arracher, ou tomber sur un maître qui a lu ses propres lois.
  const soft = useOf(L, 'droits') * (regime === 'democratie' || regime === 'republique' ? 1.6 : regime === 'dictature' || regime === 'empire' ? 0.3 : 0.8);
  const odds = t.bond === 'fief' ? 0.05 * (0.5 + grown) : 0.006 * soft * (0.5 + t.strain + grown);
  if (!rng.chance(ask * odds)) return;
  const fief = t.bond === 'fief', once = (k: string) => !p.tribes.some((o) => o.modern.told.includes(k)) && (t.modern.told.push(k), true);
  free(t);
  if (!t.allies.includes(L.id)) t.allies.push(L.id);
  if (!L.allies.includes(t.id)) L.allies.push(t.id);
  shake(t, 0.05);
  t.modern.freed = tick;
  if (fief) chronicle.add(tick, once('egaux')
    ? `Autrefois, on s’agenouillait. Cette fois, on s’assied : à ${host}, autour d’une table ronde, les envoyés de ${place} signent un traité d’égal à égal. Il n’y a plus de vassaux entre ces deux villes, seulement des douaniers.`
    : `${place[0].toUpperCase()}${place.slice(1)} ne doit plus de serment à ${host} : un traité entre égaux le remplace.`, t.id);
  else chronicle.add(tick, once('independance')
    ? `À minuit, on descend un drapeau, on en monte un autre, et personne n’a prévu de musique. Quelqu’un se met à chanter. ${place[0].toUpperCase()}${place.slice(1)} est indépendante. Les gens de ${host} font leurs malles, et laissent des routes, des dettes et leur langue.`
    : `${place[0].toUpperCase()}${place.slice(1)} devient indépendante de ${host}, sans un coup de feu.`, t.id);
}
