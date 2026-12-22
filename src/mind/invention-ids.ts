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
  'copper',
  'bronze',
] as const;
export type Invention = (typeof INVENTION_IDS)[number];
