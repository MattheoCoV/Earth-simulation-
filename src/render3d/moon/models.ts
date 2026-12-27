import * as THREE from 'three';
import type { Tradition } from '../../society/culture';
import type { ModuleId } from '../../moon/modules';
import { Kit, type Stuff3 } from './kit';

/**
 * Les maisons de la Lune. Chaque peuple y emporte sa façon de bâtir : la coque d'une base a la forme des maisons de ses grands-parents.
 *
 * Les places sont données comme on les voit à l'écran (vers la droite, vers le fond), puis tournées dans le repère du sol.
 */
const R2 = Math.SQRT1_2;
const at = (right: number, back: number, r: number, turn = 0): Spot => ({ x: (right - back) * R2, z: (-right - back) * R2, r, turn });
export interface Spot {
  x: number;
  z: number;
  r: number;
  turn: number;
}
export const PLACES: Record<ModuleId, Spot[]> = {
  sas: [at(0, 0, 1.7)],
  chambres: [at(-3.9, 2.2, 1.5, 0.5), at(-6.9, 0.7, 1.5, -0.3), at(-7.6, -2.9, 1.5, 0.2)],
  serre: [at(-3.1, -2.6, 1.6, 0.4), at(-4.6, -6.0, 1.6, 0.4), at(0.2, -5.2, 1.6, -0.5)],
  labo: [at(4.0, 2.6, 1.4, -0.4)],
  coupole: [at(4.6, -1.5, 2.5)],
  ecole: [at(4.4, -6.0, 1.3, 0.3)],
  atelier: [at(1.4, 5.4, 1.7, 0.2)],
  // Le puits descend dans le grand trou (voir makePatch, ground.ts).
  glace: [{ x: -4.7, z: -2.2, r: 1.2, turn: 0.4 }, { x: -4.9, z: -6.9, r: 1.2, turn: -0.6 }],
  mine: [at(7.3, 3.4, 1.7, 0.3), at(9.6, 0.2, 1.4, -0.5)],
  moisson: [at(8.8, -4.6, 1.5), at(6.2, 7.8, 1.4)],
  pile: [at(-9.6, 4.4, 1.3)],
  catapulte: [at(3.2, -9.6, 2.2, Math.PI / 4)],
  oreille: [at(3.2, 9.6, 1.6)],
  panneaux: [at(-7.8, -6.6, 1.6), at(-3.6, -9.6, 1.6), at(-10.6, -1.0, 1.3), at(-10.7, -4.5, 1.2)],
};
export const PAD: Spot = at(-6.4, 7.0, 1.5);
/** Les couloirs, d'une porte à l'autre. */
export const LINKS: [ModuleId, number, ModuleId, number][] = [
  ['sas', 0, 'chambres', 0], ['chambres', 0, 'chambres', 1], ['chambres', 1, 'chambres', 2], ['sas', 0, 'serre', 0], ['serre', 0, 'serre', 1], ['sas', 0, 'serre', 2],
  ['sas', 0, 'labo', 0], ['sas', 0, 'coupole', 0], ['coupole', 0, 'ecole', 0], ['sas', 0, 'atelier', 0],
];
const TAU = Math.PI * 2;

/** La coque d'une pièce : `r` sa demi-largeur, `len` sa demi-longueur (dans le sens de x). */
function hull(k: Kit, tr: Tradition, r: number, len: number, wall: Stuff3 = 'coque'): void {
  switch (tr) {
    case 'ronde': {
      // Des boules posées les unes contre les autres.
      k.tube(wall, r, r, r * 0.34, [0, 0, 0], [0, 0, 0], 20).dome(wall, r, [0, r * 0.34, 0], 0.86, 20).ring('ville', r * 1.005, 0.05, [0, r * 0.34, 0]);
      if (len > r * 1.15) for (const s of [-1, 1]) k.tube(wall, r * 0.6, r * 0.6, r * 0.2, [s * r * 1.18, 0, 0.1 * s], [0, 0, 0], 16).dome(wall, r * 0.6, [s * r * 1.18, r * 0.2, 0.1 * s], 0.86, 16);
      for (let j = 0; j < 7; j++) {
        const a = 0.35 + (j / 7) * TAU;
        k.ball('vitre', r * 0.15, [Math.cos(a) * r * 0.86, r * 0.72, Math.sin(a) * r * 0.86], 8);
      }
      k.tube('metal', 0.07, 0.03, r * 0.5, [0, r * 1.18, 0]).ball('lampe', 0.06, [0, r * 1.7, 0], 6);
      break;
    }
    case 'longue': {
      // Un long tonneau couché, ses cerceaux, et une crête sur le toit.
      k.add(new THREE.CylinderGeometry(r * 0.86, r * 0.86, len * 2, 18, 1, false, 0, Math.PI), wall, [0, 0.12, 0], [0, 0, Math.PI / 2]);
      k.box('metal', len * 2 + 0.16, 0.12, r * 1.8, [0, 0, 0]);
      for (let j = 0; j <= 4; j++) k.add(new THREE.TorusGeometry(r * 0.88, 0.045, 5, 16, Math.PI), j % 2 ? 'metal' : 'ville', [-len + (j / 4) * 2 * len, 0.12, 0], [0, Math.PI / 2, 0]);
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) k.box('vitre', len * 0.26, 0.2, 0.07, [-len * 0.75 + j * len * 0.5, r * 0.42, s * r * 0.79]);
      k.box('ville', len * 1.9, 0.09, 0.12, [0, r * 0.94, 0]);
      break;
    }
    case 'terrasse': {
      // Des briques de poussière, un toit plat, puis un autre dessus, et une échelle.
      k.box('brique', len * 2, r * 0.8, r * 1.8, [0, 0, 0]).box(wall, len * 2 + 0.12, 0.1, r * 1.8 + 0.12, [0, r * 0.8, 0]);
      k.box('brique', len * 1.1, r * 0.55, r * 1.05, [-len * 0.3, r * 0.8 + 0.1, -r * 0.2]).box(wall, len * 1.1 + 0.1, 0.09, r * 1.05 + 0.1, [-len * 0.3, r * 1.35 + 0.1, -r * 0.2]);
      for (let j = 0; j < 4; j++) k.box('vitre', 0.2, 0.2, 0.06, [-len * 0.74 + j * len * 0.44, r * 0.34, r * 0.91]).box('vitre', 0.06, 0.2, 0.2, [len + 0.01, r * 0.34, -r * 0.6 + j * r * 0.4]);
      k.box('ville', len * 2 + 0.14, 0.07, 0.05, [0, r * 0.66, r * 0.92]).box('ville', 0.05, 0.07, r * 1.84, [len + 0.03, r * 0.66, 0]);
      for (const z of [-0.09, 0.09]) k.pipe('bois', 0.025, [len + 0.42, 0, r * 0.4 + z], [len * 0.92, r * 0.8 + 0.3, r * 0.4 + z]);
      break;
    }
    case 'pilotis': {
      // Une citerne sur des jambes : la poussière passe dessous.
      const h = r * 0.62;
      k.add(new THREE.CapsuleGeometry(r * 0.62, len * 1.3, 5, 16), wall, [0, h + r * 0.55, 0], [0, 0, Math.PI / 2]);
      for (const x of [-len * 0.66, 0, len * 0.66]) for (const s of [-1, 1]) k.pipe('metal', 0.05, [x, h + r * 0.35, s * r * 0.4], [x * 1.12, 0, s * r * 0.95]).tube('metal', 0.14, 0.14, 0.04, [x * 1.12, 0, s * r * 0.95], [0, 0, 0], 8);
      for (let j = 0; j < 4; j++) for (const s of [-1, 1]) k.ball('vitre', 0.13, [-len * 0.6 + j * len * 0.4, h + r * 0.66, s * r * 0.55], 8);
      for (const x of [-len * 0.45, len * 0.45]) k.ring('ville', r * 0.63, 0.045, [x, h + r * 0.55, 0], [0, Math.PI / 2, 0], 18);
      k.box('metal', len * 1.5, 0.05, r * 1.3, [0, h - 0.04, 0]).pipe('bois', 0.04, [len * 0.4, h, r * 0.62], [len * 0.4, 0, r * 1.35]).pipe('bois', 0.04, [len * 0.62, h, r * 0.62], [len * 0.62, 0, r * 1.35]);
      break;
    }
    case 'feutre': {
      // Une tente gonflée, ses sangles, et le rond du ciel tout en haut.
      k.tube('toile', r * 0.94, r, r * 0.62, [0, 0, 0], [0, 0, 0], 20).add(new THREE.SphereGeometry(r, 20, 6, 0, TAU, 0, Math.PI * 0.42), 'toile', [0, r * 0.45, 0], [0, 0, 0], [1, 0.72, 1]);
      k.ring('ville', r * 1.01, 0.06, [0, r * 0.6, 0]).ring('ville', r * 0.97, 0.05, [0, r * 0.14, 0]);
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * TAU;
        k.pipe('metal', 0.022, [Math.cos(a) * r * 0.2, r * 1.18, Math.sin(a) * r * 0.2], [Math.cos(a) * r * 1.03, r * 0.6, Math.sin(a) * r * 1.03], 5);
        if (j % 2) k.ball('vitre', r * 0.14, [Math.cos(a) * r * 0.95, r * 0.4, Math.sin(a) * r * 0.95], 8);
      }
      k.tube('bois', r * 0.24, r * 0.2, 0.12, [0, r * 1.12, 0], [0, 0, 0], 10).ball('vitre', r * 0.17, [0, r * 1.22, 0], 8);
      if (len > r * 1.15) k.tube('toile', r * 0.5, r * 0.52, r * 0.42, [r * 1.25, 0, 0], [0, 0, 0], 14).dome('toile', r * 0.52, [r * 1.25, r * 0.42, 0], 0.7, 14).ring('ville', r * 0.53, 0.04, [r * 1.25, r * 0.4, 0]);
      break;
    }
    case 'tertre': {
      // Une butte de poussière, et une façade de pierre où l'on a laissé une porte et de la lumière.
      k.add(new THREE.SphereGeometry(1, 18, 8, 0, TAU, 0, Math.PI * 0.5), 'poussiere', [0, -0.04, -r * 0.12], [0, 0, 0], [len * 1.12, r * 0.98, r * 1.1]);
      k.box('brique', len * 1.15, r * 0.74, 0.24, [0, 0, r * 0.82]).box(wall, len * 1.25, 0.11, 0.34, [0, r * 0.74, r * 0.82]);
      for (const x of [-len * 0.4, -len * 0.2, len * 0.2, len * 0.4]) k.box('vitre', 0.16, 0.24, 0.06, [x, r * 0.3, r * 0.95]);
      k.box('ville', len * 1.15, 0.07, 0.05, [0, r * 0.62, r * 0.95]);
      for (const x of [-len * 0.4, len * 0.45]) k.tube('metal', 0.09, 0.09, 0.34, [x, r * 0.72, -r * 0.1], [0, 0, 0], 8).dome('vitre', 0.12, [x, r * 1.06, -r * 0.1], 1, 8);
      break;
    }
  }
}
/** Une porte : deux battants, un hublot, et le signe de la ville au-dessus. */
function door(k: Kit, x: number, z: number, turn: number): void {
  const c = Math.cos(turn), s = Math.sin(turn), p = (a: number, h: number, b: number): [number, number, number] => [x + a * c + b * s, h, z - a * s + b * c];
  k.box('metal', 0.62, 0.72, 0.5, p(0, 0, 0), [0, turn, 0]).box('ville', 0.44, 0.56, 0.06, p(0, 0.03, 0.26), [0, turn, 0]).box('vitre', 0.16, 0.14, 0.05, p(0, 0.36, 0.29), [0, turn, 0]).box('lampe', 0.1, 0.07, 0.08, p(0, 0.74, 0.22), [0, turn, 0]);
}
/** Les plants, en rangs. */
function rows(k: Kit, w: number, d: number, y: number, n: number): void {
  for (let j = 0; j < n; j++) {
    const z = -d / 2 + ((j + 0.5) / n) * d;
    k.box('terre', w, 0.13, (d / n) * 0.62, [0, y, z]);
    for (let i = 0; i < 6; i++) k.ball('feuille', 0.12 + 0.045 * ((i * 3 + j) % 3), [-w / 2 + 0.16 + (i / 5) * (w - 0.32), y + 0.23, z], 6);
  }
}

/** Le dessin d'un module, à sa place (l'origine est au sol, au milieu). */
export function shape(id: ModuleId, tr: Tradition, n: number): Kit {
  const k = new Kit();
  switch (id) {
    case 'sas':
      hull(k, tr, 1.15, 1.25);
      door(k, 0.95, 0.95, Math.PI / 4);
      k.tube('metal', 0.035, 0.02, 1.7, [-0.95, 0, 0.95]).box('ville', 0.6, 0.34, 0.03, [-0.64, 1.3, 0.95]).ball('lampe', 0.07, [-0.95, 1.74, 0.95], 6);
      break;
    case 'chambres':
      hull(k, tr, 1.0, 1.32);
      for (let j = 0; j < 2; j++) k.add(new THREE.SphereGeometry(1, 9, 5, 0, TAU, 0, Math.PI / 2), 'poussiere', [j ? 1.2 : -1.25, -0.03, -0.75], [0, 0, 0], [0.55, 0.34, 0.5]);
      break;
    case 'serre': {
      const round = tr === 'ronde' || tr === 'feutre' || tr === 'tertre';
      if (round) {
        for (const [x, r] of [[-0.55, 0.98], [0.95, 0.66]]) {
          k.tube('coque', r * 1.04, r, 0.24, [x, 0, 0], [0, 0, 0], 20).dome('serre', r, [x, 0.22, 0], 0.82, 20);
          for (let j = 0; j < 3; j++) k.add(new THREE.TorusGeometry(r, 0.028, 4, 16, Math.PI), 'coque', [x, 0.22, 0], [0, (j / 3) * Math.PI, 0], [1, 0.82, 1]);
          for (let j = 0; j < (r > 0.8 ? 9 : 5); j++) {
            const a = j * 2.4, d = r * 0.78 * Math.sqrt((j + 0.5) / 9);
            k.ball('feuille', 0.13 + 0.05 * (j % 3), [x + Math.cos(a) * d, 0.34 + 0.05 * (j % 2), Math.sin(a) * d], 6);
          }
          k.tube('terre', r * 0.92, r * 0.92, 0.06, [x, 0.2, 0], [0, 0, 0], 16);
        }
      } else {
        k.box('coque', 2.7, 0.22, 1.72, [0, 0, 0]);
        rows(k, 2.4, 1.44, 0.2, 3);
        if (tr === 'terrasse') {
          k.box('serre', 2.6, 0.72, 1.62, [0, 0.22, 0]);
          for (const x of [-1.3, -0.43, 0.43, 1.3]) for (const z of [-0.81, 0.81]) k.box('coque', 0.06, 0.74, 0.06, [x, 0.22, z]);
          for (const z of [-0.81, 0, 0.81]) k.box('coque', 2.66, 0.05, 0.05, [0, 0.94, z]);
        } else {
          k.add(new THREE.CylinderGeometry(0.82, 0.82, 2.6, 18, 1, false, 0, Math.PI), 'serre', [0, 0.22, 0], [0, 0, Math.PI / 2]);
          for (let j = 0; j < 5; j++) k.add(new THREE.TorusGeometry(0.83, 0.032, 4, 14, Math.PI), 'coque', [-1.3 + j * 0.65, 0.22, 0], [0, Math.PI / 2, 0]);
          k.box('coque', 2.62, 0.05, 0.05, [0, 1.03, 0]);
        }
      }
      k.box('ville', 0.5, 0.3, 0.5, [n % 2 ? -1.5 : 1.5, 0, 0.4]);
      break;
    }
    case 'labo':
      hull(k, tr, 0.95, 1.05, 'creme');
      k.tube('metal', 0.04, 0.03, 0.9, [-0.7, 0.8, -0.3]).add(new THREE.SphereGeometry(0.34, 12, 5, 0, TAU, 0, Math.PI * 0.34), 'coque', [-0.7, 1.86, -0.3], [Math.PI + 0.5, 0, 0.3]);
      for (let j = 0; j < 4; j++) k.box('metal', 0.34, 0.24, 0.26, [-0.55 + j * 0.42, 0, 1.25]).ball(j === 1 ? 'or' : 'roche', 0.12, [-0.55 + j * 0.42, 0.3, 1.25], 6);
      break;
    case 'coupole': {
      // La grande bulle, de la vraie terre, un banc, et le pommier.
      k.tube('coque', 2.18, 2.05, 0.4, [0, 0, 0], [0, 0, 0], 28).ring('ville', 2.12, 0.07, [0, 0.38, 0], [Math.PI / 2, 0, 0], 32).tube('terre', 1.96, 1.96, 0.06, [0, 0.38, 0], [0, 0, 0], 24).tube('feuille', 1.78, 1.74, 0.05, [0, 0.42, 0], [0, 0, 0], 22);
      k.dome('bulle', 2.04, [0, 0.4, 0], 0.92, 28);
      for (let j = 0; j < 5; j++) k.add(new THREE.TorusGeometry(2.05, 0.035, 4, 26, Math.PI), 'coque', [0, 0.4, 0], [0, (j / 5) * Math.PI, 0], [1, 0.92, 1]);
      k.ring('coque', 1.58, 0.035, [0, 0.4 + 0.92 * 1.3, 0], [Math.PI / 2, 0, 0], 26);
      k.pipe('bois', 0.09, [0, 0.42, 0], [0.05, 1.12, 0.02]).pipe('bois', 0.05, [0.04, 0.95, 0], [0.42, 1.32, 0.1]).pipe('bois', 0.05, [0.03, 0.9, 0], [-0.36, 1.3, -0.12]);
      for (const [x, y, z, r] of [[0, 1.5, 0, 0.5], [0.42, 1.38, 0.14, 0.36], [-0.4, 1.36, -0.14, 0.38], [0.02, 1.34, -0.42, 0.34], [-0.05, 1.3, 0.4, 0.33]]) k.ball('feuille', r, [x, y, z], 8);
      for (const [x, y, z] of [[0.5, 1.2, 0.42], [-0.28, 1.16, 0.6], [0.14, 1.62, 0.44], [-0.62, 1.34, 0.18], [0.68, 1.46, 0.3]]) k.ball('pomme', 0.075, [x, y, z], 6);
      for (const s of [-1, 1]) k.box('bois', 0.62, 0.05, 0.2, [0.75 * s, 0.62, 0.85]).box('bois', 0.06, 0.18, 0.18, [0.75 * s - 0.24, 0.44, 0.85]).box('bois', 0.06, 0.18, 0.18, [0.75 * s + 0.24, 0.44, 0.85]);
      for (let j = 0; j < 9; j++) k.ball('feuille', 0.12 + 0.05 * (j % 3), [Math.cos(j * 0.7 + 2) * 1.5, 0.52, Math.sin(j * 0.7 + 2) * 1.5], 6);
      break;
    }
    case 'ecole':
      hull(k, tr, 0.85, 0.95, 'creme');
      k.tube('metal', 0.04, 0.04, 0.9, [0.9, 0, 0.9]).add(new THREE.SphereGeometry(0.16, 8, 5, 0, TAU, 0, Math.PI / 2), 'or', [0.9, 0.86, 0.9]);
      for (const [x, z, h] of [[-0.95, 1.1, 0.5], [-0.6, 1.25, 0.34], [-0.28, 1.35, 0.2]]) k.tube('ville', 0.14, 0.14, h, [x, 0, z], [0, 0, 0], 10);
      break;
    case 'atelier':
      k.box('metal', 2.5, 0.1, 1.9, [0, 0, 0]).box('brique', 1.5, 0.95, 1.2, [-0.45, 0.1, -0.25]).box('coque', 1.62, 0.1, 1.32, [-0.45, 1.05, -0.25]);
      for (let j = 0; j < 3; j++) k.add(new THREE.CylinderGeometry(0.22, 0.22, 1.2, 10, 1, false, 0, Math.PI), 'vitre', [-0.92 + j * 0.48, 1.14, -0.25], [Math.PI / 2, 0, Math.PI / 2]);
      k.tube('noir', 0.34, 0.3, 0.8, [0.85, 0.1, -0.4], [0, 0, 0], 12).tube('lampe', 0.2, 0.2, 0.05, [0.85, 0.9, -0.4], [0, 0, 0], 10);
      for (let j = 0; j < 9; j++) k.box('brique', 0.3, 0.13, 0.17, [0.5 + 0.33 * (j % 3), 0.1 + 0.14 * Math.floor(j / 3), 0.72]);
      k.box('ville', 1.52, 0.09, 0.05, [-0.45, 0.86, 0.36]).box('noir', 0.6, 0.62, 0.05, [-0.5, 0.1, 0.36]);
      break;
    case 'glace':
      // La foreuse, son tuyau, et les blocs que l'on a remontés.
      for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0, 0.6]]) k.pipe('metal', 0.045, [x, 0, z], [0, 2.1, 0]);
      k.tube('or', 0.12, 0.12, 0.5, [0, 1.6, 0]).tube('noir', 0.05, 0.05, 1.7, [0, 0, 0]).box('ville', 0.5, 0.3, 0.4, [0.55, 0.25, -0.1]);
      k.tube('coque', 0.42, 0.42, 0.95, [1.15, 0, -0.55], [0, 0, 0], 16).dome('coque', 0.42, [1.15, 0.95, -0.55], 0.6, 16).ring('ville', 0.425, 0.035, [1.15, 0.6, -0.55]);
      k.pipe('metal', 0.05, [0.55, 0.35, -0.1], [1.0, 0.5, -0.4]);
      for (const [x, z, s] of [[-0.95, 0.5, 0.3], [-1.2, 0.15, 0.24], [-0.75, 0.9, 0.2], [-1.0, 0.45, 0.2]]) k.box('glace', s, s, s, [x, x === -1 ? 0.3 : 0, z], [0, x * 3, 0]);
      break;
    case 'mine':
      // Un trou, une pelle, un tapis, un tas.
      k.add(new THREE.ConeGeometry(0.72, 0.7, 9), 'roche', [1.05, 0.32, 0.5]).pipe('metal', 0.07, [-0.7, 0.28, -0.1], [1.0, 1.05, 0.45]).pipe('ville', 0.045, [-0.7, 0.4, -0.02], [1.0, 1.17, 0.53]);
      for (const [x, h] of [[-0.1, 0.52], [0.55, 0.82]]) k.pipe('metal', 0.035, [x, h, 0.2], [x, 0, 0.55]).pipe('metal', 0.035, [x, h, 0.15], [x, 0, -0.2]);
      k.box('noir', 0.95, 0.22, 0.72, [-0.95, 0, -0.55]).box('or', 0.68, 0.42, 0.56, [-0.98, 0.22, -0.55]).box('vitre', 0.24, 0.24, 0.4, [-0.66, 0.4, -0.5]).pipe('or', 0.06, [-0.75, 0.55, -0.6], [-0.2, 1.05, -0.9]).pipe('or', 0.05, [-0.2, 1.05, -0.9], [0.25, 0.35, -1.0]).box('noir', 0.26, 0.2, 0.3, [0.27, 0.16, -1.0]);
      k.add(new THREE.CylinderGeometry(0.62, 0.2, 0.12, 12), 'noir', [0.35, 0.02, -1.15]);
      break;
    case 'pile':
      // Loin de tout le monde, à demi enterré, avec ses ailettes.
      k.add(new THREE.SphereGeometry(1, 16, 6, 0, TAU, 0, Math.PI / 2), 'poussiere', [0, -0.05, 0], [0, 0, 0], [1.35, 0.42, 1.35]).tube('coque', 0.42, 0.42, 0.95, [0, 0.2, 0], [0, 0, 0], 16).dome('coque', 0.42, [0, 1.15, 0], 0.5, 16).ring('or', 0.43, 0.04, [0, 0.95, 0]);
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * TAU;
        k.box('noir', 0.72, 0.62, 0.035, [Math.cos(a) * 0.82, 0.5, Math.sin(a) * 0.82], [0, -a, 0]);
      }
      k.ball('lampe', 0.08, [0, 1.42, 0], 6);
      for (let j = 0; j < 4; j++) k.tube('metal', 0.03, 0.03, 0.5, [Math.cos(j * 1.57 + 0.6) * 1.75, 0, Math.sin(j * 1.57 + 0.6) * 1.75]).box('ville', 0.2, 0.2, 0.03, [Math.cos(j * 1.57 + 0.6) * 1.75, 0.45, Math.sin(j * 1.57 + 0.6) * 1.75], [0, j, 0]);
      break;
    case 'catapulte': {
      // Des rails qui se relèvent vers le ciel.
      const y = (t: number) => 0.3 + 2.6 * Math.max(0, t - 0.45) ** 2 * 3.3, n = 14, x = (t: number) => -4.2 + 8.4 * t;
      for (let j = 0; j < n; j++) {
        const a = j / n, b = (j + 1) / n;
        for (const z of [-0.24, 0.24]) k.pipe('coque', 0.055, [x(a), y(a), z], [x(b), y(b), z]);
        k.box(j % 2 ? 'metal' : 'ville', 0.1, 0.12, 0.66, [x(a), y(a) - 0.12, 0]);
        if (j % 2 === 0) for (const z of [-0.24, 0.24]) k.pipe('metal', 0.045, [x(a), y(a), z], [x(a), 0, z * 1.9]);
      }
      k.box('coque', 0.95, 0.7, 0.95, [-4.4, 0, -1.0]).box('vitre', 0.5, 0.2, 0.05, [-4.4, 0.34, -0.51]).box('or', 0.42, 0.42, 0.42, [-4.6, 0, 0.9]).box('metal', 0.42, 0.42, 0.42, [-4.0, 0, 1.0], [0, 0.4, 0]);
      break;
    }
    case 'oreille':
      // Le pied (l'assiette tourne : voir dish).
      k.tube('coque', 0.75, 0.6, 0.35, [0, 0, 0], [0, 0, 0], 16).tube('metal', 0.26, 0.2, 1.35, [0, 0.35, 0], [0, 0, 0], 12).ring('ville', 0.62, 0.04, [0, 0.36, 0]).box('coque', 0.8, 0.5, 0.6, [1.15, 0, 0.6]).box('vitre', 0.4, 0.16, 0.04, [1.15, 0.24, 0.91]);
      break;
    case 'panneaux':
      for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
        const X = -1.1 + j * 1.1, Z = -0.6 + i * 1.25;
        k.tube('metal', 0.04, 0.04, 0.42, [X, 0, Z]).box('panneau', 0.94, 0.05, 0.86, [X, 0.44, Z], [0.55, 0, 0]).box('coque', 0.96, 0.03, 0.04, [X, 0.46, Z], [0.55, 0, 0]).box('coque', 0.03, 0.045, 0.88, [X, 0.455, Z], [0.55, 0, 0]);
      }
      break;
    case 'moisson':
      // La machine (elle avance : voir scene.ts).
      harvester(k);
      break;
  }
  return k;
}
/** L'assiette de la grande oreille. */
export function dish(): Kit {
  const k = new Kit();
  k.bowl('coque', 1.75, 0.3, [0, 1.75, 0], [Math.PI, 0, 0]).ring('ville', 1.42, 0.05, [0, 0.72, 0], [Math.PI / 2, 0, 0], 28);
  for (let j = 0; j < 3; j++) k.pipe('metal', 0.035, [Math.cos(j * 2.1) * 1.2, 0.5, Math.sin(j * 2.1) * 1.2], [0, 1.6, 0]);
  return k.box('or', 0.2, 0.2, 0.2, [0, 1.55, 0]);
}
function harvester(k: Kit): void {
  k.box('or', 1.5, 0.5, 0.95, [0, 0.32, 0]).box('coque', 0.62, 0.42, 0.72, [0.35, 0.82, 0]).box('vitre', 0.05, 0.24, 0.56, [0.68, 0.92, 0]).box('ville', 1.52, 0.1, 0.97, [0, 0.62, 0]);
  k.tube('metal', 0.24, 0.24, 1.15, [1.05, 0.26, 0], [Math.PI / 2, 0, 0], 10).box('metal', 0.5, 0.06, 0.1, [0.85, 0.44, 0.48]).box('metal', 0.5, 0.06, 0.1, [0.85, 0.44, -0.48]);
  k.tube('coque', 0.2, 0.2, 0.55, [-0.45, 0.82, 0.18], [0, 0, 0], 10).tube('coque', 0.2, 0.2, 0.55, [-0.45, 0.82, -0.24], [0, 0, 0], 10);
  wheels(k, 0.5, 0.56, 0.25, 0.2);
}
function wheels(k: Kit, x: number, z: number, r: number, w: number): void {
  for (const a of [-x, 0, x]) for (const s of [-1, 1]) k.tube('noir', r, r, w, [a, r, s * z], [Math.PI / 2, 0, 0], 12).tube('metal', r * 0.45, r * 0.45, w + 0.03, [a, r, s * z], [Math.PI / 2, 0, 0], 8);
}
export function rover(): Kit {
  const k = new Kit();
  k.box('metal', 1.15, 0.1, 0.6, [0, 0.24, 0]).box('coque', 0.46, 0.34, 0.56, [0.26, 0.34, 0]).box('vitre', 0.05, 0.2, 0.44, [0.5, 0.42, 0]).box('ville', 0.48, 0.05, 0.58, [0.26, 0.68, 0]).box('or', 0.4, 0.2, 0.44, [-0.32, 0.34, 0]).tube('metal', 0.02, 0.015, 0.6, [-0.05, 0.34, 0.24]).ball('lampe', 0.04, [-0.05, 0.95, 0.24], 6);
  wheels(k, 0.42, 0.36, 0.17, 0.13);
  return k;
}
/** La fusée qui se pose : quatre pattes, une échelle, et le nom de la ville en couleur. */
export function lander(): Kit {
  const k = new Kit();
  for (let j = 0; j < 4; j++) {
    const a = Math.PI / 4 + (j * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    k.pipe('metal', 0.05, [c * 0.5, 0.95, s * 0.5], [c * 1.15, 0.05, s * 1.15]).pipe('metal', 0.035, [c * 0.42, 0.5, s * 0.42], [c * 1.0, 0.28, s * 1.0]).tube('or', 0.2, 0.2, 0.05, [c * 1.15, 0, s * 1.15], [0, 0, 0], 8);
  }
  k.tube('noir', 0.36, 0.2, 0.34, [0, 0.14, 0], [0, 0, 0], 14).tube('or', 0.62, 0.62, 0.62, [0, 0.46, 0], [0, 0, 0], 8).tube('coque', 0.56, 0.54, 1.15, [0, 1.08, 0], [0, 0, 0], 18).tube('ville', 0.57, 0.565, 0.2, [0, 1.36, 0], [0, 0, 0], 18).add(new THREE.ConeGeometry(0.54, 0.95, 18), 'coque', [0, 2.7, 0]).ball('lampe', 0.07, [0, 3.2, 0], 6);
  for (let j = 0; j < 3; j++) k.ball('vitre', 0.11, [Math.cos(j * 0.8) * 0.52, 1.85, Math.sin(j * 0.8) * 0.52], 8);
  for (const z of [-0.12, 0.12]) k.pipe('metal', 0.025, [0.62, 1.2, z], [1.0, 0, z]);
  return k;
}
export function flame(): THREE.Mesh {
  const g = new THREE.ConeGeometry(0.34, 1.7, 12, 1, true);
  g.rotateX(Math.PI);
  g.translate(0, -0.7, 0);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
}
/** Quelqu'un, en combinaison : on reconnaît la ville à sa bande, et l'humeur à rien du tout. */
export function walker(small = false): Kit {
  const k = new Kit(), s = small ? 0.68 : 1;
  k.add(new THREE.CapsuleGeometry(0.125 * s, 0.16 * s, 3, 8), 'coque', [0, 0.36 * s, 0]).ball('coque', 0.13 * s, [0, 0.62 * s, 0], 9).add(new THREE.SphereGeometry(0.112 * s, 9, 6), 'or', [0.055 * s, 0.625 * s, 0], [0, 0, 0], [0.8, 0.72, 0.86]);
  k.box('metal', 0.1 * s, 0.24 * s, 0.2 * s, [-0.15 * s, 0.28 * s, 0]).box('ville', 0.27 * s, 0.05 * s, 0.27 * s, [0, 0.42 * s, 0]);
  for (const z of [-0.07, 0.07]) k.pipe('coque', 0.052 * s, [0, 0.26 * s, z * s], [0.02 * s, 0.03 * s, z * 1.25 * s], 6).pipe('coque', 0.042 * s, [0.01, 0.46 * s, z * 2 * s], [0.1 * s, 0.26 * s, z * 2.7 * s], 6);
  return k;
}
/** Quelqu'un à l'intérieur, sans casque. */
export function dweller(small = false): Kit {
  const k = new Kit(), s = small ? 0.68 : 1;
  k.add(new THREE.CapsuleGeometry(0.095 * s, 0.24 * s, 3, 8), 'ville', [0, 0.3 * s, 0]).ball('toile', 0.095 * s, [0, 0.6 * s, 0], 8).add(new THREE.SphereGeometry(0.1 * s, 8, 4, 0, TAU, 0, Math.PI * 0.45), 'bois', [-0.012, 0.615 * s, 0]);
  return k;
}
/** Un chantier : des caisses, une grue, et des piquets autour. */
export function yard(r: number): Kit {
  const k = new Kit();
  for (let j = 0; j < 4; j++) {
    const a = Math.PI / 4 + (j * Math.PI) / 2, x = Math.cos(a) * r * 1.02, z = Math.sin(a) * r * 1.02;
    k.tube('metal', 0.03, 0.03, 1.5, [x, 0, z]);
    const b = a + Math.PI / 2;
    for (const y of [0.7, 1.42]) k.pipe('metal', 0.022, [x, y, z], [Math.cos(b) * r * 1.02, y, Math.sin(b) * r * 1.02], 5);
  }
  k.box('or', 0.4, 0.34, 0.4, [r * 1.25, 0, 0.3], [0, 0.4, 0]).box('coque', 0.34, 0.3, 0.34, [r * 1.22, 0, -0.3]).box('or', 0.3, 0.28, 0.3, [r * 1.24, 0.34, 0.24], [0, 0.9, 0]);
  k.tube('or', 0.07, 0.07, 2.5, [-r * 1.15, 0, -r * 0.5], [0, 0, 0], 6).box('or', r * 1.7, 0.09, 0.09, [-r * 0.45, 2.42, -r * 0.5]).pipe('noir', 0.014, [r * 0.2, 2.4, -r * 0.5], [r * 0.2, 1.5, -r * 0.5], 4).box('noir', 0.3, 0.25, 0.25, [-r * 1.38, 2.3, -r * 0.5]);
  return k;
}
/** Un couloir, d'un point à l'autre. */
export function tunnel(a: [number, number], b: [number, number]): Kit {
  const k = new Kit(), d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(d / 0.8));
  k.pipe('creme', 0.27, [a[0], 0.26, a[1]], [b[0], 0.26, b[1]], 10);
  for (let j = 1; j < n; j++) {
    const t = j / n, g = new THREE.TorusGeometry(0.285, 0.035, 5, 12);
    k.add(g, 'metal', [a[0] + (b[0] - a[0]) * t, 0.26, a[1] + (b[1] - a[1]) * t], [0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0]);
  }
  return k;
}
