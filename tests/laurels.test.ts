import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { causesOf } from '../src/modern/concert';
import { DEEDS } from '../src/society/deeds';
import { chases, dailyLaurels, holds, LAUREL_IDS, LAURELS } from '../src/society/laurels';
import { pull } from '../src/society/moving';
import { powersPage } from '../src/ui/lore/powers';
import { geniusRows } from '../src/ui/genius-rows';
import { modernKind } from '../src/ui/modern-moments';
import { front } from './front';

const MONTH = 30 * 24, YEAR = 12 * MONTH;

/** Trois villes que les voyageurs peuvent comparer ; `months` fait passer les mois. */
function world() {
  const f = front(160, 150);
  while (f.C.population < 120) f.p.add(f.C, f.C.campX, f.C.campY, 20 + (f.C.population % 20), f.C.population % 2, `Bou${f.C.population}`, f.sim.rng);
  f.p.refreshMembers();
  for (const t of [f.A, f.B, f.C]) Object.assign(t, { city: `Ville${t.id}`, atWar: [], silver: 200, age: 8 });
  let day = 24;
  const months = (n: number) => {
    for (let k = 0; k < n; k++, day += 30) dailyLaurels(f.p, f.sim.chronicle, day * 24, day);
  };
  const by = (id: (typeof LAUREL_IDS)[number]) => f.p.laurels.crowns[id].by;
  const said = () => f.sim.chronicle.events.map((e) => e.text);
  return { ...f, months, by, said, now: () => (day - 30) * 24 };
}
/** Celle-ci, et elle seule, gagne tout. */
const best = (t: Tribe, others: Tribe[]) => {
  t.silver = 9000;
  t.modern.fx.savoir = 15;
  for (const o of others) (o.silver = 200), (o.overlord = t.id);
};

describe('les trois couronnes', () => {
  it('attendent trois villes, puis se donnent une par une', () => {
    const f = world();
    f.C.city = '';
    f.months(3);
    expect(LAUREL_IDS.map(f.by)).toEqual([-1, -1, -1]);
    f.C.city = 'VilleC';
    f.A.silver = 5000;
    f.months(1);
    expect(f.by('or')).toBe(f.A.id);
    expect(f.by('fer')).toBe(-1);
    f.months(1);
    expect(f.by('fer')).toBeGreaterThanOrEqual(0);
    expect(f.said().some((s) => /la ville la plus riche du monde/.test(s))).toBe(true);
  });

  it('ne changent de tête qu’après un an d’avance nette, et l’on s’en souvient', () => {
    const f = world();
    f.A.silver = 5000;
    f.months(4);
    // Un peu mieux ne suffit pas.
    f.B.silver = 5500;
    f.months(20);
    expect(f.by('or')).toBe(f.A.id);
    f.B.silver = 9000;
    f.months(11);
    expect(f.by('or')).toBe(f.A.id);
    expect(f.p.laurels.crowns.or.rival).toBe(f.B.id);
    expect(chases(f.p, f.A, f.B)).toBe(true);
    // Une bonne année perdue : la rivale se fait oublier.
    f.B.silver = 100;
    f.months(12);
    expect(f.p.laurels.crowns.or.rival).toBe(-1);
    f.B.silver = 9000;
    f.months(12);
    expect(f.by('or')).toBe(f.B.id);
    const { past } = f.p.laurels.crowns.or;
    expect(past).toHaveLength(1);
    expect(past[0].by).toBe(f.A.id);
    expect(past[0].to - past[0].from).toBeGreaterThan(3 * YEAR);
    expect(f.said().filter((s) => /plus riche|c’était l’inverse|riche comme/.test(s))).toHaveLength(2);
  });

  it('servent à quelque chose', () => {
    const f = world(), { A, B, C, p } = f, W = f.world.width;
    A.silver = 5000;
    f.months(4);
    for (const t of [A, B]) (t.relations[C.id] = 0.5), (C.relations[t.id] = 0.5);
    Object.assign(A, { grain: 50 * A.population, comfort: 0.5, capacity: 1000 });
    const crown = p.laurels.crowns.or, rich = pull(p, C, A, 'faim', f.now(), W);
    crown.by = B.id;
    expect(rich - pull(p, C, A, 'faim', f.now(), W)).toBeCloseTo(0.15, 5);
    // Deux villes qui se disputent la première place s'en veulent davantage.
    Object.assign(crown, { by: A.id, rival: B.id, months: 8 });
    expect(causesOf(p, A, B, W, f.now()).find(([k]) => k === 'couronne')![1]).toBeGreaterThan(0);
    crown.months = 0;
    expect(causesOf(p, A, B, W, f.now()).find(([k]) => k === 'couronne')![1]).toBe(0);
  });

  it('les trois ensemble font un siècle, qui finit avec la première perdue', () => {
    const f = world();
    best(f.A, [f.B, f.C]);
    f.months(4);
    expect(LAUREL_IDS.every((id) => holds(f.p, f.A, id))).toBe(true);
    expect(f.p.laurels.centuries).toHaveLength(0);
    expect(DEEDS.find((d) => d.id === 'siecle')!.test(f.sim)).toBeNull();
    f.months(14);
    expect(f.p.laurels.centuries).toHaveLength(1);
    f.B.silver = 90000;
    f.months(13);
    expect(f.p.laurels.centuries[0].to).toBeGreaterThan(0);
    for (const id of ['page-sept', 'siecle']) expect(DEEDS.find((d) => d.id === id)!.test(f.sim)).not.toBeNull();
    expect(f.said().some((s) => /Le siècle de .+ aura duré/.test(s))).toBe(true);
  });

  it('une ville disparue laisse sa place sans attendre', () => {
    const f = world();
    f.A.silver = 5000;
    f.B.silver = 900;
    f.months(4);
    f.A.population = 0;
    f.months(1);
    expect(f.by('or')).toBe(f.B.id);
    expect(f.p.laurels.crowns.or.past).toHaveLength(1);
  });

  it('se gardent dans une sauvegarde, et manquent sans dommage à une vieille planète', () => {
    const f = world();
    best(f.A, [f.B, f.C]);
    f.months(5);
    const again = loadSim(saveSim(f.sim)).sim;
    expect(again.people.laurels).toEqual(f.p.laurels);
    delete (f.sim.people as { laurels?: unknown }).laurels;
    const old = loadSim(saveSim(f.sim)).sim;
    expect(LAUREL_IDS.map((id) => old.people.laurels.crowns[id].by)).toEqual([-1, -1, -1]);
  });

  it('se lisent à l’écran, et chaque nouvelle est reconnue', () => {
    const f = world();
    best(f.A, [f.B, f.C]);
    f.months(5);
    const v = packPeople(f.p, f.now()), page = powersPage({ v, tick: f.now(), t: v.tribes[f.A.id] });
    expect(page).toContain('Les trois couronnes');
    for (const id of LAUREL_IDS) expect(page.toLowerCase()).toContain(LAURELS[id].name);
    expect(geniusRows(v.tribes[f.A.id], () => 3)[0][0]).toBe('Ses couronnes');
    expect(v.tribes[f.B.id].laurels).toHaveLength(0);
    for (const d of Object.values(LAURELS)) for (const say of [d.first, d.heir, ...d.taken, ...d.late]) expect(modernKind(say('Tartur', 'Vetchat', '12 ans'))?.icon).toBe('crown');
  });
});
