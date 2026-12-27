import type { TribeView } from '../agents/people';
import { hash } from '../core/hash';
import { farmRadius } from '../society/homes';
import { EDIFICES } from '../modern/edifices';
import type { EdificeId } from '../modern/ids';
import type { Monument } from '../society/monuments';
import { settle, type Box } from './labels';
import type { LaurelId } from '../society/laurels';

/**
 * Les quartiers d'une ville moderne : des bâtiments qui se touchent finissent par porter un nom.
 * C'est celui du plus ancien : on dit encore « La Fosse » cent ans après le dernier wagonnet.
 */
export interface Quarter {
  name: string;
  x: number;
  y: number;
  /** De quoi il est fait (bâtiments debout), combien de gens y travaillent, et s'il n'y reste que des murs. */
  has: [EdificeId, number][];
  men: number;
  empty: boolean;
}

const NAMES: Partial<Record<EdificeId, readonly string[]>> = {
  manufacture: ['La Manufacture', 'Les Tisserands', 'La Navette'],
  filature: ['Les Filatures', 'Les Bobines', 'La Quenouille'],
  hautfourneau: ['Les Fours', 'Les Forges', 'Le Creuset'],
  acierie: ['Les Aciéries', 'Le Laminoir', 'Les Forges'],
  usine: ['Les Ateliers', 'Les Fabriques', 'La Courroie'],
  usineauto: ['Les Chaînes', 'La Carrosserie'],
  usineauto2: ['Les Chaînes', 'La Carrosserie'],
  electromenager: ['Les Montages', 'Les Ampoules'],
  fabpuces: ['La Salle Blanche', 'Le Silicium'],
  serveurs: ['Les Hangars', 'La Zone'],
  serrehaute: ['Les Vergers', 'Les Étages', 'La Serre'],
  tri: ['Les Trois Tas', 'Les Bennes'],
  arsenal: ['L’Arsenal', 'La Poudrière', 'Les Fonderies'],
  caserne: ['Les Casernes', 'Le Champ de manœuvre', 'La Guérite'],
  academie: ['L’Académie', 'Les Collèges', 'La Lunette'],
  recherche: ['Les Laboratoires', 'Le Plateau', 'Les Chercheurs'],
  ecole: ['Les Écoles', 'Le Préau', 'La Cloche'],
  hopital: ['L’Hôpital', 'Les Tilleuls', 'Le Grand Air'],
  bourse: ['La Bourse', 'Les Changeurs', 'Le Parquet'],
  cafe: ['Les Terrasses', 'Les Boulevards', 'Le Mail'],
  gazette: ['Les Imprimeurs', 'Les Crieurs', 'L’Encre'],
  grandmagasin: ['Les Vitrines', 'Les Boulevards', 'Les Étalages'],
  supermarche: ['Les Parkings', 'La Rocade', 'Les Caddies'],
  cinema: ['Les Affiches', 'Les Néons', 'Les Boulevards'],
  bureaux: ['Les Tours', 'Les Ascenseurs', 'Le Belvédère'],
  parlement: ['Le Parlement', 'Les Colonnes', 'La Tribune'],
  relaisposte: ['Le Relais', 'Les Écuries', 'Les Postes'],
  telegraphe: ['Les Postes', 'Le Télégraphe'],
  antenne: ['L’Antenne', 'Les Ondes'],
  gare: ['La Gare', 'Les Voies', 'Le Dépôt'],
  chantier: ['Les Cales', 'Les Charpentiers', 'Les Docks'],
  terminal: ['Les Docks', 'Les Grues', 'Les Bassins'],
  mine: ['La Fosse', 'Le Puits', 'Le Carreau'],
  derrick: ['Les Derricks', 'Les Pompes'],
  raffinerie: ['La Torchère', 'Les Cuves'],
  usinechimique: ['Les Cuves', 'Les Teintures', 'La Soude'],
  cimenterie: ['La Poussière', 'Les Fours à chaux'],
  gazometre: ['Le Gaz', 'Le Gazomètre'],
  centrale: ['Les Turbines', 'Les Cheminées', 'La Centrale'],
  conserverie: ['Les Conserveries', 'Les Boîtes'],
};
/** Ceux qui se tiennent seuls dans la campagne : ce ne sont pas des quartiers. */
const ALONE: ReadonlySet<EdificeId> = new Set((Object.keys(EDIFICES) as EdificeId[]).filter((e) => EDIFICES[e].district === 'campagne'));
/** Deux bâtiments plus proches que cela sont du même quartier ; un quartier ne s'étire pas plus loin que cela. */
const NEXT = 0.85, WIDE = 1.5;

type WorksMonument = Monument & { works: NonNullable<Monument['works']> };

let made: { of: readonly Monument[]; all: Map<number, Quarter[]> } = { of: [], all: new Map() };

/** Les quartiers de cette ville, du plus peuplé d'ouvriers au plus vide. */
export function quartersOf(t: TribeView, monuments: readonly Monument[], worldW: number): Quarter[] {
  if (!t.modern.open || !t.city) return [];
  if (made.of !== monuments) made = { of: monuments, all: new Map() };
  const known = made.all.get(t.id);
  if (known) return known;
  const near = (a: number, b: number) => a - b - Math.round((a - b) / worldW) * worldW;
  const list = monuments.filter((m): m is WorksMonument => m.tribe === t.id && m.works !== undefined && !ALONE.has(m.works.id) && (m.built >= 1 || m.ruin));
  // Du plus ancien au plus récent : chacun rejoint le quartier qui le touche, ou en commence un.
  const groups: { x: number; y: number; list: WorksMonument[] }[] = [];
  for (const b of list) {
    const x = near(b.x, t.campX), y = b.y - t.campY;
    let to = -1, best = NEXT;
    groups.forEach((g, k) => {
      if (Math.hypot(g.x - x, g.y - y) > WIDE) return;
      for (const o of g.list) {
        const d = Math.hypot(near(o.x, t.campX) - x, o.y - t.campY - y);
        if (d < best) (best = d), (to = k);
      }
    });
    if (to < 0) groups.push({ x, y, list: [b] });
    else {
      const g = groups[to], n = g.list.length;
      g.x = (g.x * n + x) / (n + 1);
      g.y = (g.y * n + y) / (n + 1);
      g.list.push(b);
    }
  }
  const taken = new Set<string>(), out: Quarter[] = [];
  for (const g of groups) {
    const eldest = g.list[0].works.id, lone = EDIFICES[eldest].district;
    if (g.list.length < 2 && lone !== 'mine' && lone !== 'port') continue;
    const pool = [...new Set(g.list.flatMap((b) => NAMES[b.works.id] ?? []))];
    const first = NAMES[eldest] ?? pool, turn = Math.floor(hash(t.id, Math.round(g.list[0].x * 97)) * first.length);
    const name = [...first.slice(turn), ...first.slice(0, turn), ...pool].find((n) => !taken.has(n));
    if (!name) continue;
    taken.add(name);
    const has = new Map<EdificeId, number>();
    let men = 0;
    for (const b of g.list) if (!b.ruin) has.set(b.works.id, (has.get(b.works.id) ?? 0) + 1), (men += b.works.men.reduce((a, c) => a + c, 0));
    out.push({ name, x: (((t.campX + g.x) % worldW) + worldW) % worldW, y: t.campY + g.y, has: [...has], men, empty: !has.size });
  }
  out.sort((a, b) => b.men - a.men);
  made.all.set(t.id, out);
  return out;
}

/** Où il est par rapport au cœur de la ville. */
const SIDES = ['à l’est', 'au sud-est', 'au sud', 'au sud-ouest', 'à l’ouest', 'au nord-ouest', 'au nord', 'au nord-est'];
export function sideOf(q: { x: number; y: number }, t: TribeView, worldW: number): string {
  const dx = q.x - t.campX - Math.round((q.x - t.campX) / worldW) * worldW;
  return SIDES[(Math.round(Math.atan2(q.y - t.campY, dx) / (Math.PI / 4)) + 8) % 8];
}

/** Les rues vont-elles jusque-là ? (Sinon c'est un village de sa campagne.) */
export const inTown = (t: TribeView, f: { x: number; y: number }, worldW: number) => Math.hypot(f.x - t.campX - Math.round((f.x - t.campX) / worldW) * worldW, f.y - t.campY) < t.reach + 1.6;

/** Le signe d'une couronne, à côté du nom : une pièce, un écu, un livre ouvert. */
function sign(ctx: CanvasRenderingContext2D, id: LaurelId, x: number, y: number, r: number): void {
  ctx.beginPath();
  if (id === 'or') ctx.arc(x, y, r * 0.9, 0, Math.PI * 2), ctx.moveTo(x + r * 0.36, y), ctx.arc(x, y, r * 0.36, 0, Math.PI * 2, true);
  else if (id === 'fer') ctx.moveTo(x - r * 0.85, y - r * 0.9), ctx.lineTo(x + r * 0.85, y - r * 0.9), ctx.quadraticCurveTo(x + r * 0.9, y + r * 0.45, x, y + r), ctx.quadraticCurveTo(x - r * 0.9, y + r * 0.45, x - r * 0.85, y - r * 0.9);
  else for (const s of [-1, 1]) ctx.moveTo(x + s * r * 0.12, y - r * 0.5), ctx.quadraticCurveTo(x + s * r * 0.6, y - r, x + s * r * 1.1, y - r * 0.6), ctx.lineTo(x + s * r * 1.1, y + r * 0.6), ctx.quadraticCurveTo(x + s * r * 0.6, y + r * 0.3, x + s * r * 0.12, y + r * 0.8), ctx.closePath();
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fill('evenodd');
}

/** Noms écrits sur la ville, comme sur un vieux plan : en petites capitales espacées, à une distance où l'on voit la ville entière. */
const FROM = 45, FULL = 51, FADE = 150, GONE = 210;
/** Tous les noms de la carte, les mêmes à plat et en relief : villes, tribus sans ville (`tag`), quartiers puis villages, là où il reste de la place. */
export function drawQuarters(ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => [number, number] | null, zoom: number, tribes: readonly TribeView[], monuments: readonly Monument[], worldW: number, view: [number, number], tag: (t: TribeView) => string, taken: Box[] = []): void {
  const far = Math.min(1, (GONE - zoom) / (GONE - FADE)), alpha = Math.min(far, (zoom - FROM) / (FULL - FROM));
  if (far <= 0 || zoom < 10) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const size = Math.round(Math.min(15, 9.5 + zoom * 0.035));
  const spaced = (px: number) => void ('letterSpacing' in ctx && (ctx.letterSpacing = `${px}px`));
  spaced(1.4);
  const write = (text: string, x: number, y: number, a: number, size: number, signs: TribeView['laurels'] = []) => {
    const at = toScreen(x, y);
    if (!at || at[0] < -60 || at[1] < -20 || at[0] > view[0] + 60 || at[1] > view[1] + 20) return;
    ctx.font = `600 ${size}px 'Familjen Grotesk', system-ui, sans-serif`;
    const own = ctx.measureText(text).width, r = size * 0.42, room = signs.length ? signs.length * r * 2.7 + r : 0, w = own + room + 8, spot = settle(taken, at[0] - w / 2, at[1] - size * 0.7, w, size * 1.4, [0, -1.5 * size, 1.5 * size, -3 * size]);
    if (!spot) return;
    const ty = spot[1] + size * 0.7;
    ctx.globalAlpha = a;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(28,22,14,0.62)';
    ctx.strokeText(text, at[0] - room / 2, ty);
    ctx.fillStyle = '#f0e2c6';
    ctx.fillText(text, at[0] - room / 2, ty);
    ctx.fillStyle = '#e2ab4e';
    signs.forEach((s, k) => sign(ctx, s.id, at[0] - room / 2 + own / 2 + r * (1.9 + 2.7 * k), ty - 0.5, r));
  };
  const near = tribes.filter((t) => {
    if (t.population <= 0) return false;
    const at = toScreen(t.campX, t.campY);
    return at !== null && at[0] > -10 * zoom && at[1] > -10 * zoom && at[0] < view[0] + 10 * zoom && at[1] < view[1] + 10 * zoom;
  });
  near.sort((a, b) => b.population - a.population);
  for (const t of near) if (t.city) write(t.city.toUpperCase(), t.campX, t.campY - Math.max(0.45 * t.reach, 12 / zoom), far, size + 3, t.laurels);
  spaced(0);
  for (const t of near) if (!t.city) write(tag(t), t.campX, t.campY - Math.max(0.45 * t.reach, 12 / zoom), 0.9 * far, size);
  spaced(1.4);
  if (alpha > 0) for (const t of near) for (const q of quartersOf(t, monuments, worldW)) write(q.name.toUpperCase(), q.x, q.y, alpha * (q.empty ? 0.6 : 0.95), size);
  // Les petits villages de la campagne, une fois les villes et leurs quartiers écrits.
  const small = Math.min(far, (zoom - 22) / 12);
  if (small > 0) for (const t of near) for (const f of t.farms) if (f.name) write(f.name.toUpperCase(), f.x, f.y - farmRadius(f) - 0.1, 0.9 * small, size - 1);
  ctx.restore();
}
