import type { TribeView } from '../../agents/people';
import { INVENTIONS } from '../../mind/inventions';
import { INVENTION_IDS, type Invention } from '../../mind/invention-ids';
import { FIRST_ERA } from '../../modern/eras';
import { TECH_IDS, type EdificeId, type Effects, type Fx, type TechId } from '../../modern/ids';
import { EDIFICES } from '../../modern/edifices';
import { FIELDS, TECHS, type Field } from '../../modern/techs';

/**
 * Tout ce que l'on peut savoir, de la corde à la fusion, dans un seul arbre.
 * Les vieux savoirs passaient d'une main à l'autre, les techniques d'après la Renaissance d'une ville à l'autre (voir modern/techs.ts) :
 * deux tableaux dans la simulation, une seule lecture ici.
 */
export interface TreeNode {
  /** « s:cord » ou « t:vapeur ». */
  key: string;
  name: string;
  /** Rang de l'âge (voir AGE_STEPS). */
  age: number;
  field: Field;
  needs: string[];
  col: number;
  row: number;
}

/** L'âge où un vieux savoir trouve sa place, et sa ligne dans l'arbre. */
const OLD: Record<Invention, [age: number, field: Field]> = {
  cord: [0, 'industrie'], fish: [0, 'champs'],
  spear: [1, 'armée'], basket: [1, 'industrie'], burial: [1, 'société'],
  jewel: [2, 'société'], ochre: [2, 'société'], music: [2, 'société'], needle: [2, 'industrie'],
  net: [3, 'champs'], bow: [3, 'armée'], count: [3, 'sciences'], polish: [3, 'industrie'], boat: [3, 'transports'],
  pottery: [4, 'industrie'], grind: [4, 'champs'], weave: [4, 'industrie'], brew: [4, 'société'],
  copper: [5, 'industrie'], potwheel: [5, 'industrie'], canal: [5, 'champs'], wheel: [5, 'transports'], seal: [5, 'nouvelles'],
  bronze: [6, 'industrie'], horse: [6, 'transports'], sail: [6, 'transports'], ram: [6, 'armée'], writing: [6, 'nouvelles'], drain: [6, 'santé'],
  iron: [7, 'industrie'], quern: [7, 'champs'], beastmill: [7, 'énergie'], watermill: [7, 'énergie'], aqueduct: [7, 'santé'], tile: [7, 'bâtiment'],
  plough: [8, 'champs'], collar: [8, 'champs'], rotation: [8, 'champs'], mail: [8, 'armée'], crossbow: [8, 'armée'], pike: [8, 'armée'], trebuchet: [8, 'armée'], windmill: [8, 'énergie'],
  powder: [8, 'armée'], compass: [8, 'transports'], glasses: [8, 'sciences'], clock: [8, 'industrie'],
  press: [9, 'nouvelles'], matchlock: [9, 'armée'], salvo: [9, 'armée'], wheellock: [9, 'armée'], musket: [9, 'armée'], caravel: [9, 'transports'], gunport: [9, 'transports'],
  perspective: [9, 'société'], spyglass: [9, 'sciences'],
};

/** « la machine à vapeur » → « Machine à vapeur ». */
export function bare(name: string): string {
  const w = name.replace(/^(l’|l'|la |les |le |des |du |de la |de l’|de l'|une |un )/, '').replace(/ et (le|la|les|des|du|de la) /, ' et ');
  return w.charAt(0).toUpperCase() + w.slice(1);
}
export const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);

/** Deux rangs par ligne, pas plus : au-delà, on décale vers la droite. */
export const RANKS = 2;

function grow(): { nodes: TreeNode[]; ages: { from: number; cols: number }[]; cols: number } {
  const raw = new Map<string, Omit<TreeNode, 'col' | 'row'>>();
  const known = new Set<string>(INVENTION_IDS);
  for (const d of INVENTIONS) raw.set(`s:${d.id}`, { key: `s:${d.id}`, name: bare(d.thing), age: OLD[d.id][0], field: OLD[d.id][1], needs: d.needs.filter((n) => known.has(n)).map((n) => `s:${n}`) });
  for (const id of TECH_IDS) {
    const d = TECHS[id];
    raw.set(`t:${id}`, { key: `t:${id}`, name: bare(d.name), age: d.era, field: d.field, needs: [...d.needs.map((n) => `t:${n}`), ...(d.found ?? []).map((n) => `s:${n}`)] });
  }
  const last = Math.max(...[...raw.values()].map((n) => n.age));
  const nodes: TreeNode[] = [], at = new Map<string, TreeNode>(), full = new Map<string, number>(), ages: { from: number; cols: number }[] = [];
  let base = 0;
  for (let age = 0; age <= last; age++) {
    const waiting = [...raw.values()].filter((n) => n.age === age);
    let far = base;
    while (waiting.length) {
      const k = waiting.findIndex((n) => n.needs.every((q) => at.has(q) || raw.get(q)?.age !== age));
      const n = waiting.splice(Math.max(0, k), 1)[0];
      let col = base;
      for (const q of n.needs) if (at.get(q)?.age === age) col = Math.max(col, at.get(q)!.col + 1);
      while ((full.get(`${n.field}:${col}`) ?? 0) >= RANKS) col++;
      const row = full.get(`${n.field}:${col}`) ?? 0;
      full.set(`${n.field}:${col}`, row + 1);
      const node = { ...n, col, row };
      nodes.push(node);
      at.set(n.key, node);
      far = Math.max(far, col);
    }
    ages.push({ from: base, cols: far - base + 1 });
    base = far + 1;
  }
  return { nodes, ages, cols: base };
}

let tree: ReturnType<typeof grow> | null = null;
/** (Fait à la première ouverture : les tableaux se citent les uns les autres au chargement.) */
export const treeOf = () => (tree ??= grow());
export const nodeOf = (key: string) => treeOf().nodes.find((n) => n.key === key);
export const laneOf = (f: Field) => FIELDS.indexOf(f);
export { FIELDS };

export type State = 'su' | 'cherche' | 'pret' | 'manque' | 'loin';
export interface Standing {
  state: State;
  /** À quel point cela sert vraiment (0..1), ou où en sont les recherches. */
  share: number;
  missing: string[];
}

const THINGS = new Map<string, string>();
/** Où en est cette tribu avec ceci. */
export function standing(t: TribeView, key: string): Standing {
  const id = key.slice(2);
  if (key[0] === 's') {
    if (!THINGS.size) for (const d of INVENTIONS) THINGS.set(d.thing, d.id);
    const has = t.skills.find((s) => THINGS.get(s.thing) === id);
    return has ? { state: 'su', share: has.share, missing: [] } : { state: OLD[id as Invention][0] > t.ageRank + 1 ? 'loin' : 'manque', share: 0, missing: [] };
  }
  const m = t.modern, use = m.known[id as TechId];
  if (use !== undefined) return { state: 'su', share: use, missing: [] };
  if (m.study === id) return { state: 'cherche', share: m.progress, missing: [] };
  const missing = m.missing[id as TechId];
  if (!missing) return { state: 'loin', share: 0, missing: [] };
  return { state: missing.length || t.ageRank < TECHS[id as TechId].era - 1 ? 'manque' : 'pret', share: 0, missing };
}

/** Combien elle en sait en tout. */
export const knowing = (t: TribeView) => t.skills.length + Object.keys(t.modern.known).length;

/** Ce que cela change, en mots. */
const FX_WORDS: Record<Fx, string> = {
  champs: 'récoltes', bras: 'bras libérés des champs', garde: 'grain et vivres mieux gardés', savoir: 'recherche', industrie: 'rendement des ateliers', mines: 'rendement des mines', transport: 'marchandises transportées',
  mer: 'commerce par mer', nouvelles: 'vitesse des nouvelles', armes: 'force des armées', sante: 'santé', hygiene: 'propreté de l’eau et des rues', naissances: 'familles plus petites', batir: 'vitesse des chantiers',
  tresor: 'recettes de la ville', ordre: 'calme dans les rues', confort: 'confort', propre: 'fumées évitées', logis: 'logements en hauteur', puits: 'carbone repris au ciel',
};
export const effectsOf = (g: Effects | undefined): string[] => (Object.entries(g ?? {}) as [Fx, number][]).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)} % ${FX_WORDS[k]}`);

/** Les bâtiments que cette technique permet. */
export const buildsOf = (id: TechId): EdificeId[] => (Object.keys(EDIFICES) as EdificeId[]).filter((e) => EDIFICES[e].tech === id);
export const leadsTo = (key: string): TreeNode[] => treeOf().nodes.filter((n) => n.needs.includes(key));
export { FIRST_ERA };
