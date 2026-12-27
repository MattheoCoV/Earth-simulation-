import { describe, expect, it } from 'vitest';
import { Action, FireFirst, packPeople, type Tribe } from '../src/agents/people';
import { complete } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { nationWords } from '../src/events/nations';
import { GENII, GENIUS_IDS, boost, corpsEra, corpsFought, corpsName, dailyGenius, geniusView, hasGenius, picked, valour, type GeniusId } from '../src/society/genius';
import { mine } from '../src/society/ores';
import { Job } from '../src/society/trades';
import { Gear, gearOf } from '../src/society/war';
import { geniusRows } from '../src/ui/genius-rows';
import { momentKind } from '../src/ui/moments';

/** Des villages de cinquante personnes, sans aucun talent. */
function lands(n: number) {
  const sim = new Simulation(5, 256, 128), p = sim.people;
  while (p.tribes.length < n) {
    const t = structuredClone({ ...p.tribes[0], language: undefined }) as unknown as Tribe;
    Object.assign(t, { language: p.tribes[0].language, id: p.tribes.length, name: `Peuple${'abcdefghijklmnop'[p.tribes.length]}`, population: 0, overlord: -1, atWar: [], allies: [] });
    p.tribes.push(t);
  }
  const t = p.tribes.slice(0, n) as Tribe[];
  for (const o of t) {
    o.fireFirsts |= FireFirst.Village;
    while (o.population < 50) p.add(o, o.campX, o.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  }
  p.refreshMembers();
  const told = (s: string) => sim.chronicle.events.filter((e) => e.text.includes(s)).length;
  let month = 0;
  const live = (months: number) => {
    for (let k = 0; k < months; k++) month++, dailyGenius(p, sim.chronicle, month * 720, month * 30 + 17);
  };
  return { sim, p, t, told, live };
}
const give = (t: Tribe, id: GeniusId) => ((t.genius.has = [{ id, since: 0 }]), (t.genius.bent[id] = 1));

describe('le génie des peuples', () => {
  it('chaque talent a ses récits et une troupe pour chaque temps', () => {
    for (const id of GENIUS_IDS) {
      const g = GENII[id];
      expect(g.corps).toHaveLength(5);
      for (const text of [g.first, g.again, g.gone]) {
        const said = text('la tribu Bialial');
        expect(said).toContain('la tribu Bialial');
        expect(said).not.toMatch(/(^|\s)[ÀàA] la tribu/);
        expect(momentKind(said.charAt(0).toUpperCase() + said.slice(1)).weight).toBeGreaterThanOrEqual(7);
        // Dans une ville, on lit le nom de la ville.
        expect(nationWords(said, new Map([['Bialial', 'Tartur']]))).not.toContain('Bialial');
      }
    }
    expect([0, 7, 8, 9, 11, 12, 13, 14, 16].map(corpsEra)).toEqual([0, 0, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('vient à celui qui vit de ses chevaux depuis cinq ans, et à lui seul', () => {
    const { t, live, told } = lands(4);
    t[1].horses = 40;
    t[2].horses = 1;
    live(50);
    expect(hasGenius(t[1], 'cheval')).toBe(false);
    expect(geniusView(t[1], 0).coming[0][0]).toBe('cheval');
    live(11);
    expect(hasGenius(t[1], 'cheval')).toBe(true);
    expect(t.filter((o) => hasGenius(o, 'cheval'))).toEqual([t[1]]);
    expect(told('Le peuple des cavaliers')).toBe(1);
    // Les chevaux partis, on reste cavalier longtemps, puis on oublie.
    t[1].horses = 0;
    live(48);
    expect(hasGenius(t[1], 'cheval')).toBe(true);
    live(40);
    expect(hasGenius(t[1], 'cheval')).toBe(false);
  });

  it('ne se donne pas dans un monde de deux villages, ni plus de deux fois', () => {
    const two = lands(2);
    for (const o of two.p.tribes.slice(2)) o.population = 0;
    two.t[1].horses = 40;
    two.live(80);
    expect(two.t[1].genius.has).toHaveLength(0);

    const { t, live } = lands(4);
    Object.assign(t[1], { horses: 40, herd: 60, tilled: 100, grain: 5000, relic: 'un doigt', market: 1, silver: 900 });
    live(90);
    expect(t[1].genius.has).toHaveLength(2);
  });

  it('change vraiment quelque chose', () => {
    const { t: [A, B] } = lands(3);
    A.lodes = B.lodes = ['iron'];
    A.ores.iron = B.ores.iron = 0;
    give(A, 'mine');
    mine(A, 'iron', 10);
    mine(B, 'iron', 10);
    expect(A.ores.iron / B.ores.iron).toBeCloseTo(1.33);
    expect(valour(B)).toBe(1);
    give(A, 'guerre');
    expect(valour(A)).toBeCloseTo(1.12);
    expect(boost(A, 'mine', 0.33)).toBe(1);
  });

  it('donne une troupe qui a un nom, une couleur, et que l’on voit', () => {
    const { sim, p, t: [A], told, live } = lands(3);
    while (A.population < 100) p.add(A, A.campX, A.campY, 25, 1, 'Nou', sim.rng);
    p.refreshMembers();
    give(A, 'cheval');
    A.horses = 60;
    A.color = [70, 140, 240];
    A.age = 7;
    live(1);
    expect(A.genius.corps).toBe(-1);
    const men = p.members[A.id].slice(0, 12);
    for (const i of men) (p.job[i] = Job.Soldier), (p.action[i] = Action.Work);
    live(1);
    expect(A.genius.corps).toBeGreaterThan(0);
    expect(told('Ce sont les Archers à cheval bleus.')).toBe(1);
    expect(gearOf(p, 1).get(men[0])! & Gear.Elite).toBeTruthy();
    expect(picked(A, 10)).toBe(5);
    expect(picked(A, 400)).toBe(30);

    const before = valour(A);
    expect(corpsFought(p, [{ tribe: A.id }], true)).toBe(` Les Archers à cheval bleus de la tribu ${A.name} ont tourné la colline au galop, et tout s’est joué là.`);
    expect(corpsFought(p, [{ tribe: A.id }], true, 'dehors')).toContain('sont passés les premiers');
    A.genius.fame = 0.2;
    expect(A.genius.fame).toBeCloseTo(0.2);
    expect(valour(A)).toBeGreaterThan(before);
    expect(corpsFought(p, [{ tribe: A.id }], false)).toBe('');

    // La poudre arrive : la même troupe, un autre nom.
    A.genius.fame = 0.6;
    A.age = 9;
    live(1);
    expect(corpsName(A, 2)).toBe('les Hussards bleus');
    expect(told('On les appellera les Hussards bleus')).toBe(1);

    const view = packPeople(p).tribes[A.id];
    expect(geniusRows(view, () => 12).map(([k]) => k)).toEqual(['Son génie', 'Sa troupe']);
  });

  it('une vieille planète s’ouvre sans talent et sans erreur', () => {
    const { sim, t, live } = lands(3);
    delete (t[0] as Partial<Tribe>).genius;
    complete(sim);
    expect(t[0].genius).toEqual({ bent: {}, has: [], corps: -1, fame: 0, won: 0, named: 0 });
    // On y connaissait déjà les cavaliers : il suffit d’un an ou deux pour le dire.
    delete (sim.people as { geniusSince?: number }).geniusSince;
    complete(sim);
    t[1].horses = 40;
    dailyGenius(sim.people, sim.chronicle, 200 * 8640, 17);
    expect(t[1].genius.bent.cheval).toBeGreaterThan(0.7);
    live(14);
    expect(hasGenius(t[1], 'cheval')).toBe(true);
  });
});
