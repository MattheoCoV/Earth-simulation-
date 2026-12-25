import type { People, Tribe } from '../agents/people';
import { type Kit, addKit, noKit } from './arms';
import { missingOre, type Ore } from './ores';
import { STORE_PER_PERSON } from '../mind/store';
import { type Material, wanted } from './materials';
import { grainRoom } from './trades';

/**
 * L'inventaire d'une tribu, pour sa fiche : ce qu'elle garde et les armes qu'elle a.
 * On ne fait que compter ce que la simulation suit déjà : rien n'est décidé ici.
 */

/** Nourriture qu'une personne mange par jour, dans la même mesure que les réserves. */
const RATION = 0.16;
/** L'âge où l'on porte un outil et une arme. */
const GROWN = 12;

export interface StockView {
  /** Bois, pierre et argile au camp (en charges), et les réserves que l'on vise. */
  materials: Record<Material, { have: number; goal: number }>;
  /** Viande et cueillette au camp, grain, provisions portées par chacun (en mesures). */
  food: number;
  grain: number;
  carried: number;
  /** Combien de jours toute la tribu mangerait dessus. */
  foodDays: number;
  grainDays: number;
  /** Part de la place occupée (0..1 ; au-delà de 1 pour le grain, le surplus est mal abrité). */
  foodFull: number;
  grainFull: number;
  jars: number;
  /** Peaux mises de côté, gens vêtus. */
  hides: number;
  clothed: number;
  /** Outils d'avance chez les artisans, adultes qui en ont un en main. */
  spareTools: number;
  equipped: number;
  adults: number;
  /** Lances, arcs, boucliers, chars… au village, et ceux qu'une armée a emportés (voir arms.ts). */
  kit: Kit;
  kitAway: Kit;
  /** Armes de métal au village, et celles que ses armées ont emportées ; de même pour les chevaux. */
  armsHome: number;
  armsAway: number;
  horsesHome: number;
  horsesAway: number;
  rams: boolean;
  engines: boolean;
  /** Métal et sel en réserve, gisements à portée, et le métal qui arrête ses forges ('' : aucun). */
  ores: Record<Ore, number>;
  lodes: Ore[];
  missing: Ore | '';
}

export const NO_STOCK: StockView = {
  materials: { wood: { have: 0, goal: 0 }, stone: { have: 0, goal: 0 }, clay: { have: 0, goal: 0 } },
  food: 0, grain: 0, carried: 0, foodDays: 0, grainDays: 0, foodFull: 0, grainFull: 0, jars: 0, hides: 0, clothed: 0, spareTools: 0, equipped: 0, adults: 0,
  kit: noKit(), kitAway: noKit(), armsHome: 0, armsAway: 0, horsesHome: 0, horsesAway: 0, rams: false, engines: false, ores: { copper: 0, tin: 0, iron: 0, salt: 0 }, lodes: [], missing: '',
};

export function stockView(p: People, t: Tribe): StockView {
  const v: StockView = {
    ...NO_STOCK,
    materials: { wood: { have: t.wood, goal: wanted(t, 'wood') }, stone: { have: t.stone, goal: wanted(t, 'stone') }, clay: { have: t.clay, goal: wanted(t, 'clay') } },
    food: t.store, grain: t.grain, jars: Math.floor(t.jars), spareTools: Math.floor(t.tools), rams: t.found.includes('ram'), engines: t.found.includes('trebuchet'),
    kit: { ...t.kit }, kitAway: noKit(), ores: { ...t.ores }, lodes: t.lodes, missing: missingOre(t),
  };
  for (const i of p.members[t.id] ?? []) {
    if (!p.alive[i]) continue;
    v.carried += p.provisions[i];
    v.hides += Math.floor(p.hides[i]);
    if (p.clothes[i] > 0.05) v.clothed++;
    if (p.age[i] < GROWN) continue;
    v.adults++;
    if (p.tool[i] > 0.05) v.equipped++;
  }
  // Une armée prend ses armes et ses chevaux dans ceux du village : une garnison est restée chez elle.
  let armsHome = t.arms, armsAway = 0, horsesHome = t.horses, horsesAway = 0;
  for (const a of p.armies) {
    if (a.tribe !== t.id) continue;
    addKit(a.state === 'garnison' ? v.kit : v.kitAway, a.kit);
    if (a.state === 'garnison') (armsHome += a.armed), (horsesHome += a.mounted);
    else (armsAway += a.armed), (horsesAway += a.mounted);
  }
  v.armsHome = Math.floor(armsHome);
  v.armsAway = Math.floor(armsAway);
  v.horsesHome = Math.floor(horsesHome);
  v.horsesAway = Math.floor(horsesAway);
  const n = Math.max(1, t.population);
  v.foodDays = v.food / (RATION * n);
  v.grainDays = v.grain / (RATION * n);
  v.foodFull = v.food / (STORE_PER_PERSON * 0.3 * n);
  v.grainFull = v.grain / Math.max(1, grainRoom(t));
  return v;
}
