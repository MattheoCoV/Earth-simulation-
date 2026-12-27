import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import { bygone } from '../modern/state';
import { KNOWS, skill, type Skill } from '../mind/learning';

/**
 * Les mots de chaque tribu.
 * Chaque tribu a ses mots pour les choses de tous les jours, et en invente un nouveau quand elle
 * découvre quelque chose. Les mots changent lentement avec les générations : deux tribus issues
 * des mêmes ancêtres finissent par ne plus se comprendre. Entre voisins amis, on s'emprunte des mots.
 * Se comprendre aide à apprendre les uns des autres ; avoir des mots pour les choses aide à les transmettre.
 */

/** Les choses que tout le monde nomme dès le début. */
const BASIC = ['eau', 'viande', 'soleil', 'pluie', 'froid', 'mort', 'ami', 'enfant'] as const;

/** Le mot qu'une tribu invente pour chaque savoir découvert. */
export const SKILL_CONCEPT: Partial<Record<Skill, string>> = {
  warm: 'feu',
  carry: 'braise',
  make: 'bâton-à-feu',
  knap: 'pierre taillée',
  wear: 'vêtement',
  build: 'hutte',
  dry: 'viande séchée',
  sow: 'graine',
  herd: 'troupeau',
  heal: 'remède',
  cord: 'corde',
  fish: 'poisson',
  bow: 'arc',
  pottery: 'pot',
  boat: 'pirogue',
  music: 'chant',
  burial: 'tombe',
};

/** Ce qu'il faut que la chronique raconte quand une tribu nomme une chose nouvelle. */
const NAMED: Record<string, string> = {
  feu: 'le feu',
  'pierre taillée': 'la pierre taillée',
  graine: 'la graine qu’on sème',
  troupeau: 'le troupeau',
  remède: 'les plantes qui soignent',
  arc: 'l’arc',
  pirogue: 'la pirogue',
};

/** Un mot nouveau, qui ne ressemble à aucun mot que la tribu a déjà. */
function coin(t: Tribe, rng: Rng, words = t.words): string {
  const used = new Set(Object.values(words));
  let w = '';
  for (let k = 0; k < 12; k++) {
    w = t.language.word(rng, 1, 2).toLowerCase();
    if (!used.has(w)) break;
  }
  return w;
}

export function initialWords(t: Tribe, rng: Rng): Record<string, string> {
  const words: Record<string, string> = {};
  for (const c of BASIC) words[c] = coin(t, rng, words);
  return words;
}

/** À quel point deux tribus se comprennent (part des mots en commun parmi les choses que les deux nomment). */
export function understanding(a: Tribe, b: Tribe): number {
  let both = 0, same = 0;
  for (const c in a.words) {
    const w = b.words[c];
    if (w === undefined) continue;
    both++;
    if (w === a.words[c]) same++;
  }
  return both ? same / both : 0;
}

/** Plus une tribu a de mots, mieux elle raconte ce qu'elle sait (0,5 à 1). */
export const eloquence = (t: Tribe) => 0.5 + 0.5 * Math.min(1, Object.keys(t.words).length / 16);

/**
 * Une fois par jour : la tribu nomme ce qu'elle vient de découvrir, et ses mots changent un peu
 * au fil des générations.
 */
export function dailySpeech(p: People, rng: Rng, chronicle: Chronicle, tick: number): void {
  for (const t of p.tribes) {
    if (t.population <= 0) continue;
    const members = p.members[t.id] ?? [];
    for (const s in SKILL_CONCEPT) {
      const c = SKILL_CONCEPT[s as Skill]!;
      if (t.words[c] !== undefined) continue;
      const k = skill(p, s as Skill);
      if (!members.some((i) => k[i] >= KNOWS)) continue;
      t.words[c] = coin(t, rng);
      // (Une ville qui a des gazettes ne manque plus de mots.)
      if (NAMED[c] && !bygone(t)) chronicle.add(tick, `La tribu ${t.name} a maintenant un mot pour ${NAMED[c]} : « ${t.words[c]} ».`, t.id);
    }
    // Environ un mot sur six change en dix ans.
    for (const c in t.words) if (rng.chance(1 / (360 * 60))) t.words[c] = coin(t, rng);
  }
}

/** Entre amis, on finit par adopter un mot de l'autre. */
export function borrowWord(from: Tribe, to: Tribe, rng: Rng): void {
  const keys = Object.keys(from.words);
  const c = keys[rng.int(keys.length)];
  if (c !== undefined) to.words[c] = from.words[c];
}
