import { DAYLIGHT_MAX_TPS } from '../core/time';

interface Fight {
  id: number;
  start: number;
  end: number;
}

/** Une bataille se regarde à une heure de jeu par seconde. */
export const BATTLE_TPS = 1;
/** Sans réponse, le temps reprend son cours au bout de ce délai (ms réelles). */
const GLANCE_MS = 7000;
/** On ralentit quelques heures avant le premier choc, pour voir les deux camps se ranger. */
const LEAD = 3;
/** Pas plus d'un ralenti toutes les deux minutes. */
const REST_MS = 120_000;
/** Une fois la bataille finie, on laisse voir le champ de bataille. */
const AFTER_MS = 1200;
const AFTER_WATCHED_MS = 4500;

/**
 * En accéléré, une bataille passe en un centième de seconde. Quand une armée en rencontre une autre,
 * le temps ralentit donc un instant : si on choisit de regarder, il reste lent jusqu'à la fin ; sinon il repart.
 * La vitesse demandée ne change pas, et la simulation non plus : seulement le rythme auquel on la voit.
 */
export class BattleWatch {
  on = true;
  /** La bataille pour laquelle le temps ralentit (-1 : aucune), et si on a choisi de la regarder. */
  id = -1;
  watching = false;
  private since = 0;
  private last = -Infinity;
  private over = 0;

  /** À appeler après chaque heure simulée : vrai si une bataille va s'engager et que le temps ralentit. */
  spot(battles: readonly Fight[], tick: number, now: number, speed: number): boolean {
    if (!battles.length || !this.on || this.id >= 0 || speed <= DAYLIGHT_MAX_TPS || now - this.last < REST_MS) return false;
    const b = battles.find((x) => x.end < 0 && x.start >= tick && x.start - tick <= LEAD);
    if (!b) return false;
    this.id = b.id;
    this.watching = false;
    this.since = this.last = now;
    this.over = 0;
    return true;
  }

  /** La vitesse à tenir maintenant. */
  pace(speed: number, battles: readonly Fight[], now: number): number {
    if (this.id < 0) return speed;
    const b = battles.find((x) => x.id === this.id);
    if (!this.over && (!b || b.end >= 0)) this.over = now;
    const done = this.over ? now - this.over > (this.watching ? AFTER_WATCHED_MS : AFTER_MS) : !this.watching && now - this.since > GLANCE_MS;
    if (!done) return Math.min(speed, BATTLE_TPS);
    this.stop();
    return speed;
  }

  /** On regarde cette bataille jusqu'au bout. */
  watch(now: number): void {
    if (this.id < 0) return;
    this.watching = true;
    this.last = now;
  }

  stop(): void {
    this.id = -1;
    this.watching = false;
  }

  /** Nouvelle planète. */
  reset(): void {
    this.stop();
    this.last = -Infinity;
  }
}
