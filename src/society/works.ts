import { gift } from './figures';
import { spur } from './rivals';
import { boost } from './genius';
import type { People, Tribe } from '../agents/people';
import { LATER } from '../modern/later';
import { formToday } from '../modern/renewal';
import type { Rng } from '../core/rng';
import { TICKS_PER_DAY } from '../core/time';
import type { Chronicle } from '../events/chronicle';
import type { World } from '../world/world';
import { isVillage } from './cohesion';
import { consecrated } from './cloister';
import { countryAt, dressOf, ground, lookOf, type Country, type Monument, type MonumentForm, type MonumentKind } from './monuments';

/**
 * Les grands ouvrages du Moyen Âge : moulins à vent, beffrois, monastères, grands sanctuaires.
 *
 * Chacun a sa raison d'être ailleurs (les villes dans charter.ts, la foi dans cloister.ts) ; ici, on les bâtit.
 * Une tribu n'en a qu'un en chantier à la fois. Ils se dressent hors les murs, comme les monuments, et restent en ruine après elle.
 *
 * Le moulin à vent est le seul qui n'a besoin de personne pour le vouloir : là où l'on sait en faire et où il y a assez de bouches,
 * il rend des heures que la rivière ne donne pas à tout le monde. Il tourne même quand elle gèle. Son seigneur le sait aussi :
 * on n'a pas le droit de moudre ailleurs, et chaque sac lui laisse quelque chose.
 */
/** Les bâtiments du faubourg, plus petits, ont leur propre chantier (voir suburb.ts). */
export type SuburbKind = Extract<MonumentKind, 'halle' | 'hospice' | 'bains' | 'college' | 'relais' | 'colombier' | 'maisonguilde' | 'horloge' | 'imprimerie' | 'leproserie' | 'banque' | 'laboratoire' | 'taverne' | 'saurisserie' | 'palais' | 'scene' | 'observatoire'>;
export type WorkKind = Extract<MonumentKind, 'vent' | 'beffroi' | 'sanctuaire' | 'monastere' | 'lices'> | SuburbKind;
const SUBURB: ReadonlySet<string> = new Set<SuburbKind>(['halle', 'hospice', 'bains', 'college', 'relais', 'colombier', 'maisonguilde', 'horloge', 'imprimerie', 'leproserie', 'banque', 'laboratoire', 'taverne', 'saurisserie', 'palais', 'scene', 'observatoire']);

/** Ce qu'une heure de travail ajoute à chacun, et ce qu'elle coûte en grain. */
const HOURS: Record<WorkKind, number> = { vent: 1 / 1500, lices: 1 / 300, beffroi: 1 / 9000, monastere: 1 / 14000, sanctuaire: 1 / 1400000, halle: 1 / 70000, hospice: 1 / 80000, bains: 1 / 50000, college: 1 / 120000, relais: 1 / 30000, colombier: 1 / 15000, maisonguilde: 1 / 80000, horloge: 1 / 45000, imprimerie: 1 / 40000, leproserie: 1 / 25000, banque: 1 / 60000, laboratoire: 1 / 25000, taverne: 1 / 20000, saurisserie: 1 / 25000, palais: 1 / 110000, scene: 1 / 45000, observatoire: 1 / 50000 };
const GRAIN: Record<WorkKind, number> = { vent: 0.001, lices: 0.001, beffroi: 0.002, monastere: 0.002, sanctuaire: 0.0012, halle: 0.0004, hospice: 0.0004, bains: 0.0004, college: 0.0004, relais: 0.0004, colombier: 0.0004, maisonguilde: 0.0004, horloge: 0.0004, imprimerie: 0.0004, leproserie: 0.0004, banque: 0.0004, laboratoire: 0.0004, taverne: 0.0004, saurisserie: 0.0004, palais: 0.0004, scene: 0.0004, observatoire: 0.0004 };

const FORM: Record<WorkKind, Record<Country, MonumentForm[]>> = {
  vent: { foret: ['moulinpivot'], froid: ['moulinpivot'], jungle: ['moulinpivot'], maquis: ['moulintour'], roche: ['moulintour'], savane: ['moulintour'], steppe: ['moulintour', 'moulinpivot'], desert: ['moulinperse'] },
  beffroi: { foret: ['beffroi'], froid: ['beffroi'], maquis: ['beffroi', 'tourcrieur'], roche: ['beffroi'], jungle: ['tourtambour'], steppe: ['tourtambour', 'tourcrieur'], savane: ['tourcrieur'], desert: ['tourcrieur'] },
  sanctuaire: { foret: ['nefs'], froid: ['bardeaux'], maquis: ['grandecoupole', 'colonnades'], desert: ['colonnades'], savane: ['banco'], jungle: ['pagode'], steppe: ['iwans'], roche: ['monolithe'] },
  lices: { foret: ['lices'], froid: ['lices'], maquis: ['lices'], desert: ['lices'], savane: ['lices'], jungle: ['lices'], steppe: ['lices'], roche: ['lices'] },
  halle: { foret: ['halle'], froid: ['halle'], maquis: ['souk', 'halle'], desert: ['souk'], savane: ['souk'], jungle: ['marchetoit'], steppe: ['bazar'], roche: ['halle'] },
  hospice: { foret: ['hoteldieu'], froid: ['hoteldieu'], maquis: ['bimaristan', 'hoteldieu'], desert: ['bimaristan'], savane: ['caseplantes'], jungle: ['maisonsoins'], steppe: ['bimaristan'], roche: ['hoteldieu'] },
  bains: { foret: ['etuves'], froid: ['sauna'], maquis: ['hammam'], desert: ['hammam'], savane: ['bassins'], jungle: ['bassins'], steppe: ['hammam'], roche: ['sauna', 'bassins'] },
  college: { foret: ['collegecour'], froid: ['collegecour'], maquis: ['madrasa', 'collegecour'], desert: ['madrasa'], savane: ['sankore'], jungle: ['grandesalle'], steppe: ['madrasa'], roche: ['collegecour'] },
  relais: { foret: ['auberge'], froid: ['auberge'], maquis: ['caravanserail', 'auberge'], desert: ['caravanserail'], savane: ['caravanserail'], jungle: ['reposoir'], steppe: ['caravanserail'], roche: ['auberge'] },
  colombier: { foret: ['colombier'], froid: ['colombier'], maquis: ['colombier', 'tourpigeons'], desert: ['tourpigeons'], savane: ['tourpigeons'], jungle: ['voliere'], steppe: ['tourpigeons'], roche: ['colombier'] },
  maisonguilde: { foret: ['maisonguilde'], froid: ['maisonguilde'], maquis: ['loggia'], desert: ['confrerie'], savane: ['confrerie'], jungle: ['assemblee'], steppe: ['confrerie'], roche: ['maisonguilde', 'loggia'] },
  horloge: { foret: ['horloge'], froid: ['horloge'], maquis: ['horloge', 'horlogeeau'], desert: ['horlogeeau'], savane: ['horlogeeau'], jungle: ['tourciel'], steppe: ['tourciel', 'horlogeeau'], roche: ['horloge'] },
  imprimerie: { foret: ['imprimerie'], froid: ['imprimerie'], maquis: ['imprimerie'], desert: ['imprimerie'], savane: ['imprimerie'], jungle: ['planches'], steppe: ['planches', 'imprimerie'], roche: ['planches', 'imprimerie'] },
  leproserie: { foret: ['maladrerie'], froid: ['maladrerie'], maquis: ['maladrerie'], desert: ['enclos'], savane: ['enclos'], jungle: ['enclos'], steppe: ['enclos'], roche: ['maladrerie'] },
  banque: { foret: ['banque'], froid: ['banque'], maquis: ['banque'], desert: ['banque'], savane: ['banque'], jungle: ['comptoir'], steppe: ['comptoir'], roche: ['banque'] },
  laboratoire: { foret: ['touralchimie'], froid: ['touralchimie'], maquis: ['touralchimie'], desert: ['fourneaux'], savane: ['fourneaux'], jungle: ['fourneaux'], steppe: ['fourneaux'], roche: ['touralchimie'] },
  taverne: { foret: ['taverne'], froid: ['taverne'], maquis: ['taverne'], desert: ['paillote'], savane: ['paillote'], jungle: ['paillote'], steppe: ['taverne'], roche: ['taverne'] },
  palais: { foret: ['palazzo'], froid: ['palazzo'], maquis: ['palazzo', 'riad'], desert: ['riad'], savane: ['riad'], jungle: ['kiosques'], steppe: ['kiosques', 'palazzo'], roche: ['palazzo'] },
  scene: { foret: ['theatrebois'], froid: ['theatrebois'], maquis: ['theatrecour', 'theatrebois'], desert: ['theatrecour'], savane: ['theatrecour'], jungle: ['scenetoit'], steppe: ['scenetoit'], roche: ['theatrebois'] },
  observatoire: { foret: ['observatoire'], froid: ['observatoire'], maquis: ['observatoire', 'grandarc'], desert: ['grandarc'], savane: ['grandarc'], jungle: ['terrasseciel'], steppe: ['grandarc', 'terrasseciel'], roche: ['observatoire'] },
  saurisserie: { foret: ['saurisserie'], froid: ['saurisserie'], maquis: ['saurisserie'], desert: ['claies'], savane: ['claies'], jungle: ['claies'], steppe: ['saurisserie'], roche: ['claies'] },
  monastere: { foret: ['cloitre'], froid: ['cloitre'], maquis: ['cloitre', 'zaouia'], desert: ['zaouia'], savane: ['zaouia'], jungle: ['stoupas'], steppe: ['lamaserie'], roche: ['lamaserie'] },
};

const MILL_PEOPLE = 90;
/** Un moulin pour tant de gens, et pas plus de trois : au-delà, le vent souffle pour rien. */
const PER_MILL = 250;
const MILLS = 3;

export function freshWorks() {
  return {
    /** L'ouvrage en chantier dans la liste de ce qui est bâti (-1 : aucun). */
    opus: -1,
  };
}

export const worksOf = (p: People, t: Tribe, kind: WorkKind) => p.monuments.filter((m) => m.tribe === t.id && m.kind === kind && !m.ruin);
export const hasWork = (p: People, t: Tribe, kind: WorkKind) => p.monuments.some((m) => m.tribe === t.id && m.kind === kind && m.built >= 1 && !m.ruin);

/** Un peuple garde la même façon de faire ; ses voisins de même pays en ont parfois une autre. */
export function workForm(world: World, t: Tribe, kind: WorkKind): MonumentForm {
  const ways = FORM[kind][countryAt(world, t.campX, t.campY)];
  return ways[(t.culture.from >= 0 ? t.culture.from : t.id) % ways.length];
}

/** On trace le plan au sol. Renvoie faux s'il n'y a pas de place, ou si un autre ouvrage attend déjà. */
export function beginWork(p: People, world: World, t: Tribe, kind: WorkKind, name: (what: string) => string, said: string, chronicle: Chronicle, tick: number, why = ''): Monument | null {
  const slot = SUBURB.has(kind) ? 'yard' : 'opus';
  if (t[slot] >= 0) return null;
  const at = ground(p, world, t, true, slot === 'yard' ? 0.4 : 0.52);
  if (!at) return null;
  const form = formToday(t, kind) ?? workForm(world, t, kind);
  const m: Monument = { kind, form, tribe: t.id, x: at[0], y: at[1], built: 0, began: tick, done: 0, name: name(lookOf(form)[0]), who: -1, culture: dressOf(form, t.culture), wonder: false, closed: false, ruin: false, said };
  t[slot] = p.monuments.length;
  p.monuments.push(m);
  if (why) chronicle.add(tick, why, t.id);
  return m;
}

/** Le chantier attend-il des bras ? */
/** (`grand` : un grand sanctuaire passe après les murs et l'eau, le reste avant.) */
export const workWaits = (p: People, t: Tribe, grand = false): boolean => {
  const m = p.monuments[t.opus];
  return !!m && (m.kind === 'sanctuaire') === grand && t.besieged < 0 && t.grain > 8 * t.population;
};

export const yardWaits = (p: People, t: Tribe) => !!p.monuments[t.yard] && t.besieged < 0 && t.grain > 8 * t.population;

/** Une heure de travail à l'ouvrage (ou au chantier du faubourg). */
export function raiseWork(p: People, t: Tribe, chronicle: Chronicle, tick: number, slot: 'opus' | 'yard' = 'opus'): void {
  const m = p.monuments[t[slot]];
  if (!m) return void (t[slot] = -1);
  const kind = m.kind as WorkKind;
  m.built = Math.min(1, m.built + HOURS[kind] * boost(t, 'pierre', 0.25) * gift(p, t, 'batisseur', 0.25) * spur(p, t));
  t.grain = Math.max(0, t.grain - GRAIN[kind]);
  if (m.built < 1) return;
  t[slot] = -1;
  t.site = '';
  m.done = tick;
  if (kind === 'vent') t.windmills = worksOf(p, t, 'vent').filter((o) => o.built >= 1).length;
  if (kind === 'sanctuaire') {
    m.wonder = !p.monuments.some((o) => o !== m && o.form === m.form && o.done > 0);
    consecrated(p, t, m, chronicle, tick);
  }
  if (m.said) chronicle.add(tick, m.said, t.id);
}

const FIRST_SAILS: Partial<Record<MonumentForm, string>> = {
  moulinpivot: 'une cabane de bois posée sur un pieu, que l’on tourne à la main pour la mettre face au vent',
  moulintour: 'une tour ronde, et quatre grandes toiles qui tournent devant',
  moulinperse: 'deux hauts murs, et entre eux des nattes de roseau que le vent pousse en rond',
};

/** Une fois par mois : le vent. */
export function dailyWorks(p: People, world: World, rng: Rng, chronicle: Chronicle, tick: number, day: number): void {
  for (const t of p.tribes) {
    if (t.opus >= 0 && (t.population <= 0 || p.monuments[t.opus]?.ruin)) t.opus = -1;
    if (t.population <= 0 || (day + t.id * 11) % 30) continue;
    if (!isVillage(t)) {
      t.windmills = 0;
      continue;
    }
    if (t.windmills && t.rank !== '' && t.besieged < 0) {
      // Le four, le moulin, le pressoir sont au seigneur : on paie pour y venir, et l'on n'aime pas cela.
      t.silver += 0.02 * t.population;
      t.grudge = Math.min(1, t.grudge + 0.002);
    }
    if (!t.found.includes('windmill') || t.opus >= 0 || t.besieged >= 0 || t.population < MILL_PEOPLE || t.grain < 8 * t.population) continue;
    if (t.windmills >= Math.min(MILLS, 1 + Math.floor(t.population / PER_MILL)) || !rng.chance(0.1)) continue;
    const form = workForm(world, t, 'vent'), first = !p.monuments.some((m) => m.kind === 'vent');
    const place = t.city || `la tribu ${t.name}`;
    const today = formToday(t, 'vent');
    const said = today ? (p.monuments.some((m) => m.form === today) ? '' : LATER[today].first(place)) : first
      ? `Ici, pas besoin de rivière : ${place} fait moudre son grain par le vent. C’est ${FIRST_SAILS[form]}.`
      : t.windmills ? '' : `Un moulin à vent tourne maintenant au-dessus des champs de ${place}.${t.rank ? ' Il est au seigneur : personne n’a le droit de moudre ailleurs.' : ''}`;
    beginWork(p, world, t, 'vent', (what) => `${what} de ${t.city || t.name}`, said, chronicle, tick);
  }
}

export const YEAR = 360 * TICKS_PER_DAY;
