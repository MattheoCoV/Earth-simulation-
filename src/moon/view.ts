import type { People, Tribe } from '../agents/people';
import { GROUNDS, where, type GroundId } from './ground';
import { MODULES, ROLES, type ModuleId, type RoleId } from './modules';
import { basesOf, beds, siteOf, sitesNamed } from './state';

/** La Lune, telle qu'on la montre. */
export interface MoonBaseView {
  id: number;
  tribe: number;
  site: number;
  ground: GroundId;
  u: number;
  v: number;
  /** « sur la mer du Retour ». */
  place: string;
  name: string;
  since: number;
  closed: number;
  parts: { id: ModuleId; built: number }[];
  crew: { who: number; name: string; role: RoleId; male: boolean; age: number; since: number; stay: boolean; doing: string }[];
  beds: number;
  /** Mois de réserves devant soi. */
  water: number;
  food: number;
  power: number;
  load: number;
  metal: number;
  gas: number;
  sentMetal: number;
  sentGas: number;
  dark: boolean;
  born: number;
  lost: number;
  past: { what: string; tick: number; text: string }[];
}
export interface MoonView {
  seed: number;
  bases: MoonBaseView[];
  rockets: { id: number; tribe: number; base: number; site: number; leg: 'monte' | 'pose' | 'rentre'; left: number; lands: number; who: number; cargo: ModuleId | '' }[];
  pact: number;
  town: { name: string; since: number; mayor: string; mayorId: number } | null;
}
let last: { tick: number; people: People; view: MoonView | null } | null = null;
/** (Quelques fois par seconde au plus : rien ne presse, là-haut.) */
export function moonView(p: People, tick: number): MoonView | null {
  const m = p.moon;
  if (!m.bases.length && !m.rockets.length) return null;
  if (last && last.people === p && tick - last.tick < 6 && tick >= last.tick) return last.view;
  const view: MoonView = {
    seed: m.seed,
    bases: m.bases.map((b) => {
      const s = siteOf(p, b), n = Math.max(1, b.crew.length);
      return {
        id: b.id, tribe: b.tribe, site: b.site, ground: s.ground, u: s.u, v: s.v, place: where(s.ground, sitesNamed(p, b.site)), name: b.name, since: b.since, closed: b.closed,
        parts: b.parts.map(({ id, built }) => ({ id, built })),
        crew: b.crew.map((h) => ({ who: h.who, name: p.names[h.who], role: h.role, male: p.sex[h.who] === 1, age: Math.floor(p.age[h.who]), since: h.since, stay: h.stay, doing: p.reason[h.who] ?? '' })),
        beds: beds(b), water: b.water / n, food: b.food / n, power: b.power, load: b.load, metal: b.metal, gas: b.gas, sentMetal: b.sent.metal, sentGas: b.sent.gas, dark: tick < b.dark, born: b.born, lost: b.lost, past: b.past,
      };
    }),
    rockets: m.rockets.map((r) => ({ id: r.id, tribe: r.tribe, base: r.base, site: r.site, leg: r.leg, left: r.left, lands: r.lands, who: r.who.length, cargo: r.cargo })),
    pact: m.pact,
    town: m.town && { name: m.town.name, since: m.town.since, mayor: p.names[m.town.mayor], mayorId: m.town.mayor },
  };
  last = { tick, people: p, view };
  return view;
}
/** Dans la fiche d'une ville : sa base, et combien des siens y vivent. */
export const moonLine = (p: People, t: Tribe) => basesOf(p, t).map((b) => ({ id: b.id, name: b.name, folk: b.crew.length }));
export { GROUNDS, MODULES, ROLES };
