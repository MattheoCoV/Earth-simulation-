import { KINDS, type Role } from './units';

/** Une place dans le rang : à droite et vers l'arrière du milieu du premier rang. */
export interface Slot {
  side: number;
  back: number;
}

const GAP: Record<Role, number> = { ligne: 0.037, tir: 0.04, cheval: 0.062, siege: 0.16 };

/**
 * L'ordre de bataille d'une troupe : la ligne devant, les tireurs derrière elle, les cavaliers sur les deux ailes, les engins au fond.
 * Rend une place par soldat, dans l'ordre reçu.
 */
export function ranks(kinds: ArrayLike<number>): Slot[] {
  const by: Record<Role, number[]> = { ligne: [], tir: [], cheval: [], siege: [] };
  for (let k = 0; k < kinds.length; k++) by[KINDS[kinds[k]].role].push(k);
  const out: Slot[] = new Array(kinds.length);
  const foot = by.ligne.length + by.tir.length;
  /** Combien d'hommes de front : une troupe à pied est trois fois plus large que profonde. */
  const front = Math.max(3, Math.ceil(Math.sqrt(foot * 3)));
  let back = 0, half = 0;
  const block = (list: number[], role: Role, wide: number) => {
    const gap = GAP[role];
    for (let r = 0; r * wide < list.length; r++) {
      const row = list.slice(r * wide, (r + 1) * wide);
      row.forEach((k, i) => (out[k] = { side: (i - (row.length - 1) / 2) * gap, back }));
      half = Math.max(half, ((row.length - 1) / 2) * gap);
      back += gap;
    }
  };
  block(by.ligne, 'ligne', front);
  if (by.ligne.length && by.tir.length) back += 0.02;
  block(by.tir, 'tir', front);
  if (by.siege.length) {
    back += foot ? 0.15 : 0;
    block(by.siege, 'siege', 4);
  }
  // Les ailes, à hauteur du premier rang ; seule, la cavalerie forme un bloc.
  const horse = by.cheval, gap = GAP.cheval;
  if (!foot) {
    back = by.siege.length ? -gap * Math.ceil(horse.length / 8) - 0.08 : 0;
    block(horse, 'cheval', Math.max(3, Math.min(8, Math.ceil(Math.sqrt(horse.length * 2.5)))));
  } else {
    const deep = Math.max(2, Math.ceil(Math.sqrt(horse.length / 4)));
    horse.forEach((k, i) => {
      const n = i >> 1, wing = i % 2 ? 1 : -1;
      out[k] = { side: wing * (half + 0.09 + Math.floor(n / deep) * gap), back: (n % deep) * gap };
    });
  }
  return out;
}

/**
 * Qui prend quelle place ? Chacun garde à peu près la sienne : ceux de gauche vont à gauche, ceux de devant devant.
 * Rend, pour chaque soldat, le point du champ où il doit aller.
 */
export function assign(ids: readonly number[], kind: ArrayLike<number>, x: ArrayLike<number>, y: ArrayLike<number>, gx: number, gy: number, facing: number): [number, number][] {
  const c = Math.cos(facing), s = Math.sin(facing), slots = ranks(ids.map((i) => kind[i]));
  // Le milieu de la troupe se pose sur le point demandé.
  const deep = Math.max(...slots.map((o) => o.back), 0) / 2, out: [number, number][] = new Array(ids.length);
  for (const k of new Set(ids.map((i) => kind[i]))) {
    const mine = ids.map((_, n) => n).filter((n) => kind[ids[n]] === k);
    const place = [...mine].sort((a, b) => slots[a].back - slots[b].back || slots[a].side - slots[b].side);
    const ahead = (n: number) => x[ids[n]] * c + y[ids[n]] * s, across = (n: number) => -x[ids[n]] * s + y[ids[n]] * c;
    const wide = Math.max(1, place.filter((n) => Math.abs(slots[n].back - slots[place[0]].back) < 1e-6).length);
    const men = [...mine].sort((a, b) => ahead(b) - ahead(a) || a - b);
    for (let r = 0; r * wide < men.length; r++) {
      const row = men.slice(r * wide, (r + 1) * wide).sort((a, b) => across(a) - across(b) || a - b);
      const spots = place.slice(r * wide, (r + 1) * wide).sort((a, b) => slots[a].side - slots[b].side);
      row.forEach((n, i) => {
        const { side, back } = slots[spots[i]], f = deep - back;
        out[n] = [gx + c * f - s * side, gy + s * f + c * side];
      });
    }
  }
  return out;
}
