import { describe, expect, it } from 'vitest';
import { packPeople, type People, type Tribe } from '../src/agents/people';
import { Status, dailyBondage, enslave, exchangeCaptives, isCaptive, statusLine } from '../src/society/bondage';
import { LEVY_CAP, enact, hasLaw, monthlyLaws, wrong } from '../src/society/laws';
import { called, citizens, dailyPolity, shake, vacancy, will } from '../src/society/polity';
import { Job, dailyTrades } from '../src/society/trades';
import { front } from './front';

const DAY = 24;

/** Un village sans guerre, avec sa grande maison et un scribe, et de quoi laisser passer les mois ou les jours. */
function town(pop = 120) {
  const f = front(pop, 60);
  const { p, sim, A } = f;
  A.hall = 1;
  A.hallKind = 'temple';
  A.found.push('writing');
  const scribe = p.members[A.id].find((i) => i !== A.chief)!;
  p.job[scribe] = Job.Scribe;
  const months = (n: number, until: () => boolean) => {
    for (let k = 0; k < n; k++) {
      monthlyLaws(p, A, sim.rng, sim.chronicle, k * 30 * DAY);
      if (until()) return k;
    }
    return -1;
  };
  const govern = (days: number, until?: () => boolean, from = 0) => {
    for (let d = from; d < from + days; d++) {
      dailyPolity(p, sim.rng, sim.chronicle, d * DAY, d);
      if (until?.()) return d;
    }
    return -1;
  };
  const council = () => {
    A.voice = 0.65;
    p.alive[A.chief] = 0;
    return vacancy(p, A, sim.chronicle, 0, 'Le vieux chef est mort');
  };
  return { ...f, months, govern, council };
}

const setTemper = (p: People, t: Tribe, key: 'generosity' | 'caution', v: number) => {
  for (const i of p.members[t.id]) p[key][i] = v;
};

/** n personnes de B, prises par A. */
function prisoners(f: ReturnType<typeof town>, n: number, tick = 0): number[] {
  const { p, A, B } = f;
  const list = p.members[B.id].filter((i) => i !== B.chief).slice(0, n);
  for (const i of list) enslave(p, i, A, -1, tick);
  for (const i of list) p.health[i] = 1;
  return list;
}

describe('les lois écrites', () => {
  it('un tort qui revient finit gravé dans la pierre, pas avant, et pas sans personne pour écrire', () => {
    const { p, A, months, told } = town();
    wrong(A, 'mesures', 0.2);
    expect(months(12, () => A.laws.length > 0)).toBe(-1);
    wrong(A, 'mesures', 1);
    for (const i of p.members[A.id]) if (p.job[i] === Job.Scribe) p.job[i] = Job.None;
    expect(months(60, () => A.laws.length > 0)).toBe(-1);
    p.job[p.members[A.id][5]] = Job.Scribe;
    expect(months(120, () => hasLaw(A, 'mesures'))).toBeGreaterThanOrEqual(0);
    expect(told('Une seule mesure pour le grain')).toBe(true);
    expect(told('première loi écrite')).toBe(true);
  });

  it('un chef avide repousse la loi qui limite l’impôt ; après une révolte, il cède vite', () => {
    const { p, A, months } = town();
    setTemper(p, A, 'generosity', 0.05);
    const wait = (crisis: number) => {
      let sum = 0;
      for (let k = 0; k < 12; k++) {
        A.laws = [];
        A.wrongs = { impot: 1.2 };
        A.crisis = crisis;
        const n = months(2000, () => hasLaw(A, 'impot'));
        expect(n).toBeGreaterThanOrEqual(0);
        sum += n;
      }
      return sum / 12;
    };
    expect(wait(0)).toBeGreaterThan(2 * wait(1));
  });

  it('une fois la loi gravée, le chef ne prend plus davantage', () => {
    const { p, sim, A } = town();
    setTemper(p, A, 'generosity', 0.05);
    A.levy = 0.3;
    enact(p, A, 'impot', sim.chronicle, 0);
    expect(A.levy).toBeLessThanOrEqual(LEVY_CAP);
    for (let d = 0; d < 400; d++) dailyTrades(p, sim.rng, sim.chronicle, d * DAY, d);
    expect(A.levy).toBeLessThanOrEqual(LEVY_CAP);
  });
});

describe('conseils et citoyens', () => {
  it('à la mort du chef, les plus écoutés gardent le pouvoir entre eux seulement si leur avis compte déjà', () => {
    const { p, sim, A, told } = town();
    A.voice = 0.2;
    expect(vacancy(p, A, sim.chronicle, 0, 'Le vieux chef est mort')).toBe(false);
    expect(A.rule).toBe('chef');
    A.voice = 0.65;
    expect(vacancy(p, A, sim.chronicle, 0, 'Le vieux chef est mort')).toBe(true);
    expect(A.rule).toBe('conseil');
    expect(A.council.length).toBeGreaterThanOrEqual(5);
    expect(A.council).toContain(A.chief);
    expect(told('gouvernée par un conseil')).toBe(true);
  });

  it('à plusieurs, on décide selon le caractère de tous et non du seul chef', () => {
    const { p, A, council } = town();
    setTemper(p, A, 'caution', 0.9);
    expect(council()).toBe(true);
    p.caution[A.chief] = 0;
    const alone = p.caution[A.chief];
    expect(will(p, A).caution).toBeGreaterThan(alone + 0.4);
  });

  it('le conseil s’ouvre aux citoyens, qui élisent quelqu’un chaque année ; les captifs n’ont pas de voix', () => {
    const f = town(150);
    const { p, A, govern, council, told } = f;
    council();
    const [captive] = prisoners(f, 6);
    A.captives = 6;
    A.arms = 200;
    setTemper(p, A, 'caution', 0.1);
    A.laws = (['sang', 'impot', 'dette', 'mesures', 'captifs'] as const).map((kind) => ({ kind, tick: 0, by: 'le conseil' }));
    const day = govern(360 * 30, () => A.rule === 'citoyens');
    expect(day).toBeGreaterThan(360 * 4);
    expect(told('ce sont des citoyens')).toBe(true);
    expect(citizens(p, A)).not.toContain(captive);

    const leaders = new Set<number>();
    govern(360 * 4, () => (leaders.add(A.chief), false), day + 1);
    expect(leaders.size).toBeGreaterThanOrEqual(3);

    // Tous les neuf jours, au matin, on se réunit.
    const voter = citizens(p, A).find((i) => i !== A.chief)!;
    const days = Array.from({ length: 18 }, (_, d) => d).filter((d) => called(p, A, voter, d, 10));
    expect(days.length).toBeGreaterThanOrEqual(2);
    expect(called(p, A, voter, days[0], 20)).toBe('');
    expect(called(p, A, captive, days[0], 10)).toBe('');
    expect(packPeople(p).tribes.find((t) => t.id === A.id)?.polity.citizens).toBe(citizens(p, A).length);
  });

  it('quand plus personne ne retient le pouvoir, quelqu’un d’ambitieux le prend seul', () => {
    const { p, A, govern, council, told } = town();
    council();
    const who = A.council[1];
    for (const i of p.members[A.id]) p.prestige[i] = Math.min(p.prestige[i], 0.4);
    p.prestige[who] = 5;
    p.drive[who] = 1;
    p.caution[who] = p.generosity[who] = 0;
    A.voice = 0;
    shake(A, 1);
    expect(govern(360 * 30, () => A.rule === 'chef')).toBeGreaterThanOrEqual(0);
    expect(A.chief).toBe(who);
    expect(told('fait occuper la place')).toBe(true);
  });
});

describe('captifs et dettes', () => {
  it('le vainqueur ramène des captifs, qui marchent derrière l’armée et ne portent plus d’armes', () => {
    const { p, A, B, days, march, told } = front(140, 60);
    for (const i of p.members[A.id]) p.generosity[i] = 0.1;
    // Ceux-là ne se rendront pas sans se battre.
    for (const i of p.members[B.id]) p.caution[i] = 0;
    B.memory[A.id] = [{ key: 'pille', tick: 0, w: -2, why: 'ils ont pillé notre village' }];
    A.found.push('iron');
    A.arms = 90;
    const army = march();
    const theirs = () => Array.from({ length: p.count }, (_, i) => i).filter((i) => isCaptive(p, i) && p.origin[i] === B.id);
    expect(days(400, () => theirs().length > 0)).toBe(true);
    const taken = theirs();
    expect(army.captives).toEqual(expect.arrayContaining(taken));
    expect(taken.every((i) => p.tribe[i] === A.id && !army.men.includes(i))).toBe(true);
    expect(taken.length).toBeLessThanOrEqual(0.3 * A.population + 1);
    expect(statusLine(p, taken[0], 10)).toContain(`à la tribu ${B.name}`);
    expect(told('captifs')).toBe(true);
    expect(days(200, () => !p.armies.includes(army))).toBe(true);
    expect(taken.filter((i) => p.alive[i]).every((i) => p.army[i] < 0)).toBe(true);
  });

  it('la paix rend à chacun les siens', () => {
    const f = town();
    const taken = prisoners(f, 8);
    const before = f.B.population;
    expect(exchangeCaptives(f.p, f.A, f.B)).toBe(8);
    expect(f.B.population).toBe(before + 8);
    expect(taken.every((i) => f.p.tribe[i] === f.B.id && f.p.status[i] === Status.Free && f.p.origin[i] < 0)).toBe(true);
  });

  it('certains s’échappent ; la loi libère les autres au bout de sept ans', () => {
    const f = town();
    const { p, sim, world, A, B, told } = f;
    const taken = prisoners(f, 9);
    enact(p, A, 'captifs', sim.chronicle, 0);
    for (let d = 0; d < 360 * 7 + 2; d++) dailyBondage(p, sim.rng, sim.chronicle, d * DAY, world);
    expect(taken.some((i) => isCaptive(p, i))).toBe(false);
    expect(taken.some((i) => p.tribe[i] === A.id)).toBe(true);
    expect(taken.every((i) => p.tribe[i] === A.id || p.tribe[i] === B.id)).toBe(true);
    expect(told('la loi le veut')).toBe(true);
  });

  it('trop de captifs, pas de gardes et la faim : ils se soulèvent, et sans pays où rentrer ils en fondent un', () => {
    const f = town(60);
    const { p, sim, world, A, B } = f;
    const taken = prisoners(f, 40);
    for (const i of p.members[B.id]) p.alive[i] = 0;
    B.population = 0;
    const tribes = p.tribes.length;
    let won = false;
    for (let d = 0; d < 360 * 20 && !won; d++) {
      for (const i of taken) if (isCaptive(p, i)) (p.boundAt[i] = d * DAY), (p.health[i] = 1), (p.hunger[i] = 0.9);
      // Une ville que ses gens d'armes ont quittée.
      for (const i of p.members[A.id]) if (!isCaptive(p, i)) p.health[i] = 0.3;
      dailyBondage(p, sim.rng, sim.chronicle, d * DAY, world);
      won = p.tribes.length > tribes;
    }
    expect(won).toBe(true);
    const free = p.tribes[p.tribes.length - 1];
    expect(free.population).toBeGreaterThanOrEqual(10);
    expect(taken.some((i) => p.tribe[i] === free.id && p.status[i] === Status.Free)).toBe(true);
    expect(free.relations[A.id]).toBeLessThan(0);
  });

  it('qui emprunte au grenier du chef sans pouvoir rendre finit par le servir ; la loi efface les dettes', () => {
    const { p, sim, world, A } = town();
    setTemper(p, A, 'generosity', 0.2);
    for (let d = 0; d < 400 && !A.debtors; d++) {
      A.grain = A.reserved = 400;
      for (const i of p.members[A.id]) p.hunger[i] = 0.8;
      dailyBondage(p, sim.rng, sim.chronicle, d * DAY, world);
    }
    expect(A.debtors).toBeGreaterThan(0);
    expect(A.wrongs.dette).toBeGreaterThan(0);
    const bound = p.members[A.id].filter((i) => p.status[i] === Status.Debtor);
    expect(bound).not.toContain(A.chief);
    enact(p, A, 'dette', sim.chronicle, 400 * DAY);
    expect(bound.every((i) => p.status[i] === Status.Free && p.debt[i] === 0)).toBe(true);
    for (let d = 400; d < 800; d++) {
      A.grain = A.reserved = 400;
      for (const i of p.members[A.id]) p.hunger[i] = 0.8;
      dailyBondage(p, sim.rng, sim.chronicle, d * DAY, world);
    }
    expect(A.debtors).toBe(0);
  });
});
