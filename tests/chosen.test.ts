import { describe, expect, it } from 'vitest';
import { packPeople, type Tribe } from '../src/agents/people';
import { loadSim, saveSim } from '../src/core/save';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../src/core/time';
import { AMBITION_IDS, AMBITIONS, type AmbitionId } from '../src/society/ambitions';
import { ADVICES, aim, choose, chosenView, mood, propose, watchChosen, whisper } from '../src/society/chosen';
import { ADVICE_IDS, type AdviceId, heeded } from '../src/society/wishes';
import { strength } from '../src/society/diplomacy';
import { pull } from '../src/society/moving';
import { ChosenPanel } from '../src/ui/chosen';
import { icon } from '../src/ui/icons';
import { momentKind } from '../src/ui/moments';
import { front } from './front';

const LOOK = 5 * TICKS_PER_DAY;
/** Le village A est le nôtre. `days` fait passer le temps sans faire vivre personne : seul ce que l'on espère avance. */
function world() {
  const f = front(80, 60), { sim, p } = f;
  for (const t of [f.A, f.B, f.C]) Object.assign(t, { atWar: [], silver: 0, age: 4 });
  sim.tick = 10 * TICKS_PER_YEAR;
  sim.breath = 6;
  choose(sim, f.A.id);
  const days = (n: number) => {
    for (let k = 0; k < n / 5; k++) (sim.tick += LOOK), watchChosen(sim);
  };
  /** On lui donne cette ambition-là, sans attendre qu'elle soit proposée. */
  const want = (id: AmbitionId) => {
    const a = AMBITIONS[id].offer(p, f.A, sim.world.width, sim.tick)!;
    expect(a, id).toBeTruthy();
    p.chosen.offers = [{ id, of: -1, from: 0, to: 1, ...a, since: 0, until: 0 }];
    aim(sim, 0);
  };
  const said = () => sim.chronicle.events.map((e) => e.text);
  return { ...f, c: p.chosen, days, want, said };
}
/** On lui parle, nuit après nuit, jusqu'à ce qu'il réponde comme on le veut. */
function until(f: ReturnType<typeof world>, id: AdviceId, yes: boolean): void {
  for (let k = 0; k < 60; k++) {
    f.sim.breath = 6;
    f.sim.tick = Math.max(f.sim.tick, f.p.chosen.next) + LOOK;
    whisper(f.sim, id);
    if ((f.p.chosen.advice === id) === yes) return;
    f.p.chosen.advice = '';
  }
  throw new Error(`jamais ${yes ? 'écouté' : 'refusé'}`);
}

describe('votre peuple', () => {
  it('on n’en a aucun tant que l’on n’a rien choisi', () => {
    const f = world();
    choose(f.sim, -1);
    f.days(400);
    expect(f.p.chosen.tribe).toBe(-1);
    expect(f.p.chosen.offers).toEqual([]);
    expect(chosenView(f.sim)).toBeNull();
    expect(heeded(f.p, f.A, 'armer', 0.1)).toBe(1);
  });

  it('propose trois ambitions différentes, qui ont un sens aujourd’hui, et rien au hasard', () => {
    const f = world(), ids = f.p.chosen.offers.map((o) => o.id);
    expect(new Set(ids).size).toBe(3);
    expect(new Set(ids.map((id) => AMBITIONS[id].kind)).size).toBe(3);
    // On ne rêve pas de rails avant la vapeur, ni de paix quand personne ne se bat.
    for (const id of ['rails', 'merveille', 'exploit', 'ciel', 'mer', 'victoire', 'liberte', 'paix'] as AmbitionId[]) expect(AMBITIONS[id].offer(f.p, f.A, f.sim.world.width, f.sim.tick), id).toBeNull();
    propose(f.sim);
    expect(f.p.chosen.offers.map((o) => o.id)).toEqual(ids);
  });

  it('une ambition réussie donne du souffle, s’écrit, et laisse la place à d’autres', () => {
    const f = world(), was = f.sim.breath;
    f.want('bouches');
    const to = f.p.chosen.goal!.to;
    expect(to).toBeGreaterThan(80);
    f.days(60);
    expect(f.p.chosen.goal).not.toBeNull();
    f.A.population = to;
    f.days(5);
    expect(f.p.chosen.goal).toBeNull();
    expect(f.p.chosen.done).toMatchObject([{ id: 'bouches', won: true }]);
    expect(f.sim.breath).toBe(was + AMBITIONS.bouches.breath);
    expect(f.said().at(-1)).toContain(`chez la tribu ${f.A.name}`);
    expect(f.p.chosen.offers.length).toBe(3);
  });

  it('le temps passe : elle est perdue, sans rien coûter', () => {
    const f = world();
    f.want('bouches');
    const n = f.said().length, breath = f.sim.breath;
    f.days(AMBITIONS.bouches.years * 360 + 10);
    expect(f.p.chosen.done).toMatchObject([{ id: 'bouches', won: false }]);
    expect(f.sim.breath).toBe(breath);
    expect(f.said().length).toBe(n);
  });

  it('une guerre fait repartir la paix de zéro', () => {
    const f = world();
    f.A.attackedAt = f.sim.tick - TICKS_PER_YEAR;
    f.want('paix');
    f.days(10 * 360);
    f.A.atWar = [f.B.id];
    f.days(10);
    f.A.atWar = [];
    f.days(10 * 360);
    expect(f.p.chosen.goal?.id).toBe('paix');
    f.days(5 * 360 + 10);
    expect(f.p.chosen.done).toMatchObject([{ id: 'paix', won: true }]);
  });

  it('gagner la guerre, ou seulement la finir', () => {
    for (const won of [true, false]) {
      const f = world();
      f.A.atWar = [f.B.id];
      f.B.atWar = [f.A.id];
      f.want('victoire');
      f.A.tally[f.B.id] = won ? 0.8 : -0.4;
      f.days(10);
      expect(f.p.chosen.goal?.id).toBe('victoire');
      f.A.atWar = [];
      f.days(5);
      expect(f.p.chosen.done).toMatchObject([{ id: 'victoire', won }]);
    }
  });

  it('chaque ambition a tout ce qu’il faut pour être racontée', () => {
    const f = world();
    for (const id of AMBITION_IDS) {
      const d = AMBITIONS[id], a = { of: 0, from: 0, to: 3 };
      expect(icon(d.icon), d.icon).toMatch(/<(path|circle|rect|line)/);
      for (const text of [d.title(f.p, f.A, a), d.about(f.p, f.A, a), ...d.tales.map((say) => say('Grandville', f.p, f.B, a))]) {
        expect(text.length, id).toBeGreaterThan(5);
        expect(text).not.toMatch(/undefined|NaN|'|—|→/);
      }
      for (const say of d.tales) expect(momentKind(say('Grandville', f.p, f.B, a)).weight, `${id} : ${say('Grandville', f.p, f.B, a)}`).toBeGreaterThanOrEqual(8);
      expect(d.years).toBeGreaterThanOrEqual(15);
      expect(d.breath).toBeGreaterThanOrEqual(1);
    }
    for (const id of ADVICE_IDS) {
      expect(icon(ADVICES[id].icon)).toMatch(/<(path|circle|rect|line)/);
      for (const say of ADVICES[id].yes) expect(momentKind(say('Le chef Oum', 'Grandville')).weight).toBeGreaterThanOrEqual(8);
    }
  });
});

describe('souffler une idée', () => {
  it('coûte du souffle, un seul si l’on n’est pas écouté, et il faut attendre', () => {
    const f = world();
    until(f, 'armer', true);
    expect(f.sim.breath).toBe(4);
    expect(f.said().at(-1)).toMatch(/lances derrière la colline|les forges ne s’éteignent plus/);
    const next = f.p.chosen.next;
    expect(whisper(f.sim, 'grandir')).toBe(false);
    expect(next).toBe(f.sim.tick + 3 * TICKS_PER_YEAR);
    f.p.chosen.advice = '';
    until(f, 'armer', false);
    expect(f.sim.breath).toBe(5);
    expect(f.p.chosen.said).not.toBe('');
    f.sim.breath = 1;
    f.sim.tick += 5 * TICKS_PER_YEAR;
    expect(whisper(f.sim, 'armer')).toBe(false);
  });

  it('son caractère et ce que vit son peuple comptent', () => {
    const f = world(), chief = f.A.chief >= 0 ? f.A.chief : f.p.members[f.A.id][0];
    f.A.chief = chief;
    f.A.rule = 'chef';
    f.p.caution[chief] = 0.05;
    const bold = mood(f.p, f.A, 'armer').v;
    f.p.caution[chief] = 0.95;
    expect(mood(f.p, f.A, 'armer').v).toBeLessThan(bold - 0.3);
    const quiet = mood(f.p, f.A, 'armer').v;
    f.A.atWar = [f.B.id];
    expect(mood(f.p, f.A, 'armer').v).toBeGreaterThan(quiet + 0.2);
    for (const id of ADVICE_IDS) expect(mood(f.p, f.A, id).why.length).toBeGreaterThan(3);
  });

  it('une idée suivie change vraiment des choses, pour lui seul, puis s’efface au bout de huit ans', () => {
    const f = world();
    f.C.relations[f.A.id] = 0.5;
    const force = strength(f.p, f.A), other = strength(f.p, f.B), draw = pull(f.p, f.C, f.A, 'faim', f.sim.tick, f.sim.world.width);
    until(f, 'armer', true);
    expect(strength(f.p, f.A) / force).toBeCloseTo(1.1, 5);
    expect(strength(f.p, f.B)).toBeCloseTo(other, 5);
    f.days(8 * 360 + 10);
    expect(f.p.chosen.advice).toBe('');
    expect(strength(f.p, f.A) / force).toBeCloseTo(1, 5);
    until(f, 'apaiser', true);
    f.A.grudge = 0.5;
    f.days(90);
    expect(f.A.grudge).toBeLessThan(0.45);
    f.p.chosen.advice = '';
    until(f, 'grandir', true);
    expect(pull(f.p, f.C, f.A, 'faim', f.sim.tick, f.sim.world.width)).toBeGreaterThan(draw + 0.05);
  });
});

describe('ce que l’on en garde et ce que l’on en voit', () => {
  it('survit à la sauvegarde, et les anciennes planètes n’ont personne', () => {
    const f = world();
    f.want('bouches');
    until(f, 'apprendre', true);
    const again = loadSim(saveSim(f.sim)).sim;
    expect(again.people.chosen).toEqual(f.p.chosen);
    delete (f.p as unknown as Record<string, unknown>).chosen;
    const old = loadSim(saveSim(f.sim)).sim;
    expect(old.people.chosen.tribe).toBe(-1);
    old.step();
  });

  const page = (f: ReturnType<typeof world>, tribes = packPeople(f.p, -1).tribes) => {
    const chip = { addEventListener() {}, hidden: true, innerHTML: '' } as unknown as HTMLElement, panel = new ChosenPanel(chip);
    panel.update(chosenView(f.sim), tribes, f.sim.tick, f.sim.breath, true);
    return { chip, panel, tribes };
  };

  it('la page montre la liste, puis trois ambitions, puis celle que l’on a prise', () => {
    const f = world();
    choose(f.sim, -1);
    const none = page(f);
    expect(none.chip.hidden).toBe(true);
    expect(none.panel.render().match(/data-own="/g)!.length).toBe(3);
    choose(f.sim, f.A.id);
    let { chip, panel } = page(f);
    expect(chip.hidden).toBe(false);
    expect(chip.innerHTML).toContain('Une ambition à choisir');
    expect(panel.render().match(/data-aim="/g)!.length).toBe(3);
    expect(panel.render().match(/data-say="/g)!.length).toBe(5);
    expect(panel.render()).toContain('1<sup>er</sup>');
    f.want('bouches');
    ({ chip, panel } = page(f));
    expect(chip.innerHTML).toMatch(/80 sur \d+ habitants/);
    expect(panel.render()).toContain('Renoncer');
    expect(panel.render()).not.toMatch(/undefined|NaN/);
  });

  it('annonce la fin d’une ambition une seule fois', () => {
    const f = world();
    f.want('bouches');
    const { panel, tribes } = page(f), told: [string, boolean, number][] = [];
    panel.onDone = (title, won, breath) => told.push([title, won, breath]);
    f.A.population = f.p.chosen.goal!.to;
    f.days(5);
    for (let k = 0; k < 2; k++) panel.update(chosenView(f.sim), tribes, f.sim.tick, f.sim.breath, false);
    expect(told).toEqual([[expect.stringContaining('Atteindre'), true, 2]]);
  });

  it('dit ce qu’il est devenu quand il n’est plus là', () => {
    const f = world(), end = (t: Tribe) => (t.population = 0);
    end(f.A);
    f.days(5);
    expect(page(f).panel.render()).toContain('s’est éteint');
    f.A.into = f.B.id;
    const { panel } = page(f);
    expect(panel.render()).toContain(`data-own="${f.B.id}"`);
    expect(panel.render()).toContain('Continuer avec');
  });
});
