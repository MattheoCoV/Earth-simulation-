/**
 * Les troupes du mode Conquête, une ligne chacune. Tout ce qui les distingue est ici : en ajouter une, c'est ajouter une ligne
 * (et dire à rts/troops3d.ts ce qu'elle porte).
 *
 * Unités : longueurs en cases (un adulte fait 0,05 case de haut), temps en secondes.
 */
export type KindId = 'lancier' | 'archer' | 'cavalier' | 'trebuchet' | 'piquier' | 'mousquetaire' | 'canon';
/** La place dans la troupe : devant, derrière ceux qui portent les coups, sur les ailes, ou tout au fond. */
export type Role = 'ligne' | 'tir' | 'cheval' | 'siege';
export type Missile = 'fleche' | 'balle' | 'pierre' | 'boulet';

export interface Kind {
  id: KindId;
  name: string;
  plural: string;
  role: Role;
  /** Ce qu'elle fait bien, et ce qu'elle craint. */
  about: string;
  hp: number;
  /** Cases par seconde. */
  speed: number;
  radius: number;
  /** Poids dans la bousculade. */
  mass: number;
  /** Jusqu'où elle voit un ennemi sans qu'on le lui montre. */
  sight: number;
  /** Au contact : allonge, dégâts, temps pour porter le coup, puis pour se remettre. Absent : elle ne sait pas se battre de près. */
  melee?: { reach: number; damage: number; windup: number; rest: number };
  /** Au loin : portée, trop près pour tirer, dégâts, temps pour viser, temps pour recharger, écart au but (part de la distance). */
  shot?: { missile: Missile; range: number; min: number; damage: number; windup: number; rest: number; spread: number; splash: number };
  /** Ce que valent ses coups contre chaque rôle (1 si rien n'est dit). */
  bonus: Partial<Record<Role, number>>;
  /** Ce qu'arrête sa protection : à chaque coup de près, à chaque tir. */
  armour: [number, number];
  /** Chance d'arrêter de face une flèche avec son bouclier, et de parer un coup. */
  block: number;
  parry: number;
  /** Sa pointe arrête une charge si elle l'attend de pied ferme. */
  braces: boolean;
  /** Dégâts en plus quand elle arrive lancée. */
  charge: number;
}

export const KINDS: readonly Kind[] = [
  {
    id: 'lancier', name: 'Lancier', plural: 'Lanciers', role: 'ligne', about: 'Arrête les cavaliers. Craint les archers de loin.',
    hp: 60, speed: 0.078, radius: 0.0145, mass: 1, sight: 0.42,
    melee: { reach: 0.034, damage: 9, windup: 0.42, rest: 0.75 },
    bonus: { cheval: 2.4, siege: 1.5 }, armour: [1, 1], block: 0.4, parry: 0.16, braces: true, charge: 0,
  },
  {
    id: 'archer', name: 'Archer', plural: 'Archers', role: 'tir', about: 'Tire de loin par-dessus les siens. Craint les cavaliers.',
    hp: 36, speed: 0.08, radius: 0.014, mass: 0.9, sight: 0.62,
    melee: { reach: 0.012, damage: 4, windup: 0.4, rest: 0.8 },
    shot: { missile: 'fleche', range: 0.62, min: 0.07, damage: 8, windup: 0.75, rest: 1.35, spread: 0.055, splash: 0 },
    bonus: { siege: 0.4 }, armour: [0, 0], block: 0, parry: 0.04, braces: false, charge: 0,
  },
  {
    id: 'cavalier', name: 'Cavalier', plural: 'Cavaliers', role: 'cheval', about: 'Charge et rattrape les tireurs. Craint les lances.',
    hp: 100, speed: 0.165, radius: 0.024, mass: 3.2, sight: 0.5,
    melee: { reach: 0.024, damage: 11, windup: 0.36, rest: 0.8 },
    bonus: { tir: 1.5, siege: 1.8 }, armour: [2, 2], block: 0.12, parry: 0.12, braces: false, charge: 24,
  },
  {
    id: 'trebuchet', name: 'Trébuchet', plural: 'Trébuchets', role: 'siege', about: 'Écrase les rangs serrés de très loin. Ne sait pas se défendre.',
    hp: 150, speed: 0.032, radius: 0.052, mass: 30, sight: 1.35,
    shot: { missile: 'pierre', range: 1.45, min: 0.4, damage: 46, windup: 1.1, rest: 6.2, spread: 0.05, splash: 0.105 },
    bonus: {}, armour: [0, 6], block: 0, parry: 0, braces: false, charge: 0,
  },
  {
    id: 'piquier', name: 'Piquier', plural: 'Piquiers', role: 'ligne', about: 'Sa longue pique arrête les cavaliers. Craint les tirs.',
    hp: 62, speed: 0.07, radius: 0.0145, mass: 1.1, sight: 0.42,
    melee: { reach: 0.052, damage: 9, windup: 0.5, rest: 0.85 },
    bonus: { cheval: 2.6, siege: 1.5 }, armour: [2, 1], block: 0, parry: 0.14, braces: true, charge: 0,
  },
  {
    id: 'mousquetaire', name: 'Mousquetaire', plural: 'Mousquetaires', role: 'tir', about: 'Une balle fait mal, mais il recharge longtemps. Craint les cavaliers.',
    hp: 40, speed: 0.076, radius: 0.014, mass: 0.9, sight: 0.58,
    melee: { reach: 0.014, damage: 5, windup: 0.42, rest: 0.85 },
    shot: { missile: 'balle', range: 0.56, min: 0.05, damage: 26, windup: 0.6, rest: 4.4, spread: 0.06, splash: 0 },
    bonus: { siege: 0.3 }, armour: [0, 0], block: 0, parry: 0.05, braces: false, charge: 0,
  },
  {
    id: 'canon', name: 'Canon', plural: 'Canons', role: 'siege', about: 'Son boulet rebondit à travers les rangs. Ne sait pas se défendre.',
    hp: 140, speed: 0.036, radius: 0.046, mass: 30, sight: 1.15,
    shot: { missile: 'boulet', range: 1.2, min: 0.16, damage: 34, windup: 0.8, rest: 5.4, spread: 0.032, splash: 0.05 },
    bonus: {}, armour: [0, 6], block: 0, parry: 0, braces: false, charge: 0,
  },
];

export const kindIndex = (id: KindId): number => KINDS.findIndex((k) => k.id === id);

/** Les époques proposées, et ce que chacune aligne pour cent soldats. */
export const AGES = {
  moyenage: { name: 'Moyen Âge', mix: [['lancier', 40], ['archer', 36], ['cavalier', 22], ['trebuchet', 2]] },
  poudre: { name: 'Poudre', mix: [['piquier', 38], ['mousquetaire', 38], ['cavalier', 21], ['canon', 3]] },
} as const satisfies Record<string, { name: string; mix: [KindId, number][] }>;
export type Age = keyof typeof AGES;

/** Une armée de `size` combattants : au moins un engin dès trente. */
export function muster(age: Age, size: number): [number, number][] {
  const mix = AGES[age].mix as readonly (readonly [KindId, number])[];
  const out = mix.map(([id, part]): [number, number] => [kindIndex(id), KINDS[kindIndex(id)].role === 'siege' ? (size >= 30 ? Math.max(1, Math.round((part * size) / 100)) : 0) : Math.floor((part * size) / 100)]);
  // Les arrondis reviennent à la ligne.
  out[0][1] += size - out.reduce((s, [, n]) => s + n, 0);
  return out;
}
