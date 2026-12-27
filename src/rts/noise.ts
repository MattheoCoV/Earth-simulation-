import type { News } from './battle';

type Sound = 'corde' | 'fleche' | 'fer' | 'coup' | 'mousquet' | 'canon' | 'pierre' | 'charge' | 'chute';
/** Au plus tant de fois par seconde : cent archers font un froissement, pas une bouillie. */
const RATE: Record<Sound, number> = { corde: 12, fleche: 10, fer: 9, coup: 8, mousquet: 14, canon: 4, pierre: 4, charge: 4, chute: 5 };

/** Le bruit de la bataille, fabriqué ici comme le reste des sons du jeu : rien à télécharger. */
export class Noise {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private hiss!: AudioBuffer;
  private readonly next = new Map<Sound, number>();

  constructor(public level: number) {}

  /** Les navigateurs attendent un premier geste avant de laisser parler une page. */
  wake(): void {
    if (!this.level || typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const ctx = (this.ctx = new AudioContext()), guard = ctx.createDynamicsCompressor();
      this.out = ctx.createGain();
      this.out.gain.value = this.level;
      guard.threshold.value = -18;
      guard.ratio.value = 6;
      this.out.connect(guard).connect(ctx.destination);
      this.hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.hiss.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  setLevel(level: number): void {
    this.level = level;
    if (level) this.wake();
    if (this.ctx) this.out.gain.setTargetAtTime(level, this.ctx.currentTime, 0.05);
  }

  hide(hidden: boolean): void {
    if (this.ctx) void (hidden ? this.ctx.suspend() : this.level ? this.ctx.resume() : null);
  }

  /** Ce qui vient de se passer. `place` dit où cela tombe à l'écran : de -1 (à gauche) à 1, et sa force selon la distance. */
  hear(news: readonly News[], x: (id: number) => number, y: (id: number) => number, place: (x: number, y: number) => [number, number]): void {
    if (!this.ctx || !this.level || this.ctx.state !== 'running') return;
    for (const n of news) {
      if (n.kind === 'shot') this.play(n.missile.sort === 'fleche' ? 'corde' : n.missile.sort === 'balle' ? 'mousquet' : n.missile.sort === 'boulet' ? 'canon' : 'corde', ...place(n.missile.x0, n.missile.y0));
      else if (n.kind === 'land') {
        if (n.missile.sort !== 'balle') this.play(n.missile.sort === 'fleche' ? 'fleche' : 'pierre', ...place(n.missile.x1, n.missile.y1));
      } else if (n.kind === 'blow') this.play(n.parried ? 'fer' : 'coup', ...place(x(n.id), y(n.id)));
      else this.play(n.kind === 'charge' ? 'charge' : 'chute', ...place(x(n.id), y(n.id)));
    }
  }

  private play(sound: Sound, pan: number, force: number): void {
    const ctx = this.ctx!, now = ctx.currentTime;
    if (force < 0.03 || now < (this.next.get(sound) ?? 0)) return;
    this.next.set(sound, now + (0.7 + 0.6 * Math.random()) / RATE[sound]);
    const side = ctx.createStereoPanner(), k = 0.85 + 0.3 * Math.random();
    side.pan.value = Math.max(-1, Math.min(1, pan));
    side.connect(this.out);
    if (sound === 'corde') this.tone(side, 170 * k, 90, 0.09, 0.16 * force, 'triangle'), this.puff(side, 2600, 1.2, 0.14, 0.06 * force);
    else if (sound === 'fleche') this.puff(side, 900 * k, 1.4, 0.05, 0.2 * force);
    else if (sound === 'fer') for (const hz of [1870, 2790, 4130]) this.tone(side, hz * k, hz * k * 0.985, 0.2, 0.05 * force, 'square');
    else if (sound === 'coup') this.tone(side, 150 * k, 60, 0.1, 0.26 * force, 'triangle'), this.puff(side, 700, 0.9, 0.05, 0.16 * force);
    else if (sound === 'mousquet') this.puff(side, 1500 * k, 0.5, 0.17, 0.5 * force), this.tone(side, 160 * k, 48, 0.14, 0.4 * force, 'triangle');
    else if (sound === 'canon') this.puff(side, 420 * k, 0.4, 0.55, 0.9 * force), this.tone(side, 92 * k, 30, 0.6, 0.85 * force, 'triangle');
    else if (sound === 'pierre') this.puff(side, 300 * k, 0.6, 0.4, 0.7 * force), this.tone(side, 74 * k, 30, 0.35, 0.6 * force, 'triangle');
    else if (sound === 'charge') this.tone(side, 96 * k, 50, 0.22, 0.5 * force, 'triangle'), this.puff(side, 520, 0.7, 0.16, 0.35 * force);
    else this.puff(side, 260 * k, 0.8, 0.18, 0.3 * force);
  }

  private tone(to: AudioNode, from: number, till: number, long: number, peak: number, type: OscillatorType): void {
    const ctx = this.ctx!, at = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(till, at + long);
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    o.connect(g).connect(to);
    o.start(at);
    o.stop(at + long + 0.02);
  }

  private puff(to: AudioNode, hz: number, q: number, long: number, peak: number): void {
    const ctx = this.ctx!, at = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.hiss;
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = q;
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    s.connect(f).connect(g).connect(to);
    s.start(at, Math.random() * 0.4);
    s.stop(at + long + 0.02);
  }
}
