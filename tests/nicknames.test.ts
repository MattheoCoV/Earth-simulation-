import { describe, expect, it } from 'vitest';
import { Language, NAME_LENGTH, shorten } from '../src/agents/names';
import { Rng } from '../src/core/rng';
import { Simulation } from '../src/core/simulation';
import { Chronicle } from '../src/events/chronicle';
import { redHaired } from '../src/render/looks';
import { dailyNicknames, firstName } from '../src/society/nicknames';

/** Une tribu tranquille, dont tout le monde est adulte et en bonne santé. */
function tribe() {
  const sim = new Simulation(5, 128, 64), p = sim.people, t = p.tribes[0], rng = new Rng(5);
  sim.step();
  for (let k = 0; k < 60; k++) p.add(t, t.campX, t.campY, 20 + rng.int(20), k % 2, `Nom${k}`, rng);
  p.refreshMembers();
  return { sim, p, t, rng };
}
const aMonth = (p: Parameters<typeof dailyNicknames>[0], chronicle: Chronicle, tick = 1000) => {
  for (let day = 0; day < 30; day++) dailyNicknames(p, chronicle, tick, day);
};

describe('Les noms', () => {
  it('ne dépassent jamais huit lettres, et restent assez nombreux pour toute une ville', () => {
    const all = new Set<string>();
    for (let seed = 1; seed < 40; seed++) {
      const rng = new Rng(seed), language = new Language(rng), own = new Set<string>();
      for (let k = 0; k < 400; k++) own.add(language.word(rng));
      for (const w of own) (expect(w.length).toBeLessThanOrEqual(NAME_LENGTH), all.add(w));
      expect(own.size).toBeGreaterThan(90);
    }
    expect(shorten(['tra', 'chiat', 'trial'])).toBe('trachiat');
    expect(shorten(['khaish', 'shoush'])).toBe('khaishou');
    expect(shorten(['bia', 'no'])).toBe('biano');
  });

  it('tirent autant de hasard qu’avant : les planètes connues restent les mêmes', () => {
    const a = new Rng(9), b = new Rng(9), la = new Language(a), lb = new Language(b);
    la.word(a);
    lb.word(b, 2, 3);
    expect(a.next()).toBe(b.next());
  });
});

describe('Les surnoms', () => {
  it('se gagnent : une blessure, un exploit, des cheveux roux', () => {
    const { p, t } = tribe(), chronicle = new Chronicle();
    const [hurt, whole] = [p.members[t.id].filter((_, k) => k % 2), p.members[t.id].filter((_, k) => !(k % 2))];
    for (const i of p.members[t.id]) (p.age[i] = 30), (p.fame[i] = ''), (p.names[i] = `Nom${i}`);
    for (const i of hurt) p.woundedAt[i] = 900;
    aMonth(p, chronicle);
    const named = (list: number[]) => list.filter((i) => p.byname[i]);
    expect(named(hurt).length).toBeGreaterThan(hurt.length * 0.3);
    for (const i of named(whole)) expect(redHaired(i) || t.ruler === i).toBe(true);
    const i = named(hurt)[0];
    expect(p.names[i]).toMatch(/^Nom\d+ \S+/);
    expect(firstName(p.names[i])).toBe(`Nom${i}`);
    expect(chronicle.events.some((e) => e.text.startsWith(`On appelle désormais Nom${i} « `))).toBe(true);
    // Une fois pour toutes : le surnom ne change plus.
    const before = [...p.names];
    aMonth(p, chronicle);
    for (const k of named(hurt)) expect(p.names[k]).toBe(before[k]);
  });

  it('distinguent ceux qui portent le même nom, en commençant par les plus jeunes', () => {
    const { p, t } = tribe(), chronicle = new Chronicle();
    const [old, ...young] = p.members[t.id];
    for (const i of p.members[t.id]) (p.names[i] = 'Biar'), (p.fame[i] = ''), (p.age[i] = 30);
    p.age[old] = 55;
    aMonth(p, chronicle);
    if (!redHaired(old) && t.ruler !== old) expect(p.names[old]).toBe('Biar');
    expect(young.filter((i) => p.names[i] !== 'Biar').length).toBeGreaterThan(young.length * 0.3);
    for (const i of young) expect(firstName(p.names[i])).toBe('Biar');
  });

  it('ne changent rien à l’histoire', () => {
    const { p } = tribe(), rng = JSON.stringify((p as unknown as { x: Float32Array }).x.slice(0, 50));
    aMonth(p, new Chronicle());
    expect(JSON.stringify(p.x.slice(0, 50))).toBe(rng);
  });
});
