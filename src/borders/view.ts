import type { People } from '../agents/people';
import { capital } from '../veins/kinds';
import { atPost, nameOf, RANKS } from './ranks';
import { sceneName } from './scenes';
import { awake, type Post, type PostNote, type Why } from './state';

/** Une tour, telle qu'on la montre : sur la carte, dans la fiche de sa ville, et dans la sienne. */
export interface PostView {
  id: number;
  tribe: number;
  why: Why;
  over: number;
  x: number;
  y: number;
  rank: number;
  name: string;
  /** « à la tour du Corbeau » */
  at: string;
  what: string;
  built: number;
  /** Combien y vivent, combien il en faudrait, et qui commande (-1 : personne). */
  men: number;
  room: number;
  lead: number;
  leader: string;
  awake: boolean;
  /** En ruine depuis tant d'années (-1 : debout). */
  ruin: number;
  /** Son feu d'alarme brûle (0..1), et une armée est à ses pieds. */
  lit: number;
  foe: number;
  toll: number;
  calm: boolean;
  since: number;
  past: { tick: number; text: string }[];
}

const cache = new WeakMap<Post, { n: number; last: number; past: PostView['past'] }>();
function history(p: People, o: Post): PostView['past'] {
  const had = cache.get(o), last = o.past.at(-1)?.tick ?? -1;
  if (had && had.n === o.past.length && had.last === last) return had.past;
  const past = o.past.map((n) => ({ tick: n.tick, text: noteWords(p, o, n) }));
  cache.set(o, { n: o.past.length, last, past });
  return past;
}

export const bordersView = (p: People, tick: number): PostView[] =>
  p.borders.list.map((o) => {
    const lead = o.fallen < 0 && o.men.length ? o.men[0] : -1;
    return {
      id: o.id, tribe: o.tribe, why: o.why, over: o.over, x: o.x, y: o.y, rank: o.rank, name: nameOf(o), at: atPost(o), what: RANKS[o.rank].what, built: o.built,
      men: o.men.length, room: RANKS[o.rank].men, lead, leader: lead >= 0 ? p.names[lead] : '', awake: awake(o), ruin: o.fallen < 0 ? -1 : Math.floor((tick - o.fallen) / 8640),
      lit: o.lit > tick ? Math.min(1, (o.lit - tick) / 24) : 0, foe: o.foe >= 0 ? (p.armies.find((a) => a.id === o.foe)?.tribe ?? -1) : -1, toll: o.toll, calm: o.calm >= 0,
      since: o.past.find((n) => n.what === 'bati' || n.what === 'repris')?.tick ?? -1, past: history(p, o),
    };
  });

const plural = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
/** Une ligne de son histoire. (« la tribu X » : l'écran met la ville à la place.) */
export function noteWords(p: People, o: Post, n: PostNote): string {
  const who = n.who >= 0 && p.tribes[n.who] ? `la tribu ${p.tribes[n.who].name}` : '';
  switch (n.what) {
    case 'bati': return `On bâtit ${nameOf({ ...o, rank: n.n })}, ${who ? `du côté de ${who}` : o.why === 'cote' ? 'face à la mer' : 'à la lisière de la forêt'}`;
    case 'repris': return `${capital(who)} relève la ruine, vide depuis ${plural(n.n, 'an')}`;
    case 'mieux': return `On rebâtit plus solide : c’est maintenant ${nameOf({ ...o, rank: n.n })}`;
    case 'vu': return `L’armée de ${who} passe, et l’on compte ${plural(n.n, 'soldat')}`;
    case 'tenu': return `Tient ${plural(n.n, 'jour')} contre l’armée de ${who}, qui s’en va`;
    case 'tombe': return `Tombe au bout de ${plural(n.n, 'jour')} devant l’armée de ${who}`;
    case 'raid': return `Voit venir des pillards de ${who}`;
    case 'ferme': return `On oublie d’envoyer la relève, après ${plural(n.n, 'an')} de garde`;
    case 'foudre': return 'La foudre';
    case 'scene': return sceneName(n.n);
  }
}
