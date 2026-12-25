import { describe, expect, it } from 'vitest';
import '../src/agents/people';
import { AGES, INVENTIONS } from '../src/mind/inventions';
import { CRAFTS } from '../src/modern/crafts';
import { EDIFICES } from '../src/modern/edifices';
import { ERAS, FIRST_ERA } from '../src/modern/eras';
import { CRAFT_IDS, EDIFICE_IDS, STUFF_IDS, TECH_IDS, type EdificeId, type Stuff, type TechId } from '../src/modern/ids';
import { OLD_LOADS, RECIPES, type Load } from '../src/modern/recipes';
import { STUFF } from '../src/modern/stuff';
import { RUNS, TECHS } from '../src/modern/techs';
import { treeOf } from '../src/ui/lore/model';

const recipes = Object.entries(RECIPES), foundIds = new Set<string>(INVENTIONS.map((d) => d.id)), old: readonly string[] = OLD_LOADS;
/** Tout ce qu'il faut savoir avant de savoir ceci. */
function before(id: TechId, seen = new Set<TechId>()): Set<TechId> {
  for (const n of TECHS[id].needs) if (!seen.has(n)) before(n, seen.add(n));
  return seen;
}

describe('les tableaux des temps modernes', () => {
  it('chaque nom de la liste a sa ligne, et rien ne traîne en trop', () => {
    expect(Object.keys(TECHS).sort()).toEqual([...TECH_IDS].sort());
    expect(Object.keys(EDIFICES).sort()).toEqual([...EDIFICE_IDS].sort());
    expect(Object.keys(CRAFTS).sort()).toEqual([...CRAFT_IDS].sort());
    expect(Object.keys(STUFF).sort()).toEqual([...STUFF_IDS].sort());
    expect(AGES.length).toBe(FIRST_ERA + ERAS.length);
  });

  it('aucune technologie n’attend quelque chose qui vient après elle, ni ne s’attend elle-même', () => {
    for (const id of TECH_IDS) {
      const all = before(id);
      expect(all.has(id), id).toBe(false);
      for (const n of all) expect(TECHS[n].era, `${id} attend ${n}`).toBeLessThanOrEqual(TECHS[id].era);
      for (const f of TECHS[id].found ?? []) expect(foundIds.has(f), `${id} attend ${f}`).toBe(true);
      expect(TECHS[id].effort).toBeGreaterThan(0);
      expect(TECHS[id].why.length).toBeGreaterThan(20);
      expect(TECHS[id].earth.length).toBeGreaterThan(8);
    }
  });

  it('on peut bâtir ce qu’une technologie exige avant de la chercher', () => {
    for (const id of TECH_IDS)
      for (const e of TECHS[id].has ?? []) {
        const { tech } = EDIFICES[e];
        expect(tech, `${id} demande ${e}, qui demande ${tech}`).not.toBe(id);
        expect(before(tech).has(id), `${id} et ${e} s’attendent l’un l’autre`).toBe(false);
      }
  });

  it('on peut produire de quoi faire les essais, sans avoir déjà trouvé', () => {
    /** Les technologies sans lesquelles cette matière n'existe pas : la plus facile des recettes. */
    const makes = (s: Stuff) => recipes.filter(([, r]) => r.gives[s]);
    for (const id of TECH_IDS)
      for (const s of Object.keys(TECHS[id].tries ?? {}) as Stuff[]) {
        const ways = makes(s).filter(([, r]) => {
          const asks = [EDIFICES[r.at].tech, ...(r.needs ? [r.needs] : [])];
          return asks.every((a) => a !== id && !before(a).has(id));
        });
        // Les fibres viennent des troupeaux et des champs, pas d'un atelier.
        if (s !== 'fibres') expect(ways.length, `${id} essaie avec ${s}`).toBeGreaterThan(0);
      }
  });

  it('chaque recette se fait quelque part, par un métier de la maison, avec des matières qui existent', () => {
    for (const [name, r] of recipes) {
      expect(EDIFICES[r.at], name).toBeTruthy();
      expect(Object.keys(EDIFICES[r.at].staff), name).toContain(r.craft);
      for (const s of [...Object.keys(r.takes), ...Object.keys(r.gives)]) expect(s in STUFF || old.includes(s), `${name} : ${s}`).toBe(true);
      expect(Object.keys(r.gives).length > 0 || !!r.current, name).toBe(true);
      expect(r.pace).toBeGreaterThan(0);
    }
  });

  it('aucune matière n’est décorative : chacune se fabrique, et sert à quelque chose', () => {
    const used = new Set<Load>();
    for (const [, r] of recipes) for (const s of Object.keys(r.takes) as Load[]) used.add(s);
    for (const e of Object.values(EDIFICES)) for (const s of Object.keys(e.cost) as Load[]) used.add(s);
    for (const t of Object.values(TECHS)) for (const s of Object.keys(t.tries ?? {}) as Load[]) used.add(s);
    for (const r of Object.values(RUNS)) used.add(r![0]);
    for (const s of STUFF_IDS) {
      if (s !== 'fibres') expect(recipes.some(([, r]) => r.gives[s]), `personne ne fait : ${s}`).toBe(true);
      // Le reste s'use chez les gens (voir consume, dans industry.ts) ; les avions se perdent à la guerre.
      expect(used.has(s) || !!STUFF[s].each || s === 'avions', `ne sert à rien : ${s}`).toBe(true);
    }
  });

  it('aucun bâtiment n’est décoratif : il emploie, et il rend une marchandise, du courant ou un effet', () => {
    const made = new Set(recipes.map(([, r]) => r.at));
    for (const id of EDIFICE_IDS) {
      const e = EDIFICES[id];
      expect(Object.values(e.staff).reduce((a, b) => a + b!, 0), id).toBeGreaterThan(0);
      expect(made.has(id) || Object.keys(e.gives ?? {}).length > 0, `${id} ne sert à rien`).toBe(true);
      expect(Object.values(e.cost).reduce((a, b) => a + b!, 0), id).toBeGreaterThan(0);
      expect(e.does.length).toBeGreaterThan(10);
      if (e.next) expect(EDIFICES[e.next as EdificeId].era).toBeGreaterThanOrEqual(e.era);
    }
  });

  it('chaque métier a sa place quelque part, et chaque technologie sert à quelque chose', () => {
    const hired = new Set(Object.values(EDIFICES).flatMap((e) => Object.keys(e.staff)));
    for (const c of CRAFT_IDS) if (c !== 'batisseur') expect(hired.has(c), `personne n’embauche : ${c}`).toBe(true);
    const wanted = new Set<string>([...Object.values(TECHS).flatMap((t) => t.needs), ...Object.values(EDIFICES).map((e) => e.tech), ...recipes.flatMap(([, r]) => (r.needs ? [r.needs] : []))]);
    for (const id of TECH_IDS) expect(wanted.has(id) || Object.keys(TECHS[id].gives ?? {}).length > 0, `${id} ne change rien`).toBe(true);
  });

  it('chaque époque a de quoi s’ouvrir : ses clefs sont de son temps', () => {
    ERAS.forEach((e, k) => {
      for (const id of [...e.keys, ...e.any[1]]) expect(TECHS[id].era, `${e.name} : ${id}`).toBeLessThanOrEqual(FIRST_ERA + k);
      expect(e.any[1].length).toBeGreaterThanOrEqual(e.any[0]);
    });
  });
});

describe('l’arbre des savoirs', () => {
  it('va toujours vers la droite, sans deux cases au même endroit', () => {
    const { nodes } = treeOf(), at = new Map(nodes.map((n) => [n.key, n])), spots = new Set<string>();
    for (const n of nodes) {
      const spot = `${n.field} ${n.col}/${n.row}`;
      expect(spots.has(spot), `${n.key} sur ${spot}`).toBe(false);
      spots.add(spot);
      for (const k of n.needs) expect(at.get(k)!.col, `${k} avant ${n.key}`).toBeLessThan(n.col);
    }
    for (const id of TECH_IDS) expect(at.has(`t:${id}`), id).toBe(true);
  });
});
