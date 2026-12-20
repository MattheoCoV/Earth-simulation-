/**
 * Horloge à accumulateur : convertit le temps réel écoulé en nombre de ticks à simuler,
 * selon la vitesse (en ticks par seconde). Plafonnée pour ne jamais bloquer le worker si l'appareil est lent
 * (dans ce cas la simulation ralentit au lieu de geler).
 */
export class Clock {
  private carry = 0;

  constructor(private readonly maxTicksPerFrame = 20000) {}

  ticksFor(elapsedMs: number, tps: number): number {
    this.carry += (elapsedMs / 1000) * tps;
    let n = Math.floor(this.carry);
    if (n > this.maxTicksPerFrame) {
      n = this.maxTicksPerFrame;
      this.carry = 0;
    } else {
      this.carry -= n;
    }
    return n;
  }

  reset(): void {
    this.carry = 0;
  }
}
