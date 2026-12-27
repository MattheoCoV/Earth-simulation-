import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { loadSim, saveSim } from '../src/core/save';
import { figureAt, medalRadius, namedAbove } from '../src/render/figures';
import { CALLING_IDS, CALLINGS, callingName, wayOf, type CallingId } from '../src/society/callings';
import { dailyFigures, deedWords, faced, figureOf, figuresView, gift, recap, renownOf, standingAs, type FigureView } from '../src/society/figures';
import { honor } from '../src/society/prestige';
import { kindOf } from '../src/ui/moments';
import { front } from './front';

const DAY = 24;

/** Trois peuples en paix, et les jours qui passent sur leurs grandes figures seulement. */
function land(popA = 60, popB = 60) {
  const f = front(popA, popB), { p, sim, A, B, C } = f;
  for (const t of [A, B, C]) Object.assign(t, { atWar: [], age: 5, fireFirsts: t.fireFirsts });
  p.refreshMembers();
  let day = 0;
  const days = (n: number) => {
    for (const end = day + n; day < end; ) dailyFigures(p, sim.chronicle, ++day * DAY, day);
  };
  const said = () => sim.chronicle.events.map((e) => e.text);
  const about = (who: number) => sim.chronicle.events.filter((e) => e.about?.who === who).map((e) => e.text);
  days(1);
  return { ...f, days, said, about, now: () => day * DAY };
}

describe('ce que l’on fait, et pour quoi on est connu', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
  // Tous les hauts faits écrits en toutes lettres dans le code.
  const deeds = files('src').flatMap((f) => readFileSync(f, 'utf8').split('\n').filter((l) => /\bhonor\(/.test(l) && !/export function/.test(l)))
    .flatMap((l) => [...l.slice(l.indexOf('honor(')).matchAll(/['`]((?:(?:a|est|protège|prend|mène|grande?|maître|maîtresse) |guériss)[^'`]*)['`]/g)].map((m) => m[1].replace(/\$\{[^}]*\}+/g, 'Zol')));

  it('chaque haut fait du jeu mène quelque part, et à la bonne affaire', () => {
    expect(deeds.length).toBeGreaterThan(50);
    // (Mener une bande dans la forêt fait parler de soi, mais n'est pas une grande affaire.)
    expect(deeds.filter((d) => !wayOf(d))).toEqual(['mène une bande dans la forêt']);
    const ways: [string, CallingId][] = [
      ['a gagné une bataille', 'capitaine'], ['a repoussé une armée', 'capitaine'], ['a pris Rana', 'capitaine'], ['grande chasseuse', 'chasseur'], ['a trouvé le gisement du Vieux Puits', 'prospecteur'],
      ['a trouvé les lois du mouvement', 'savant'], ['a dit que la Terre tourne', 'savant'], ['a signé « La lettre »', 'artiste'], ['a fait le tour du monde', 'voyageur'], ['a achevé la grande arche', 'batisseur'],
      ['guérisseuse', 'guerisseur'], ['a trouvé le vaccin', 'guerisseur'], ['a fondé une ville', 'guide'], ['a fait écrire une loi', 'guide'], ['a rendu une couronne', 'juste'], ['a mené les captifs vers la liberté', 'juste'], ['a gagné la course aux jeux de Rana', 'champion'],
    ];
    expect(ways.map(([d]) => [d, wayOf(d)?.calling])).toEqual(ways);
  });

  it('chaque grande affaire a ses mots, au masculin et au féminin, pour toujours ; aucune phrase ne laisse un trou', () => {
    const say = (m: boolean) => ({ n: 'Noa', c: 'la tribu Zol', il: m ? 'il' : 'elle', Il: m ? 'Il' : 'Elle', lui: m ? 'lui' : 'elle', un: m ? 'un' : 'une', e: m ? '' : 'e' });
    for (const id of CALLING_IDS) {
      const c = CALLINGS[id];
      expect(c.born.length, id).toBeGreaterThan(1);
      expect(c.dies.length, id).toBeGreaterThan(1);
      for (const age of [3, 15]) for (const m of [true, false]) expect(callingName(id, m, age)).toBeTruthy();
      for (const s of [...c.born, ...(c.modern ?? []), ...c.dies]) for (const m of [true, false]) expect(s(say(m))).toMatch(/^[^'{}]*[.!?»]$/), expect(s(say(m))).not.toMatch(/undefined|qu’Il|de il|qu’elle’/);
    }
  });

  it('on raconte plusieurs choses d’un seul souffle, sans se répéter', () => {
    const d = (what: string, n = 1) => ({ what, tick: 0, n });
    expect(deedWords(d('a gagné une bataille', 3), true)).toBe('a gagné une bataille, trois fois');
    expect(deedWords(d('grande chasseuse', 2), false)).toBe('est une grande chasseuse');
    expect(recap({ male: false, deeds: [d('a trouvé la vapeur'), d('a trouvé le fer à cheval'), d('a gagné une bataille', 6)] })).toBe('a trouvé la vapeur et le fer à cheval et a gagné une bataille');
    expect(recap({ male: true, deeds: [d('a signé « A »'), d('a signé « B »'), d('a signé « C »')] })).toBe('a signé « A », « B » et « C »');
  });
});

describe('une grande figure', () => {
  it('on ne le devient pas en un jour, puis on l’est chez soi, partout, et pour toujours', () => {
    const { p, A, days, about, now } = land(), i = p.members[A.id][3];
    p.age[i] = 30;
    honor(p, i, 0.5, 'a gagné une bataille');
    days(2);
    // Une seule bataille : on en parle, sans plus. Elle ne sert encore à rien.
    expect([figureOf(p, i)?.rank, about(i).length, gift(p, A, 'capitaine', 0.06), figuresView(p).length]).toEqual([0, 0, 1, 0]);
    honor(p, i, 0.5, 'a repoussé une armée');
    honor(p, i, 0.5, 'a gagné une bataille');
    days(1);
    const f = figureOf(p, i)!;
    expect([f.rank, f.calling, f.since, f.deeds.map((d) => [d.what, d.n])]).toEqual([1, 'capitaine', now(), [['a gagné une bataille', 2], ['a repoussé une armée', 1]]]);
    expect(about(i)).toHaveLength(1);
    expect(about(i)[0]).toContain(p.names[i]);
    expect(standingAs(p, i, 'capitaine')).toBe(0.5);
    expect(standingAs(p, i, 'savant')).toBe(0);
    expect(gift(p, A, 'capitaine', 0.06)).toBeCloseTo(1.03);
    // Dix batailles le lendemain n'en font pas une légende : il faut que le temps passe.
    for (let k = 0; k < 12; k++) honor(p, i, 0.5, 'a gagné une bataille');
    days(30);
    expect([f.rank, renownOf(p, A)]).toEqual([1, 99]);
    days(340);
    expect([f.rank, renownOf(p, A)]).toEqual([2, 100]);
    days(720);
    expect(f.rank).toBe(3);
    expect(about(i).at(-1)).toContain(f.named);
    expect(f.named).not.toBe('');
    expect(gift(p, A, 'capitaine', 0.06)).toBeCloseTo(1.06);
  });

  it('ce que fait la foule n’en fait pas une figure : un petit rien ne compte pas, et la chasse ne suffit plus en ville', () => {
    const { p, A, days } = land(), [i, j] = p.members[A.id];
    for (let k = 0; k < 40; k++) honor(p, i, 0.03, 'a gagné une bataille'), honor(p, i, 0.4);
    expect(figureOf(p, i)).toBeUndefined();
    A.age = 8;
    for (let k = 0; k < 20; k++) honor(p, j, 0.15, 'grand chasseur');
    days(3);
    expect(figureOf(p, j)).toBeUndefined();
  });

  it('une ville n’en a pas dix : pas deux pour la même affaire, et plus de place quand elle grandit', () => {
    const { p, A, days } = land(460), men = p.members[A.id].slice(0, 5);
    men.forEach((i) => (p.age[i] = 30));
    const [a, b, c, d, e] = men, known = () => p.figures.list.filter((f) => f.rank).map((f) => f.who);
    for (const i of [a, b]) for (let k = 0; k < 4; k++) honor(p, i, 0.5, 'a trouvé le fer');
    days(1);
    expect(known()).toEqual([a]);
    for (const [i, what] of [[c, 'a gagné une bataille'], [d, 'a signé « Le puits »'], [e, 'a fait écrire une loi']] as const) for (let k = 0; k < 4; k++) honor(p, i, 0.5, what);
    days(1);
    // 460 habitants : trois places.
    expect(known().length).toBe(3);
    // Quand la première s'en va, celle qui attendait derrière elle prend sa place.
    p.alive[a] = 0;
    days(2);
    expect(known()).toContain(b);
  });

  it('elle meurt, et cela dure encore un peu ; plus longtemps quand elle a eu un élève', () => {
    const { p, A, B, days, about } = land(), i = p.members[A.id][3], j = p.members[B.id][3];
    for (const k of [i, j]) {
      p.age[k] = 40;
      for (let n = 0; n < 3; n++) honor(p, k, 0.5, 'a trouvé le fer');
    }
    days(1);
    for (const k of p.members[B.id]) if (k !== j) p.age[k] = 50;
    for (const k of p.members[A.id]) if (k !== i) p.age[k] = 16;
    days(3 * 360);
    const f = figureOf(p, i)!, g = figureOf(p, j)!;
    expect(p.tribe[f.pupil]).toBe(A.id);
    expect(g.pupil).toBe(-1);
    // Ce que l'élève apprend compte déjà un peu.
    expect(figureOf(p, f.pupil)!.marks.savant).toBeGreaterThan(0.5);
    p.alive[i] = p.alive[j] = 0;
    days(1);
    expect(about(i).at(-1)).toMatch(/(meurt|s’éteint) à 40 ans/);
    expect([figureOf(p, i), f.died > 0, f.age]).toEqual([undefined, true, 40]);
    expect(gift(p, A, 'savant', 1)).toBeCloseTo(1.2);
    days(6 * 360);
    expect([gift(p, A, 'savant', 1) > 1, gift(p, B, 'savant', 1)]).toEqual([true, 1]);
    // L'élève finit par prendre la suite, et l'on dit de qui il la tient.
    const s = f.pupil;
    for (let n = 0; n < 2; n++) honor(p, s, 0.8, 'a trouvé la charrue');
    days(1);
    expect(figureOf(p, s)!.rank).toBe(1);
    expect(about(s)[0]).toContain(`C’est l’élève de ${p.names[i]}.`);
  });

  it('elle peut partir, et c’est une autre ville qui en profite ; emmenée de force, on ne dit pas qu’elle déménage', () => {
    const { p, A, B, days, about } = land(), [i, j] = p.members[A.id].slice(3);
    for (const [k, what] of [[i, 'a trouvé le fer'], [j, 'a gagné une bataille']] as const) (p.age[k] = 30), [1, 2, 3].forEach(() => honor(p, k, 0.8, what));
    A.population = B.population = 260;
    days(1);
    p.tribe[i] = p.tribe[j] = B.id;
    p.status[j] = 1;
    p.refreshMembers();
    days(1);
    expect([gift(p, A, 'savant', 1), gift(p, B, 'savant', 1)]).toEqual([1, 1.5]);
    expect(about(i).at(-1)).toContain(`la tribu ${B.name}`);
    expect(about(j)).toHaveLength(1);
  });

  it('deux capitaines qui se retrouvent : on le raconte à la deuxième fois, et quand l’un des deux tombe', () => {
    const { p, sim, A, B, days, said, now } = land(), i = p.members[A.id][3], j = p.members[B.id][3], n = said().length;
    for (let k = 0; k < 3; k++) honor(p, j, 0.5, 'a gagné une bataille');
    days(1);
    const before = said().length;
    faced(p, i, j, sim.chronicle, now());
    expect(said().length).toBe(before);
    faced(p, j, i, sim.chronicle, now());
    expect(said().at(-1)).toMatch(/deuxième/i);
    p.health[j] = 0;
    faced(p, i, j, sim.chronicle, now());
    expect(sim.chronicle.events.at(-1)!.about).toEqual({ who: j, sign: 'swords' });
    expect([before > n, Object.keys(p.figures.duels)]).toEqual([true, []]);
    // Sans capitaine en face, rien à dire.
    faced(p, i, -1, sim.chronicle, now());
    expect(Object.keys(p.figures.duels)).toEqual([]);
  });

  it('un artiste, un juste et un meneur changent la vie autour d’eux', () => {
    const { p, A, B, days } = land(), [i, j] = p.members[A.id].slice(3);
    A.population = 460;
    for (const [k, what] of [[i, 'a signé « Le puits »'], [j, 'a rendu une couronne']] as const) (p.age[k] = 30), honor(p, k, 0.8, what), honor(p, k, 0.8, what), honor(p, k, 0.8, what);
    A.grudge = 1;
    A.relations[B.id] = B.relations[A.id] = -0.4;
    days(360);
    expect(A.grudge).toBeLessThan(0.8);
    expect(B.relations[A.id]).toBeGreaterThan(-0.4);
    expect(A.relations[B.id]).toBeGreaterThan(-0.4);
  });

  it('on garde un livre qui ne grossit pas sans fin', () => {
    const { p, A, days } = land(200), all = p.members[A.id];
    for (let k = 0; k < 300; k++) {
      const i = all[k % 190];
      p.age[i] = 30;
      honor(p, i, 0.2, 'a gagné une bataille');
      honor(p, i, 0.2, `a trouvé la chose ${k}`);
    }
    days(40);
    expect(p.figures.list.length).toBeLessThanOrEqual(5 + 70 + 60);
    expect(Math.max(...p.figures.list.map((f) => f.deeds.length))).toBeLessThanOrEqual(10);
  });
});

describe('à l’écran', () => {
  const view = (who: number, rank: number, died = -1) => ({ who, rank, died, calling: 'savant', name: `N${who}` }) as FigureView;
  it('une phrase sur quelqu’un porte son visage et passe devant les petites nouvelles', () => {
    expect(kindOf({ text: 'Quelque chose.', about: { who: 3, sign: 'book-open' } })).toMatchObject({ icon: 'book-open', weight: 6 });
    expect(kindOf({ text: 'Bataille devant A : B se retire.' }).icon).toBe('swords');
  });

  it('le médaillon se touche là où il est dessiné, de près seulement ; jamais celui d’un mort', () => {
    const project = (x: number, y: number) => [x * 30, y * 30] as [number, number], figs = [view(7, 1), view(8, 3), view(9, 2, 50)], ids = [7, 8, 9, 10], xs = [2, 6, 10, 12], ys = [5, 5, 5, 5];
    const hit = (zoom: number, x: number) => { for (let y = 60; y < 160; y += 4) { const who = figureAt(project, zoom, figs, ids, xs, ys, x, y); if (who >= 0) return who; } return -1; };
    expect([hit(40, 60), hit(40, 180), hit(40, 300), hit(40, 360), hit(10, 60)]).toEqual([7, 8, -1, -1, -1]);
    expect([...namedAbove(figs, 200)]).toEqual([7, 8]);
    expect(namedAbove(figs, 30).size).toBe(0);
    expect(medalRadius(100, 3)).toBeGreaterThan(medalRadius(100, 1));
  });
});

describe('une planète d’avant', () => {
  const raw = readFileSync('public/planetes/temps-des-chateaux.planete'), bytes = new Uint8Array(raw[0] === 0x1f ? gunzipSync(raw) : raw);
  it('a déjà ses gens connus, sans rien annoncer d’un coup ; sauvée puis reprise, elle continue pareil', () => {
    const { sim } = loadSim(bytes), p = sim.people, said = sim.chronicle.events.length;
    expect(p.figures.list).toEqual([]);
    dailyFigures(p, sim.chronicle, sim.tick, Math.floor(sim.tick / DAY));
    const known = figuresView(p);
    expect(known.length).toBeGreaterThan(0);
    expect(known.length).toBeLessThanOrEqual(9);
    expect(known.every((f) => f.deeds[0].tick === -1 && f.rank === 1)).toBe(true);
    expect(sim.chronicle.events.length).toBe(said);
    const twin = loadSim(saveSim(sim)).sim;
    expect(twin.people.figures).toEqual(p.figures);
    for (let k = 0; k < 2 * DAY; k++) sim.step(), twin.step();
    expect(twin.people.figures).toEqual(p.figures);
    expect(twin.chronicle.events.at(-1)).toEqual(sim.chronicle.events.at(-1));
  });
});
