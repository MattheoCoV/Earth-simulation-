import { addHomes, countRoofs } from '../src/society/homes';
import { describe, expect, it } from 'vitest';
import { front } from './front';
import { FireFirst, packPeople, tileAt, type Tribe } from '../src/agents/people';
import { dailyDiplomacy, endWar } from '../src/society/diplomacy';
import { type Need, dailyNeeds, lacks, options } from '../src/society/needs';
import { Territory } from '../src/society/territory';

/** Trois villages en paix, qui se connaissent. Ni A, ni ses voisins ne manquent de rien au départ. */
function country() {
  const f = front(80, 60);
  const { sim, p, world, A, B, C } = f;
  endWar(A, B, 0);
  p.land = new Territory(world.width * world.height);
  for (const X of [A, B, C]) {
    X.memory = {};
    X.truce = {};
    X.arms = 0;
    X.found = ['copper'];
    X.fireFirsts |= FireFirst.Shelter;
    X.homes = Math.ceil(X.population / 5);
    countRoofs(X);
    X.capacity = 200;
    for (const Y of [A, B, C]) if (X !== Y) X.relations[Y.id] = 0.1;
    for (const i of p.members[X.id]) (p.hunger[i] = 0.1), (p.thirst[i] = 0.1), (p.clothes[i] = 1), (p.hides[i] = 0);
  }
  let day = 0;
  const pass = (days: number, each?: () => void) => {
    for (const end = day + days; day < end; day++) {
      each?.();
      dailyNeeds(p, world, sim.climate, sim.rng, sim.chronicle, day * 24, day);
    }
  };
  /** Le caractère de tout le monde dans une tribu, donc de son chef. */
  const soul = (t: Tribe, caution: number, generosity: number, sociability: number) => {
    for (const i of p.members[t.id]) (p.caution[i] = caution), (p.generosity[i] = generosity), (p.sociability[i] = sociability);
  };
  const starve = (t: Tribe) => {
    t.grain = t.store = 0;
    for (const i of p.members[t.id]) p.hunger[i] = 0.7;
  };
  return { ...f, pass, soul, starve, now: () => day };
}

/** Plus une terre libre à la ronde. */
const fill = (land: Territory, holder: number) => (land.owner.fill(holder), land.claim.fill(1));

describe('ce qui manque à une tribu', () => {
  it('rien ne manque : personne ne cherche rien', () => {
    const { A, pass } = country();
    pass(200);
    expect(A.answers).toEqual({});
    expect(A.hamlets).toEqual([]);
  });

  it('un village prudent qui a faim fonde un hameau sur une terre libre, et le hameau le nourrit', () => {
    const { p, world, A, B, C, pass, soul, starve, told } = country();
    B.grain = C.grain = 0;
    soul(A, 1, 0.8, 0);
    pass(120, () => starve(A));
    expect(A.answers.nourriture?.way).toBe('étendre');
    expect(A.hamlets.length).toBeGreaterThan(0);
    expect(p.land!.holder(A.hamlets[0].tile)).toBe(A.id);
    expect(world.elevation[A.hamlets[0].tile]).toBeGreaterThanOrEqual(0);
    expect(told('fonder un hameau')).toBe(true);
    A.store = 0;
    pass(10);
    expect(A.store).toBe(0);
    // Quand des familles y vivent (voir country.test.ts), le gibier et le poisson arrivent.
    for (const h of A.hamlets) h.hands = 1;
    pass(10);
    expect(A.store).toBeGreaterThan(1);
  });

  it('un village sociable sans terre libre échange ce qu’il a en trop contre du grain', () => {
    const { p, A, B, C, pass, soul, starve, told } = country();
    fill(p.land!, C.id);
    soul(A, 0.9, 0.9, 1);
    A.tools = 200;
    const grain = B.grain + C.grain;
    let fed = 0;
    pass(80, () => ((fed += A.grain + A.store), starve(A)));
    expect(A.answers.nourriture?.way).toBe('échanger');
    expect(fed).toBeGreaterThan(5);
    expect(B.grain + C.grain).toBeLessThan(grain);
    expect(A.tools).toBeLessThan(200);
    expect(told(/Plutôt que de se battre, elle s'entend avec la tribu/)).toBe(true);
  });

  it('sans terre libre, un chef téméraire et égoïste choisit la conquête, et la guerre dit pourquoi', () => {
    const { sim, p, world, A, B, C, pass, soul, starve, told, now } = country();
    fill(p.land!, C.id);
    A.arms = 60;
    soul(A, 0, 0, 0);
    soul(B, 0.5, 0.5, 0.5);
    pass(80, () => starve(A));
    expect(A.answers.nourriture?.way).toBe('conquérir');
    expect(told('parle de le prendre')).toBe(true);
    for (let d = now(); d < now() + 200 && !A.atWar.length; d++) dailyDiplomacy(p, sim.rng, sim.chronicle, d * 24, world.width);
    expect(A.atWar).toContain(A.answers.nourriture!.target);
    expect(told('nous manquons de nourriture alors qu’ils en ont')).toBe(true);
  });

  it('la même logique vaut pour l’eau, le bois et les peaux', () => {
    const { sim, p, world, A, B, C, pass, soul } = country();
    fill(p.land!, C.id);
    soul(A, 1, 1, 1);
    const here = tileAt(world, A.campX, A.campY);
    const dry = () => {
      sim.climate.water.fill(0);
      for (const t of [B, C]) sim.climate.water[tileAt(world, t.campX, t.campY)] = 255;
      A.well = false;
      world.wood.fill(0);
      for (const t of [B, C]) world.wood[tileAt(world, t.campX, t.campY)] = 255;
      addHomes(A, -A.homes);
      A.fireFirsts |= FireFirst.Shelter | FireFirst.Clothes;
      sim.climate.temperature[here] = -5;
      for (const i of p.members[A.id]) p.clothes[i] = 0;
      B.herd = C.herd = 60;
      // Un voisin à deux jours de marche : assez près pour y puiser.
      B.campX = A.campX + 3;
      B.campY = A.campY;
      sim.climate.water[tileAt(world, B.campX, B.campY)] = 255;
      world.wood[tileAt(world, B.campX, B.campY)] = 255;
    };
    pass(1, dry);
    const level = lacks(p, A, world, sim.climate);
    for (const need of ['eau', 'toit', 'vêtements'] as Need[]) expect(level[need], need).toBeGreaterThan(0.4);
    pass(80, dry);
    for (const need of ['eau', 'toit', 'vêtements'] as Need[]) expect(A.answers[need]?.way, need).toBe('échanger');
    expect(A.carried).toBe(true);
    expect(p.members[A.id].some((i) => p.hides[i] >= 1)).toBe(true);
    // La fiche de la tribu le montre.
    expect(packPeople(p).tribes[A.id].needs.map((n) => n.need)).toContain('eau');
  });

  it('une réponse qui ne change rien perd la confiance de la tribu', () => {
    const { p, world, sim, A, B, C, pass, soul, starve } = country();
    fill(p.land!, C.id);
    soul(A, 0.9, 0.9, 1);
    A.tools = 1000;
    B.grain = C.grain = 1e6;
    pass(900, () => starve(A));
    expect(A.lessons.échanger).toBeLessThan(0.8);
    expect(options(p, A, 'nourriture', world, sim.climate, 900 * 24).length).toBeGreaterThan(0);
  });

  it('après la victoire, la terre convoitée change de mains, et le vaincu ne l’oublie pas', () => {
    const { p, A, B, pass, now } = country();
    fill(p.land!, B.id);
    A.wants.toit = 0.8;
    A.answers.toit = { way: 'conquérir', target: B.id, since: now() * 24, from: 0.8 };
    A.wonOver = B.id;
    pass(10);
    expect(A.hamlets[0]?.from).toBe(B.id);
    expect(p.land!.holder(A.hamlets[0].tile)).toBe(A.id);
    expect(B.memory[A.id].some((m) => m.key === 'terres')).toBe(true);
  });
});
