import * as THREE from 'three';
import { merge, tint } from './batch';

/** Les formes de la guerre moderne en relief, à l'échelle d'un adulte de hauteur 1, tournées vers +z. Le blanc prend la couleur donnée à chacun. */
type RGB = [number, number, number];
const WHITE: RGB = [255, 255, 255];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: RGB) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), ...c);
const tube = (r0: number, r1: number, l: number, x: number, y: number, z: number, tilt: number, c: RGB, n = 8) => tint(new THREE.CylinderGeometry(r1, r0, l, n).rotateX(Math.PI / 2 - tilt).translate(x, y, z), ...c);
const wheel = (r: number, w: number, x: number, y: number, z: number, c: RGB, n = 12) => tint(new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2).translate(x, y, z), ...c);

/** Le couvre-chef, au repère du buste : tricorne galonné, képi à visière, casque d'acier. */
export function hatOf(sort: 'habit' | 'capote' | 'treillis'): THREE.BufferGeometry {
  if (sort === 'habit')
    return merge([tint(new THREE.SphereGeometry(0.118, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 0.53, 0), ...WHITE), tint(new THREE.CylinderGeometry(0.235, 0.13, 0.07, 3).rotateY(Math.PI / 3).translate(0, 0.565, 0), ...WHITE), tint(new THREE.TorusGeometry(0.2, 0.012, 4, 3).rotateX(Math.PI / 2).rotateY(Math.PI / 6).translate(0, 0.602, 0), 240, 220, 160)]);
  if (sort === 'capote')
    return merge([tint(new THREE.CylinderGeometry(0.105, 0.125, 0.15, 10).translate(0, 0.6, 0), ...WHITE), tint(new THREE.CylinderGeometry(0.128, 0.128, 0.035, 10).translate(0, 0.54, 0), 168, 60, 50), box(0.17, 0.014, 0.1, 0, 0.525, 0.14, [40, 36, 36])]);
  return merge([tint(new THREE.SphereGeometry(0.145, 9, 5, 0, Math.PI * 2, 0, Math.PI * 0.52).translate(0, 0.52, 0), ...WHITE), tint(new THREE.CylinderGeometry(0.168, 0.176, 0.02, 10).translate(0, 0.52, 0), 225, 225, 225)]);
}

/** Un canon de campagne : deux roues, un bouclier d'acier, la flèche plantée en terre. */
export function fieldGun(): THREE.BufferGeometry {
  const steel: RGB = [74, 76, 72], tire: RGB = [58, 52, 46];
  const parts = [tube(0.075, 0.055, 1.5, 0, 0.55, 0.55, 0.16, steel, 9), tube(0.1, 0.1, 0.42, 0, 0.48, 0.05, 0.16, steel, 9), tube(0.075, 0.075, 0.1, 0, 0.665, 1.28, 0.16, [50, 50, 48], 9)];
  for (const x of [-1, 1]) {
    parts.push(tint(new THREE.TorusGeometry(0.27, 0.04, 5, 14).rotateY(Math.PI / 2).translate(x * 0.36, 0.31, 0), ...tire), wheel(0.06, 0.1, x * 0.36, 0.31, 0, steel, 8));
    for (let k = 0; k < 4; k++) parts.push(tint(new THREE.BoxGeometry(0.03, 0.52, 0.035).rotateX((k * Math.PI) / 4).translate(x * 0.36, 0.31, 0), 126, 104, 72));
    parts.push(tint(new THREE.BoxGeometry(0.28, 0.5, 0.025).rotateX(-0.12).translate(x * 0.2, 0.58, 0.16), ...WHITE), tint(new THREE.BoxGeometry(0.06, 0.09, 1.15).rotateX(-0.24).rotateY(-x * 0.14).translate(x * 0.1, 0.2, -0.62), ...WHITE));
  }
  return merge(parts);
}

/** Un char : deux chenilles sur leurs galets, une caisse inclinée devant. */
export function tankHull(): THREE.BufferGeometry {
  const track: RGB = [52, 50, 46], parts = [box(0.72, 0.26, 1.7, 0, 0.42, -0.05, WHITE), tint(new THREE.BoxGeometry(0.72, 0.05, 0.5).rotateX(0.55).translate(0, 0.43, 0.88), 235, 235, 235), box(0.6, 0.03, 0.5, 0, 0.56, -0.62, [150, 150, 146])];
  for (const x of [-0.48, 0.48]) {
    parts.push(box(0.24, 0.3, 1.6, x, 0.19, 0, track), wheel(0.17, 0.24, x, 0.19, 0.8, track), wheel(0.17, 0.24, x, 0.19, -0.8, track), box(0.28, 0.04, 1.9, x, 0.38, 0, WHITE));
    for (let k = 0; k < 5; k++) parts.push(wheel(0.11, 0.26, x, 0.15, -0.6 + k * 0.3, [120, 118, 108], 9));
  }
  return merge(parts);
}
export function tankTurret(): THREE.BufferGeometry {
  return merge([tint(new THREE.CylinderGeometry(0.28, 0.38, 0.26, 8).scale(1, 1, 1.15).translate(0, 0.13, 0), ...WHITE), tint(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 8).translate(-0.1, 0.28, -0.08), 206, 206, 200), tube(0.05, 0.042, 1.15, 0, 0.17, 0.9, 0.03, [70, 72, 64]), tint(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 4).translate(0.2, 0.5, -0.25), 60, 60, 60)]);
}

/** Du fil de fer sur des piquets en croix, long de 1 selon x. */
export function wire(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-0.48, 0, 0.48]) for (const a of [-0.6, 0.6]) parts.push(tint(new THREE.BoxGeometry(0.035, 0.62, 0.035).rotateX(a).translate(x, 0.24, 0), 92, 72, 54));
  for (const [y, z] of [[0.14, -0.12], [0.14, 0.12], [0.36, 0.08], [0.36, -0.08], [0.25, 0]]) parts.push(box(1, 0.014, 0.014, 0, y, z, [92, 88, 86]));
  return merge(parts);
}
