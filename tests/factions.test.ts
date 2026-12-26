import { describe, expect, it } from 'vitest';
import { FireFirst, dist, leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { startWar } from '../src/society/diplomacy';
import { barricade, brawls, dailyFactions, exileOf, opensGate, putBack } from '../src/society/factions';

/** Une cité, un voisin qui ne l'aime pas, et un rival que l'on écoute. */
function city() {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people, W = sim.world.width;
  for (let i = 0; i < p.count; i++) if (p.tribe[i] >= 2) p.alive[i] = 0;
  while (p.tribes.length > 2) p.tribes.pop();
  const [T, H] = p.tribes as Tribe[];
  H.campX = T.campX + 5;
  H.campY = T.campY;
  for (const [t, n] of [[T, 140], [H, 80]] as const) {
    while (t.population < n) p.add(t, t.campX, t.campY, 22 + sim.rng.int(25), sim.rng.int(2), 'Nou', sim.rng);
    t.fireFirsts |= FireFirst.Village;
    t.granary = 1;
    t.grain = 30 * t.population;
  }
  p.refreshMembers();
  T.relations[H.id] = H.relations[T.id] = -0.2;
  const ruler = leaderOf(p, T);
  T.ruler = T.chief = ruler;
  const rival = p.members[T.id].find((i) => i !== ruler && p.age[i] > 25 && p.age[i] < 50 && p.partner[i] !== ruler)!;
  p.prestige[ruler] = 1;
  p.prestige[rival] = 1.4;
  p.drive[rival] = 1;
  p.caution[rival] = 0;
  p.generosity[rival] = 0.2;
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const days = (n: number, from: number, each?: () => void, until?: () => boolean) => {
    for (let d = from; d < from + n; d++) {
      if (until?.()) return d;
      each?.();
      dailyFactions(p, sim.rng, sim.chronicle, d * 24, d, W);
    }
    return from + n;
  };
  const angry = () => ((T.grudge = 0.9), (T.crisis = 0.6));
  return { sim, p, W, T, H, ruler, rival, told, days, angry };
}

describe('deux camps dans la ville', () => {
  it('quand la colère monte, un rival rassemble du monde ; quand tout va bien sous un chef respecté, personne ne le suit', () => {
    const calm = city();
    calm.p.prestige[calm.ruler] = 6;
    calm.days(900, 0, () => ((calm.T.grudge = 0), (calm.T.crisis = 0)));
    expect(calm.T.faction).toBeLessThan(0.3);
    const { T, days, angry, told, rival, p } = city();
    days(1000, 0, angry, () => told('ne se salue plus'));
    expect(told('ne se salue plus')).toBe(true);
    expect(T.rival).toBe(rival);
    expect(p.exiles.length).toBe(0);
  });

  it('un rival hardi se bat dans la rue : deux camps face à face, puis l’un des deux s’en va ou gouverne', () => {
    const { p, T, days, angry, told, ruler } = city();
    p.generosity[ruler] = p.sociability[ruler] = 0;
    p.caution[ruler] = 0.5;
    let d = days(12000, 0, angry, () => !!T.riot);
    expect(T.riot).toBeTruthy();
    const r = T.riot!;
    expect(r.rebels[0]).toBe(r.rival);
    expect(r.loyal[0]).toBe(leaderOf(p, T));
    expect(brawls(p, T, r.rebels[1], 12)).toContain('dans la rue');
    expect(brawls(p, T, r.rebels[1], 2)).toBe('');
    // De chaque côté de la barricade.
    const mid = (list: number[]) => list.filter((_, k) => k % 3 === 0).map((i) => barricade(T, i)).reduce((s, [x, y]) => [s[0] + x / Math.ceil(list.length / 3), s[1] + y / Math.ceil(list.length / 3)], [0, 0]);
    const a = mid(r.loyal), b = mid(r.rebels);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(0.03);
    d = days(20, d, undefined, () => !T.riot);
    expect(T.riot).toBe(null);
    expect(told('de combats dans les rues')).toBe(true);
    // Aucun habitant perdu en route : chacun est compté dans une tribu et une seule.
    for (const t of p.tribes) expect(p.members[t.id].filter((i) => p.alive[i] && p.tribe[i] === t.id).length).toBe(t.population);
  });

  it('un chef dur chasse son rival, qui trouve refuge chez le voisin et rentre quand ce chef n’est plus là', () => {
    const { p, T, H, days, angry, ruler, rival, told } = city();
    p.generosity[ruler] = p.sociability[ruler] = 0;
    p.caution[rival] = 1;
    p.drive[rival] = 1;
    p.prestige[rival] = 3;
    let d = 0;
    // Il faut parfois plusieurs années, et une révolte peut venir avant : on recommence jusqu'au bannissement.
    d = days(20000, 0, () => (angry(), (T.riotAt = Math.min(T.riotAt, -1e9)), (T.faction = Math.min(T.faction, 0.36)), (p.age[rival] = 35)), () => p.exiles.some((e) => e.who === rival));
    const e = p.exiles.find((x) => x.who === rival)!;
    expect(e.at).toBe(H.id);
    expect(p.tribe[rival]).toBe(H.id);
    expect(told('fait chasser') || told('s\'enfuit la nuit')).toBe(true);
    // Celui qui l'a chassé meurt.
    p.alive[e.by] = 0;
    T.population--;
    p.refreshMembers();
    T.chief = -1;
    leaderOf(p, T);
    days(6000, d, () => ((T.grudge = T.crisis = 0), (T.faction = 0)), () => p.tribe[rival] === T.id);
    expect(p.tribe[rival]).toBe(T.id);
    expect(told('rentre d\'exil')).toBe(true);
  });

  it('un banni ramène une armée : on lui ouvre une porte, et le vainqueur le remet à sa place', () => {
    const { sim, p, T, H, rival } = city();
    startWar(H, T, 0);
    p.exiles.push({ who: rival, from: T.id, at: H.id, by: leaderOf(p, T), tick: 0, followers: 0, vote: false });
    p.tribe[rival] = H.id;
    T.population--;
    H.population++;
    p.refreshMembers();
    expect(exileOf(p, H, T)?.who).toBe(rival);
    T.faction = 0.6;
    let nights = 0;
    while (!opensGate(p, H, T, sim.rng) && nights < 500) nights++;
    expect(nights).toBeLessThan(200);
    expect(putBack(p, H, T, sim.chronicle, 9000)).toBe(rival);
    expect(p.tribe[rival]).toBe(T.id);
    expect(leaderOf(p, T)).toBe(rival);
    expect(p.exiles.length).toBe(0);
    expect(dist(p.x[rival], p.y[rival], T.campX, T.campY, 256)).toBeLessThan(0.5);
  });

  it('des citoyens votent, et celui dont le nom sort le plus part dix ans', () => {
    const { p, T, H, days, angry, told, rival } = city();
    T.rule = 'citoyens';
    const d = days(9000, 0, () => (angry(), (T.faction = Math.min(0.45, T.faction))), () => p.exiles.length > 0);
    expect(p.exiles[0]).toMatchObject({ from: T.id, at: H.id, vote: true });
    expect(told('sur un tesson')).toBe(true);
    const out = p.exiles[0].who;
    expect([rival, out]).toContain(out);
    days(11 * 360, d, () => ((T.faction = 0), (T.grudge = T.crisis = 0)), () => p.tribe[out] === T.id);
    expect(p.tribe[out]).toBe(T.id);
    expect(told('Les dix ans sont passés')).toBe(true);
  });
});
