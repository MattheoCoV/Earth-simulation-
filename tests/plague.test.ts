import { describe, expect, it } from 'vitest';
import { FireFirst, packPeople, type Tribe } from '../src/agents/people';
import { Rng } from '../src/core/rng';
import { loadSim, saveSim } from '../src/core/save';
import { Simulation } from '../src/core/simulation';
import { TICKS_PER_DAY } from '../src/core/time';
import { markets } from '../src/society/money';
import { dailyPlague } from '../src/society/plague';
import { Job } from '../src/society/trades';


/** Une seule planète pour tous les essais : on en reprend une copie à chaque fois. */
const BLANK = saveSim(new Simulation(7));
function towns(seed = 1, n = 150) {
  const sim = loadSim(BLANK, true).sim, p = sim.people;
  for (let i = 0; i < p.count; i++) p.alive[i] = 0;
  p.tribes.forEach((t, k) => {
    t.population = 0;
    t.campX = p.tribes[0].campX + 3 * (k % 2);
    t.campY = p.tribes[0].campY + 3 * (k >> 1);
    for (let j = 0; j < n; j++) p.add(t, t.campX, t.campY, 5 + (j % 50), j % 2, `P${t.id}-${j}`, new Rng(j + 1));
    t.fireFirsts |= FireFirst.Village;
    t.granary = t.hall = t.shelter = t.market = 1;
    t.grain = 60 * t.population;
  });
  p.refreshMembers();
  for (const a of p.tribes) {
    a.chief = a.ruler = p.members[a.id][20];
    p.caution[a.chief] = 0.9;
    for (const b of p.tribes) if (a.id < b.id) (a.roads[b.id] = 0.8), (a.relations[b.id] = b.relations[a.id] = 0.3);
  }
  const rng = new Rng(seed);
  /** Un jour passe : la mort d'une personne se fait ici (dans la partie, c'est people.ts qui la retire). */
  const pass = (day: number) => {
    dailyPlague(p, sim.world, rng, sim.chronicle, day * TICKS_PER_DAY, day);
    for (let i = 0; i < p.count; i++) if (p.alive[i] && p.health[i] <= 0) (p.alive[i] = 0), p.tribes[p.tribe[i]].population--;
  };
  const told = (s: string) => sim.chronicle.events.filter((e) => e.text.includes(s)).length;
  return { sim, p, pass, told };
}

describe('la grande peste', () => {
  it('prend une ville, suit les marchands, tue autour d’une personne sur trois, puis s’en va', () => {
    const shares: number[] = [];
    let reached = 0, spread = 0;
    for (let s = 0; s < 6; s++) {
      const { p, pass, told } = towns(s + 1), A = p.tribes[0];
      const folk = p.members[A.id];
      for (const t of p.tribes) p.caution[t.chief] = 0.1; // personne ne pense à fermer
      A.pest = 1;
      A.pestFolk = A.population;
      A.pests = 1;
      for (const i of folk.slice(0, 4)) p.pest[i] = 1;
      for (let d = 1; d < 400; d++) pass(d);
      expect(p.tribes.every((t) => !t.pest)).toBe(true);
      for (const t of p.tribes) if (t.pests) shares.push(1 - t.population / 150), reached++;
      if (told('La peste entre')) spread++;
    }
    expect(spread).toBeGreaterThan(3);
    expect(reached).toBeGreaterThan(14);
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    expect(mean).toBeGreaterThan(0.2);
    expect(mean).toBeLessThan(0.45);
  });

  it('au temps des usines, la brique arrête presque la peste ; dès que l’on connaît le microbe, on sait quoi faire', () => {
    const run = (age: number, germ: boolean) => {
      let dead = 0, folk = 0, text = '';
      for (let s = 0; s < 6; s++) {
        const { sim, p, pass } = towns(s + 20), A = p.tribes[0];
        for (const t of p.tribes) {
          p.caution[t.chief] = 0.1;
          t.age = age;
          t.modern.open = age >= 10;
          if (germ) t.modern.known.microbes = 0.05;
        }
        A.pest = 1;
        A.pestFolk = A.population;
        A.pests = 1;
        for (const i of p.members[A.id].slice(0, 4)) p.pest[i] = 1;
        for (let d = 1; d < 400; d++) pass(d);
        dead += 150 - A.population;
        folk += 150;
        text += sim.chronicle.events.map((e) => e.text).join('\n');
      }
      return { share: dead / folk, text };
    };
    const old = run(9, false), lights = run(11, false), steam = run(12, false), lab = run(12, true);
    expect(old.share).toBeGreaterThan(0.2);
    expect(lights.share).toBeLessThan(old.share);
    expect(steam.share).toBeLessThan(0.14);
    expect(lab.share).toBeLessThan(0.05);
    expect(lab.share).toBeLessThan(steam.share);
    expect(lab.text).not.toMatch(/air mauvais|pieds nus/);
  });

  it('qui est frappé à mort meurt vraiment, même soigné, bien nourri et au repos', () => {
    const { sim, p } = towns(), A = p.tribes[0], folk = [...p.members[A.id]];
    for (const i of folk) (p.hunger[i] = p.thirst[i] = 0), (p.kHeal[i] = 1);
    const struck = folk.slice(30, 60);
    for (const i of struck) (p.health[i] = 0), (p.sick[i] = 1);
    for (let h = 0; h < 48; h++) sim.step();
    expect(struck.filter((i) => p.alive[i] && p.names[i].startsWith(`P${A.id}-`)).length).toBe(0);
  });

  it('une ville qui l’a déjà vue ferme ses portes quarante jours', () => {
    const { sim, p, pass, told } = towns(), [A, B] = p.tribes;
    A.pest = 5;
    A.pestFolk = 150;
    for (const i of p.members[A.id].slice(0, 20)) p.pest[i] = 2;
    B.pests = 1;
    B.pestSafe = 1e9;
    expect(markets(p, B).length).toBeGreaterThan(0);
    for (let d = 1; d < 8; d++) pass(d);
    expect(B.shut).toBeGreaterThan(30);
    expect(markets(p, B)).toHaveLength(0);
    expect(told('première quarantaine')).toBe(1);
    expect(packPeople(p).tribes[A.id].plague.ill).toBeGreaterThan(0);
    const copy = loadSim(saveSim(sim), true).sim.people;
    expect(copy.tribes[B.id].shut).toBe(B.shut);
    expect(Array.from(copy.pest.slice(0, 50))).toEqual(Array.from(p.pest.slice(0, 50)));
  });
});

describe('quand les bras manquent', () => {
  const lordship = (t: Tribe, p: ReturnType<typeof towns>['p']) => {
    t.rank = 'comté';
    t.rule = 'chef';
    t.keep = 1;
    for (const i of p.members[t.id].slice(30, 90)) if (p.age[i] >= 16) p.serf[i] = 1;
    t.serfs = p.members[t.id].filter((i) => p.serf[i]).length;
  };
  it('un seigneur généreux libère ses serfs, un autre fait une loi', () => {
    let freed = 0, laws = 0;
    for (const g of [0.95, 0.05]) {
      const { p, pass, told } = towns(), t = p.tribes[0];
      lordship(t, p);
      p.generosity[t.chief] = g;
      t.scarce = 0.6;
      for (let d = 1; d < 1500; d++) pass(d);
      if (told('leur rend la liberté')) freed++;
      if (told('fait écrire une loi')) laws++;
    }
    expect(freed).toBeGreaterThan(0);
    expect(laws).toBe(1);
  });

  it('les fourches montent au château : parfois il tombe, le plus souvent les chevaliers gagnent', () => {
    let won = 0, lost = 0;
    for (let s = 0; s < 12; s++) {
      const { p, pass } = towns(s + 1), t = p.tribes[0];
      lordship(t, p);
      p.generosity[t.chief] = 0.05;
      t.statute = true;
      t.scarce = 1;
      t.grudge = 0.8;
      for (const i of p.members[t.id].slice(20, 28)) p.job[i] = Job.Knight;
      for (let d = 1; d < 4 * 360 && t.revoltAt < 0; d++) pass(d);
      if (t.revoltAt < 0) continue;
      if (t.serfs) lost++;
      else won++;
    }
    expect(won).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(0);
  });
});

describe('les pluies sans fin', () => {
  it('arrivent rarement, durent longtemps et noient les champs', () => {
    const sim = new Simulation(7), a = sim.anomalies;
    let days = 0, seen = 0;
    for (let d = 0; d < 60 * 360; d += 7) {
      a.weekly(d, 7);
      for (const x of a.started) if (x.kind === 'pluie') seen++, (days += x.end - x.start);
    }
    expect(seen).toBeGreaterThan(1);
    expect(days / seen).toBeGreaterThan(400);
  });
});
