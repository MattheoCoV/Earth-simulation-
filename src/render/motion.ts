/**
 * Mouvement fluide : la simulation avance par heures entières (une fois par seconde à la vitesse
 * la plus lente), mais l'écran se redessine 60 fois par seconde. On fait donc glisser chaque habitant
 * de la position affichée vers sa nouvelle position pendant la durée qui sépare deux états,
 * et l'heure affichée avance de la même façon (pour le jour et la nuit).
 *
 * On montre ainsi l'état avec un pas de retard, ce qui ne se voit pas mais évite toute saccade.
 */
export class Motion {
  /** Positions affichées, dans l'ordre des habitants du dernier état reçu. */
  x: Float32Array = new Float32Array(0);
  y: Float32Array = new Float32Array(0);
  /** Déplacement entre les deux derniers états (pour animer la marche). */
  vx: Float32Array = new Float32Array(0);
  vy: Float32Array = new Float32Array(0);
  /** Heure de jeu affichée (ticks, avec décimales). */
  tick = 0;

  private fromX: Float32Array = new Float32Array(0);
  private fromY: Float32Array = new Float32Array(0);
  private toX: Float32Array = new Float32Array(0);
  private toY: Float32Array = new Float32Array(0);
  private ids: Int32Array = new Int32Array(0);
  private fromTick = 0;
  private toTick = 0;
  private start = 0;
  private duration = 1;
  private seed = -1;

  /**
   * Nouvel état reçu de la simulation.
   * @param intervalMs temps réel prévu avant le prochain état (sert de durée au glissement)
   */
  update(seed: number, tick: number, ids: Int32Array, x: Float32Array, y: Float32Array, worldW: number, now: number, intervalMs: number): void {
    const fresh = seed !== this.seed || tick < this.toTick;
    if (!fresh && tick === this.toTick && ids.length === this.ids.length) {
      // Même instant (pause, changement de vitesse) : rien ne bouge.
      this.ids = ids;
      this.toX = x;
      this.toY = y;
      return;
    }
    this.frame(now);
    const n = ids.length;
    const fromX = new Float32Array(n), fromY = new Float32Array(n);
    const vx = new Float32Array(n), vy = new Float32Array(n);
    const old = new Map<number, number>();
    if (!fresh) for (let k = 0; k < this.ids.length; k++) old.set(this.ids[k], k);
    for (let k = 0; k < n; k++) {
      const o = old.get(ids[k]);
      if (o === undefined) {
        // Nouveau-né, ou nouvelle planète : il apparaît directement à sa place.
        fromX[k] = x[k];
        fromY[k] = y[k];
        continue;
      }
      let fx = this.x[o];
      // Raccord est-ouest : on part du côté le plus proche.
      if (fx - x[k] > worldW / 2) fx -= worldW;
      else if (x[k] - fx > worldW / 2) fx += worldW;
      fromX[k] = fx;
      fromY[k] = this.y[o];
      vx[k] = x[k] - fx;
      vy[k] = y[k] - this.y[o];
    }
    this.fromX = fromX;
    this.fromY = fromY;
    this.toX = x;
    this.toY = y;
    this.vx = vx;
    this.vy = vy;
    this.ids = ids;
    this.x = Float32Array.from(fromX);
    this.y = Float32Array.from(fromY);
    this.seed = seed;
    this.fromTick = fresh ? tick : this.tick;
    this.toTick = tick;
    this.start = now;
    this.duration = Math.max(16, Math.min(1500, intervalMs));
  }

  /** Calcule les positions et l'heure à afficher maintenant. Renvoie vrai tant que ça bouge encore. */
  frame(now: number): boolean {
    const a = Math.max(0, Math.min(1, (now - this.start) / this.duration));
    const n = this.toX.length;
    if (this.x.length !== n) {
      this.x = Float32Array.from(this.toX);
      this.y = Float32Array.from(this.toY);
    }
    if (this.fromX.length === n) {
      for (let k = 0; k < n; k++) {
        this.x[k] = this.fromX[k] + (this.toX[k] - this.fromX[k]) * a;
        this.y[k] = this.fromY[k] + (this.toY[k] - this.fromY[k]) * a;
      }
    }
    this.tick = this.fromTick + (this.toTick - this.fromTick) * a;
    return a < 1;
  }
}
