import { hash } from '../core/hash';

/**
 * Ce que l'on a sur le dos, d'un âge à l'autre.
 * Une peau de bête, puis une tunique de lin, puis de la laine teinte, puis le noir du siècle du charbon, puis des couleurs que l'on achète.
 * La couleur du peuple reste dans l'étoffe : de loin, on sait toujours de quelle ville est un passant.
 */
type RGB = [number, number, number];

export interface Wear {
  /** Le haut, en couleurs et en texte pour la carte 2D. */
  coat: RGB;
  coatCss: string;
  /** Les manches ; null : bras nus. */
  sleeves: RGB | null;
  sleevesCss: string;
  /** Les jambes ; null : nues. */
  legs: RGB | null;
  legsCss: string;
  /** Le bas d'une robe, jusqu'aux genoux (1) ou aux chevilles (2) ; 0 : un pantalon ou une tunique courte. */
  gown: 0 | 1 | 2;
  /** La casquette de l'usine, le chapeau de feutre. */
  hat: RGB | null;
  hatCss: string;
}

/** Les rangs d'âge qui changent la garde-robe (voir AGE_STEPS dans mind/inventions.ts). */
const LINEN = 7, WOOL = 8, SILK = 11, COAL = 12, FELT = 13, PRINT = 15;

const DYES: Record<'linen' | 'wool' | 'silk' | 'coal' | 'felt' | 'print', RGB[]> = {
  linen: [[214, 200, 170], [198, 178, 140], [186, 120, 84], [176, 150, 92]],
  wool: [[122, 84, 58], [148, 104, 54], [92, 98, 112], [136, 62, 50], [96, 104, 70], [108, 92, 82]],
  silk: [[92, 62, 84], [60, 84, 104], [142, 74, 60], [104, 110, 76], [168, 140, 96], [70, 58, 54]],
  coal: [[52, 48, 48], [70, 60, 52], [46, 54, 68], [88, 78, 68], [62, 66, 58]],
  felt: [[110, 108, 104], [142, 126, 102], [60, 70, 92], [92, 80, 70], [128, 134, 130]],
  print: [[196, 82, 62], [226, 184, 88], [92, 138, 160], [232, 226, 212], [116, 146, 96], [70, 74, 84], [206, 132, 110]],
};
const GOWNS: RGB[] = [[176, 84, 80], [100, 126, 152], [206, 172, 110], [126, 146, 108], [188, 130, 140], [226, 214, 196]];
const JEANS: RGB[] = [[62, 82, 118], [48, 58, 82], [92, 108, 134], [70, 66, 62], [150, 132, 102]];

const mix = (a: RGB, b: readonly number[], k: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * k), Math.round(a[1] + (b[1] - a[1]) * k), Math.round(a[2] + (b[2] - a[2]) * k)];
const dark = (a: RGB, k: number): RGB => [Math.round(a[0] * k), Math.round(a[1] * k), Math.round(a[2] * k)];
const css = (c: RGB | null) => (c ? `rgb(${c[0]},${c[1]},${c[2]})` : '');

/** Il y a peu de tenues, et des milliers de passants : chacune n'est cousue qu'une fois. */
const wardrobe = new Map<number, Wear>();

/**
 * La tenue d'un habitant libre, ni soldat ni moine. null : encore des peaux (on dessine alors ce qu'il porte vraiment).
 * `dressed` : ses vêtements tiennent encore.
 */
export function wearOf(id: number, rank: number, female: boolean, years: number, dressed: boolean, tribe: readonly number[]): Wear | null {
  if (rank < LINEN || (rank === LINEN && !dressed)) return null;
  const pick = Math.floor(hash(id, 411) * 60), child = years < 13;
  const key = ((((tribe[0] << 16) | (tribe[1] << 8) | tribe[2]) * 20 + rank) * 60 + pick) * 4 + (female ? 2 : 0) + (child ? 1 : 0);
  let w = wardrobe.get(key);
  if (!w) {
    if (wardrobe.size > 20000) wardrobe.clear();
    wardrobe.set(key, (w = sew(rank, female, child, pick, tribe)));
  }
  return w;
}

function sew(rank: number, female: boolean, child: boolean, pick: number, tribe: readonly number[]): Wear {
  const of = (list: RGB[]) => list[pick % list.length], turn = Math.floor(pick / 7);
  let coat: RGB, sleeves: RGB | null = null, legs: RGB | null = null, gown: 0 | 1 | 2 = 0, hat: RGB | null = null;
  if (rank < WOOL) coat = mix(of(DYES.linen), tribe, 0.3);
  else if (rank < SILK) {
    coat = mix(of(DYES.wool), tribe, 0.3);
    sleeves = dark(coat, 0.88);
    legs = [78, 64, 54];
    if (female) gown = 2;
  } else if (rank < COAL) {
    coat = mix(of(DYES.silk), tribe, 0.3);
    sleeves = dark(coat, 0.9);
    legs = turn % 2 ? [222, 214, 196] : [96, 84, 74];
    if (female) gown = 2;
  } else if (rank < FELT) {
    coat = mix(of(DYES.coal), tribe, 0.22);
    sleeves = dark(coat, 0.92);
    legs = [48, 44, 44];
    if (female) gown = 2;
    else if (turn % 4) hat = [58, 52, 48];
  } else if (rank < PRINT) {
    coat = mix(of(female ? GOWNS : DYES.felt), tribe, 0.26);
    sleeves = female && turn % 2 ? null : dark(coat, 0.92);
    legs = female ? null : dark(of(DYES.felt), 0.72);
    if (female) gown = 1;
    else if (rank === FELT && turn % 3) hat = dark(of(DYES.felt), 0.8);
  } else {
    coat = mix(of(DYES.print), tribe, 0.26);
    sleeves = turn % 2 ? coat : null;
    legs = JEANS[turn % JEANS.length];
    if (female && turn % 4 === 0) (gown = 1), (legs = null);
  }
  // Un enfant court mieux les jambes libres.
  if (child) (hat = null), (gown = gown ? 1 : 0), rank < PRINT && (legs = null);
  return { coat, coatCss: css(coat), sleeves, sleevesCss: css(sleeves), legs, legsCss: css(legs), gown, hat, hatCss: css(hat) };
}

/** Des cheveux gris : tôt quand la vie est courte et dure, plus tard quand on mange tous les jours et qu'on se soigne. */
export const greying = (id: number, years: number, rank: number): boolean => {
  const from = rank >= 12 ? 48 : rank >= 8 ? 38 : 30, over = rank >= 12 ? 24 : 14;
  return years > from && hash(id, 4) < (years - from) / over;
};
