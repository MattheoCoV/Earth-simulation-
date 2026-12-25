import type { TribeView } from '../agents/people';
import type { Stuff } from '../modern/ids';
import { STUFF } from '../modern/stuff';
import { GOODS, GOOD_LIST, type Good } from '../society/goods';
import type { Camera } from './camera';
import type { Project } from './politics';

/**
 * La carte « Produits » : le chemin de l'ambre, du vin ou de l'ivoire, de marché en marché.
 * Chaque trait relie le village qui a vendu à celui qui a acheté. Suivis bout à bout, ils montrent la route entière,
 * que personne n'a jamais faite d'un bout à l'autre (voir society/goods.ts).
 */
/** Ce qui se vend : les belles choses d'autrefois, puis ce qui sort des usines. */
export type Ware = Good | Stuff;
export const GOOD_COLOR: Record<Ware, [number, number, number]> = {
  étoffe: [196, 150, 214],
  bière: [214, 178, 96],
  vin: [186, 62, 104],
  huile: [168, 190, 72],
  encens: [240, 238, 224],
  ivoire: [228, 206, 160],
  plumes: [64, 200, 150],
  tapis: [228, 104, 72],
  miel: [246, 190, 52],
  ambre: [240, 134, 34],
  fourrures: [156, 116, 84],
  lapis: [82, 128, 238],
  charbon: [104, 100, 106], petrole: [146, 92, 162], uranium: [172, 214, 74], fibres: [226, 220, 196], drap: [206, 122, 160], fonte: [128, 112, 104], acier: [150, 172, 190],
  machines: [204, 164, 84], gaz: [130, 206, 214], ciment: [186, 182, 172], conserves: [214, 92, 72], engrais: [142, 174, 82], remedes: [240, 128, 132], armes: [160, 60, 52],
  carburant: [236, 154, 60], plastique: [92, 196, 226], automobiles: [226, 72, 72], appareils: [120, 156, 226], avions: [208, 218, 230], puces: [72, 190, 132], ordinateurs: [96, 214, 190],
};
/** On en fait un peu partout : sur la carte entière, leurs chemins restent discrets. */
const COMMON: Good[] = ['étoffe', 'bière'];

const bare = (the: string) => the.replace(/^(le |la |les |l’)/, '').replace(/ et (le |la |les |l’)/, ' et ');
export const GOOD_NAMES = { ...Object.fromEntries(GOOD_LIST.map((g) => [g, bare(GOODS[g].the)])), ...Object.fromEntries((Object.keys(STUFF) as Stuff[]).map((s) => [s, bare(STUFF[s].the)])) } as Record<Ware, string>;
/** Ce qu'une ville moderne fait venir d'ailleurs, et de chez qui. */
export const imports = (t: TribeView) => Object.entries(t.modern?.from ?? {}) as [Stuff, number][];

export interface Leg {
  good: Ware;
  from: TribeView;
  to: TribeView;
}

/** Les bouts de route à dessiner. Avec une tribu choisie, seulement ce qui arrive chez elle ou vient de chez elle, sur tout son chemin. */
export function legs(tribes: TribeView[], focus: number): Leg[] {
  const out: Leg[] = [];
  for (const to of tribes) {
    if (!to.population) continue;
    for (const b of to.goods.bought) {
      const from = tribes[b.via] ?? tribes[b.from];
      if (!from || from === to || !from.population) continue;
      if (focus >= 0 && to.id !== focus && b.from !== focus) continue;
      out.push({ good: b.good, from, to });
    }
    for (const [good, id] of imports(to)) {
      const from = tribes[id];
      if (from?.population && from !== to && (focus < 0 || to.id === focus || id === focus)) out.push({ good, from, to });
    }
  }
  if (focus < 0 || !tribes[focus]) return out;
  // Ce qui arrive ici est passé par d'autres marchés : on remonte la route.
  for (const b of tribes[focus].goods.bought) {
    let at = tribes[b.via];
    for (let k = 0; k < 12 && at && at.id !== b.from; k++) {
      const buy = at.goods.bought.find((x) => x.good === b.good), seller = buy && tribes[buy.via];
      if (!seller?.population || out.some((l) => l.good === b.good && l.from === seller && l.to === at)) break;
      out.push({ good: b.good, from: seller, to: at });
      at = seller;
    }
  }
  return out;
}

/** Les produits qui voyagent en ce moment, et dans combien de villages on les trouve. */
export function traded(tribes: TribeView[]): { good: Ware; users: number }[] {
  const works = (Object.keys(STUFF) as Stuff[]).map((good) => ({ good: good as Ware, users: tribes.filter((t) => t.population > 0 && t.modern?.from[good] !== undefined).length }));
  return [...works, ...GOOD_LIST.map((good) => ({ good, users: tribes.filter((t) => t.population > 0 && t.goods.bought.some((b) => b.good === good)).length }))].filter((g) => g.users > 0).sort((a, b) => b.users - a.users);
}

/** À côté du nom d'une tribu : ce que les autres lui achètent le plus si elle a des usines, ce qu'on ne trouve que dans son pays, sinon ses étoffes. */
export function specialty(t: TribeView, tribes: TribeView[] = []): string {
  if (t.modern?.open) {
    const sold = new Map<Stuff, number>();
    for (const o of tribes) if (o.population > 0) for (const [s, id] of imports(o)) if (id === t.id) sold.set(s, (sold.get(s) ?? 0) + STUFF[s].price);
    if (sold.size) return [...sold].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => GOOD_NAMES[s]).join(', ');
  }
  const own = t.goods.made.map((m) => m.good), rare = own.filter((g) => !COMMON.includes(g));
  return (rare.length ? rare : own.slice(0, 1)).slice(0, 3).map((g) => GOOD_NAMES[g]).join(', ');
}

/** Entre deux villes d'usines, tout voyage : sur la carte entière, on ne dessine que les marchandises les plus chères de chaque route. */
export const LANES = 5;
function dearest(all: Leg[]): Leg[] {
  const many = new Map<string, number>(), worth = (l: Leg) => (l.good in STUFF ? STUFF[l.good as Stuff].price : 99);
  return [...all].sort((a, b) => worth(b) - worth(a)).filter((l) => {
    const key = `${l.from.id}-${l.to.id}`, n = many.get(key) ?? 0;
    many.set(key, n + 1);
    return n < LANES;
  });
}

export function drawTrade(ctx: CanvasRenderingContext2D, project: Project, cam: Camera, tribes: TribeView[], W: number, focus: number): void {
  // Les produits rares par-dessus les autres.
  const plain = (l: Leg) => focus < 0 && (COMMON as Ware[]).includes(l.good);
  const every = legs(tribes, focus), all = (focus < 0 ? dearest(every) : every).sort((a, b) => Number(plain(b)) - Number(plain(a))), z = cam.zoom, lane = new Map<string, number>(), lanes = new Map<string, number>();
  const pairOf = ({ from, to }: Leg) => (from.id < to.id ? `${from.id}-${to.id}` : `${to.id}-${from.id}`);
  for (const l of all) lanes.set(pairOf(l), (lanes.get(pairOf(l)) ?? 0) + 1);
  ctx.save();
  ctx.lineCap = 'round';
  for (const leg of all) {
    const { good, from, to } = leg, faint = plain(leg);
    const ax = from.campX - Math.round((from.campX - cam.cx) / W) * W;
    let dx = to.campX - from.campX;
    dx -= Math.round(dx / W) * W;
    const a = project(ax, from.campY), b = project(ax + dx, to.campY);
    if (!a || !b) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), gap = Math.min(len / 4, Math.max(7, z * 0.7));
    if (len < 14) continue;
    // Plusieurs produits sur le même chemin : chacun sa courbe, côte à côte.
    const pair = pairOf(leg), n = lane.get(pair) ?? 0;
    lane.set(pair, n + 1);
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, bend = 0.12 * len + n * Math.min(0.05 * len + 5, Math.max(4, (0.5 * len) / lanes.get(pair)!));
    const x0 = a[0] + ux * gap, y0 = a[1] + uy * gap, x1 = b[0] - ux * gap, y1 = b[1] - uy * gap;
    const mx = (x0 + x1) / 2 - uy * bend, my = (y0 + y1) / 2 + ux * bend;
    const color = `rgba(${GOOD_COLOR[good].join(',')},${faint ? 0.6 : 0.95})`;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.lineWidth = faint ? 3 : 4.4;
    ctx.strokeStyle = `rgba(20,17,13,${faint ? 0.35 : 0.6})`;
    ctx.stroke();
    ctx.lineWidth = faint ? 1.5 : 2.4;
    ctx.strokeStyle = color;
    ctx.stroke();
    // La pointe, dans le sens où la marchandise voyage.
    const l = Math.hypot(x1 - mx, y1 - my) || 1, vx = (x1 - mx) / l, vy = (y1 - my) / l, r = faint ? 3.5 : 5;
    ctx.beginPath();
    ctx.moveTo(x1 + vx * r, y1 + vy * r);
    ctx.lineTo(x1 - vx * r - vy * r, y1 - vy * r + vx * r);
    ctx.lineTo(x1 - vx * r + vy * r, y1 - vy * r - vx * r);
    ctx.closePath();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(20,17,13,0.7)';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.restore();
}
