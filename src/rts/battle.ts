import { Rng } from '../core/rng';
import type { Ground } from './field';
import { assign } from './ranks';
import { KINDS, type Kind } from './units';

/** Le combat avance par pas de cinquante millisecondes, quelle que soit la vitesse de l'écran : même départ, mêmes ordres, même bataille. */
export const STEP = 0.05;
const MAX_UNITS = 640;

/** Ce qu'on a demandé à un soldat. */
export enum Order {
  /** Rien : il garde l'endroit, et se défend sans s'éloigner. */
  Guard,
  /** Aller là, sans se battre en route. */
  Move,
  /** Aller là, et se battre contre ce qu'il rencontre. */
  Sweep,
  /** Abattre celui-là. */
  Attack,
  /** Tenir : ne pas bouger d'un pas, frapper qui vient à portée. */
  Hold,
}

/** Le geste en cours. */
export enum Act {
  None,
  /** Il arme son coup de près, puis se remet. */
  Strike,
  Recover,
  /** Il vise, puis recharge. */
  Aim,
  Reload,
  /** À terre un instant, renversé par une charge ou un boulet. */
  Down,
}

export type Command =
  | { kind: 'move' | 'sweep'; ids: number[]; x: number; y: number; facing?: number }
  | { kind: 'attack'; ids: number[]; target: number }
  | { kind: 'hold' | 'stop'; ids: number[] };

/** Ce qui vient de se passer, pour l'image et le son. */
export type News =
  | { kind: 'shot'; id: number; missile: Missile }
  | { kind: 'land'; missile: Missile; hit: 'corps' | 'bouclier' | 'terre' }
  | { kind: 'blow'; id: number; target: number; parried: boolean }
  | { kind: 'charge'; id: number; target: number; stopped: boolean }
  | { kind: 'dead'; id: number };

/** Une flèche, une balle, une pierre ou un boulet : parti d'ici, il tombe là, à cet instant. */
export interface Missile {
  id: number;
  sort: 'fleche' | 'balle' | 'pierre' | 'boulet';
  side: number;
  from: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Départ et arrivée, en secondes de bataille ; hauteur de la courbe au milieu, en cases. */
  t0: number;
  t1: number;
  arc: number;
  damage: number;
  splash: number;
  bounces: number;
  /** Où il s'est planté : dans quelqu'un, ou -1 dans la terre. */
  into: number;
}

/** Vitesse d'un trait (cases par seconde) et hauteur de sa course (part de la distance). */
const FLIGHT = { fleche: [0.95, 0.2], balle: [3.6, 0], pierre: [0.72, 0.42], boulet: [2.1, 0.035] } as const;
const HASH = 0.12;

export class Battle {
  n = 0;
  time = 0;
  readonly kind = new Uint8Array(MAX_UNITS);
  readonly side = new Uint8Array(MAX_UNITS);
  readonly x = new Float32Array(MAX_UNITS);
  readonly y = new Float32Array(MAX_UNITS);
  /** Où il était au pas d'avant : l'image glisse de l'un à l'autre. */
  readonly px = new Float32Array(MAX_UNITS);
  readonly py = new Float32Array(MAX_UNITS);
  readonly vx = new Float32Array(MAX_UNITS);
  readonly vy = new Float32Array(MAX_UNITS);
  /** Où il regarde (0 : l'est, sens des aiguilles d'une montre à l'écran). */
  readonly facing = new Float32Array(MAX_UNITS);
  readonly hp = new Float32Array(MAX_UNITS);
  readonly order = new Uint8Array(MAX_UNITS);
  readonly act = new Uint8Array(MAX_UNITS);
  /** Début et durée du geste en cours. */
  readonly actAt = new Float32Array(MAX_UNITS);
  readonly actFor = new Float32Array(MAX_UNITS);
  readonly target = new Int16Array(MAX_UNITS).fill(-1);
  /** Dernier coup reçu, dernière parade, mort (en secondes ; -1 : jamais). */
  readonly hurtAt = new Float32Array(MAX_UNITS).fill(-9);
  readonly guardAt = new Float32Array(MAX_UNITS).fill(-9);
  readonly diedAt = new Float32Array(MAX_UNITS).fill(-1);
  /** Élan d'un cavalier, 0..1. */
  readonly rush = new Float32Array(MAX_UNITS);
  /** Où l'ordre l'envoie, et où il se tient quand rien ne presse. */
  readonly goalX = new Float32Array(MAX_UNITS);
  readonly goalY = new Float32Array(MAX_UNITS);
  /** Vitesse de marche de sa troupe. */
  private readonly pace = new Float32Array(MAX_UNITS);
  private readonly turn = new Float32Array(MAX_UNITS);
  private readonly still = new Float32Array(MAX_UNITS);
  private readonly stuck = new Float32Array(MAX_UNITS);
  private readonly kickX = new Float32Array(MAX_UNITS);
  private readonly kickY = new Float32Array(MAX_UNITS);
  private readonly wayX = new Float32Array(MAX_UNITS);
  private readonly wayY = new Float32Array(MAX_UNITS);
  /** Combien d'ennemis s'en prennent déjà à lui de près. */
  private readonly crowd = new Uint8Array(MAX_UNITS);
  readonly missiles: Missile[] = [];
  /** Ce qui s'est passé depuis la dernière lecture. */
  news: News[] = [];
  private ticks = 0;
  private shots = 0;
  private readonly rng: Rng;
  private readonly grid = new Map<number, number[]>();
  /** Un seul camp debout : lui. -1 : on se bat encore. -2 : plus personne. */
  winner = -1;
  readonly count: [number, number] = [0, 0];

  constructor(readonly ground: Ground, seed: number) {
    this.rng = new Rng(seed ^ 0x51a7);
  }

  add(kind: number, side: number, x: number, y: number, facing: number): number {
    const i = this.n++;
    if (i >= MAX_UNITS) throw new Error('Trop de soldats');
    this.kind[i] = kind;
    this.side[i] = side;
    this.x[i] = this.px[i] = this.goalX[i] = x;
    this.y[i] = this.py[i] = this.goalY[i] = y;
    this.facing[i] = this.turn[i] = facing;
    this.hp[i] = KINDS[kind].hp;
    this.pace[i] = KINDS[kind].speed;
    this.wayX[i] = NaN;
    this.count[side]++;
    return i;
  }

  /** Range une armée en bataille autour d'un point. */
  deploy(side: number, army: readonly (readonly [number, number])[], x: number, y: number, facing: number): number[] {
    const kinds = army.flatMap(([kind, n]) => new Array<number>(n).fill(kind)), none = new Float32Array(kinds.length);
    return assign(kinds.map((_, k) => k), kinds, none, none, x, y, facing).map((at, k) => this.add(kinds[k], side, ...this.ground.near(...at), facing));
  }

  alive(i: number): boolean {
    return this.diedAt[i] < 0;
  }

  of(i: number): Kind {
    return KINDS[this.kind[i]];
  }

  command(c: Command): void {
    const ids = c.ids.filter((i) => i < this.n && this.alive(i));
    if (!ids.length) return;
    if (c.kind === 'move' || c.kind === 'sweep') {
      let mx = 0, my = 0;
      for (const i of ids) (mx += this.x[i] / ids.length), (my += this.y[i] / ids.length);
      const far = Math.hypot(c.x - mx, c.y - my), facing = c.facing ?? (far > 0.12 ? Math.atan2(c.y - my, c.x - mx) : this.facing[ids[0]]);
      const [gx, gy] = this.ground.near(c.x, c.y), spots = assign(ids, this.kind, this.x, this.y, gx, gy, facing);
      // Une troupe marche au pas du plus lent ; les engins suivent comme ils peuvent.
      const pace = Math.min(...ids.map((i) => (this.of(i).role === 'siege' ? Infinity : this.of(i).speed)));
      ids.forEach((i, k) => {
        this.setOrder(i, c.kind === 'move' ? Order.Move : Order.Sweep, -1);
        [this.goalX[i], this.goalY[i]] = this.ground.near(...spots[k]);
        this.turn[i] = facing;
        this.pace[i] = Math.min(this.of(i).speed, pace);
      });
    } else if (c.kind === 'attack') {
      if (c.target >= this.n || !this.alive(c.target)) return;
      for (const i of ids) if (this.side[i] !== this.side[c.target]) this.setOrder(i, Order.Attack, c.target);
    } else
      for (const i of ids) {
        this.setOrder(i, c.kind === 'hold' ? Order.Hold : Order.Guard, -1);
        this.goalX[i] = this.x[i];
        this.goalY[i] = this.y[i];
        this.turn[i] = this.facing[i];
      }
  }

  private setOrder(i: number, order: Order, target: number): void {
    this.order[i] = order;
    this.target[i] = target;
    this.stuck[i] = 0;
    this.wayX[i] = NaN;
    // On lâche son geste pour obéir, sauf si le coup est déjà parti.
    if (this.act[i] === Act.Strike || this.act[i] === Act.Aim) this.act[i] = Act.None;
  }

  /** Avance d'un pas. */
  step(): void {
    this.time += STEP;
    this.ticks++;
    this.ground.budget = 4;
    this.px.set(this.x);
    this.py.set(this.y);
    this.sort();
    this.crowd.fill(0);
    for (let i = 0; i < this.n; i++) if (this.alive(i) && this.target[i] >= 0 && this.of(i).melee && !this.of(i).shot) this.crowd[this.target[i]]++;
    for (let i = 0; i < this.n; i++) if (this.alive(i)) this.think(i);
    this.fly();
    this.push();
    for (let i = 0; i < this.n; i++) {
      this.vx[i] = (this.x[i] - this.px[i]) / STEP;
      this.vy[i] = (this.y[i] - this.py[i]) / STEP;
    }
    if (this.winner === -1 && (!this.count[0] || !this.count[1])) this.winner = this.count[0] ? 0 : this.count[1] ? 1 : -2;
  }

  private key(x: number, y: number): number {
    return Math.floor(y / HASH) * 4096 + Math.floor(x / HASH);
  }

  private sort(): void {
    for (const l of this.grid.values()) l.length = 0;
    for (let i = 0; i < this.n; i++) {
      if (!this.alive(i)) continue;
      const k = this.key(this.x[i], this.y[i]), l = this.grid.get(k);
      if (l) l.push(i);
      else this.grid.set(k, [i]);
    }
  }

  /** Passe en revue ceux qui sont à moins de `r` (au carreau près). */
  private around(x: number, y: number, r: number, see: (j: number) => void): void {
    const x0 = Math.floor((x - r) / HASH), x1 = Math.floor((x + r) / HASH), y0 = Math.floor((y - r) / HASH), y1 = Math.floor((y + r) / HASH);
    for (let b = y0; b <= y1; b++) for (let a = x0; a <= x1; a++) for (const j of this.grid.get(b * 4096 + a) ?? []) see(j);
  }

  private dist(i: number, j: number): number {
    return Math.hypot(this.x[j] - this.x[i], this.y[j] - this.y[i]);
  }

  /** L'espace entre deux soldats. */
  private gap(i: number, j: number): number {
    return this.dist(i, j) - this.of(i).radius - this.of(j).radius;
  }

  /** L'ennemi à prendre, à moins de `r` : le plus proche, un peu moins si d'autres s'en occupent déjà. */
  private seek(i: number, r: number): number {
    const k = this.of(i), min = k.shot?.min ?? 0;
    let best = -1, bestScore = Infinity;
    this.around(this.x[i], this.y[i], r, (j) => {
      if (this.side[j] === this.side[i]) return;
      const d = this.dist(i, j);
      if (d > r || (!k.melee && d < min)) return;
      let score = d + (k.shot ? 0 : Math.max(0, this.crowd[j] - (this.target[i] === j ? 1 : 0) - 1) * 0.035);
      // Un engin vise la foule, pas le premier venu ; un cavalier préfère les tireurs, et laisse les lances tranquilles.
      if (k.shot?.splash) score -= 0.03 * Math.min(12, this.near(j, k.shot.splash));
      else if (k.role === 'cheval') score *= this.of(j).braces ? 1.35 : this.of(j).role === 'tir' ? 0.75 : 1;
      if (score < bestScore) (bestScore = score), (best = j);
    });
    return best;
  }

  /** Combien des siens se tiennent à moins de `r` de lui. */
  near(i: number, r: number): number {
    let n = 0;
    this.around(this.x[i], this.y[i], r, (j) => void (this.side[j] === this.side[i] && this.dist(i, j) < r && n++));
    return n;
  }

  private begin(i: number, act: Act, long: number): void {
    this.act[i] = act;
    this.actAt[i] = this.time;
    this.actFor[i] = long;
  }

  private think(i: number): void {
    const k = this.of(i), order = this.order[i] as Order;
    let target = this.target[i];
    if (target >= 0 && !this.alive(target)) {
      target = this.target[i] = -1;
      // Celui qu'on visait est tombé : on finit le travail autour de lui, puis on reste là.
      if (order === Order.Attack) (this.order[i] = Order.Sweep), (this.goalX[i] = this.x[i]), (this.goalY[i] = this.y[i]), (this.turn[i] = this.facing[i]), (this.pace[i] = k.speed);
    }
    if (this.act[i] !== Act.None && this.time - this.actAt[i] >= this.actFor[i] - 1e-6) this.finish(i, k);
    const act = this.act[i] as Act;
    if (act === Act.Down) return this.halt(i);

    // Qui affronter ? On regarde autour de soi quatre fois par seconde, chacun son tour.
    if (order !== Order.Move && order !== Order.Attack && (this.ticks + i) % 5 === 0 && act !== Act.Strike && act !== Act.Aim) {
      const reach = order === Order.Hold ? Math.max(k.shot?.range ?? 0, k.melee ? k.melee.reach + 0.07 : 0) : k.sight;
      const seen = this.seek(i, Math.min(reach, Math.max(k.sight, k.shot?.range ?? 0)));
      // On garde le sien tant que l'autre n'est pas nettement plus près : sinon, on court de l'un à l'autre.
      if (seen >= 0 && (target < 0 || target === seen || this.dist(i, seen) < this.dist(i, target) * 0.7)) target = seen;
      else if (seen < 0) target = -1;
      // Celui qui garde un endroit ne se laisse pas entraîner au loin.
      if (target >= 0 && order === Order.Guard && !k.shot && Math.hypot(this.x[target] - this.goalX[i], this.y[target] - this.goalY[i]) > k.sight * 1.35) target = -1;
      this.target[i] = target;
    }
    if (target >= 0) {
      if (act === Act.Strike || act === Act.Aim) return this.face(i, this.x[target], this.y[target], 0.35), this.halt(i);
      if (this.fight(i, target, k, order)) return;
    }
    this.march(i, k, order);
  }

  /** Se battre contre lui : vrai si c'est fait (ou en cours), faux s'il faut plutôt suivre l'ordre. */
  private fight(i: number, j: number, k: Kind, order: Order): boolean {
    const gap = this.gap(i, j), d = this.dist(i, j), ready = this.act[i] === Act.None, { shot, melee } = k;
    if (shot && d <= shot.range && d >= shot.min) {
      this.face(i, this.x[j], this.y[j], 0.25);
      if (ready) this.begin(i, Act.Aim, shot.windup * this.rng.range(0.9, 1.12));
      this.halt(i);
      return true;
    }
    if (melee && gap <= melee.reach && (!shot || d < shot.min)) {
      this.face(i, this.x[j], this.y[j], 0.4);
      if (k.charge && this.rush[i] > 0.45) this.crash(i, j, k);
      if (ready && this.act[i] === Act.None) this.begin(i, Act.Strike, melee.windup * this.rng.range(0.92, 1.12));
      this.halt(i);
      return true;
    }
    if (order === Order.Hold || (shot && d < shot.min && !melee)) {
      if (order === Order.Attack) return this.halt(i), true;
      return false;
    }
    // Trop loin : on y va. Un tireur s'arrête dès qu'il est à portée, et s'il doit garder un endroit, il y reste.
    if (shot && order === Order.Guard) return false;
    this.go(i, this.x[j], this.y[j], k.speed);
    return true;
  }

  private finish(i: number, k: Kind): void {
    const act = this.act[i], j = this.target[i];
    this.act[i] = Act.None;
    if (act === Act.Strike) {
      if (j >= 0 && this.alive(j) && this.gap(i, j) < k.melee!.reach * 1.4 + 0.012) this.blow(i, j, k);
      this.begin(i, Act.Recover, k.melee!.rest * this.rng.range(0.88, 1.15));
    } else if (act === Act.Aim) {
      if (j >= 0 && this.alive(j)) this.shoot(i, j, k);
      this.begin(i, Act.Reload, k.shot!.rest * this.rng.range(0.9, 1.12));
    }
  }

  private blow(i: number, j: number, k: Kind): void {
    const foe = this.of(j), parried = this.act[j] !== Act.Down && this.ahead(j, i) && this.rng.chance(foe.parry);
    this.news.push({ kind: 'blow', id: i, target: j, parried });
    if (parried) return void (this.guardAt[j] = this.time);
    this.wound(j, Math.max(1, k.melee!.damage * (k.bonus[foe.role] ?? 1) * this.rng.range(0.8, 1.2) - foe.armour[0]), i);
  }

  /** La charge : le choc renverse, sauf contre une pointe qui l'attendait. */
  private crash(i: number, j: number, k: Kind): void {
    const foe = this.of(j), rush = this.rush[i], ux = (this.x[j] - this.x[i]) || 1e-6, uy = this.y[j] - this.y[i], l = Math.hypot(ux, uy);
    const stopped = foe.braces && this.still[j] > 0.35 && this.act[j] !== Act.Down && this.ahead(j, i);
    this.rush[i] = 0;
    this.news.push({ kind: 'charge', id: i, target: j, stopped });
    if (stopped) {
      this.guardAt[j] = this.time;
      this.kickX[i] = (-ux / l) * 0.22;
      this.kickY[i] = (-uy / l) * 0.22;
      this.begin(i, Act.Recover, 0.9);
      this.wound(i, 30 * rush, j);
      return;
    }
    // Il bouscule aussi ceux qui se tiennent juste derrière.
    this.around(this.x[j], this.y[j], 0.045, (o) => {
      if (this.side[o] === this.side[i] || this.of(o).role === 'siege' || this.dist(j, o) > 0.045) return;
      const force = o === j ? 1 : 0.4;
      this.kickX[o] = (ux / l) * 0.34 * rush * force;
      this.kickY[o] = (uy / l) * 0.34 * rush * force;
      if (o === j && this.of(o).role !== 'cheval') this.begin(o, Act.Down, 0.95);
      this.wound(o, Math.max(1, k.charge * rush * force * (k.bonus[this.of(o).role] ?? 1) - this.of(o).armour[0]), i);
    });
  }

  private shoot(i: number, j: number, k: Kind): void {
    const s = k.shot!, d = this.dist(i, j), [speed, arc] = FLIGHT[s.missile], long = Math.max(0.05, d / speed), rng = this.rng;
    // On vise où il sera, et l'on se trompe d'autant plus qu'il est loin.
    const off = d * s.spread * Math.sqrt(-2 * Math.log(1 - rng.next() * 0.999)), a = rng.next() * Math.PI * 2;
    const x1 = this.x[j] + this.vx[j] * long * 0.85 + Math.cos(a) * off, y1 = this.y[j] + this.vy[j] * long * 0.85 + Math.sin(a) * off;
    const tip = k.radius + 0.012, u = this.facing[i], x0 = this.x[i] + Math.cos(u) * tip, y0 = this.y[i] + Math.sin(u) * tip;
    this.throw({ sort: s.missile, side: this.side[i], from: i, x0, y0, x1, y1, t0: this.time, t1: this.time + long, arc: d * arc, damage: s.damage * rng.range(0.85, 1.15), splash: s.splash, bounces: s.missile === 'boulet' ? 2 : 0 });
    this.news.push({ kind: 'shot', id: i, missile: this.missiles[this.missiles.length - 1] });
  }

  private throw(m: Omit<Missile, 'id' | 'into'>): void {
    this.missiles.push({ ...m, id: this.shots++, into: -1 });
  }

  private fly(): void {
    for (const m of [...this.missiles]) if (m.t1 <= this.time) this.land(m);
    for (let k = this.missiles.length - 1; k >= 0; k--) if (this.missiles[k].t1 <= this.time) this.missiles.splice(k, 1);
  }

  /** Il touche terre, ou quelqu'un. */
  private land(m: Missile): void {
    const k = this.of(m.from);
    if (m.splash) {
      const ux = m.x1 - m.x0, uy = m.y1 - m.y0, l = Math.hypot(ux, uy) || 1;
      let any = false;
      this.around(m.x1, m.y1, m.splash + 0.05, (j) => {
        if (this.side[j] === m.side) return;
        const d = Math.max(0, Math.hypot(this.x[j] - m.x1, this.y[j] - m.y1) - this.of(j).radius);
        if (d > m.splash) return;
        any = true;
        const part = 1 - 0.65 * (d / m.splash);
        if (this.of(j).role !== 'siege') {
          this.kickX[j] = (ux / l) * 0.2 * part + (this.x[j] - m.x1) * 2;
          this.kickY[j] = (uy / l) * 0.2 * part + (this.y[j] - m.y1) * 2;
          if (part > 0.6 && this.of(j).role !== 'cheval') this.begin(j, Act.Down, 1.1);
        }
        this.wound(j, Math.max(1, m.damage * part * (k.bonus[this.of(j).role] ?? 1) - this.of(j).armour[1]), m.from);
      });
      this.news.push({ kind: 'land', missile: m, hit: any ? 'corps' : 'terre' });
      if (m.bounces > 0) {
        // Un boulet ne s'arrête pas à la première rangée : il rebondit, de moins en moins loin.
        const on = 0.05 + 0.1 * m.bounces;
        this.throw({ ...m, x0: m.x1, y0: m.y1, x1: m.x1 + (ux / l) * on, y1: m.y1 + (uy / l) * on, t0: this.time, t1: this.time + on / 1.3, arc: on * 0.13, damage: m.damage * 0.72, bounces: m.bounces - 1 });
      }
      return;
    }
    let best = -1, bestD = Infinity;
    this.around(m.x1, m.y1, 0.04, (j) => {
      if (this.side[j] === m.side) return;
      const d = Math.hypot(this.x[j] - m.x1, this.y[j] - m.y1) - this.of(j).radius;
      if (d < 0.008 && d < bestD) (bestD = d), (best = j);
    });
    if (best < 0) return void this.news.push({ kind: 'land', missile: m, hit: 'terre' });
    const foe = this.of(best);
    m.into = best;
    if (m.sort === 'fleche' && this.act[best] !== Act.Down && this.ahead(best, m.from) && this.rng.chance(foe.block)) {
      this.guardAt[best] = this.time;
      this.news.push({ kind: 'land', missile: m, hit: 'bouclier' });
      return;
    }
    this.news.push({ kind: 'land', missile: m, hit: 'corps' });
    this.wound(best, Math.max(1, m.damage * (k.bonus[foe.role] ?? 1) - foe.armour[1]), m.from);
  }

  /** Voit-il venir celui-là ? */
  private ahead(i: number, j: number): boolean {
    return Math.cos(this.facing[i] - Math.atan2(this.y[j] - this.y[i], this.x[j] - this.x[i])) > 0.2;
  }

  private wound(i: number, damage: number, by: number): void {
    if (!this.alive(i)) return;
    this.hp[i] -= damage;
    this.hurtAt[i] = this.time;
    if (this.hp[i] <= 0) {
      this.hp[i] = 0;
      this.diedAt[i] = this.time;
      this.act[i] = Act.None;
      this.count[this.side[i]]--;
      this.news.push({ kind: 'dead', id: i });
      return;
    }
    // Pris sous le feu sans rien faire : on va chercher le tireur s'il n'est pas trop loin, et les voisins suivent.
    if (this.order[i] !== Order.Guard || this.target[i] >= 0 || !this.alive(by) || this.dist(i, by) > 0.8) return;
    this.around(this.x[i], this.y[i], 0.12, (j) => {
      if (this.side[j] !== this.side[i] || this.order[j] !== Order.Guard || this.target[j] >= 0 || this.of(j).role === 'siege') return;
      this.command({ kind: 'attack', ids: [j], target: by });
    });
  }

  /** Suivre l'ordre reçu. */
  private march(i: number, k: Kind, order: Order): void {
    if (order === Order.Hold || order === Order.Attack) return this.rest(i);
    const dx = this.goalX[i] - this.x[i], dy = this.goalY[i] - this.y[i], d = Math.hypot(dx, dy);
    if (order === Order.Guard) {
      // Il revient à sa place s'il s'en est écarté.
      if (d > 0.07 || (d > 0.012 && this.still[i] < 0.05)) return this.go(i, this.goalX[i], this.goalY[i], k.speed * 0.8);
      return this.rest(i);
    }
    // Arrivé, ou si près et si serré qu'il vaut mieux s'arrêter là.
    this.stuck[i] = Math.hypot(this.vx[i], this.vy[i]) < this.pace[i] * 0.25 ? this.stuck[i] + STEP : Math.max(0, this.stuck[i] - STEP);
    if (d < 0.008 || (d < 0.16 && this.stuck[i] > 0.7) || this.stuck[i] > 6) {
      this.order[i] = Order.Guard;
      if (d > 0.03) (this.goalX[i] = this.x[i]), (this.goalY[i] = this.y[i]);
      return this.rest(i);
    }
    this.go(i, this.goalX[i], this.goalY[i], this.pace[i]);
  }

  private rest(i: number): void {
    const u = this.turn[i];
    this.face(i, this.x[i] + Math.cos(u), this.y[i] + Math.sin(u), 0.12);
    this.halt(i);
  }

  private halt(i: number): void {
    this.still[i] += STEP;
    this.rush[i] = Math.max(0, this.rush[i] - STEP * 2);
  }

  private face(i: number, x: number, y: number, quick: number): void {
    const a = Math.atan2(y - this.y[i], x - this.x[i]) - this.facing[i];
    this.facing[i] += Math.atan2(Math.sin(a), Math.cos(a)) * quick;
  }

  /** Un pas vers là, en contournant l'eau et les bois. */
  private go(i: number, gx: number, gy: number, speed: number): void {
    if ((this.ticks + i) % 5 === 0 || Number.isNaN(this.wayX[i])) {
      const way = this.ground.clear(this.x[i], this.y[i], gx, gy) ? null : this.ground.toward(this.x[i], this.y[i], gx, gy);
      if (way !== undefined || Number.isNaN(this.wayX[i])) {
        this.wayX[i] = way ? way[0] : Infinity;
        this.wayY[i] = way ? way[1] : Infinity;
      }
    }
    const tx = this.wayX[i] === Infinity ? gx : this.wayX[i], ty = this.wayY[i] === Infinity ? gy : this.wayY[i];
    const dx = tx - this.x[i], dy = ty - this.y[i], d = Math.hypot(dx, dy);
    if (d < 1e-5) return this.halt(i);
    // On ralentit pour se retourner, et l'on ne tire pas en marchant.
    const turn = Math.cos(Math.atan2(dy, dx) - this.facing[i]), step = Math.min(d, speed * STEP * (0.45 + 0.55 * Math.max(0, turn)) * (this.act[i] === Act.Recover ? 0.55 : 1));
    this.face(i, tx, ty, 0.28);
    this.x[i] += (dx / d) * step;
    this.y[i] += (dy / d) * step;
    this.still[i] = 0;
    const k = this.of(i);
    if (k.charge) this.rush[i] = speed > k.speed * 0.9 && turn > 0.7 ? Math.min(1, this.rush[i] + STEP * 0.9) : Math.max(0, this.rush[i] - STEP);
  }

  /** On ne se marche pas dessus, et l'on ne passe ni dans l'eau ni à travers bois. */
  private push(): void {
    const { x, y, n } = this;
    for (let i = 0; i < n; i++) {
      if (this.kickX[i] || this.kickY[i]) {
        x[i] += this.kickX[i] * STEP;
        y[i] += this.kickY[i] * STEP;
        this.kickX[i] *= 0.8;
        this.kickY[i] *= 0.8;
        if (Math.hypot(this.kickX[i], this.kickY[i]) < 0.004) this.kickX[i] = this.kickY[i] = 0;
      }
    }
    this.sort();
    for (let i = 0; i < n; i++) {
      if (!this.alive(i)) continue;
      const k = this.of(i);
      this.around(x[i], y[i], k.radius + 0.055, (j) => {
        if (j <= i) return;
        const o = this.of(j), want = k.radius + o.radius + (this.side[i] === this.side[j] ? 0.002 : 0);
        let dx = x[j] - x[i], dy = y[j] - y[i], d = Math.hypot(dx, dy);
        if (d >= want) return;
        if (d < 1e-5) (dx = (i % 2 ? 1 : -1) * 1e-3), (dy = ((j % 3) - 1) * 1e-3), (d = Math.hypot(dx, dy));
        // Le plus lourd cède le moins ; qui tient sa place ne s'écarte pas pour un ami.
        const wi = k.mass * (this.order[i] === Order.Hold ? 4 : 1), wj = o.mass * (this.order[j] === Order.Hold ? 4 : 1), over = ((want - d) / d) * 0.55;
        x[i] -= dx * over * (wj / (wi + wj));
        y[i] -= dy * over * (wj / (wi + wj));
        x[j] += dx * over * (wi / (wi + wj));
        y[j] += dy * over * (wi / (wi + wj));
      });
    }
    for (let i = 0; i < n; i++) {
      if (!this.alive(i) || this.ground.free(x[i], y[i])) continue;
      // On glisse le long de la rive.
      if (this.ground.free(x[i], this.py[i])) y[i] = this.py[i];
      else if (this.ground.free(this.px[i], y[i])) x[i] = this.px[i];
      else if (this.ground.free(this.px[i], this.py[i])) (x[i] = this.px[i]), (y[i] = this.py[i]);
      else [x[i], y[i]] = this.ground.near(x[i], y[i]);
    }
  }
}
