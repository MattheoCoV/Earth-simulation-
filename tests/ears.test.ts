import { describe, expect, it } from 'vitest';
import { packPeople } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { type Ear, listen, styleOf, tuneOf } from '../src/ui/ears';

describe('ce que l’on entend', () => {
  const sim = new Simulation(2026, 256, 128), { world } = sim, tribes = packPeople(sim.people, -1, sim.tick).tribes;
  const t = tribes[0];
  const ear = (over: Partial<Ear> = {}): Ear => ({ world, climate: null, tribes, x: t.campX, y: t.campY, zoom: 300, view: 400, night: 0, rain: 0, battle: false, ...over });

  it('en pleine mer, la mer ; au camp, des voix, et de loin seulement le vent', () => {
    const sea = world.elevation.findIndex((e, i) => e < -500 && i > 256 * 40 && world.elevation[i + 3] < -500 && world.elevation[i + 256 * 3] < -500);
    const out = listen(ear({ x: (sea % 256) + 0.5, y: Math.floor(sea / 256) + 0.5 }));
    expect(out.sea).toBeGreaterThan(0.6);
    expect(out.voices).toBe(0);
    const camp = listen(ear());
    expect(camp.voices).toBeGreaterThan(0.05);
    expect(camp.wind).toBeLessThan(listen(ear({ zoom: 4 })).wind);
    expect(listen(ear({ zoom: 4 })).voices).toBe(0);
  });

  it('les oiseaux se taisent la nuit, et les grillons commencent', () => {
    const day = listen(ear()), night = listen(ear({ night: 1 }));
    expect(night.birds).toBe(0);
    expect(night.crickets).toBeGreaterThanOrEqual(day.crickets);
    expect(day.crickets).toBe(0);
  });

  it('un peuple ne joue son air que s’il connaît la musique', () => {
    expect(listen(ear()).tune).toBeNull();
    const player = { ...t, age: 'Antiquité', skills: [{ thing: 'des chants et des flûtes en os', share: 1 }] };
    expect(listen(ear({ tribes: [player] })).tune).toMatchObject({ tribe: t.id, style: 'lyre' });
    expect(styleOf('Moyen Âge')).toBe('vielle');
    expect(styleOf('Renaissance')).toBe('luth');
    expect(styleOf('Néolithique')).toBe('flûte');
  });

  it('chaque peuple a son air, toujours le même, et il finit sur sa première note', () => {
    expect(tuneOf(1, 3)).toEqual(tuneOf(1, 3));
    expect(tuneOf(1, 3)).not.toEqual(tuneOf(1, 4));
    for (let k = 0; k < 60; k++) {
      const { notes, beats, root } = tuneOf(k, k * 7);
      expect(notes[notes.length - 1].pitch).toBe(0);
      expect(beats).toBeGreaterThan(14);
      expect(beats).toBeLessThan(30);
      for (const n of notes) expect(n.pitch + root).toBeGreaterThan(38);
      for (const n of notes) expect(n.pitch + root).toBeLessThan(88);
    }
  });
});
