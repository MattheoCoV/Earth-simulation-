import type { People, Tribe } from '../agents/people';
import type { Effects, TechId } from './ids';
import { bygone, useOf } from './state';

/**
 * Les lois des temps modernes.
 *
 * Même loi du monde que pour les anciennes (voir society/laws.ts) : un tort revient, chacun le voit, et un jour on l'écrit.
 * Ces torts-là n'existaient pas avant les usines : des enfants sous les métiers, des journées de quatorze heures, un ciel jaune,
 * des passants renversés. Chaque loi change quelque chose pour de vrai, et coûte à quelqu'un.
 */
export const RIGHT_IDS = ['enfants', 'heures', 'voix', 'air', 'route', 'retraite'] as const;
export type RightKind = (typeof RIGHT_IDS)[number];

export interface Right {
  says: string;
  short: string;
  why: string;
  costly: boolean;
  /** Ce qui doit être entré dans la vie pour que la question se pose. */
  since: TechId;
  /** Combien le tort grandit chaque mois, quand il est là. */
  grows: (p: People, t: Tribe) => number;
  /** Ce qu'elle change chaque mois, et à la colère. */
  gives: Effects;
  mood: number;
  /** Ce que l'on y gagne et ce que l'on y perd, pour la fiche. */
  does: string;
}

const share = (p: People, t: Tribe, ok: (i: number) => boolean) => {
  const all = p.members[t.id] ?? [];
  let n = 0;
  for (const i of all) if (p.alive[i] && ok(i)) n++;
  return n / Math.max(1, all.length);
};

export const RIGHTS: Record<RightKind, Right> = {
  enfants: {
    says: 'Aucun enfant ne travaille avant quatorze ans. Sa place est à l’école, et l’école ne coûte rien.',
    short: 'pas de travail avant quatorze ans, et l’école pour tous',
    why: 'on avait compté les doigts qui manquaient aux enfants de la filature',
    costly: true, since: 'filature',
    grows: (_, t) => 0.05 * t.modern.minors,
    gives: { savoir: 0.05, naissances: 0.06, industrie: -0.03 }, mood: -0.001,
    does: 'Les enfants quittent les ateliers. On en fait moins, et ils apprennent plus.',
  },
  heures: {
    says: 'Huit heures de travail, huit heures de repos, huit heures à soi.',
    short: 'la journée de huit heures',
    why: 'on sortait de l’usine à la nuit, et l’on y rentrait avant le jour',
    costly: true, since: 'usine',
    grows: (p, t) => 0.09 * share(p, t, (i) => p.craft[i] > 0) * (1 + useOf(t, 'syndicats')),
    gives: { industrie: -0.05, confort: 0.08, ordre: 0.08 }, mood: -0.003,
    does: 'Les ateliers rendent un peu moins. Le soir, les cafés et les cinémas se remplissent.',
  },
  voix: {
    says: 'Une femme vaut une voix, comme un homme. Elle signe, elle hérite et elle plaide en son nom.',
    short: 'les femmes votent, signent et héritent comme les hommes',
    why: 'la moitié de la ville obéissait à des lois qu’elle n’avait pas choisies',
    costly: true, since: 'droits',
    grows: (_, t) => 0.008 * useOf(t, 'droits') * (1 + useOf(t, 'ecole') + useOf(t, 'gazette')),
    gives: { ordre: 0.08, sante: 0.04, naissances: 0.08, tresor: 0.05 }, mood: -0.002,
    does: 'On écoute deux fois plus de monde. Les familles deviennent plus petites, et l’on soigne mieux.',
  },
  air: {
    says: 'Qui salit le ciel paie pour le nettoyer. Une cheminée sans filtre reste froide.',
    short: 'plus de cheminée sans filtre',
    why: 'on ne voyait plus le bout de la rue, et les enfants toussaient la nuit',
    costly: true, since: 'usine',
    grows: (_, t) => 0.09 * Math.max(0, t.modern.smog - 0.12),
    gives: { propre: 0.22, industrie: -0.03 }, mood: 0,
    does: 'L’air se nettoie en quelques années. Les usines coûtent un peu plus cher à faire tourner.',
  },
  route: {
    says: 'On roule à droite, on s’arrête au feu rouge, et l’on ne conduit pas après boire.',
    short: 'le code de la route',
    why: 'on avait perdu trop de monde aux carrefours',
    costly: false, since: 'automobile',
    grows: (_, t) => 0.02 * useOf(t, 'automobile'),
    gives: { transport: -0.02 }, mood: 0,
    does: 'On roule un peu moins vite, et l’on meurt trois fois moins sur les routes.',
  },
  retraite: {
    says: 'Qui a travaillé toute sa vie se repose à soixante-cinq ans, et la ville lui verse de quoi vivre.',
    short: 'une pension à soixante-cinq ans',
    why: 'des vieillards balayaient encore les ateliers où ils étaient entrés enfants',
    costly: true, since: 'syndicats',
    grows: (p, t) => 0.16 * useOf(t, 'syndicats') * share(p, t, (i) => p.age[i] >= 65),
    gives: { confort: 0.05, sante: 0.04, tresor: -0.08 }, mood: -0.002,
    does: 'Les anciens vivent mieux et plus longtemps. Les caisses de la ville se vident plus vite.',
  },
};

const holds = (t: Tribe, kind: string) => t.laws.some((l) => l.kind === kind);

/** Une fois par mois : les torts des temps modernes s'ajoutent aux anciens. */
export function newWrongs(p: People, t: Tribe, wrong: (t: Tribe, kind: RightKind, amount: number) => void): void {
  if (!bygone(t)) return;
  for (const kind of RIGHT_IDS) if (!holds(t, kind) && useOf(t, RIGHTS[kind].since) > 0.3) wrong(t, kind, RIGHTS[kind].grows(p, t));
}

/** Ce que ces lois changent ce mois-ci (après les technologies et les bâtiments : voir effects dans life.ts). */
export function applyRights(t: Tribe): void {
  for (const l of t.laws) {
    const f = RIGHTS[l.kind as RightKind] as Right | undefined;
    if (!f) continue;
    for (const k in f.gives) t.modern.fx[k as keyof Effects] += f.gives[k as keyof Effects]!;
    t.grudge = Math.max(0, t.grudge + f.mood);
  }
}

/** Ils sont petits, ils passent sous les machines, et on les paie trois fois moins. Faux dès qu'une loi le défend. */
export const hiresMinors = (t: Tribe) => bygone(t) && useOf(t, 'filature') > 0.2 && !holds(t, 'enfants');
/** Sur cent personnes, combien en perd-on par an sur les routes ? */
export const roadToll = (t: Tribe) => 0.0011 * useOf(t, 'automobile') * Math.min(1, 0.3 + t.modern.stock.automobiles / Math.max(1, t.modern.want.automobiles)) * (holds(t, 'route') ? 0.33 : 1);
