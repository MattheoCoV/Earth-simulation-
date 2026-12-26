import { type Heard, type Note, type Style, tuneOf } from './ears';

/** Coupé, doux ou fort. */
export type Volume = 'coupe' | 'doux' | 'fort';
export const VOLUMES: [Volume, string][] = [['coupe', 'Coupé'], ['doux', 'Doux'], ['fort', 'Fort']];
const LOUD: Record<Volume, number> = { coupe: 0, doux: 0.4, fort: 0.9 };

/** Les petits sons qui accompagnent un événement. */
export type Cue = 'page' | 'joie' | 'guerre' | 'deuil' | 'tonnerre' | 'nouvelle';

type Layer = 'sea' | 'river' | 'wind' | 'rain' | 'fire' | 'voices' | 'crickets' | 'engines' | 'traffic';

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/**
 * Le son du jeu, entièrement fabriqué ici : aucun enregistrement, donc rien à télécharger.
 * Des bruits de fond (mer, vent, pluie, feu, voix) dont la force suit ce que l'on regarde (voir ears.ts),
 * et par-dessus des sons isolés : un oiseau, un marteau, une cloche, l'air que joue un peuple.
 */
export class Soundscape {
  private ctx: BaseAudioContext | null = null;
  private master!: GainNode;
  private echo!: GainNode;
  private readonly layers = new Map<Layer, GainNode>();
  private white!: AudioBuffer;
  private pink!: AudioBuffer;
  private heard: Heard | null = null;
  /** Quand jouer le prochain oiseau, coup de marteau, bêlement, coup de cloche, tambour, craquement et air (en secondes). */
  private next = { bird: 0, hammer: 0, herd: 0, bell: 4, drum: 0, crackle: 0, tune: 3, train: 6 };
  private cueAt = -10;

  constructor(private volume: Volume, private seed = 0) {}

  get level(): Volume {
    return this.volume;
  }

  /** Une autre planète : d'autres airs. */
  setSeed(seed: number): void {
    this.seed = seed;
  }

  setVolume(v: Volume): void {
    this.volume = v;
    if (v !== 'coupe') this.wake();
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(LOUD[v], this.ctx.currentTime, 0.25);
    if (v === 'coupe' && this.ctx instanceof AudioContext) {
      const ctx = this.ctx;
      setTimeout(() => this.volume === 'coupe' && void ctx.suspend(), 1200);
    }
  }

  /** Les navigateurs n'autorisent le son qu'après un premier geste : à appeler quand on touche l'écran. */
  wake(): void {
    if (this.volume === 'coupe' || typeof AudioContext === 'undefined') return;
    if (!this.ctx) this.build(new AudioContext({ latencyHint: 'playback' }));
    if (this.ctx instanceof AudioContext && this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
  }

  /** La page est cachée : plus un bruit. */
  hide(hidden: boolean): void {
    if (!(this.ctx instanceof AudioContext)) return;
    if (hidden) void this.ctx.suspend();
    else if (this.volume !== 'coupe') void this.ctx.resume();
  }

  build(ctx: BaseAudioContext): void {
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.gain.setTargetAtTime(LOUD[this.volume], ctx.currentTime, 1.2);
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -16;
    guard.ratio.value = 5;
    this.master.connect(guard).connect(ctx.destination);
    [this.white, this.pink] = noises(ctx);
    // Un peu d'écho, pour que les sons isolés viennent du paysage et non de l'écran.
    this.echo = ctx.createGain();
    const room = ctx.createConvolver(), wet = ctx.createGain();
    room.buffer = roomOf(ctx);
    wet.gain.value = 0.5;
    this.echo.connect(this.master);
    this.echo.connect(room).connect(wet).connect(this.master);

    // La mer : deux houles qui ne sont jamais ensemble.
    this.layer('sea', this.pink, [['lowpass', 620, 0.4]], [[0.09, 0.45], [0.137, 0.3]]);
    this.layer('river', this.white, [['bandpass', 1100, 0.6], ['lowpass', 2600, 0.3]], [[2.3, 0.12], [0.31, 0.15]]);
    this.layer('wind', this.pink, [['bandpass', 420, 0.9]], [[0.11, 0.4], [0.053, 0.35]], [0.07, 190]);
    this.layer('rain', this.white, [['highpass', 900, 0.3], ['lowpass', 6500, 0.3]], [[0.4, 0.1]]);
    this.layer('fire', this.pink, [['lowpass', 260, 0.5]], [[3.1, 0.25], [0.9, 0.2]]);
    // Une ville d'usines ronfle, une ville de voitures souffle.
    this.layer('engines', this.pink, [['bandpass', 118, 3.2], ['lowpass', 420, 0.4]], [[1.7, 0.35], [0.31, 0.2]], [0.9, 14]);
    this.layer('traffic', this.pink, [['bandpass', 210, 0.9], ['lowpass', 900, 0.3]], [[0.13, 0.35], [0.37, 0.2]], [0.23, 60]);
    this.layer('voices', this.pink, [['bandpass', 430, 2.2], ['lowpass', 1500, 0.3]], [[2.7, 0.4], [0.83, 0.3]], [1.9, 130]);
    this.crickets();
  }

  /** Un bruit de fond : du bruit filtré, dont la force ondule lentement. */
  private layer(name: Layer, noise: AudioBuffer, filters: [BiquadFilterType, number, number][], swell: [number, number][], sweep?: [number, number]): void {
    const ctx = this.ctx!, out = ctx.createGain(), wave = ctx.createGain(), source = ctx.createBufferSource();
    out.gain.value = 0;
    source.buffer = noise;
    source.loop = true;
    let at: AudioNode = source;
    filters.forEach(([type, hz, q], k) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      if (sweep && k === 0) this.sway(sweep[0], sweep[1], f.frequency);
      at = at.connect(f);
    });
    wave.gain.value = 1 - swell.reduce((s, [, depth]) => s + depth, 0) / 2;
    for (const [hz, depth] of swell) this.sway(hz, depth / 2, wave.gain);
    at.connect(wave).connect(out).connect(this.master);
    source.start(0, Math.random() * noise.duration);
    this.layers.set(name, out);
  }

  private sway(hz: number, depth: number, param: AudioParam): void {
    const ctx = this.ctx!, lfo = ctx.createOscillator(), g = ctx.createGain();
    lfo.frequency.value = hz;
    g.gain.value = depth;
    lfo.connect(g).connect(param);
    lfo.start();
  }

  /** Les grillons : un son aigu haché très vite, qui s'arrête et reprend. */
  private crickets(): void {
    const ctx = this.ctx!, out = ctx.createGain();
    out.gain.value = 0;
    for (const [hz, beat, rest, pan] of [[4300, 17, 1.1, -0.6], [4650, 21, 0.8, 0.5], [3900, 14, 0.63, 0.1]]) {
      const osc = ctx.createOscillator(), trill = ctx.createGain(), breath = ctx.createGain(), side = ctx.createStereoPanner();
      osc.frequency.value = hz;
      trill.gain.value = breath.gain.value = 0.5;
      this.sway(beat, 0.5, trill.gain);
      this.sway(rest, 0.5, breath.gain);
      side.pan.value = pan;
      osc.connect(trill).connect(breath).connect(side).connect(out);
      osc.start();
    }
    out.connect(this.master);
    this.layers.set('crickets', out);
  }

  /** Ce que l'on entend maintenant ; à appeler quelques fois par seconde. */
  update(h: Heard): void {
    this.heard = h;
    const ctx = this.ctx;
    if (!ctx || this.volume === 'coupe' || (ctx instanceof AudioContext && ctx.state !== 'running')) return;
    const now = ctx.currentTime;
    const loud: Record<Layer, number> = { sea: h.sea * 0.5, river: h.river * 0.1, wind: h.wind * 0.42, rain: h.rain * 0.13, fire: h.fire * 0.4, voices: h.voices * 0.42, crickets: h.crickets * 0.02, engines: h.engines * 0.5, traffic: h.traffic * 0.3 };
    for (const [name, gain] of this.layers) gain.gain.setTargetAtTime(loud[name], now, 0.9);
    this.sprinkle(now, 0.5);
  }

  /** Les sons isolés de la prochaine demi-seconde. */
  private sprinkle(now: number, ahead: number): void {
    const h = this.heard!, n = this.next, until = now + ahead, r = Math.random;
    const each = (key: keyof typeof n, level: number, gap: () => number, play: (at: number) => void) => {
      // Rien à faire entendre : on repart du présent, sans rattraper ce qu'on a manqué.
      if (level < 0.03) return void (n[key] = Math.max(n[key], now + 0.2));
      n[key] = Math.max(n[key], now);
      while (n[key] < until) {
        play(n[key]);
        n[key] += gap();
      }
    };
    each('bird', h.birds, () => (0.7 + r() * 4) / (0.25 + h.birds), (at) => this.bird(at, 0.08 * (0.4 + h.birds)));
    each('hammer', h.hammer, () => (r() < 0.75 ? 0.55 + r() * 0.1 : 2 + r() * 5), (at) => this.hammer(at, 0.18 * h.hammer, h.metal));
    each('herd', h.herd, () => (4 + r() * 11) / (0.3 + h.herd), (at) => this.bleat(at, 0.09 * h.herd));
    each('crackle', h.fire, () => 0.05 + r() * 0.5, (at) => this.click(at, 0.12 * h.fire * r(), 1200 + r() * 3000, 0.012));
    each('bell', h.bells, () => 38 + r() * 30, (at) => [0, 2.3, 4.6].forEach((d) => this.bell(at + d, 0.07 * h.bells, 311)));
    each('train', h.train, () => 24 + r() * 40, (at) => this.train(at, 0.09 * h.train));
    each('drum', h.battle, () => 0.62, (at) => this.drum(at, 0.35 * h.battle));
    if (!h.tune || h.tune.level < 0.05) n.tune = Math.max(n.tune, now + 1.5);
    else if (n.tune < until) {
      const at = Math.max(n.tune, now), { root, notes, beats } = tuneOf(this.seed, h.tune.tribe), beat = 0.42;
      this.tune(at, h.tune.style, root, notes, beat, 0.1 * h.tune.level);
      n.tune = at + beats * beat + 9 + r() * 16;
    }
  }

  // --- Les sons isolés ---

  private tone(type: OscillatorType, hz: number, at: number, long: number, peak: number, attack: number, to: AudioNode): OscillatorNode {
    const ctx = this.ctx!, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(hz, at);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    osc.connect(g).connect(to);
    osc.start(at);
    osc.stop(at + long + 0.05);
    return osc;
  }

  private aside(pan: number): AudioNode {
    const side = this.ctx!.createStereoPanner();
    side.pan.value = pan;
    side.connect(this.echo);
    return side;
  }

  private click(at: number, peak: number, hz: number, long: number, to: AudioNode = this.aside(Math.random() - 0.5)): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.white;
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = 1.2;
    g.gain.setValueAtTime(peak, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    s.connect(f).connect(g).connect(to);
    s.start(at, Math.random() * 2, long + 0.05);
  }

  /** Un oiseau : quelques notes très aiguës qui montent ou qui descendent. Cinq espèces. */
  private bird(at: number, peak: number): void {
    const r = Math.random, kind = Math.floor(r() * 5), to = this.aside(r() * 1.6 - 0.8), soft = peak * (0.3 + 0.7 * r());
    const [count, base, slide, long, gap] = [[3, 3200, 700, 0.09, 0.13], [6, 4200, -500, 0.05, 0.075], [2, 2300, -380, 0.24, 0.34], [4, 2800, 900, 0.07, 0.16], [1, 1500, -260, 0.42, 0.5]][kind];
    const pitch = base * (0.9 + 0.2 * r());
    for (let k = 0; k < count; k++) {
      const t = at + k * gap, osc = this.tone('sine', pitch * (1 + 0.04 * k), t, long, soft, long * 0.3, to);
      osc.frequency.linearRampToValueAtTime(pitch * (1 + 0.04 * k) + slide, t + long);
    }
  }

  private hammer(at: number, peak: number, metal: boolean): void {
    const to = this.aside(0.25);
    this.click(at, peak, metal ? 2600 : 900, 0.05, to);
    if (metal) for (const [hz, part] of [[1240, 0.5], [2090, 0.3], [3380, 0.2]]) this.tone('sine', hz * (0.99 + Math.random() * 0.02), at, 0.35, peak * part, 0.003, to);
    else this.tone('triangle', 210 + Math.random() * 40, at, 0.09, peak, 0.004, to);
  }

  /** Une bête au loin : une voix qui tremble. */
  private bleat(at: number, peak: number): void {
    const ctx = this.ctx!, f = ctx.createBiquadFilter(), low = Math.random() < 0.35, hz = low ? 140 : 330 + Math.random() * 90, long = low ? 1.1 : 0.6;
    f.type = 'bandpass';
    f.frequency.value = low ? 480 : 1050;
    f.Q.value = 1.5;
    f.connect(this.aside(Math.random() * 1.2 - 0.6));
    const osc = this.tone('sawtooth', hz, at, long, peak, 0.08, f);
    osc.frequency.linearRampToValueAtTime(hz * (low ? 1.12 : 0.88), at + long);
    if (!low) {
      const shake = ctx.createOscillator(), g = ctx.createGain();
      shake.frequency.value = 9;
      g.gain.value = 22;
      shake.connect(g).connect(osc.frequency);
      shake.start(at);
      shake.stop(at + long);
    }
  }

  private bell(at: number, peak: number, hz: number): void {
    const to = this.aside(-0.2);
    for (const [ratio, part, long] of [[0.5, 0.5, 5], [1, 1, 4], [1.19, 0.5, 3], [1.5, 0.3, 2.4], [2, 0.45, 2.2], [2.74, 0.2, 1.4]]) this.tone('sine', hz * ratio, at, long, peak * part, 0.006, to);
  }

  /** Un train passe derrière la ville : deux coups de sifflet, puis les roues sur les joints des rails, de plus en plus loin. */
  private train(at: number, peak: number): void {
    const ctx = this.ctx!, side = ctx.createStereoPanner(), way = Math.random() < 0.5 ? 1 : -1;
    side.pan.setValueAtTime(-0.8 * way, at);
    side.pan.linearRampToValueAtTime(0.8 * way, at + 7);
    side.connect(this.echo);
    for (const [d, long] of [[0, 0.35], [0.5, 0.9]]) for (const hz of [587, 740, 880]) this.tone('triangle', hz, at + d, long, peak * 0.4, 0.05, side);
    for (let k = 0; k < 14; k++) for (const d of [0, 0.12]) this.click(at + 1.4 + k * 0.4 + d, peak * 0.9 * Math.sin((Math.PI * (k + 1)) / 15), 320, 0.06, side);
  }

  private drum(at: number, peak: number): void {
    // (Un triangle plutôt qu'un son pur : le haut-parleur d'un téléphone n'a pas de graves.)
    const osc = this.tone('triangle', 118, at, 0.42, peak, 0.005, this.echo);
    osc.frequency.exponentialRampToValueAtTime(52, at + 0.2);
    this.click(at, peak * 0.4, 420, 0.05, this.echo);
  }

  private horn(at: number, peak: number, note: number, long: number): void {
    const ctx = this.ctx!, f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(300, at);
    f.frequency.linearRampToValueAtTime(1300, at + long * 0.35);
    f.frequency.linearRampToValueAtTime(400, at + long);
    f.connect(this.echo);
    this.tone('sawtooth', midi(note), at, long, peak, 0.12, f);
    this.tone('sawtooth', midi(note) * 1.004, at, long, peak * 0.7, 0.16, f);
  }

  /** Un peuple joue son air, avec l'instrument de son époque. */
  private tune(at: number, style: Style, root: number, notes: Note[], beat: number, peak: number): void {
    const ctx = this.ctx!, to = this.aside(-0.15), up = style === 'flûte' || style === 'synthé' ? 12 : style === 'lyre' ? 0 : 5;
    if (style === 'vielle') {
      // Le bourdon : une corde grave qui tient sous toute la mélodie.
      const f = ctx.createBiquadFilter(), all = notes[notes.length - 1].at + 4;
      f.type = 'lowpass';
      f.frequency.value = 500;
      f.connect(to);
      for (const low of [root - 7, root]) this.tone('sawtooth', midi(low), at, all * beat, peak * 0.4, 0.6, f);
    }
    if (style === 'luth') {
      // La basse, pincée tous les deux temps : la fondamentale, puis la quinte.
      const all = notes[notes.length - 1].at + 2;
      for (let b = 0; b < all; b += 2) for (const [k, low] of [root - 12, root - 5, root].entries()) if (k === (b / 2) % 2 || k === 2) this.tone('triangle', midi(low), at + (b + k * 0.06) * beat, 1.1, peak * 0.45, 0.005, to);
    }
    if (style === 'piano' || style === 'accordéon') {
      // La main gauche : une basse, puis deux accords. L'accordéon valse, le piano marche.
      const all = notes[notes.length - 1].at + 2, step = style === 'accordéon' ? 3 : 2;
      for (let b = 0; b < all; b += step) {
        this.tone('triangle', midi(root - 12 - ((b / step) % 2) * 5), at + b * beat, 0.7, peak * 0.5, 0.01, to);
        for (let k = 1; k < step; k++) for (const x of [0, 7]) this.tone('triangle', midi(root + x), at + (b + k) * beat, 0.35, peak * 0.22, 0.012, to);
      }
    }
    if (style === 'synthé') for (let b = 0; b < notes[notes.length - 1].at + 2; b += 0.5) this.tone('square', midi(root - 12 + [0, 0, 7, 0][(b * 2) % 4]), at + b * beat, 0.14, peak * 0.12, 0.004, to);
    for (const n of notes) {
      // Un musicien n'est pas une horloge.
      const t = at + n.at * beat + Math.random() * 0.025, hz = midi(root + up + n.pitch), long = n.long * beat;
      if (style === 'lyre') {
        this.tone('triangle', hz, t, 0.5 + long, peak, 0.006, to);
        this.tone('sine', hz * 2, t, 0.35, peak * 0.3, 0.004, to);
      } else if (style === 'luth') {
        // Deux cordes par note, jamais tout à fait d'accord.
        for (const off of [0.9985, 1.0015]) this.tone('triangle', hz * off, t, 0.35 + long * 0.8, peak * 0.62, 0.004, to);
        this.click(t, peak * 0.12, hz * 3, 0.03, to);
      } else if (style === 'clavecin') {
        // Une plume pince la corde : tout est au début, et l'on ne peut pas jouer plus fort.
        for (const [x, part] of [[1, 0.5], [2, 0.3], [3, 0.16]]) this.tone('sawtooth', hz * x, t, 0.5, peak * part * 0.6, 0.002, to);
        this.click(t, peak * 0.2, 4200, 0.02, to);
      } else if (style === 'piano') {
        for (const [x, part, more] of [[1, 0.8, 1.2], [2, 0.28, 0.7], [3, 0.1, 0.4]]) this.tone('triangle', hz * x, t, long + more, peak * part, 0.006, to);
      } else if (style === 'accordéon') {
        // Deux anches un peu fausses : c'est ce qui le fait trembler.
        for (const off of [0.996, 1.004]) this.tone('square', hz * off, t, long * 1.05, peak * 0.22, 0.05, to);
      } else if (style === 'synthé') {
        for (const off of [0.997, 1.003]) this.tone('sawtooth', hz * off, t, long * 1.2, peak * 0.26, 0.02, to);
      } else if (style === 'flûte') {
        const osc = this.tone('sine', hz, t, long * 1.15, peak * 0.8, 0.07, to);
        this.tone('sine', hz * 2.003, t, long, peak * 0.12, 0.09, to);
        osc.frequency.setValueAtTime(hz * 0.985, t);
        osc.frequency.linearRampToValueAtTime(hz, t + 0.06);
        this.click(t, peak * 0.1, hz * 2, 0.09, to);
      } else {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1500;
        f.connect(to);
        this.tone('sawtooth', hz, t, long * 1.1, peak * 0.85, 0.05, f);
      }
    }
  }

  /** Un événement se fait entendre. Jamais deux à la fois : en accéléré, ce serait un vacarme. */
  cue(kind: Cue): void {
    const ctx = this.ctx;
    if (!ctx || this.volume === 'coupe' || (ctx instanceof AudioContext && ctx.state !== 'running')) return;
    const at = ctx.currentTime + 0.02;
    if (at - this.cueAt < 2) return;
    this.cueAt = at;
    if (kind === 'page') [72, 76, 79, 84].forEach((n, k) => (this.tone('triangle', midi(n), at + k * 0.11, 1.3, 0.11, 0.008, this.echo), this.tone('sine', midi(n + 12), at + k * 0.11, 0.7, 0.03, 0.006, this.echo)));
    else if (kind === 'joie') [67, 71, 74].forEach((n, k) => this.tone('triangle', midi(n), at + k * 0.09, 1, 0.075, 0.01, this.echo));
    else if (kind === 'guerre') (this.horn(at, 0.075, 50, 0.9), this.horn(at + 0.75, 0.09, 57, 1.5), this.drum(at + 0.02, 0.28), this.drum(at + 0.76, 0.32));
    else if (kind === 'deuil') this.bell(at, 0.1, 196);
    else if (kind === 'tonnerre') this.thunder(at);
    else this.tone('triangle', midi(69), at, 0.7, 0.045, 0.01, this.echo);
  }

  private thunder(at: number): void {
    const ctx = this.ctx!, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = this.pink;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1800, at);
    f.frequency.exponentialRampToValueAtTime(110, at + 1.1);
    g.gain.setValueAtTime(0.0001, at);
    for (const [d, v] of [[0.03, 0.9], [0.35, 0.3], [0.6, 0.65], [1.2, 0.3], [1.7, 0.42], [3.8, 0.0001]]) g.gain.exponentialRampToValueAtTime(v, at + d);
    s.connect(f).connect(g).connect(this.echo);
    s.start(at);
    s.stop(at + 4);
  }
}

/** Quatre secondes de bruit blanc et de bruit rose, qui bouclent sans que l'on entende le raccord. */
function noises(ctx: BaseAudioContext): [AudioBuffer, AudioBuffer] {
  const n = ctx.sampleRate * 4, fade = Math.floor(ctx.sampleRate * 0.05);
  const w = new Float32Array(n + fade), p = new Float32Array(n + fade);
  let a = 0, b = 0, c = 0;
  for (let k = 0; k < n + fade; k++) {
    w[k] = Math.random() * 2 - 1;
    a = 0.99765 * a + w[k] * 0.099046;
    b = 0.963 * b + w[k] * 0.2965164;
    c = 0.57 * c + w[k] * 1.0526913;
    p[k] = (a + b + c + w[k] * 0.1848) * 0.2;
  }
  // Ce qui dépasse la fin se fond dans le début.
  return [w, p].map((d) => {
    for (let k = 0; k < fade; k++) d[k] = d[n + k] * (1 - k / fade) + d[k] * (k / fade);
    const loop = ctx.createBuffer(1, n, ctx.sampleRate);
    loop.copyToChannel(d.subarray(0, n), 0);
    return loop;
  }) as [AudioBuffer, AudioBuffer];
}

/** L'écho d'une vallée : un bruit qui s'éteint en une seconde et demie. */
function roomOf(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * 1.6), room = ctx.createBuffer(2, n, ctx.sampleRate);
  for (const side of [0, 1]) {
    const d = room.getChannelData(side);
    let low = 0;
    for (let k = 0; k < n; k++) d[k] = low += ((Math.random() * 2 - 1) * (1 - k / n) ** 3.2 * 0.35 - low) * 0.45;
  }
  return room;
}
