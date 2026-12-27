import type { People, Tribe } from '../agents/people';
import { hash } from '../core/hash';
import { markets } from '../society/money';
import { PULLS, type Pull } from './ids';
import { useOf } from './state';

/**
 * Ce qui presse une ville en ce moment, de 0 (tout va bien) à 1 environ.
 * Personne ne décide « maintenant, la vapeur » : une mine noyée pousse à chercher une pompe, une guerre un fusil, un port un chronomètre.
 * Deux villes qui n'ont pas les mêmes soucis ne prennent pas le même chemin.
 */
export function pullsOf(p: People, t: Tribe, tick: number): Record<Pull, number> {
  const m = t.modern, n = Math.max(1, t.population), year = 24 * 360;
  const links = markets(p, t), realm = p.tribes.filter((o) => o.overlord === t.id && o.population > 0).length;
  const threat = Math.max(0, ...links.map(([o]) => o.modern.fx.armes - m.fx.armes), ...t.atWar.map((o) => p.tribes[o]?.modern.fx.armes - m.fx.armes));
  return {
    faim: clamp(n / Math.max(1, t.capacity) - 0.6) + 0.8 * t.scarce + clamp(1 - t.grain / (12 * n)) * 0.6,
    place: clamp(n / 1200) + 0.5 * clamp(t.shelter < 0.85 ? 1 - t.shelter : 0),
    bois: clamp(1 - Math.max(0, t.nearWood) * 1.6),
    mines: 0.35 + (m.lack.includes('charbon') || m.lack.includes('fer') ? 0.6 : 0) + 0.2 * useOf(t, 'usine'),
    guerre: (t.atWar.length ? 0.9 : tick - t.attackedAt < 5 * year ? 0.5 : 0.15 + 0.4 * m.alarm) + clamp(threat),
    mer: t.harbour >= 0 ? 0.25 + 0.4 * t.port + Math.min(0.3, 0.05 * t.ships) : 0,
    commerce: 0.2 + 0.6 * t.market + 0.04 * links.length,
    maladie: 0.2 + (t.plague || t.pest ? 0.8 : 0) + 0.4 * t.filth + 0.3 * m.smog,
    bras: clamp(m.places > 0 ? (m.places - m.staff) / m.places : 0) + 0.2,
    curiosite: 0.25 + 0.5 * bold(t) + (t.school > 0.5 ? 0.2 : 0),
    distance: 0.15 + 0.07 * links.length + 0.08 * realm,
    confort: 0.2 + clamp(m.usual + 0.2 - m.level),
    pouvoir: (t.kingdom || t.empire ? 0.5 : 0.15) + 0.05 * realm + (t.standing ? 0.2 : 0),
    colere: clamp(1.4 * t.grudge) + 0.3 * clamp(m.usual - m.level),
    air: clamp(1.6 * m.smog),
    lumiere: 0.3 + 0.4 * clamp(1 - m.power / Math.max(1, m.load)),
  };
}

/** Une ville aime la nouveauté ou s'en méfie : cela vient de son caractère, de ceux qui la gouvernent et de ce qu'elle a vu passer (0..1). */
export function bold(t: Tribe): number {
  const temper = hash((t.culture.from >= 0 ? t.culture.from : t.id) * 37 + 5, 401);
  return clamp(0.25 + 0.5 * temper + (t.rule === 'citoyens' ? 0.15 : t.rule === 'conseil' ? 0.08 : 0) + 0.15 * t.market - (t.spirits ? 0.1 : 0));
}

export const pullOf = (pulls: Record<Pull, number>, wish: Partial<Record<Pull, number>>): number => {
  let s = 0;
  for (const k of PULLS) if (wish[k]) s += wish[k]! * pulls[k];
  return s;
};
const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
