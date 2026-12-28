import { describe, expect, it } from 'vitest';
import { waterways } from '../src/world/waterways';
import { Act, Battle, Order } from '../src/rts/battle';
import { Captain } from '../src/rts/captain';
import { battlefield } from '../src/rts/field';
import { Meter } from '../src/rts/meter';
import { falling, motionOf, newMotion } from '../src/rts/motion';
import { assign, ranks } from '../src/rts/ranks';
import { AGES, KINDS, type KindId, kindIndex, muster } from '../src/rts/units';

const field = battlefield(1);
const { cx, cy, ground } = field;
const run = (b: Battle, seconds: number, each?: () => void) => {
  for (let k = 0; k < seconds * 20 && b.winner === -1; k++) b.step(), each?.();
};
/** Deux troupes qui marchent l'une sur l'autre. */
function duel(a: [KindId, number], b: [KindId, number], seed: number, far = 0.9): Battle {
  const f = new Battle(ground, seed), up = -Math.PI / 2;
  const one = f.deploy(0, [[kindIndex(a[0]), a[1]]], cx, cy + far / 2, up), two = f.deploy(1, [[kindIndex(b[0]), b[1]]], cx, cy - far / 2, -up);
  f.command({ kind: 'sweep', ids: one, x: cx, y: cy - far / 2 });
  f.command({ kind: 'sweep', ids: two, x: cx, y: cy + far / 2 });
  run(f, 120);
  return f;
}

describe('Le champ de bataille', () => {
  it('se trouve sur chaque planète, et les deux armées peuvent se rejoindre', () => {
    for (const seed of [2, 3, 7, 12, 40]) {
      const f = battlefield(seed), [a, b] = f.start;
      expect(f.ground.open).toBeGreaterThan(0.6);
      for (const [x, y] of f.start) expect(f.ground.free(x, y)).toBe(true);
      expect(f.ground.clear(...a, ...b) || !!f.ground.toward(...a, ...b)).toBe(true);
    }
  });
  it('est toujours le même pour la même graine', () => {
    const again = battlefield(1);
    expect([again.cx, again.cy, again.woods]).toEqual([cx, cy, field.woods]);
    expect(again.ground.shut).toEqual(ground.shut);
  });
  it('fait contourner les bosquets', () => {
    const w = field.woods[0], b = new Battle(ground, 1), r = w.r + 0.12, [x0, y0] = ground.near(w.x - r, w.y), [x1, y1] = ground.near(w.x + r, w.y);
    expect(ground.clear(x0, y0, x1, y1)).toBe(false);
    const i = b.add(kindIndex('lancier'), 0, x0, y0, 0);
    b.add(kindIndex('lancier'), 1, ...field.start[1], 0);
    b.command({ kind: 'move', ids: [i], x: x1, y: y1 });
    let inside = false;
    run(b, 30, () => (inside ||= Math.hypot(b.x[i] - w.x, b.y[i] - w.y) < w.r));
    expect(inside).toBe(false);
    expect(Math.hypot(b.x[i] - x1, b.y[i] - y1)).toBeLessThan(0.03);
  });
});

describe('Les rangs', () => {
  it('mettent la ligne devant, les tireurs derrière, les cavaliers sur les ailes et les engins au fond', () => {
    const kinds = muster('moyenage', 50).flatMap(([k, n]) => new Array<number>(n).fill(k)), slots = ranks(kinds);
    const of = (id: KindId) => slots.filter((_, k) => kinds[k] === kindIndex(id));
    const deepest = Math.max(...of('lancier').map((s) => s.back));
    expect(Math.min(...of('archer').map((s) => s.back))).toBeGreaterThan(deepest);
    expect(Math.min(...of('trebuchet').map((s) => s.back))).toBeGreaterThan(Math.max(...of('archer').map((s) => s.back)));
    const wide = Math.max(...of('lancier').map((s) => Math.abs(s.side)));
    for (const s of of('cavalier')) expect(Math.abs(s.side)).toBeGreaterThan(wide);
  });
  it('donnent à chacun une place à lui, et ne laissent personne traverser toute la troupe', () => {
    const n = 40, kind = new Uint8Array(n).fill(0), x = Float32Array.from({ length: n }, (_, i) => (i % 10) * 0.04), y = Float32Array.from({ length: n }, (_, i) => Math.floor(i / 10) * 0.04);
    const spots = assign(Array.from({ length: n }, (_, i) => i), kind, x, y, 0.18, -1, -Math.PI / 2);
    expect(new Set(spots.map((p) => p.map((v) => v.toFixed(3)).join())).size).toBe(n);
    // Celui de gauche reste à gauche de celui de droite.
    for (let r = 0; r < 4; r++) expect(spots[r * 10][0]).toBeLessThan(spots[r * 10 + 9][0]);
  });
  it('alignent exactement le nombre demandé', () => {
    for (const age of Object.keys(AGES) as (keyof typeof AGES)[]) for (const size of [25, 50, 100]) expect(muster(age, size).reduce((s, [, n]) => s + n, 0)).toBe(size);
  });
});

describe('Le combat', () => {
  it('donne deux fois la même bataille avec les mêmes ordres', () => {
    const play = () => {
      const b = new Battle(ground, 5), all = [0, 1].map((s) => b.deploy(s, muster('poudre', 50), ...field.start[s], s ? Math.PI / 2 : -Math.PI / 2)), c = new Captain(b, 1, 'attaque');
      b.command({ kind: 'sweep', ids: all[0], x: cx, y: cy });
      run(b, 30, () => c.update());
      return [Array.from(b.x), Array.from(b.hp), b.count];
    };
    expect(play()).toEqual(play());
  });
  it('fait gagner la lance contre le cheval, le cheval contre l’arc, et la pique contre le cheval', () => {
    const wins = (a: [KindId, number], b: [KindId, number]) => [1, 2, 3, 4, 5].filter((s) => duel(a, b, s).winner === 0).length;
    expect(wins(['lancier', 20], ['cavalier', 12])).toBeGreaterThanOrEqual(4);
    expect(wins(['piquier', 20], ['cavalier', 12])).toBeGreaterThanOrEqual(4);
    expect(wins(['cavalier', 12], ['archer', 20])).toBeGreaterThanOrEqual(4);
    expect(wins(['cavalier', 12], ['mousquetaire', 20])).toBeGreaterThanOrEqual(4);
  });
  it('laisse les deux camps à égalité quand les armées sont égales', () => {
    const won = [0, 0];
    for (let s = 1; s <= 16; s++) {
      const b = duel(['lancier', 12], ['lancier', 12], s, 0.4);
      if (b.winner >= 0) won[b.winner]++;
    }
    expect(Math.min(...won)).toBeGreaterThanOrEqual(3);
  });
  it('ne blesse jamais avant que la flèche soit arrivée, et la fait partir du bout de l’arc', () => {
    const b = new Battle(ground, 3), i = b.add(kindIndex('archer'), 0, cx, cy + 0.5, -Math.PI / 2), j = b.add(kindIndex('trebuchet'), 1, cx, cy, Math.PI / 2);
    b.command({ kind: 'attack', ids: [i], target: j });
    let shot = 0, hit = 0, from = 1;
    run(b, 12, () => {
      for (const n of b.news) {
        if (n.kind === 'shot' && n.id === i) (shot ||= b.time), (from = Math.hypot(n.missile.x0 - b.x[i], n.missile.y0 - b.y[i]));
        if (n.kind === 'land' && n.missile.from === i) hit ||= b.time;
      }
      if (!hit) expect(b.hp[j]).toBe(KINDS[kindIndex('trebuchet')].hp);
      b.news = [];
    });
    expect(shot).toBeGreaterThan(0.5);
    expect(hit - shot).toBeGreaterThan(0.35);
    expect(from).toBeLessThan(0.05);
  });
  it('ne fait pas bouger d’un pas ceux qui tiennent, et ne laisse pas partir loin ceux qui gardent', () => {
    const b = new Battle(ground, 4), hold = b.add(0, 0, cx, cy, 0), guard = b.add(0, 0, cx, cy + 0.6, 0);
    b.command({ kind: 'hold', ids: [hold] });
    b.add(kindIndex('archer'), 1, cx + 0.3, cy, Math.PI);
    const bait = b.add(kindIndex('cavalier'), 1, cx + 0.3, cy + 0.6, Math.PI);
    b.command({ kind: 'move', ids: [bait], x: cx + 1.4, y: cy + 0.6 });
    let far = 0;
    run(b, 14, () => (far = Math.max(far, Math.hypot(b.x[guard] - cx, b.y[guard] - cy - 0.6))));
    expect(Math.hypot(b.x[hold] - cx, b.y[hold] - cy)).toBeLessThan(0.002);
    expect(b.order[hold]).toBe(Order.Hold);
    expect(far).toBeLessThan(KINDS[0].sight * 1.4);
  });
  it('arrête une charge sur une pointe qui l’attend, et renverse un archer', () => {
    const charge = (id: KindId) => {
      const b = new Battle(ground, 6), foe = b.add(kindIndex(id), 1, cx, cy, Math.PI), horse = b.add(kindIndex('cavalier'), 0, cx - 0.5, cy, 0);
      b.command({ kind: 'hold', ids: [foe] });
      b.command({ kind: 'attack', ids: [horse], target: foe });
      for (let k = 0; k < 200; k++) {
        b.step();
        const n = b.news.find((o) => o.kind === 'charge');
        if (n && n.kind === 'charge') return { stopped: n.stopped, down: b.act[foe] === Act.Down, horse: b.hp[horse], foe: b.hp[foe] };
      }
      throw new Error('Pas de charge');
    };
    const spear = charge('piquier'), bow = charge('archer');
    expect(spear.stopped).toBe(true);
    expect(spear.horse).toBeLessThan(100);
    expect(bow.stopped).toBe(false);
    expect(bow.down || bow.foe === 0).toBe(true);
  });
  it('garde tout le monde au sec, dans le champ et vivant dans les comptes', () => {
    for (const seed of [3, 4]) {
      const f = battlefield(seed), b = new Battle(f.ground, seed), water = waterways(f.world);
      for (const s of [0, 1] as const) b.deploy(s, muster('moyenage', 100), ...f.start[s], s ? Math.PI / 2 : -Math.PI / 2);
      const c = [new Captain(b, 0, 'attaque'), new Captain(b, 1, 'attaque')];
      run(b, 45, () => c.forEach((o) => o.update()));
      for (let i = 0; i < b.n; i++) {
        expect(Number.isFinite(b.x[i] + b.y[i] + b.facing[i])).toBe(true);
        if (b.alive(i)) expect(water.afloat(b.x[i], b.y[i])).toBe(false);
      }
      for (const s of [0, 1]) expect(Array.from({ length: b.n }, (_, i) => i).filter((i) => b.side[i] === s && b.alive(i)).length).toBe(b.count[s]);
      expect(b.count[0] + b.count[1]).toBeLessThan(200);
    }
  });
});

describe('Les gestes', () => {
  it('tirent la corde pendant qu’on vise, et la lâchent quand la flèche part', () => {
    const m = newMotion();
    const draw = (act: Act, at: number) => motionOf('archer', act, at, 0, 0, 0, m).draw;
    expect(draw(Act.Aim, 0.1)).toBe(0);
    expect(draw(Act.Aim, 0.99)).toBeGreaterThan(0.95);
    expect(draw(Act.Reload, 0.01)).toBe(0);
    expect(m.nocked).toBe(false);
  });
  it('portent la lance au bout de sa course à l’instant du coup', () => {
    const m = newMotion(), thrust = (act: Act, at: number) => motionOf('lancier', act, at, 0, 0, 0, m).thrust;
    expect(thrust(Act.Strike, 1)).toBeCloseTo(thrust(Act.Recover, 0), 2);
    expect(thrust(Act.Strike, 0.6)).toBeLessThan(0);
    expect(thrust(Act.Strike, 1)).toBeGreaterThan(0.3);
  });
  it('finissent une chute à terre', () => {
    expect(falling(0)).toBe(0);
    expect(falling(5)).toBeCloseTo(1, 5);
  });
});

describe('La mesure de fluidité', () => {
  it('sépare la moyenne des pires moments, et oublie les pauses', () => {
    const m = new Meter();
    let t = 1000;
    m.frame(t, 0, true);
    for (let k = 0; k < 400; k++) m.frame((t += k % 20 ? 16 : 50), 180, true);
    m.frame((t += 5000), 200, true);
    const r = m.result()!;
    expect(r.worst).toBeCloseTo(20, 0);
    expect(r.mean).toBeGreaterThan(50);
    expect(r.most).toBe(180);
  });
});
