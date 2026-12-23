import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { noKit } from '../src/society/arms';
import { Simulation } from '../src/core/simulation';
import { performHaul, shortest } from '../src/society/materials';
import { performRaise } from '../src/society/trades';
import { lasting, stockBlock } from '../src/ui/stock';

function village() {
  const sim = new Simulation(5, 256, 128);
  const p = sim.people, t = p.tribes[0];
  p.refreshMembers();
  return { sim, p, t, view: () => packPeople(p).tribes[0] };
}

describe('réserves et armes', () => {
  it('compte les réserves en jours, et les peaux et outils de chacun', () => {
    const { p, t, view } = village();
    t.grain = 0.16 * t.population * 40;
    for (const i of p.members[0]) (p.hides[i] = 0), (p.tool[i] = 0);
    const adults = p.members[0].filter((i) => p.age[i] >= 12);
    p.hides[adults[0]] = 2;
    p.tool[adults[0]] = p.tool[adults[1]] = 1;
    t.tools = 3.7;
    const s = view().stock;
    expect(s.grainDays).toBeCloseTo(40);
    expect(s.hides).toBe(2);
    expect([s.equipped, s.spareTools, s.adults]).toEqual([2, 3, adults.length]);
  });

  it('les armes parties avec une armée restent comptées, à part ; celles d’une garnison sont au village', () => {
    const { p, t, view } = village();
    t.found.push('bronze');
    t.arms = 5;
    const army = (state: string, armed: number) => ({ id: 1, tribe: 0, enemy: 1, target: 1, men: [], path: [], state, armed, mounted: 0, kit: { ...noKit(), spears: 3 }, loot: {}, captives: [] }) as never;
    p.armies.push(army('garnison', 4), army('siège', 7));
    p.tribes[0].atWar = [];
    const s = view().stock;
    expect([s.armsHome, s.armsAway]).toEqual([9, 7]);
    const html = stockBlock(view(), null);
    expect(html).toContain('Armes de bronze</span><b>16</b>');
    expect(html).toContain('9 au village, 7 avec l’armée');
  });

  it('une tribu qui n’a rien le dit, et les durées se lisent bien', () => {
    const { p, t, view } = village();
    t.store = t.grain = t.herd = 0;
    for (const i of p.members[0]) p.provisions[i] = p.hides[i] = p.clothes[i] = p.tool[i] = 0;
    expect(stockBlock(view(), null)).toContain('au jour le jour');
    expect(['0.4', '1.5', '12', '75', '800'].map((d) => lasting(+d))).toEqual(['moins d’un jour', '1 jour', '12 jours', '2 mois', '2 ans']);
  });
});

describe('bois, pierre et argile', () => {
  it('sans rien au tas, l’ouvrier va d’abord chercher de quoi bâtir, puis le chantier en consomme', () => {
    const { sim, p, t } = village();
    t.site = 'grenier';
    const i = p.members[0][0];
    performRaise(p, i, t, sim.world, sim.chronicle, 0);
    expect(t.granary).toBe(0);
    expect(t.wood).toBeGreaterThan(0);
    t.wood = 5;
    performRaise(p, i, t, sim.world, sim.chronicle, 0);
    expect(t.granary).toBeGreaterThan(0);
    expect(t.wood).toBeLessThan(5);
  });

  it('une bande qui sait tailler la pierre fait un tas, et la fiche le montre', () => {
    const { sim, t, view } = village();
    t.fireFirsts |= FireFirst.Tool;
    expect(shortest(t)!.what).toBe('stone');
    for (let k = 0; k < 400; k++) performHaul(t, sim.world);
    expect(shortest(t)).toBeNull();
    expect(stockBlock(view(), sim.world)).toMatch(/Pierre<\/span><b>\d+ charge/);
  });
});
