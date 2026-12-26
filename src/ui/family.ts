import type { HouseNode, HouseView } from '../society/house';
import type { TribeView } from '../agents/people';
import { TICKS_PER_YEAR } from '../core/time';
import { dateLabel, escapeHtml } from './chronicle';
import { icon, iconPath } from './icons';
import { portrait } from './portrait';

/** Largeur d'un nom dans l'arbre, et hauteur d'une génération, en pixels. */
const WIDE = 94, TALL = 122, FACE = 46;

export interface Spot {
  x: number;
  y: number;
}
/** Où placer chacun : les enfants côte à côte, un parent au-dessus du milieu des siens. */
export function layout(tree: Pick<HouseNode, 'up'>[]): { spots: Spot[]; w: number; h: number } {
  const kids: number[][] = tree.map(() => []), spots: Spot[] = tree.map(() => ({ x: 0, y: 0 }));
  let root = 0, leaf = 0, deep = 0;
  tree.forEach((n, i) => (n.up < 0 ? (root = i) : kids[n.up].push(i)));
  const place = (i: number, depth: number): number => {
    deep = Math.max(deep, depth);
    spots[i].y = depth;
    const xs = kids[i].map((k) => place(k, depth + 1));
    return (spots[i].x = xs.length ? (xs[0] + xs[xs.length - 1]) / 2 : leaf++);
  };
  if (tree.length) place(root, 0);
  return { spots, w: Math.max(1, leaf), h: deep + 1 };
}

const years = (n: number) => `${n} an${n > 1 ? 's' : ''}`;
const yearOf = (tick: number) => Math.floor(tick / TICKS_PER_YEAR) + 1;

/** L'arbre d'une famille que l'on suit, de l'ancêtre aux derniers nés, et ce qui leur arrive. */
export class FamilyPanel {
  view: HouseView | null = null;
  /** La caméra passe d'une génération à l'autre avec eux. */
  tracking = false;
  onSee: ((id: number) => void) | null = null;
  onTrack: ((on: boolean) => void) | null = null;
  onDrop: (() => void) | null = null;
  /** Pas de famille encore : en choisir une. */
  onPick: (() => void) | null = null;
  private html = '';
  private drawn = 0;
  private shape = '';
  /** Quand on a fait glisser l'arbre soi-même : on ne le ramène pas tout de suite. */
  private moved = -1e9;

  constructor(private readonly panel: HTMLElement, private readonly held: () => boolean) {
    panel.addEventListener('pointerdown', (e) => (e.target as HTMLElement).closest('.wood') && (this.moved = performance.now()));
    panel.addEventListener('wheel', (e) => (e.target as HTMLElement).closest('.wood') && (this.moved = performance.now()), { passive: true });
    panel.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      if (el.closest('.close')) this.panel.hidden = true;
      const id = el.closest<HTMLElement>('[data-kin]')?.dataset.kin, go = el.closest<HTMLElement>('[data-do]')?.dataset.do;
      if (id !== undefined && this.view?.living.includes(Number(id))) this.onSee?.(Number(id));
      if (go === 'track') this.onTrack?.(!this.tracking);
      if (go === 'drop') this.onDrop?.();
      if (go === 'pick') this.onPick?.();
    });
  }

  toggle(open = this.panel.hidden): void {
    this.panel.hidden = !open;
    this.shape = '';
    this.moved = -1e9;
    if (open) this.render(true);
  }

  update(v: HouseView | null, tribes: TribeView[]): void {
    this.view = v;
    this.tribes = tribes;
    this.render();
  }
  private tribes: TribeView[] = [];

  render(force = false): void {
    const now = performance.now();
    if (this.panel.hidden || (!force && (this.held() || now - this.drawn < 900))) return;
    this.drawn = now;
    const html = this.view ? this.page(this.view) : EMPTY;
    if (html !== this.html || force) {
      const wood = this.panel.querySelector('.wood'), left = wood?.scrollLeft ?? 0, top = this.panel.scrollTop, y = wood?.scrollTop ?? 0;
      this.panel.innerHTML = this.html = html;
      this.panel.scrollTop = top;
      this.panel.querySelector('.wood')?.scrollTo(left, y);
    }
    // Une autre tête, ou un arbre qui a grandi : il glisse jusqu'à celui que l'on suit.
    const shape = this.view ? `${this.view.root}/${this.view.head}/${this.view.tree.length}` : '';
    if (this.view && shape !== this.shape && now - this.moved > 8000) {
      this.shape = shape;
      const wood = this.panel.querySelector<HTMLElement>('.wood'), me = wood?.querySelector<HTMLElement>('.kin.head');
      if (wood && me) wood.scrollTo(me.offsetLeft - wood.clientWidth / 2 + WIDE / 2, me.offsetTop - wood.clientHeight / 2 + TALL / 2);
    }
  }

  private page(v: HouseView): string {
    const { spots, w, h } = layout(v.tree), name = escapeHtml(v.name);
    const at = (s: Spot) => [s.x * WIDE + WIDE / 2, s.y * TALL];
    const lines = v.tree.map((n, i) => {
      if (n.up < 0) return '';
      const [x, y] = at(spots[i]), [px, py] = at(spots[n.up]), mid = y - 12;
      return `<path d="M${px} ${py + TALL - 22}V${mid}H${x}V${y}"${n.alive ? ' class="on"' : ''}/>`;
    });
    const card = (n: HouseNode, i: number) => {
      const t = this.tribes[n.tribe], [x, y] = at(spots[i]);
      const when = n.alive ? (n.age < 1 ? 'vient de naître' : years(Math.floor(n.age))) : `† ${n.born > 0 ? `an ${yearOf(n.born)} à ${yearOf(n.born + n.age * TICKS_PER_YEAR)}` : years(Math.floor(n.age))}`;
      return `<button class="kin${n.alive ? '' : ' gone'}${n.id === v.head ? ' head' : ''}" data-kin="${n.id}" style="left:${x - WIDE / 2}px;top:${y}px"${n.alive ? '' : ' disabled'} title="${escapeHtml(n.name)}${n.mate ? `, avec ${escapeHtml(n.mate)}` : ''}">
        ${portrait({ id: n.id, tribe: n.tribe, color: t?.color ?? [120, 110, 100], male: n.male, age: n.age, leader: n.note === 'crown', era: t?.modern.open && n.alive ? t.ageRank : 0 }, FACE)}
        ${n.note ? `<i class="note">${icon(n.note, 13)}</i>` : ''}${n.more ? `<i class="more">+${n.more}</i>` : ''}
        <b>${escapeHtml(n.name)}</b><span>${when}</span></button>`;
    };
    const news = v.news.slice().reverse().slice(0, 14);
    return `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>La famille de ${name}</h2>
      <p class="sub">${v.living.length ? `${v.living.length} vivant${v.living.length > 1 ? 's' : ''} sur ${v.born}, ${v.generations} génération${v.generations > 1 ? 's' : ''}${v.tribes > 1 ? `, dans ${v.tribes} tribus` : ''}.` : `Ils ont été ${v.born}. Il n’en reste plus.`}</p>
      <div class="row">${v.head >= 0 ? `<button data-do="track" aria-pressed="${this.tracking}">${icon('locate', 16)}${this.tracking ? `Suivie par la caméra` : 'Suivre avec la caméra'}</button>` : ''}<button data-do="drop">${v.head >= 0 ? 'Ne plus suivre' : 'Refermer cette histoire'}</button></div>
      <div class="wood"><div class="inner" style="width:${w * WIDE}px;height:${h * TALL}px"><svg width="${w * WIDE}" height="${h * TALL}" aria-hidden="true">${lines.join('')}</svg>${v.tree.map(card).join('')}</div></div>
      ${news.length ? `<h3>Ce qui leur arrive</h3><ul class="news">${news.map((n) => `<li>${icon(n.icon, 17)}<p><time>${dateLabel(n.tick)}</time>${escapeHtml(n.text)}</p></li>`).join('')}</ul>` : '<p class="sub">Naissances, unions, départs à la guerre : ce qui leur arrive s’écrira ici.</p>'}`;
  }
}

const EMPTY = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Suivre une famille</h2>
  <p class="sub">Une famille, de ses ancêtres à ses arrière-petits-enfants. Quand celui que l’on suit meurt, la caméra passe à l’un des siens.</p>
  <p class="sub">Touche un habitant, puis « Suivre sa famille ». Ou laisse le hasard choisir :</p>
  <div class="row"><button data-do="pick">${icon('heart', 16)}Une famille au hasard</button></div>`;

type Project = (x: number, y: number) => [number, number] | null;
let heart: Path2D | null = null;
/** Un petit cœur au-dessus de chacun des siens, plus grand pour celui que l'on suit. */
export function drawKin(ctx: CanvasRenderingContext2D, project: Project, zoom: number, v: HouseView, ids: ArrayLike<number>, xs: ArrayLike<number>, ys: ArrayLike<number>): void {
  if (!v.living.length || zoom < 14) return;
  heart ??= iconPath('heart');
  const kin = new Set(v.living), lift = Math.min(34, 6 + zoom * 0.09);
  ctx.save();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(20, 17, 13, 0.75)';
  for (let k = 0; k < ids.length; k++) {
    if (!kin.has(ids[k])) continue;
    const at = project(xs[k], ys[k]);
    if (!at) continue;
    const s = (ids[k] === v.head ? 0.78 : 0.5) * Math.min(1, 0.55 + zoom / 260);
    ctx.save();
    ctx.translate(at[0] - 12 * s, at[1] - lift - 24 * s);
    ctx.scale(s, s);
    ctx.stroke(heart);
    ctx.fillStyle = ids[k] === v.head ? '#e2a64b' : '#e88a78';
    ctx.fill(heart);
    ctx.restore();
  }
  ctx.restore();
}
