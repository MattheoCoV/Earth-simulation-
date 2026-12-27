import { describe, expect, it } from 'vitest';
import { FireFirst, updatePeople } from '../src/agents/people';
import { anew, reborn } from '../src/events/news';
import { nationWords } from '../src/events/nations';
import { dailyInventions } from '../src/mind/inventions';
import { dailyDaughters } from '../src/society/daughters';
import { endWar } from '../src/society/diplomacy';
import { Job, TOLD_GRANARY, TOLD_HALL } from '../src/society/trades';
import { momentKind } from '../src/ui/moments';
import { PLACES, VEINS, VEIN_KINDS } from '../src/veins/kinds';
import { nameFor } from '../src/veins/land';
import { front } from './front';

const DAY = 24;

/** Une ville à l'étroit, le jour où des volontaires la quittent. */
function leaving() {
  const f = front(420, 40), { p, sim, A, B, C } = f;
  endWar(A, B, 0);
  for (const t of [A, B, C]) Object.assign(t, { age: 7, atWar: [], truce: {}, grain: 60 * t.population, herd: 40 });
  A.capacity = A.population / 1.4;
  A.fireFirsts |= FireFirst.Kept | FireFirst.Harvest | FireFirst.Stores | FireFirst.Land;
  A.told |= (1 << Job.Potter) | (1 << Job.Priest) | TOLD_GRANARY | TOLD_HALL;
  A.feastTold = true;
  p.members[A.id].forEach((i, k) => ((p.job[i] = 0), (p.age[i] = 14 + (k % 40)), (p.curiosity[i] = 0.7), (p.caution[i] = 0.2)));
  let day = 0;
  const days = (n: number, until?: () => boolean) => {
    for (const end = day + n; day < end; ) {
      dailyDaughters(p, sim.world, sim.rng, sim.chronicle, ++day * DAY, day);
      if (until?.()) return true;
    }
    return false;
  };
  expect(days(40 * 360, () => A.convoys.length > 0)).toBe(true);
  return { ...f, days, now: () => day * DAY, told: () => sim.chronicle.events.map((e) => e.text) };
}

describe('le carnet, relu', () => {
  it('une cité fille ne raconte pas ce que sa mère savait déjà faire, puis fait ses comptes au bout d’un an', () => {
    const { p, sim, A, days, now, told } = leaving(), tribes = p.tribes.length;
    days(200, () => p.tribes.length > tribes);
    const d = p.tribes[tribes];
    expect(d.fireFirsts & (FireFirst.Kept | FireFirst.Harvest | FireFirst.Stores | FireFirst.Land)).toBe(FireFirst.Kept | FireFirst.Harvest | FireFirst.Stores | FireFirst.Land);
    expect(d.told & ((1 << Job.Potter) | TOLD_GRANARY)).toBe((1 << Job.Potter) | TOLD_GRANARY);
    // Mais son premier palais reste à bâtir, et reste une nouvelle.
    expect(d.told & TOLD_HALL).toBe(0);
    expect([d.feastTold, reborn(p, d, now()), reborn(p, A, now())]).toEqual([true, true, false]);
    // Elle repasse par les âges de sa mère sans l'annoncer.
    d.age = 3;
    const before = told().length;
    dailyInventions(p, sim.chronicle, now());
    expect(told().slice(before).filter((s) => s.includes('entre dans') && s.includes(d.name))).toEqual([]);
    // Un an après : combien ils sont, qui fait quoi, une seule fois.
    p.refreshMembers();
    p.job[p.members[d.id].find((i) => p.sex[i])!] = Job.Potter;
    d.granary = 1;
    const last = () => told().at(-1)!;
    expect(days(361, () => /Un an a passé|Premier anniversaire/.test(last()))).toBe(true);
    expect(last()).toContain(`${d.population} personnes`);
    days(2 * 360);
    const year = told().filter((s) => /Un an a passé|Premier anniversaire/.test(s));
    expect(year).toHaveLength(1);
    expect(year[0]).toContain('un potier et un grenier');
    expect(momentKind(year[0])).toMatchObject({ icon: 'users', weight: 6 });
    expect(nationWords(year[0], new Map([[A.name, 'Tartur']]))).not.toContain(`tribu ${A.name}`);
  });

  it('on ne gèle plus en route : il y a un poêle, ou un feu au milieu des charrettes', () => {
    const { p, sim, A, now } = leaving(), folk = [...A.convoys[0].folk];
    for (let h = 1; h <= 30 * DAY; h++) {
      sim.climate.temperature.fill(-30);
      for (const i of folk) (p.hunger[i] = p.thirst[i] = p.sick[i] = 0);
      updatePeople(p, sim.world, sim.climate, sim.fire, sim.rng, sim.chronicle, now() + h, h % DAY);
    }
    const well = folk.filter((i) => p.alive[i] && p.health[i] > 0.5);
    expect(well.length).toBeGreaterThan(folk.length - 3);
  });

  it('chaque ressource descend de la mine dans ce qu’il lui faut', () => {
    for (const k of VEIN_KINDS) expect(VEINS[k].load).toMatch(/^premi(ers|ères) \p{L}+$/u);
    expect(`${VEINS.petrole.load} ${VEINS.petrole.of}`).toBe('premiers barils de pétrole');
  });

  it('un deuxième filon du même nom a le sien, et l’on n’en manque jamais', () => {
    const { p, sim } = front(60, 40), rng = sim.rng;
    p.lodes.list = PLACES.fer.map((name) => ({ name }) as (typeof p.lodes.list)[number]);
    const names = Array.from({ length: 30 }, () => {
      const name = nameFor(p, rng, 'fer');
      p.lodes.list.push({ name } as (typeof p.lodes.list)[number]);
      return name;
    });
    expect(new Set([...names, ...PLACES.fer]).size).toBe(30 + PLACES.fer.length);
    expect(names.filter((n) => n.endsWith('d’en haut')).length).toBeLessThan(10);
  });

  it('les façons de dire tournent avant de se répéter', () => {
    const { p } = front(60, 40), ways = ['a', 'b', 'c'];
    expect(Array.from({ length: 6 }, () => anew(p, 'essai', ways)).join('')).toBe('abcabc');
  });
});
