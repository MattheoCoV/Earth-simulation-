import { over } from '../modern/state';
import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import { isFree } from './bondage';
import { cloisterOf, feudal } from './cloister';
import { isVillage } from './cohesion';
import { convert, faithName, mainFaith } from './faith';
import { shake, title, will } from './polity';
import { honor } from './prestige';
import { hasWork } from './works';

/**
 * Ceux qui prêchent pieds nus.
 *
 * Lois du monde :
 * - une foi pour laquelle on bâtit et à laquelle on donne devient riche. Un jour, quelqu'un donne tout ce qu'il a et demande pourquoi
 *   les prêtres n'en font pas autant. Les pauvres l'écoutent, surtout après une peste ou une famine ;
 * - la même phrase peut finir de deux façons. En 1184, Valdo de Lyon et les siens sont exclus ; en 1209, François d'Assise, qui dit
 *   presque la même chose, est reçu. Tout dépend de celui qui écoute ;
 * - reçus, ce sont des **frères mendiants** : ils vivent d'aumônes, soignent, et la colère baisse. Refusés, c'est une **hérésie** :
 *   une parole de plus, que l'on suit en cachette et que l'on poursuit (voir faith.ts).
 */
const YEAR = 360 * TICKS_PER_DAY;
/** On n'entend pas cela à chaque génération. */
const SILENCE = 25 * YEAR;

export function freshFriars() {
  return {
    /** Des frères mendiants y vivent d'aumônes. */
    friars: false,
    /** La dernière fois que quelqu'un y a prêché pieds nus. */
    preachedAt: -1e9,
  };
}

const nameOf = (t: Tribe) => t.city || `la tribu ${t.name}`;

export function dailyFriars(p: People, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0 || (day + t.id * 5) % 30) continue;
    if (!isVillage(t) || t.population < 60) {
      t.friars = false;
      continue;
    }
    if (t.friars) {
      // Ils demandent du pain aux uns et le portent aux autres.
      t.grudge *= 0.975;
      const hungry = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.hunger[i] > 0.6).slice(0, 12);
      if (t.grain > 2 * t.population) for (const i of hungry) (p.hunger[i] = 0.3), (t.grain -= 0.5);
      // On les voit arriver chez les voisins de même foi.
      if (rng.chance(0.02)) {
        const next = p.tribes.find((o) => !o.friars && o.population >= 100 && !over(o, 'freres') && isVillage(o) && feudal(p, o) && mainFaith(o) >= 0 && mainFaith(o) === mainFaith(t) && ((t.id < o.id ? t.roads[o.id] : o.roads[t.id]) ?? 0) > 0.25);
        if (next) next.friars = true;
      }
      continue;
    }
    preach(p, t, rng, chronicle, tick);
  }
}

function preach(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  const main = mainFaith(t);
  if (main < 0 || over(t, 'freres') || t.population < 120 || !feudal(p, t) || t.pest || t.besieged >= 0 || p.tribes.some((o) => tick - o.preachedAt < SILENCE)) return;
  // Ce que la foi possède ici, et ce que les gens n'ont pas.
  const wealth = (cloisterOf(p, t) ? 0.5 : 0) + (hasWork(p, t, 'sanctuaire') ? 0.6 : 0) + (t.opus >= 0 && p.monuments[t.opus]?.kind === 'sanctuaire' ? 0.3 : 0), woe = 0.3 + t.grudge + (t.pests ? 0.4 : 0);
  if (!wealth || !rng.chance(0.03 * wealth * woe)) return;
  const folk = (p.members[t.id] ?? []).filter((i) => p.alive[i] && p.age[i] >= 20 && p.age[i] < 55 && i !== t.chief && i !== t.ruler && p.army[i] < 0 && isFree(p, i));
  if (!folk.length) return;
  const heart = (i: number) => p.generosity[i] + 0.6 * p.curiosity[i] + 0.3 * p.sociability[i], who = folk.reduce((a, b) => (heart(b) > heart(a) ? b : a)), il = p.sex[who] ? 'il' : 'elle';
  for (const o of p.tribes) if (o === t) o.preachedAt = tick;
  const f = p.faiths[main], soul = will(p, t);
  const start = `${p.names[who]} donne sa maison, ses outils et jusqu’à son manteau, puis se met à parler pieds nus sur la place de ${nameOf(t)} : si ${faithName(f)} aime les pauvres, pourquoi ses prêtres ont-ils des coffres ?`;
  p.hides[who] = 0;
  if (soul.generosity + 0.35 * rng.next() > 0.68) {
    t.friars = true;
    t.grudge *= 0.6;
    honor(p, who, 1.5, 'a tout donné et n’a rien demandé');
    chronicle.add(tick, `${start} ${title(p, t)} aurait pu ${p.sex[who] ? 'le' : 'la'} faire taire, et ${p.sex[who] ? 'l’invite' : 'l’invite'} à s’asseoir. Une douzaine de gens font comme ${p.sex[who] ? 'lui' : 'elle'}. On les appelle les frères mendiants : ils ne possèdent rien, et leur porte n’a pas de clé.`, t.id);
    return;
  }
  // Une parole de plus, sortie de la première : elle suivra les routes et les juges, comme les autres.
  const g = { id: p.faiths.length, form: 'parole' as const, name: p.names[who], spirit: '' as const, from: t.id, shrine: -1, born: tick, truce: false, wide: false };
  p.faiths.push(g);
  convert(t, g.id, 0.14 + 0.1 * t.grudge);
  t.grudge = Math.min(1, t.grudge + 0.08);
  shake(t, 0.05);
  honor(p, who, 1, 'a dit tout haut ce qu’on n’avait pas le droit de dire');
  chronicle.add(tick, `${start} On ${p.sex[who] ? 'le' : 'la'} fait taire, ${il} recommence. On ${p.sex[who] ? 'le' : 'la'} met dehors, et cent personnes sortent derrière ${p.sex[who] ? 'lui' : 'elle'}. Les prêtres ont un mot pour cela : une hérésie.`, t.id);
}
