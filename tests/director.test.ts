import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { Camera } from '../src/render/camera';
import { Flight } from '../src/render/flight';
import { Director, type Shot } from '../src/ui/director';
import { momentKind } from '../src/ui/moments';

describe('vol de la caméra', () => {
  const cam = () => {
    const c = new Camera(256, 128);
    c.setViewport(1000, 600);
    [c.cx, c.cy, c.zoom] = [250, 60, 100];
    c.panBy(0, 0);
    return c;
  };

  it('prend de la hauteur, passe par le plus court, et arrive juste', () => {
    const c = cam(), f = new Flight();
    f.go(c, { cx: 10, cy: 64, zoom: 200 }, 256, 0);
    let low = Infinity, wrong = false;
    for (let t = 0; f.active && t < 10000; t += 16) {
      f.step(c, t);
      low = Math.min(low, c.zoom);
      if (c.cx > 20 && c.cx < 240) wrong = true;
    }
    expect(wrong).toBe(false);
    expect(low).toBeLessThan(90);
    expect([c.cx, c.cy, c.zoom].map((v) => Math.round(v * 100) / 100)).toEqual([10, 64, 200]);
  });

  it('un simple zoom sur place marche aussi', () => {
    const c = cam(), f = new Flight();
    f.go(c, { cx: c.cx, cy: c.cy, zoom: 300 }, 256, 0);
    f.step(c, 100);
    expect(c.zoom).toBeGreaterThan(100);
    f.step(c, 1e5);
    expect(c.zoom).toBeCloseTo(300);
    expect(f.active).toBe(false);
  });
});

describe('mode cinéma', () => {
  const sim = new Simulation(7, 128, 64);
  sim.people.refreshMembers();
  const v = packPeople(sim.people, -1, 0);

  it('montre un lieu, des gens, puis prend de la hauteur, et descend quand il se passe quelque chose', () => {
    const shots: Shot[] = [], d = new Director((s) => shots.push(s));
    let now = 0;
    const run = (ms: number) => {
      for (const end = now + ms; now < end; now += 100) d.update(now, v, 12, 'An 1', 128, () => 0.3);
    };
    d.start();
    run(26000);
    expect(shots.map((s) => s.kind).slice(0, 3)).toEqual(['lieu', 'personne', 'ensemble']);
    expect(shots[1].follow).toBeGreaterThanOrEqual(0);
    expect(shots[2].slow).toBe(false);
    const n = shots.length;
    d.hear([{ id: 1, tick: 12, tribe: 1, text: `La tribu ${v.tribes[1].name} part à la guerre contre une voisine.` }], v);
    run(10000);
    expect(shots.slice(n).some((s) => s.kind === 'événement' && s.tribe === 1 && s.slow)).toBe(true);
    d.stop();
    const total = shots.length;
    run(20000);
    expect(shots.length).toBe(total);
  });

  it('reconnaît ce que raconte une nouvelle', () => {
    expect(momentKind('La tribu Nou découvre la poterie.').icon).toBe('lightbulb');
    expect(momentKind('La tribu Nou a disparu.').tone).toBe('rude');
  });
});
