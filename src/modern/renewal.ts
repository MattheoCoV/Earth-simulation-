import type { People, Tribe } from '../agents/people';
import type { Rng } from '../core/rng';
import type { Chronicle } from '../events/chronicle';
import type { Monument, MonumentKind } from '../society/monuments';
import { LATER, LATER_OF, isLater, type LaterForm } from './later';
import type { Load } from './recipes';
import { bygone, useOf } from './state';
import { have, take } from './yards';

/**
 * La ville refait ses vieux bâtiments, un par un.
 *
 * Personne ne décide un matin que tout sera neuf. Une halle fuit, une auberge est vide, on sait couler du béton : le plus vieux passe d'abord,
 * s'il reste de la pierre et du ciment. Pendant les travaux il ne sert plus. Les châteaux, les sanctuaires et les grands tombeaux, on les garde.
 */

/** À partir de là, une technologie est assez entrée dans la vie pour que l'on bâtisse avec. */
const COMMON = 0.3;
const allowed = (t: Tribe, f: LaterForm) => t.age >= LATER[f].era && useOf(t, LATER[f].tech) >= COMMON;

/** Ce que l'on bâtirait aujourd'hui pour cet usage (null : comme autrefois). */
export function formToday(t: Tribe, kind: MonumentKind): LaterForm | null {
  if (!bygone(t)) return null;
  const forms = LATER_OF[kind] ?? [];
  for (let k = forms.length - 1; k >= 0; k--) if (allowed(t, forms[k])) return forms[k];
  return null;
}
/** Celle-ci est-elle plus récente que la forme actuelle ? On ne revient jamais en arrière, même quand on oublie. */
const newer = (f: LaterForm, now: string) => !isLater(now) || LATER[f].era > LATER[now].era;

const affords = (t: Tribe, f: LaterForm) => (Object.entries(LATER[f].cost) as [Load, number][]).every(([what, n]) => have(t, what) >= n);
export const placeName = (t: Tribe) => t.city || `la tribu ${t.name}`;

/** Une fois par mois : un chantier avance, ou l'on en ouvre un. */
export function renew(p: People, t: Tribe, rng: Rng, chronicle: Chronicle, tick: number): void {
  if (!bygone(t)) return;
  const mine = p.monuments.filter((m) => m.tribe === t.id && !m.ruin && !m.works);
  let open = 0;
  for (const m of mine) {
    if (isLater(m.form)) ease(p, t, m);
    if (m.built >= 1 || !isLater(m.form) || p.monuments[t.yard] === m || p.monuments[t.opus] === m) continue;
    open++;
    if (t.besieged >= 0) continue;
    m.built = Math.min(1, m.built + 0.1 * (1 + Math.max(0, t.modern.fx.batir)));
    if (m.built < 1) continue;
    m.done = tick;
    const first = !p.monuments.some((o) => o !== m && o.form === m.form && o.done > 0 && o.built >= 1);
    // Une merveille refaite n'en est plus une, sauf si personne n'a encore rien vu de pareil.
    m.wonder &&= first;
    if (first) chronicle.add(tick, LATER[m.form].first(placeName(t)), t.id);
  }
  if (t.besieged >= 0 || t.grain < 6 * t.population || open >= 1 + Math.floor(t.population / 400) || !rng.chance(0.5)) return;
  let pick: Monument | null = null, form: LaterForm | null = null;
  for (const m of mine) {
    if (m.built < 1 || (pick && pick.done <= m.done)) continue;
    const f = formToday(t, m.kind);
    if (f && newer(f, m.form) && affords(t, f)) (pick = m), (form = f);
  }
  if (!pick || !form) return;
  for (const [what, n] of Object.entries(LATER[form].cost) as [Load, number][]) take(t, what, n);
  pick.form = form;
  pick.name = `${LATER[form].name} de ${placeName(t)}`;
  pick.culture = { ...t.culture };
  pick.built = 0.15;
  pick.began = tick;
}

/** Les lieux où l'on va pour le plaisir : on s'y ennuie moins, on y connaît du monde. */
const EASE: Partial<Record<LaterForm, number>> = { jardinpublic: 0.85, terrainsport: 0.78, stademoderne: 0.75, piscine: 0.85, mediatheque: 0.85, sallelecture: 0.88, opera: 0.85, neons: 0.9 };
function ease(p: People, t: Tribe, m: Monument): void {
  const k = m.built >= 1 ? EASE[m.form as LaterForm] : undefined;
  if (!k) return;
  for (const i of p.members[t.id] ?? []) (p.boredom[i] *= k), (p.loneliness[i] *= k);
}
