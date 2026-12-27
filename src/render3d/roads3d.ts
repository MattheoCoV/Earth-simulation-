import * as THREE from 'three';
import type { TribeView } from '../agents/people';
import { roadLook, roadsFrom } from '../render/ages';
import { roadWidths } from '../render/politics';
import { shownRoad } from '../render/gateways';
import type { Waterways } from '../world/waterways';
import type { Heights } from './heights';
import { Ground, type Relief } from './relief';

const ground = (color: number) => new THREE.MeshLambertMaterial({ color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

/** Les chemins entre villages, posés sur le relief. Une forme n'est refaite que si le chemin change nettement. */
export class Roads3D {
  readonly group = new THREE.Group();
  /** De la terre, du gravier, du goudron (voir roadLook). */
  private readonly mats = { terre: ground(0xa8875c), gravier: ground(0x8c8470), goudron: ground(0x55565b) };
  private key = '';

  constructor(
    private readonly heights: Heights,
    private readonly isWet: (x: number, y: number) => boolean,
    private readonly water: Waterways,
    relief?: Relief,
  ) {
    relief?.lay(this.mats.terre, Ground.Soil, 0.42, 0.9);
    relief?.lay(this.mats.gravier, Ground.Soil, 0.24, 1.1);
    relief?.lay(this.mats.goudron, Ground.Sand, 0.2, 0.35);
  }

  /** Renvoie les points des chemins quand ils ont changé (pour les dégager), sinon null. */
  update(tribes: TribeView[], W: number, cx: number): [number, number][] | null {
    let changed: [number, number][] | null = null;
    let key = '';
    // La route change quand le village grandit nettement.
    const size = (t: TribeView) => `${t.reach.toFixed(2)}/${Math.round(Math.sqrt(t.population) / 2)}`;
    for (const t of tribes) if (t.population) for (const [o, s] of roadsFrom(t, tribes, W)) key += `${t.id}-${o.id}-${Math.round(s * 12)}-${t.campX}-${t.campY}-${o.campX}-${o.campY}-${size(t)}-${size(o)}-${roadLook(t, o)};`;
    if (key !== this.key) {
      this.key = key;
      this.clear();
      changed = [];
      for (const t of tribes) {
        if (!t.population) continue;
        for (const [o, s] of roadsFrom(t, tribes, W)) {
          const path = shownRoad(t, o, W, this.water);
          const road = new THREE.Mesh(this.ribbon(path, roadWidths(t, o, s, path.length, this.water)), this.mats[roadLook(t, o)]);
          road.receiveShadow = true;
          this.group.add(road);
          if (s > 0.3) changed.push(...path);
        }
      }
    }
    // La planète fait le tour : chaque chemin se place du côté de la vue.
    for (const m of this.group.children) {
      const x = (m as THREE.Mesh).geometry.boundingSphere!.center.x;
      m.position.x = Math.round((cx - x) / W) * W;
    }
    return changed;
  }

  private ribbon(path: [number, number][], widths: number[]): THREE.BufferGeometry {
    const pos: number[] = [], idx: number[] = [];
    for (let k = 0; k < path.length; k++) {
      const [x, y] = path[k], width = widths[k];
      const [ax, ay] = path[Math.max(0, k - 1)], [bx, by] = path[Math.min(path.length - 1, k + 1)];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const nx = (-(by - ay) / l) * width * 0.5, ny = ((bx - ax) / l) * width * 0.5;
      for (const s of [-1, 1]) pos.push(x + nx * s, this.heights.at(x + nx * s, y + ny * s) + 0.003, y + ny * s);
      // On traverse les rivières à gué : le chemin s'interrompt sur l'eau.
      if (k && !this.isWet(x, y) && !this.isWet(ax, ay)) idx.push(k * 2 - 2, k * 2 - 1, k * 2, k * 2, k * 2 - 1, k * 2 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }

  private clear(): void {
    for (const m of this.group.children) (m as THREE.Mesh).geometry.dispose();
    this.group.clear();
  }

  dispose(): void {
    this.clear();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
