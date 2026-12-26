/**
 * Le jeu comme une application : sur l'écran d'accueil, sans réseau, en plein écran,
 * et sans que l'écran s'éteigne pendant un film.
 */

/** Ce que Chrome donne pour proposer l'installation (pas encore dans les types de TypeScript). */
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type Installable = 'prête' | 'à la main' | 'faite' | 'non';

/** Garder le site sur l'appareil, et savoir si l'on peut l'installer. */
export class AppShell {
  private prompt: InstallPrompt | null = null;
  /** L'installation devient possible, ou vient d'être faite. */
  onChange: (() => void) | null = null;

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      // Sans cela, Chrome pose son propre bandeau par-dessus la planète.
      e.preventDefault();
      this.prompt = e as InstallPrompt;
      this.onChange?.();
    });
    window.addEventListener('appinstalled', () => {
      this.prompt = null;
      this.onChange?.();
    });
    // En développement, un site gardé cacherait ce que l'on vient d'écrire.
    if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Jeu non gardé pour jouer sans réseau', e));
  }

  get state(): Installable {
    if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches && !document.fullscreenElement) return 'faite';
    if (this.prompt) return 'prête';
    // Safari sait installer un site, mais ne laisse pas le proposer.
    return /iphone|ipad/i.test(navigator.userAgent) ? 'à la main' : 'non';
  }

  async install(): Promise<void> {
    const p = this.prompt;
    if (!p) return;
    this.prompt = null;
    await p.prompt();
    await p.userChoice;
    this.onChange?.();
  }
}

export const canFullscreen = () => document.fullscreenEnabled === true;
export async function toggleFullscreen(): Promise<void> {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
}

/** L'écran reste allumé tant qu'on le demande (un film se regarde sans toucher à rien). */
export class Awake {
  private lock: WakeLockSentinel | null = null;
  private wanted = false;

  constructor() {
    // Le navigateur le rend dès que la page est cachée : on le redemande au retour.
    document.addEventListener('visibilitychange', () => void this.hold());
  }

  keep(on: boolean): void {
    this.wanted = on;
    if (on) void this.hold();
    else void this.lock?.release().catch(() => undefined), (this.lock = null);
  }

  private async hold(): Promise<void> {
    if (!this.wanted || document.hidden || (this.lock && !this.lock.released)) return;
    // Batterie faible, ou navigateur trop ancien : l'écran s'éteindra, rien de plus.
    const lock = await navigator.wakeLock?.request('screen').catch(() => null);
    if (!lock) return;
    if (this.wanted) this.lock = lock;
    else void lock.release();
  }
}

/** Combien d'images par seconde l'appareil arrive à montrer, et la plus longue à venir. */
export class FrameRate {
  private count = 0;
  private worst = 0;
  private from = 0;
  private last = 0;
  text = '';

  /** À chaque image ; vrai quand la mesure vient de changer (deux fois par seconde au plus). */
  tick(now: number): boolean {
    if (this.last) this.worst = Math.max(this.worst, now - this.last);
    this.last = now;
    if (!this.from) this.from = now;
    this.count++;
    const span = now - this.from;
    if (span < 1000) return false;
    this.text = `${Math.round(((this.count - 1) * 1000) / span)} images/s (la plus lente : ${Math.round(this.worst)} ms)`;
    this.count = 1;
    this.worst = 0;
    this.from = now;
    return true;
  }
}
