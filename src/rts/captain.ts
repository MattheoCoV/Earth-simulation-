import { Order, type Battle } from './battle';
import type { Role } from './units';

/** Comment se conduit l'adversaire : il attend qu'on vienne, ou il marche sur vous. */
export type Temper = 'attend' | 'attaque';

/**
 * Le capitaine d'en face. Il donne les mêmes ordres que le joueur, rien de plus : la ligne devant, les tireurs à portée,
 * et la cavalerie gardée en réserve jusqu'à ce que les lignes se tiennent, puis lancée sur les tireurs ou les engins.
 * (Un vrai adversaire, avec sa ville et ses plans, viendra à l'étape 4.)
 */
export class Captain {
  private nextAt = 0.5;
  private roused = false;
  private closed = false;
  private meltAt = -1;
  private horseTarget = -1;

  constructor(private readonly battle: Battle, private readonly side: 0 | 1, temper: Temper) {
    this.roused = temper === 'attaque';
  }

  private mine(...roles: Role[]): number[] {
    const b = this.battle, out: number[] = [];
    for (let i = 0; i < b.n; i++) if (b.side[i] === this.side && b.alive(i) && roles.includes(b.of(i).role)) out.push(i);
    return out;
  }

  private foes(...roles: Role[]): number[] {
    const b = this.battle, out: number[] = [];
    for (let i = 0; i < b.n; i++) if (b.side[i] !== this.side && b.alive(i) && (!roles.length || roles.includes(b.of(i).role))) out.push(i);
    return out;
  }

  private middle(ids: number[]): [number, number] {
    const b = this.battle;
    let x = 0, y = 0;
    for (const i of ids) (x += b.x[i] / ids.length), (y += b.y[i] / ids.length);
    return [x, y];
  }

  /** Distance du plus proche ennemi, et lequel. */
  private closest(x: number, y: number, list: number[]): [number, number] {
    const b = this.battle;
    let best = -1, d = Infinity;
    for (const j of list) {
      const e = Math.hypot(b.x[j] - x, b.y[j] - y);
      if (e < d) (d = e), (best = j);
    }
    return [d, best];
  }

  /** À appeler après chaque pas de la bataille. */
  update(): void {
    const b = this.battle;
    if (b.time < this.nextAt || b.winner !== -1) return;
    this.nextAt = b.time + 1;
    const all = this.mine('ligne', 'tir', 'cheval', 'siege'), foes = this.foes();
    if (!all.length || !foes.length) return;
    const foot = this.mine('ligne', 'tir'), horse = this.mine('cheval'), body = foot.length ? foot : all;
    const [mx, my] = this.middle(body), [gap, near] = this.closest(mx, my, foes);
    if (!this.roused) {
      // Il attend, mais ne se laisse pas cribler sans bouger.
      const hurt = all.some((i) => b.time - b.hurtAt[i] < 1.5);
      if (gap > 0.72 && !hurt) return;
      this.roused = true;
    }
    if (!this.closed) {
      if (gap > 0.85) {
        // L'approche, en ordre de bataille, un bond à la fois.
        const idle = all.filter((i) => b.of(i).role !== 'siege' && b.order[i] !== Order.Guard).length < all.length * 0.35;
        if (!idle) return;
        const a = Math.atan2(b.y[near] - my, b.x[near] - mx), on = Math.min(0.6, gap - 0.7), marching = all.filter((i) => b.of(i).role !== 'siege');
        if (marching.length) b.command({ kind: 'sweep', ids: marching, x: mx + Math.cos(a) * on, y: my + Math.sin(a) * on, facing: a });
        this.guns(foes);
        return;
      }
      this.closed = true;
    }
    // Les lignes au contact : chacun cherche le sien.
    const [fx, fy] = this.middle(foes);
    const free = foot.filter((i) => b.order[i] === Order.Guard && b.target[i] < 0);
    if (free.length) {
      const [cx, cy] = this.middle(free), [, j] = this.closest(cx, cy, foes);
      b.command({ kind: 'sweep', ids: free, x: (b.x[j] * 2 + fx) / 3, y: (b.y[j] * 2 + fy) / 3 });
    }
    this.guns(foes);
    if (!horse.length) return;
    // La cavalerie part quelques secondes après le premier choc, par le côté le plus libre.
    const engaged = this.mine('ligne').filter((i) => b.target[i] >= 0).length;
    if (this.meltAt < 0 && (engaged > 3 || !foot.length || horse.some((i) => b.time - b.hurtAt[i] < 2))) this.meltAt = b.time + (foot.length ? 3.5 : 0);
    if (this.meltAt < 0 || b.time < this.meltAt) return;
    const soft = this.foes('siege', 'tir'), prey = soft.length ? soft : foes, [hx, hy] = this.middle(horse);
    if (this.horseTarget < 0 || !b.alive(this.horseTarget)) this.horseTarget = this.closest(hx, hy, prey)[1];
    const ready = horse.filter((i) => b.order[i] !== Order.Attack && (b.target[i] < 0 || soft.length > 0) && b.act[i] === 0);
    if (ready.length) b.command({ kind: 'attack', ids: ready, target: this.horseTarget });
  }

  /** Les engins avancent jusqu'à portée, et tirent d'eux-mêmes. */
  private guns(foes: number[]): void {
    const b = this.battle;
    for (const i of this.mine('siege')) {
      if (b.order[i] !== Order.Guard || b.target[i] >= 0) continue;
      const [d, j] = this.closest(b.x[i], b.y[i], foes), range = b.of(i).shot!.range;
      if (d <= range * 0.95) continue;
      const a = Math.atan2(b.y[j] - b.y[i], b.x[j] - b.x[i]), on = Math.min(0.4, d - range * 0.9);
      b.command({ kind: 'sweep', ids: [i], x: b.x[i] + Math.cos(a) * on, y: b.y[i] + Math.sin(a) * on });
    }
  }
}
