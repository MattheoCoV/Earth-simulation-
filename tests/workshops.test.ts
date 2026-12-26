import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { Job, performWork } from '../src/society/trades';
import { SHOP, SHOPS, dailyWorkshops, hasShop, idleWords, raiseShop, shopWaits, shopWork, wreckShops } from '../src/society/workshops';

/** Un village de 80 habitants, bien nourri, avec un forgeron et une potière. */
function village(found: string[]) {
  const sim = new Simulation(7), p = sim.people, t = p.tribes[1];
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  for (const o of p.tribes) (o.population = 0), (o.chief = o.ruler = -1);
  for (let j = 0; j < 80; j++) p.add(t, t.campX, t.campY, 20 + (j % 20), j % 2, `P${j}`, new Rng(j + 1));
  t.fireFirsts |= FireFirst.Village;
  t.homes = 16;
  t.grain = 60 * 80;
  t.found = found as typeof t.found;
  t.wood = t.stone = t.clay = 1e6;
  t.ores = { copper: 1e4, tin: 1e4, iron: 1e4, salt: 0 };
  p.refreshMembers();
  const [smith, potter] = p.members[t.id];
  p.job[smith] = Job.Smith;
  p.job[potter] = Job.Potter;
  p.know.iron[smith] = p.know.pottery[potter] = p.know.potwheel[potter] = 1;
  const told = (s: string) => sim.chronicle.events.some((e) => e.text.includes(s));
  const toil = (i: number, n: number) => { for (let k = 0; k < n; k++) performWork(p, i, t, sim.world, sim.rng, k); };
  const none = () => SHOPS.forEach((s) => (t.shops[s] = 0));
  return { sim, p, t, smith, potter, told, toil, none };
}

describe('les ateliers', () => {
  it('sans forge, ni arme ni outil de métal ; avec elle, le forgeron s’y remet', () => {
    const { sim, p, t, smith, told, toil, none } = village(['iron', 'polish']);
    none();
    dailyWorkshops(p);
    expect(t.shop).toBe('forge');
    expect(shopWaits(t)).toBe(true);
    expect(idleWords(t, Job.Smith)).toContain('en attendant une forge');
    toil(smith, 300);
    expect(t.arms).toBe(0);
    const slow = t.tools;
    expect(slow).toBeGreaterThan(0);
    for (let k = 0; k <= SHOP.forge.hours; k++) raiseShop(p, t, sim.chronicle, k);
    expect(hasShop(t, 'forge')).toBe(true);
    expect(told('achève sa forge')).toBe(true);
    t.tools = 0;
    toil(smith, 300);
    expect(t.arms).toBeGreaterThan(2);
    expect(t.tools).toBeGreaterThan(2 * slow);
  });

  it('avant l’époque voulue, aucun atelier n’est nécessaire', () => {
    const { p, t, none } = village(['polish', 'pottery', 'weave', 'brew']);
    none();
    dailyWorkshops(p);
    expect(t.shop).toBe('');
    for (const s of SHOPS) expect(shopWork(t, s)).toBe(1);
    expect(packPeople(p).tribes[t.id].shops.lacks).toEqual([]);
  });

  it('le four triple presque le travail au tour', () => {
    const { t, potter, toil, none } = village(['pottery', 'potwheel']);
    none();
    toil(potter, 200);
    const before = t.jars;
    t.jars = 0;
    t.shops.potier = 1;
    toil(potter, 200);
    expect(t.jars).toBeGreaterThan(2.5 * before);
  });

  it('une planète d’avant ces règles garde ses ateliers', () => {
    const { p, t } = village(['iron', 'mail']);
    expect(t.shops.forge).toBe(-1);
    dailyWorkshops(p);
    expect(t.shops.forge).toBe(1);
    expect(t.shops.armurerie).toBe(1);
    expect(t.shops.fonderie).toBe(0);
    // Un savoir nouveau, lui, demande de bâtir.
    t.found.push('powder');
    t.population = 120;
    dailyWorkshops(p);
    expect(t.shop).toBe('fonderie');
  });

  it('le feu arrête la forge, et on la rebâtit', () => {
    const { sim, p, t, told } = village(['iron']);
    dailyWorkshops(p);
    wreckShops(t, 1, 'feu', sim.rng, sim.chronicle, 5);
    expect(shopWork(t, 'forge')).toBe(0);
    expect(told('a brûlé')).toBe(true);
    dailyWorkshops(p);
    expect(t.shop).toBe('forge');
    expect(packPeople(p).tribes[t.id].shops.lacks).toContain('forge');
  });
});
