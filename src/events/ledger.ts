import type { People } from '../agents/people';

/**
 * Le registre des premières fois : qui a trouvé ceci, où et quand, pour toute la planète.
 * La chronique finit par oublier ses vieilles pages ; le registre n'en garde qu'une ligne par trouvaille, et ne l'oublie jamais.
 */
export type FirstKind = 'savoir' | 'technique' | 'batiment';
export interface First {
  kind: FirstKind;
  id: string;
  tick: number;
  tribe: number;
  /** Nom de la personne, ou '' quand on ne le sait pas. */
  who: string;
}

/** Note cette première fois. Faux quand quelqu'un l'avait déjà fait ailleurs. */
export function note(p: People, kind: FirstKind, id: string, tick: number, tribe: number, who: number): boolean {
  if (p.ledger.some((f) => f.kind === kind && f.id === id)) return false;
  p.ledger.push({ kind, id, tick, tribe, who: who >= 0 ? p.names[who] : '' });
  return true;
}
