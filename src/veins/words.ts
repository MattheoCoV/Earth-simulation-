import { capital, ofPlace, VEINS, type VeinKind } from './kinds';
import type { Vein, VeinNote, VeinWay } from './state';

/** L'histoire d'un gisement, une ligne à la fois (`who` : le nom d'une tribu). */
export function noteWords(n: VeinNote, who: (id: number) => string): string {
  const a = who(n.by), b = n.to >= 0 ? who(n.to) : '';
  switch (n.what) {
    case 'trouve': return `Trouvé par ${a}`;
    case 'poste': return `${capital(a)} y ouvre une mine`;
    case 'pris': return `${capital(a)} le prend à ${b} par la force`;
    case 'cede': return `${capital(b)} le cède à ${a}`;
    case 'concession': return `${capital(b)} laisse ${a} y creuser, contre une part`;
    case 'confisque': return `${capital(a)} le reprend à ${b}`;
    case 'epuise': return `${capital(a)} en sort les derniers paniers`;
    case 'laisse': return `${capital(a)} l’abandonne`;
    case 'defendu': return `${capital(a)} repousse ${b}`;
    case 'refus': return `${capital(a)} refuse de le partager avec ${b}`;
    case 'tribut': return `${capital(b)} garde le gisement, et en envoie une part à ${a}`;
  }
}

/** Ce qu'elle fait pour en avoir, dans sa fiche. */
export function questWords(q: { kind: VeinKind; way: VeinWay; vein: string; with: number; why: string }, who: (id: number) => string): string {
  const f = VEINS[q.kind];
  switch (q.way) {
    case 'chercher': return `Elle cherche ${f.some} : ${q.why}.`;
    case 'fonder': return `Elle envoie des mineurs vers ${q.vein} : ${q.why}.`;
    case 'acheter': return `Elle achète ${f.some} à ${who(q.with)} : ${q.why}.`;
    case 'concession': return `Elle demande à creuser chez ${who(q.with)} : ${q.why}.`;
    case 'ultimatum': return `Elle menace ${who(q.with)} pour avoir ${q.vein} : ${q.why}.`;
    case 'guerre': return `Elle se bat contre ${who(q.with)} pour ${q.vein} : ${q.why}.`;
    case 'attendre': return `Il lui manque ${f.some}, et elle attend son heure : ${q.why}.`;
  }
}

/** Ce qu'il reste, en mots. */
export function leftWords(v: Pick<Vein, 'left' | 'full'>): string {
  const r = v.left / v.full;
  return r <= 0 ? 'épuisé' : r < 0.12 ? 'presque vide' : r < 0.35 ? 'bien entamé' : r < 0.7 ? 'encore généreux' : 'à peine touché';
}
export const crownWords = (kind: VeinKind) => `la couronne ${ofPlace(VEINS[kind].the)}`;
