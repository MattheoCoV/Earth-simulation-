/**
 * Les noms propres sont tirés au hasard : « le conseil de Aitairit » doit se lire « le conseil d'Aitairit ».
 * Seul un mot qui commence par une majuscule est concerné, le reste du texte est déjà écrit comme il faut.
 */
export const elide = (text: string) => text.replace(/(?<![\p{L}])(d|D|qu|Qu)e (?=[AEIOUÀÂÉÈÊÎÔ]\p{L})/gu, "$1'");

/** « a, b et c ». */
export function listFr(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}
