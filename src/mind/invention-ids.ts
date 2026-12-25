/**
 * Les petites découvertes de la préhistoire (voir inventions.ts).
 * Liste à part, sans dépendances, pour que les tableaux de savoirs puissent être créés partout.
 */
export const INVENTION_IDS = [
  'cord',
  'fish',
  'spear',
  'basket',
  'jewel',
  'ochre',
  'music',
  'burial',
  'needle',
  'net',
  'bow',
  'pottery',
  'polish',
  'grind',
  'count',
  'boat',
  'sail',
  'copper',
  'bronze',
  'iron',
  'horse',
  'ram',
  'seal',
  'writing',
  'potwheel',
  'wheel',
  'quern',
  'beastmill',
  'watermill',
  'canal',
  'drain',
  'aqueduct',
  'weave',
  'brew',
  'tile',
  'plough',
  'collar',
  'rotation',
  'mail',
  'crossbow',
  'pike',
  'trebuchet',
  'windmill',
  'powder',
] as const;

/** Les savoirs de métier : ils ne s'apprennent ni en regardant ni au coin du feu, mais d'un maître à son apprenti (voir society/trades.ts). */
export const GUILD: ReadonlySet<string> = new Set(['seal', 'writing']);
export type Invention = (typeof INVENTION_IDS)[number];
