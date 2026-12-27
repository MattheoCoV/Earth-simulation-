import { describe, expect, it } from 'vitest';
import { FireFirst } from '../src/agents/people';
import { Simulation } from '../src/core/simulation';
import { KINDS, building, homeWords } from '../src/render/buildings';
import { MAT_COUNT, TINT_COUNT, tribePalette } from '../src/render/materials';
import { villagePlan, wallFacing, wallSpots } from '../src/render/village';
import { TRADITIONS, childCulture, dailyCulture, firstCulture, suits, type Culture } from '../src/society/culture';
import { Biome } from '../src/world/biomes';
import { waterways } from '../src/world/waterways';
import { tileIndex } from '../src/world/world';

describe('la culture des tribus', () => {
  it('les peuples de départ ont chacun leur façon de bâtir, adaptée à leur pays', () => {
    const { people, world } = new Simulation(5, 256, 128);
    for (const t of people.tribes) expect(suits(t.culture.tradition, world.biome[tileIndex(world, t.campX, t.campY)] as Biome)).toBeGreaterThan(0);
    // Même dans un pays semblable, les peuples se distinguent.
    const known: Culture[] = [];
    for (let id = 0; id < 4; id++) known.push(firstCulture(id, Biome.Savanna, known));
    expect(new Set(known.map((c) => c.tradition)).size).toBeGreaterThan(2);
    expect(new Set(known.map((c) => c.pigment)).size).toBe(4);
  });

  it('une tribu qui se sépare garde la façon de bâtir de ses parents et se souvient de son origine', () => {
    const { people } = new Simulation(5, 256, 128);
    const parent = people.tribes[0], all = people.tribes.map((t) => t.culture);
    const child = childCulture(10, parent, all);
    expect(child.tradition).toBe(parent.culture.tradition);
    expect(child.from).toBe(parent.id);
    // La petite-fille remonte à la première, pas à l'intermédiaire.
    expect(childCulture(11, { ...parent, id: 10, culture: child }, all).from).toBe(parent.id);
    // Avec le temps, les décors divergent.
    const looks = Array.from({ length: 20 }, (_, k) => childCulture(20 + k, parent, all)).map((c) => `${c.motif}/${c.pigment}`);
    expect(new Set(looks).size).toBeGreaterThan(3);
  });

  it('un village change de façon de bâtir là où la sienne ne tient pas, et pas ailleurs', () => {
    const { people, world, chronicle } = new Simulation(5, 256, 128);
    const t = people.tribes[0], i = tileIndex(world, t.campX, t.campY);
    t.culture = { tradition: 'pilotis', motif: 2, pigment: 3, from: -1 };
    world.biome[i] = Biome.Desert;
    dailyCulture(people, world, chronicle, 100);
    expect(t.culture.tradition).toBe('pilotis'); // Un simple camp ne change rien.
    t.fireFirsts |= FireFirst.Village;
    dailyCulture(people, world, chronicle, 100);
    expect(suits(t.culture.tradition, Biome.Desert)).toBeGreaterThan(0);
    expect(t.culture).toMatchObject({ motif: 2, pigment: 3 });
    expect(chronicle.events.some((e) => e.text.includes(`la tribu ${t.name} apprend à bâtir`))).toBe(true);
    const settled = t.culture.tradition;
    dailyCulture(people, world, chronicle, 124);
    expect(t.culture.tradition).toBe(settled);
  });
});

describe('les bâtiments', () => {
  it('chaque culture a les siens, complets et prêts à dessiner', () => {
    for (const kind of KINDS) {
      const seen = new Set<string>();
      for (const tradition of TRADITIONS) {
        const faces = building(tradition, kind);
        expect(faces.length).toBeGreaterThan(4);
        // Des centaines de milliers de facettes : on cherche les mauvaises, puis on vérifie une seule fois qu'il n'y en a pas.
        const bad = faces.filter((f) => f.uv.length !== f.v.length || !f.v.flat().every(Number.isFinite) || !f.uv.flat().every(Number.isFinite)
          || !(f.mat < MAT_COUNT) || !(f.tint < TINT_COUNT) || !f.n.every((n) => Math.abs(Math.hypot(...n) - 1) < 0.0005));
        expect(bad, `${tradition}, ${kind}`).toEqual([]);
        seen.add(JSON.stringify(faces.map((f) => f.v)));
        expect(homeWords(tradition, kind)).toBeTruthy();
      }
      // Contre les canons, les murs bas en étoile ont eu le même tracé partout ; seule la matière change.
      // (Un fossé plein d'eau, un ouvrage avancé et une statue sur son socle, de même ; et un derrick n'est qu'une charpente,
      // une antenne de radar une grille, et la terre rapportée sous une redoute, de la terre.)
      if (!['glacis', 'bastion', 'ravelin', 'douve', 'statue', 'derrick', 'posteantenne', 'posteassise'].includes(kind)) expect(seen.size).toBe(TRADITIONS.length);
    }
  }, 20_000);

  it('le pays change les matériaux, la tribu garde son pigment', () => {
    const t = { culture: { tradition: 'ronde', motif: 0, pigment: 0, from: -1 } as Culture, color: [200, 80, 80] as [number, number, number] };
    expect(tribePalette(t, Biome.Savanna)).not.toEqual(tribePalette(t, Biome.Taiga));
  });

  it('le plan laisse libres le feu, la cour et les rivières ; le rempart entoure tout le village', () => {
    const { people, world } = new Simulation(5, 256, 128);
    const waters = waterways(world), t = people.tribes[0];
    // Le camp le plus près d'une rivière, pour la mettre à l'épreuve.
    const river = waters.rivers.find((r) => !r.toSea)!;
    for (const [campX, campY] of [[t.campX, t.campY], [river.points[8] + 0.25, river.points[9]]])
      for (const tradition of TRADITIONS) {
        const v = { ...t, campX, campY, population: 200, homes: 40, village: true, field: 50, culture: { ...t.culture, tradition } };
        const plan = villagePlan(v, waters);
        expect(plan.homes.length).toBeGreaterThan(20);
        for (const h of plan.homes) {
          expect(Math.hypot(h.x, h.y)).toBeGreaterThan(0.12);
          expect(waters.isWet(campX + h.x, campY + h.y)).toBe(false);
          expect(Math.hypot(h.x, h.y / 0.86)).toBeLessThan(plan.radius);
        }
        for (const [x, y] of plan.wall) expect(waters.isWet(campX + x, campY + y)).toBe(false);
      }
    // Les pans de mur regardent vers le dehors.
    for (const w of wallSpots(1)) {
      const a = wallFacing(w);
      expect(Math.sin(a) * w[0] + Math.cos(a) * w[1]).toBeGreaterThan(0);
    }
  });
});
