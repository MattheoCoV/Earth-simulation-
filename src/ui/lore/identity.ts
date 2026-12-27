import type { PeopleView, TribeView } from '../../agents/people';
import type { TechId } from '../../modern/ids';
import { GENII, type GeniusId } from '../../society/genius';
import { knowing } from './model';

/**
 * Ce que l'on dit d'un peuple quand on parle de lui ailleurs. Personne ne l'a choisi : cela se lit dans ce qu'il fait de ses journées,
 * dans ses voisins, dans son port et dans ses caisses.
 */
export type Trait = 'maritime' | 'marchand' | 'minier' | 'paysan' | 'guerrier' | 'savant' | 'ouvrier' | 'isolé' | 'dévot';
export const TRAITS: Record<Trait, [name: string, why: string]> = {
  maritime: ['Peuple de la mer', 'un port, des navires, et des routes qui finissent dans l’eau'],
  marchand: ['Peuple de marchands', 'un marché plein, de l’argent, et des clients partout'],
  minier: ['Peuple de mineurs', 'beaucoup de ses gens passent leurs journées sous la terre'],
  paysan: ['Peuple de paysans', 'des champs jusqu’à l’horizon, et du grain d’avance'],
  guerrier: ['Peuple de soldats', 'une armée nombreuse, et des vaincus qui paient'],
  savant: ['Peuple de savants', 'il a trouvé avant les autres plus souvent qu’à son tour'],
  ouvrier: ['Peuple d’ouvriers', 'les usines font vivre une bonne part de la ville'],
  isolé: ['Peuple à part', 'presque personne ne vient le voir, et il ne va voir personne'],
  dévot: ['Peuple de prière', 'ses moines, ses reliques et ses pèlerins'],
};

/** Le talent acquis passe avant la tendance du moment, et ne se dit pas deux fois. */
const SAME: Partial<Record<GeniusId, Trait>> = { mer: 'maritime', marche: 'marchand', mine: 'minier', terre: 'paysan', guerre: 'guerrier', savoir: 'savant', foi: 'dévot' };
export function knownFor(v: PeopleView, t: TribeView): string {
  const has = t.genius.has.map((h) => h.id), same = has.map((id) => SAME[id]);
  const names = [...has.map((id) => GENII[id].name), ...traitsOf(v, t).filter(([k]) => !same.includes(k)).map(([k]) => TRAITS[k][0])].slice(0, 2);
  return names.map((n, i) => (i ? n.replace('Peuple', 'peuple') : n)).join(', ');
}

export function traitsOf(v: PeopleView, t: TribeView): [Trait, number][] {
  const n = Math.max(1, t.population), m = t.modern, firsts = v.ledger.filter((f) => f.tribe === t.id && f.kind !== 'batiment').length, all = Math.max(8, v.ledger.length);
  const living = v.tribes.filter((o) => o.population > 0), usual = living.reduce((s, o) => s + o.arms, 0) / Math.max(1, living.reduce((s, o) => s + o.population, 0));
  const vassals = living.filter((o) => o.realm.overlord === t.id).length, trades = (c: string) => m.trades.find(([k]) => k === c)?.[1] ?? 0;
  const links = t.ties.length + v.lines.filter((l) => l.a === t.id || l.b === t.id).length;
  const best = Math.max(1, ...living.map(knowing));
  const score: Record<Trait, number> = {
    maritime: t.sea.harbour >= 0 ? 0.25 + Math.min(0.5, t.sea.ships * 0.08) + 0.1 * t.sea.lanes.length + (t.sea.power ? 0.4 : 0) : 0,
    marchand: 0.35 * t.money.market + Math.min(0.45, t.money.silver / n / 80) + Math.min(0.3, t.money.merchants / 12),
    minier: Math.min(1, (14 * trades('mineur')) / n),
    paysan: Math.min(0.9, (t.tilled / n) * 1.6) * (1 - Math.min(0.8, (4 * m.staff) / n)),
    guerrier: 0.25 * Math.min(3, vassals) + 0.2 * t.atWar.length + Math.max(0, Math.min(0.5, 0.6 * (t.arms / n / Math.max(0.05, usual) - 1))),
    savant: (1.6 * firsts) / all + (knowing(t) === best ? 0.2 : 0),
    ouvrier: Math.min(1, (5 * (m.staff - trades('mineur'))) / n) * (m.known.usine ? 1 : 0.4),
    isolé: links === 0 ? 0.9 : links === 1 ? 0.45 : 0,
    dévot: Math.min(0.9, (6 * t.cloister.monks) / n),
  };
  return (Object.entries(score) as [Trait, number][]).filter(([, s]) => s >= 0.34).sort((a, b) => b[1] - a[1]).slice(0, 2);
}
/** Devant une nouveauté : ceux qui cherchent, ceux qui copient, ceux qui attendent. */
export function manner(v: PeopleView, t: TribeView): string {
  const known = Object.keys(t.modern.known).length;
  if (known < 3) return '';
  const others = v.tribes.filter((o) => o.id !== t.id && o.population > 0 && o.modern.open);
  // Trouvé avant tous ceux qui sont encore là.
  const first = (Object.entries(t.modern.at) as [TechId, number][]).filter(([id, at]) => others.every((o) => (o.modern.at[id] ?? Infinity) > at)).length, part = first / known;
  const use = Object.values(t.modern.known).reduce((s, u) => s + u!, 0) / known;
  if (part > 0.45) return 'Pionnier : il cherche avant les autres';
  if (part < 0.12 && known > 6) return use > 0.75 ? 'Il copie, et il copie bien' : 'Il prend ses nouveautés chez les autres';
  return use > 0.75 ? 'Il adopte vite ce qu’il apprend' : 'Il se méfie de ce qui est neuf';
}
