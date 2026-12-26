import { describe, expect, it } from 'vitest';
import { leaderOf, type Tribe } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { nationWords } from '../src/events/nations';
import { worthTelling } from '../src/events/news';
import { KNOWS, SKILLS, dailyFire, skillTables } from '../src/mind/learning';
import { dailyInventions } from '../src/mind/inventions';
import { atWar, bonds, remember, startWar } from '../src/society/diplomacy';
import { callRealm, followersRest, submit } from '../src/society/realm';
import { shareSkills } from '../src/society/contact';
import { isMajor } from '../src/ui/chronicle';
import { momentKind } from '../src/ui/moments';
import { VEINS, VEIN_KINDS, wordsAt } from '../src/veins/kinds';

/** Une chronique qu'on peut lire : une nouvelle, une phrase, avec les noms de la carte et les mots de l'époque. */
function lands(n: number) {
  const sim = new Simulation(5, 256, 128), p = sim.people;
  while (p.tribes.length < n) {
    const t = structuredClone({ ...p.tribes[0], language: undefined }) as unknown as Tribe;
    Object.assign(t, { language: p.tribes[0].language, id: p.tribes.length, name: `Peuple${'abcdefghijkl'[p.tribes.length]}`, population: 0, overlord: -1, atWar: [], allies: [] });
    p.tribes.push(t);
  }
  for (const t of p.tribes) while (t.population < 20) p.add(t, t.campX, t.campY, 25, sim.rng.int(2), 'Nou', sim.rng);
  p.refreshMembers();
  for (const t of p.tribes) p.caution[leaderOf(p, t)] = 0;
  const told = (s: string) => sim.chronicle.events.filter((e) => e.text.includes(s));
  return { sim, p, told, t: p.tribes as Tribe[] };
}

describe('une chronique plus lisible', () => {
  it('dit en une phrase que tous les vassaux suivent leur suzerain, puis rentrent avec lui', () => {
    const { sim, p, told, t } = lands(8);
    const [A, B, ...rest] = t, lords = rest.slice(0, 4), own = rest[4];
    for (const V of [...lords, own]) submit(p, V, A, 'conquête', 0), (V.strain = 0);
    // Celle-ci se battait déjà, pour ses propres raisons.
    startWar(own, B, 0);
    own.aims[B.id] = 'vengeance';
    startWar(A, B, 0);
    callRealm(p, A, B, sim.chronicle, 0);
    expect(lords.every((V) => atWar(V, B))).toBe(true);
    expect(told('appelle ses vassaux, et 4 viennent')).toHaveLength(1);
    expect(told('envoie ses guerriers auprès')).toHaveLength(0);

    const home = followersRest(p, A, B, 0);
    expect(home.sort((x, y) => x.id - y.id)).toEqual(lords);
    expect(lords.some((V) => atWar(V, B))).toBe(false);
    expect(atWar(own, B)).toBe(true);
  });

  it('un village éclairé par la ville n’oublie ni ses gestes ni le feu', () => {
    const after = (lent: number) => {
      const { sim, p, t: [A] } = lands(2);
      A.found = ['spear'] as Tribe['found'];
      A.fireFirsts = 255;
      A.campFire = 0;
      A.fireDays = 40;
      A.modern.lent = lent;
      for (const i of p.members[A.id]) p.kMake[i] = p.kFeed[i] = 0;
      dailyInventions(p, sim.chronicle, 0);
      dailyFire(p, sim.chronicle, 0);
      return { kept: A.found.length, lost: sim.chronicle.events.filter((e) => /perdu|foudre…/.test(e.text)).length };
    };
    expect(after(0).kept).toBe(0);
    expect(after(0).lost).toBeGreaterThan(1);
    expect(after(12)).toEqual({ kept: 1, lost: 0 });
  });

  it('perdre dix savoirs le même jour fait une phrase, pas dix', () => {
    const { sim, p, t: [A] } = lands(2);
    A.found = ['spear', 'bow', 'needle', 'pottery', 'copper', 'wheel'] as Tribe['found'];
    dailyInventions(p, sim.chronicle, 0);
    const said = sim.chronicle.events.filter((e) => e.text.startsWith('Plus personne'));
    expect(A.found).toEqual([]);
    expect(said).toHaveLength(1);
    expect(said[0].text).toMatch(/ ni .+, et 2 autres savoirs sont partis avec\.$/);
  });

  it('une visite où l’on apprend plusieurs gestes se raconte d’un trait', () => {
    const { sim, p, t: [A, B] } = lands(2);
    const [i, j] = [p.members[A.id][0], p.members[B.id][0]], { all } = skillTables(p);
    for (const s of ['fire', 'bow', 'needle'].map((id) => SKILLS.indexOf(id as (typeof SKILLS)[number])).filter((n) => n >= 0)) {
      for (const m of p.members[B.id]) all[s][m] = 0;
      (all[s][i] = 1), (all[s][j] = KNOWS - 0.01);
    }
    shareSkills(p, i, j, A, B, 1, sim.chronicle, 0);
    const said = sim.chronicle.events.filter((e) => e.text.includes(' apprend de '));
    expect(said).toHaveLength(1);
    expect(said[0].text).toContain(' et à ');
  });

  it('dans un monde plein, un premier troc entre deux hameaux n’est plus une nouvelle', () => {
    const small = lands(3), full = lands(3);
    while (full.p.tribes.length < 14) full.p.tribes.push({ ...full.p.tribes[0], id: full.p.tribes.length } as Tribe);
    expect(worthTelling(small.p, small.t[0], small.t[1])).toBe(true);
    expect(worthTelling(full.p, full.t[0], full.t[1])).toBe(false);
    full.t[1].city = 'Tartur';
    expect(worthTelling(full.p, full.t[0], full.t[1])).toBe(true);
  });

  it('raconte une alliance de l’extérieur, pas à la première personne', () => {
    const { t: [A, B] } = lands(2);
    remember(A, B, 'troc', 0.4, 'nous faisons du troc', 0);
    remember(A, B, 'aide', 0.3, 'ils nous ont nourris pendant la famine', 0);
    remember(A, B, 'tue', -0.9, 'ils ont tué Nou', 0);
    expect(bonds(A, B)).toEqual(['elles font du troc', 'l’une a nourri l’autre pendant la famine']);
  });

  it('garde les bonnes icônes quand la ville remplace la tribu', () => {
    const nations = new Map([['Bialial', 'Tartur']]);
    for (const text of ['Dol (Eve) apprend de la tribu Bialial à polir la pierre.', 'La tribu Eve attaque le village de la tribu Bialial.', 'Plus personne dans la tribu Bialial ne sait polir la pierre ni faire du feu : ces savoirs sont perdus.'])
      expect(momentKind(nationWords(text, nations))).toEqual(momentKind(text));
    expect(isMajor(nationWords("L'armée de la tribu Bialial rentre avec 3 captifs.", nations))).toBe(false);
    expect(isMajor(nationWords('Nou quitte la tribu Bialial et s\'installe chez la tribu Eve.', nations))).toBe(false);
  });

  it('parle des gisements avec les mots de l’époque', () => {
    expect(wordsAt('etain', 0).without).toContain('épées');
    expect(wordsAt('etain', 15).without).not.toContain('épées');
    for (const k of VEIN_KINDS) for (const era of [0, 11, 12, 16]) expect(wordsAt(k, era).makes.length).toBeGreaterThan(5);
    // Aucune phrase d'autrefois ne parle déjà de ce qui n'existe pas encore.
    for (const k of ['sel', 'etain', 'or', 'fer', 'gemmes'] as const) expect(VEINS[k].makes + VEINS[k].without).not.toMatch(/rails|usine|banque|conserve/);
  });
});
