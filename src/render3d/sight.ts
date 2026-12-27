import * as THREE from 'three';
import type { Heights } from './heights';

/**
 * Ce que la caméra voit vraiment. Autour de l'endroit regardé, on préparait tout ce qui se trouvait dans un grand cercle :
 * sur un téléphone, plus des trois quarts tombaient hors de l'écran.
 */
export class Sight {
  private readonly frustum = new THREE.Frustum();
  private readonly ball = new THREE.Sphere();
  private readonly view = new THREE.Matrix4();
  private cx = 0;

  constructor(
    private readonly heights: Pick<Heights, 'at'>,
    private readonly worldW: number,
  ) {}

  /** La caméra vient d'être posée au-dessus de `cx`. */
  aim(camera: THREE.Camera, cx: number): void {
    this.cx = cx;
    this.frustum.setFromProjectionMatrix(this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  }

  /** Cet endroit, ou ce qui se dresse à moins de `r` cases de lui, est-il à l'écran ? */
  readonly sees = (x: number, y: number, r: number): boolean => {
    const at = x - Math.round((x - this.cx) / this.worldW) * this.worldW;
    this.ball.center.set(at, Math.max(0, this.heights.at(at, y)), y);
    this.ball.radius = r;
    return this.frustum.intersectsSphere(this.ball);
  };
}
