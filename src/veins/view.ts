import type { People, Tribe } from '../agents/people';
import { VEINS, VEIN_KINDS, type VeinKind } from './kinds';
import { priceOf } from './monthly';
import { crowned, supplyOf, wantOf, type Vein, type VeinWay } from './state';

/** Ce que l'affichage sait des grands gisements d'une tribu. */
export interface VeinRow {
  kind: VeinKind;
  /** À quel point ses besoins sont couverts (0..1), ce qu'elle a devant elle en mois, ce qu'elle en tire par mois. */
  supply: number;
  months: number;
  dug: number;
  /** De qui elle en achète (-1 : personne), et de combien c'est plus cher que d'habitude (1 : normal). */
  from: number;
  dear: number;
  crown: boolean;
}
export interface VeinsView {
  rows: VeinRow[];
  quest: { kind: VeinKind; way: VeinWay; vein: string; with: number; why: string } | null;
  /** Ce qu'elle envoie en tribut, et ce qu'on lui envoie (years : ce qu'il en reste). */
  pays: { who: number; kind: VeinKind; years: number }[];
  gets: { who: number; kind: VeinKind; years: number }[];
  /** À qui elle ne vend plus, et si ses clients se sont tous entendus contre elle. */
  shut: number[];
  boycott: boolean;
}
export const NO_VEINS: VeinsView = { rows: [], quest: null, pays: [], gets: [], shut: [], boycott: false };

const round = (v: number) => Math.round(v * 100) / 100;

export function veinsView(p: People, t: Tribe, tick: number): VeinsView {
  const life = t.veins, dug: Partial<Record<VeinKind, number>> = {};
  for (const v of p.lodes.list) if (v.owner === t.id) dug[v.kind] = (dug[v.kind] ?? 0) + v.dug * (1 - v.share);
  const rows = VEIN_KINDS.filter((k) => wantOf(t, k) > 0 && (VEINS[k].use(t) > 0.05 || dug[k] !== undefined)).map((kind): VeinRow => ({
    kind, supply: round(supplyOf(t, kind)), months: Math.min(99, Math.floor((life.hoard[kind] ?? 0) / Math.max(0.05, wantOf(t, kind)))), dug: round(dug[kind] ?? 0), from: life.from[kind] ?? -1, dear: round(priceOf(p, kind) / VEINS[kind].price), crown: crowned(p, t, kind),
  }));
  const left = (until: number) => Math.max(1, Math.ceil((until - tick) / 8640)), q = life.quest;
  const gets = p.tribes.flatMap((o) => (o.population > 0 ? o.veins.dues.filter((d) => d.to === t.id && d.until > tick).map((d) => ({ who: o.id, kind: d.kind, years: left(d.until) })) : []));
  return {
    rows, gets, pays: life.dues.filter((d) => d.until > tick).map((d) => ({ who: d.to, kind: d.kind, years: left(d.until) })),
    quest: q && { kind: q.kind, way: q.way, vein: p.lodes.list[q.vein]?.name ?? '', with: q.with, why: q.why },
    shut: Object.keys(life.shut).map(Number).filter((id) => life.shut[id] > tick && p.tribes[id].population > 0), boycott: life.boycott >= 0,
  };
}

/** Un gisement que quelqu'un connaît, tel qu'on le montre. */
export interface VeinView extends Vein {
  /** Son rang sur la planète : c'est par lui que les convois et les armées le désignent. */
  id: number;
  /** Il vient de faire parler de lui (0..1), et on s'y bat (0..1). */
  glint: number;
  fight: number;
  /** Ceux qui le voudraient. */
  coveted: number[];
}
export interface TrekView {
  from: number;
  vein: number;
  goal: 'fonder' | 'prendre';
  men: number;
  /** Où ils en sont de leur route (0..1). */
  at: number;
}
export function lodeViews(p: People, tick: number): { veins: VeinView[]; treks: TrekView[] } {
  const want = new Map<number, number[]>();
  for (const t of p.tribes) {
    const q = t.veins.quest;
    if (t.population > 0 && q && q.vein >= 0) want.set(q.vein, [...(want.get(q.vein) ?? []), t.id]);
    if (t.population > 0) for (const id in t.veins.aim) if (!want.get(t.veins.aim[id])?.includes(t.id)) want.set(t.veins.aim[id], [...(want.get(t.veins.aim[id]) ?? []), t.id]);
  }
  const veins: VeinView[] = [];
  p.lodes.list.forEach((v, id) => {
    if (v.found >= 0) veins.push({ ...v, id, glint: Math.max(0, 1 - (tick - v.rush) / 8640), fight: Math.max(0, 1 - (tick - v.fought) / 1440), coveted: want.get(id) ?? [] });
  });
  return { veins, treks: p.lodes.treks.map((k) => ({ from: k.from, vein: k.vein, goal: k.goal, men: k.men, at: Math.min(1, (tick - k.since) / Math.max(1, k.eta - k.since)) })) };
}
