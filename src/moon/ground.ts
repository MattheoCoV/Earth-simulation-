/**
 * La Lune de cette planète : toujours la même face, dix-huit endroits où l'on peut poser une maison.
 *
 * Loi du monde : là-haut, rien ne vient tout seul. On s'installe là où il y a au moins une chose de moins à apporter,
 * et cette chose-là décide de ce que la base deviendra.
 */
export const GROUND_IDS = ['glace', 'mer', 'plateau', 'crete', 'tunnel'] as const;
export type GroundId = (typeof GROUND_IDS)[number];

interface Ground {
  /** « Un cratère sans soleil ». */
  what: string;
  /** Pourquoi l'on y va. */
  why: string;
  /** Les noms que donnent les premiers arrivés, à la suite de « On se pose ». */
  names: string[];
  color: string;
}
export const GROUNDS: Record<GroundId, Ground> = {
  glace: {
    what: 'Un cratère où le soleil n’est jamais entré', why: 'La glace y attend depuis quatre milliards d’années : de quoi boire, et de quoi respirer.', color: '#8fb4c8',
    names: ['le Puits Bleu', 'la Glacière', 'le Creux de Minuit', 'la Citerne', 'le Trou du Hibou'],
  },
  mer: {
    what: 'Une mer de lave éteinte, plate et sombre', why: 'La poussière y garde un gaz venu du soleil. Une caisse suffit à éclairer une ville tout un mois.', color: '#6d7078',
    names: ['la mer des Veilleurs', 'la mer du Grand Calme', 'la mer sans Bateaux', 'la mer des Lampes', 'la mer du Retour', 'la baie des Bottes'],
  },
  plateau: {
    what: 'Un haut pays de vieilles pierres', why: 'Le métal affleure, et personne n’y a jamais creusé.', color: '#b3a68e',
    names: ['les hauts de l’Enclume', 'le pays des Cailloux', 'les monts Tranquilles', 'le plateau du Premier Pas', 'les collines de Craie'],
  },
  crete: {
    what: 'Une crête où le jour ne finit presque pas', why: 'Le soleil y tourne autour de l’horizon sans se coucher : du courant toute l’année.', color: '#dfc98c',
    names: ['la crête de Midi', 'le balcon du Soleil', 'la corniche des Matins', 'la crête sans Soir'],
  },
  tunnel: {
    what: 'Un tunnel creusé par une ancienne rivière de lave', why: 'Trente mètres de roche au-dessus de la tête : ni pierres du ciel, ni grands froids.', color: '#8d7a70',
    names: ['la Grotte aux Échos', 'le Terrier', 'le Grand Couloir', 'la Cave', 'le tunnel des Sept Marches'],
  },
};
/** Ce qui rend mieux ici qu'ailleurs, module par module (1 partout où rien n'est écrit). */
export const YIELD: Record<GroundId, Partial<Record<'eau' | 'gaz' | 'metal' | 'soleil' | 'abri', number>>> = {
  glace: { eau: 2.4, soleil: 0.8 },
  mer: { gaz: 1.8 },
  plateau: { metal: 1.8 },
  crete: { soleil: 2.2, eau: 1.2 },
  tunnel: { abri: 3, soleil: 0.9 },
};

/** Un endroit de la face visible : u vers la droite, v vers le bas, dans un disque de rayon 1. */
export interface Site {
  id: number;
  ground: GroundId;
  u: number;
  v: number;
}
export const SITE_COUNT = 18;

function dice(seed: number, k: number): number {
  let h = Math.imul(seed ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}
let drawn: { seed: number; sites: Site[] } | null = null;
/** Les endroits de cette Lune-ci (toujours les mêmes pour la même graine). */
export function sitesOf(seed: number): Site[] {
  if (drawn?.seed === seed) return drawn.sites;
  const sites: Site[] = [];
  let k = 0;
  const far = (u: number, v: number, d: number) => sites.every((s) => Math.hypot(s.u - u, s.v - v) > d);
  // Les pôles d'abord : c'est là que se cachent la glace et les crêtes toujours éclairées.
  for (const [ground, pole] of [['glace', -1], ['crete', -1], ['glace', 1], ['crete', 1]] as const) {
    let u = 0, v = 0, d = 0.24;
    do {
      u = (dice(seed, k++) - 0.5) * 0.62;
      v = pole * (0.8 + 0.1 * dice(seed, k++));
      d *= 0.97;
    } while (!far(u, v, d));
    sites.push({ id: sites.length, ground, u, v });
  }
  const rest: GroundId[] = ['mer', 'plateau', 'mer', 'tunnel', 'plateau', 'mer', 'plateau', 'mer', 'tunnel', 'plateau', 'mer', 'plateau', 'tunnel', 'mer'];
  for (const ground of rest) {
    let u = 0, v = 0, d = 0.34;
    do {
      const a = dice(seed, k++) * Math.PI * 2, r = 0.8 * Math.sqrt(dice(seed, k++));
      u = Math.cos(a) * r;
      v = Math.sin(a) * r * 0.86;
      d *= 0.985;
    } while (!far(u, v, d));
    sites.push({ id: sites.length, ground, u, v });
  }
  drawn = { seed, sites };
  return sites;
}
export const siteAway = (a: Site, b: Site): number => Math.hypot(a.u - b.u, a.v - b.v);

/** « sur la mer du Retour », mais « près du Terrier ». */
export const where = (ground: GroundId, place: string) => (ground === 'glace' || ground === 'tunnel' ? `près ${de(place)}` : `sur ${place}`);
/** « le puits bleu » → « du puits bleu », « la mer » → « de la mer ». */
export const de = (place: string) => (/^le /.test(place) ? `du ${place.slice(3)}` : /^les /.test(place) ? `des ${place.slice(4)}` : `de ${place}`);
