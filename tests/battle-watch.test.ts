import { describe, expect, it } from 'vitest';
import type { PeopleView } from '../src/agents/people';
import { ArmyTracker } from '../src/render/armies';
import type { ArmyView, BattleView } from '../src/society/war';
import { BATTLE_TPS, BattleWatch } from '../src/worker/battle-watch';

const FAST = 504;

describe('le temps ralentit pour une bataille', () => {
  it('ralentit quand elle va s’engager, puis repart si personne ne regarde', () => {
    const w = new BattleWatch();
    const b = { id: 7, start: 100, end: -1 };
    expect(w.spot([b], 90, 0, FAST)).toBe(false);
    expect(w.spot([b], 99, 0, FAST)).toBe(true);
    expect(w.pace(FAST, [b], 1000)).toBe(BATTLE_TPS);
    expect(w.pace(FAST, [b], 8000)).toBe(FAST);
    // Pas deux ralentis coup sur coup.
    const next = { id: 8, start: 300, end: -1 };
    expect(w.spot([next], 299, 20_000, FAST)).toBe(false);
    expect(w.spot([next], 299, 130_000, FAST)).toBe(true);
  });

  it('reste lent jusqu’à la fin si on regarde', () => {
    const w = new BattleWatch();
    const b = { id: 7, start: 100, end: -1 };
    w.spot([b], 100, 0, FAST);
    w.watch(3000);
    expect(w.pace(FAST, [b], 60_000)).toBe(BATTLE_TPS);
    b.end = 130;
    expect(w.pace(FAST, [b], 61_000)).toBe(BATTLE_TPS);
    expect(w.pace(FAST, [b], 70_000)).toBe(FAST);
  });

  it('ne fait rien si on l’a coupé, ou si le jeu est déjà lent', () => {
    const w = new BattleWatch();
    const b = { id: 7, start: 100, end: -1 };
    expect(w.spot([b], 100, 0, 1)).toBe(false);
    w.on = false;
    expect(w.spot([b], 100, 0, FAST)).toBe(false);
  });
});

describe('les armées à l’écran', () => {
  const army = (over: Partial<ArmyView> = {}): ArmyView => ({ id: 1, tribe: 0, enemy: 1, target: 1, aid: false, state: 'marche', x: 10, y: 10, men: 30, mounted: 0, captain: 'Nou', food: 20, days: 1, fleet: [], sail: false, ram: false, engine: false, guns: 0, dress: '', park: { guns: 0, tanks: 0, planes: 0, drones: 0 }, steam: false, dug: false, ahead: [12, 10, 14, 10], ...over });
  const view = (armies: ArmyView[], battles: BattleView[] = []) => ({ armies, battles }) as unknown as PeopleView;

  it('en accéléré, son chemin reste quelques secondes après son retour, puis s’efface', () => {
    const t = new ArmyTracker();
    t.update(view([army()]), 1, 0, 0, 16, 512, FAST);
    t.update(view([]), 1, 400, 500, 16, 512, FAST);
    expect(t.armies.get(1)?.alpha).toBe(1);
    expect(t.armies.get(1)?.route.length).toBe(6);
    t.update(view([]), 1, 4000, 6000, 16, 512, FAST);
    expect(t.empty).toBe(true);
  });

  it('son chemin passe par le bord est-ouest du monde sans faire le tour', () => {
    const t = new ArmyTracker();
    t.update(view([army({ x: 511, ahead: [1, 10, 3, 10] })]), 1, 0, 0, 16, 512, FAST);
    expect(t.armies.get(1)?.route).toEqual([511, 10, 513, 10, 515, 10]);
  });

  it('un siège a des tentes et des feux ; une nouvelle planète efface tout', () => {
    const t = new ArmyTracker();
    const tribes = [{ campX: 0, campY: 0 }, { campX: 10.7, campY: 10 }] as never;
    t.update(view([army({ state: 'siège', ram: true, ahead: [] })]), 1, 0, 0, 16, 512, FAST);
    const kinds = t.camps(tribes).map((c) => c.kind);
    expect(kinds.filter((k) => k === 'tente').length).toBe(6);
    expect(kinds).toContain('feu');
    expect(kinds).toContain('bélier');
    t.update(view([]), 2, 0, 100, 16, 512, FAST);
    expect(t.empty).toBe(true);
  });
});
