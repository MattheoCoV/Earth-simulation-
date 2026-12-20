import { BASE_TICKS_PER_SECOND } from '../core/time';

/**
 * Horloge à accumulateur : convertit le temps réel écoulé en nombre de ticks à simuler,
 * selon la vitesse. Plafonnée pour ne jamais bloquer le worker si l'appareil est lent
 * (dans ce cas la simulation ralentit au lieu de geler).
 */
export class Clock {
  private carry = 0;

  constructor(private readonly maxTicksPerFrame = 20000) {}

  ticksFor(elapsedMs: number, speed: number): number {
    this.carry += (elapsedMs / 1000) * BASE_TICKS_PER_SECOND * speed;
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
