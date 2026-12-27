import { describe, expect, it } from 'vitest';
import { Simulation } from '../src/core/simulation';
import { Rng } from '../src/core/rng';
import { leaderOf } from '../src/agents/people';
import { guardian } from '../src/society/realm';
import { barter, dailyDiplomacy, remember, ties, traded } from '../src/society/diplomacy';

describe('échanges et conflits', () => {
  const sim = new Simulation(7, 256, 128);
  const p = sim.people;
  p.refreshMembers();
  const [A, B] = p.tribes;
  // Deux camps voisins.
  B.campX = A.campX + 5;
  B.campY = A.campY;
  const i = p.members[A.id].find((k) => p.age[k] > 18)!;
  const j = p.members[B.id].find((k) => p.age[k] > 18)!;
  const rng = new Rng(8);
  const days = (n: number, from: number) => {
    for (let d = 0; d < n; d++) dailyDiplomacy(p, rng, sim.chronicle, (from + d) * 24, sim.world.width);
  };

  it('troc : une peau en trop contre de la viande', () => {
    p.hides[i] = 3;
    p.hides[j] = 0;
    p.clothes[j] = 0;
    p.provisions[j] = 0.8;
    p.provisions[i] = 0;
    expect(barter(p, i, j)).toContain('peau');
    expect(p.hides[j]).toBe(1);
    expect(p.provisions[i]).toBeGreaterThan(0.2);
    traded(A, B, 'une peau', sim.chronicle, 0, ['a', 'b']);
    expect(sim.chronicle.events.some((e) => e.text.includes('Premier troc'))).toBe(true);
  });

  it('ceux qui se sont aidés deviennent alliés, et la chronique dit pourquoi', () => {
    for (const [X, Y] of [
      [A, B],
      [B, A],
    ]) {
      remember(X, Y, 'aide', 0.9, 'ils nous ont nourris pendant la famine', 0);
      remember(X, Y, 'troc', 0.6, 'nous faisons du troc', 0);
    }
    days(30, 10);
    expect(A.allies).toContain(B.id);
    expect(sim.chronicle.events.some((e) => e.text.includes('deviennent alliées') && e.text.includes('famine'))).toBe(true);
    expect(ties(p, A)[0].status).toBe('alliée');
  });

  it('une alliance qui ne sert plus à rien s’oublie, sans que personne la rompe', () => {
    for (const [X, Y] of [[A, B], [B, A]]) (X.allies = [Y.id]), (X.memory[Y.id] = []);
    for (let y = 0; y < 6 && A.allies.length; y++) days(360, 2000 + y * 360);
    expect(A.allies).toEqual([]);
    expect(B.allies).toEqual([]);
    expect(sim.chronicle.events.some((e) => e.text.includes('elle est oubliée'))).toBe(true);
    expect(A.broken).toBe(0);
  });

  it('un village sous la main d’une ville moderne ne part plus en guerre tout seul : elle envoie un juge', () => {
    const L = p.tribes[2], saved = p.caution[leaderOf(p, A)];
    const quarrel = () => {
      (A.allies = []), (B.allies = []), (A.memory[B.id] = []), (B.memory[A.id] = []);
      p.caution[leaderOf(p, A)] = p.generosity[leaderOf(p, A)] = 0;
      remember(A, B, 'pille', -1.5, 'ils ont pillé notre camp', 700 * 24);
      remember(A, B, 'tue', -1, 'ils ont tué Untel', 700 * 24);
      days(30, 700);
      return A.atWar.includes(B.id);
    };
    (L.modern.open = true), (L.age = 13), (A.overlord = L.id);
    expect(guardian(p, A)).toBe(L);
    expect(guardian(p, L)).toBeNull();
    expect(quarrel()).toBe(false);
    expect(sim.chronicle.events.some((e) => /aiguisait déjà ses haches/.test(e.text))).toBe(true);
    // Il garde moins de rancune, et une trêve.
    expect(A.memory[B.id].reduce((s, m) => s + m.w, 0)).toBeGreaterThan(-1.6);
    expect(A.truce[B.id]).toBeGreaterThan(700 * 24);
    (L.modern.open = false), (L.age = 3), (A.overlord = -1);
    expect(guardian(p, A)).toBeNull();
    delete A.truce[B.id];
    p.caution[leaderOf(p, A)] = saved;
  });

  it('un chef téméraire et rancunier déclare la guerre, en donnant ses raisons', () => {
    A.allies = [];
    B.allies = [];
    A.memory[B.id] = [];
    B.memory[A.id] = [];
    p.caution[leaderOf(p, A)] = 0;
    p.generosity[leaderOf(p, A)] = 0;
    remember(A, B, 'pille', -1.5, 'ils ont pillé notre camp', 1000 * 24);
    remember(A, B, 'tue', -1, 'ils ont tué Untel', 1000 * 24);
    days(30, 1000);
    expect(A.atWar).toContain(B.id);
    const war = sim.chronicle.events.find((e) => e.text.includes('à la guerre contre'));
    expect(war?.text).toContain('ils ont pillé notre camp');
    expect(ties(p, A)[0].status).toBe('en guerre');
  });

  it('les pertes et le temps usent la guerre : la paix revient, suivie d’une trêve', () => {
    for (const X of [A, B]) p.caution[leaderOf(p, X)] = 1;
    remember(A, B, 'repousse', -0.8, 'ils nous ont repoussés', 1100 * 24);
    remember(B, A, 'attaque', -0.8, 'ils ont attaqué notre camp', 1100 * 24);
    days(900, 1100);
    expect(A.atWar).not.toContain(B.id);
    expect(sim.chronicle.events.some((e) => e.text.includes('propose la paix'))).toBe(true);
    expect(A.truce[B.id]).toBeGreaterThan(0);
  });
});
