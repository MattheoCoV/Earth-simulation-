import type { People, Tribe } from '../agents/people';
import { openTown } from '../modern/state';
import type { Chronicle } from './chronicle';

/**
 * Quand une tribu devient un pays.
 * « La tribu Bialial entre dans la révolution industrielle » : à ce moment-là, plus personne ne dit cela. On dit Tartur, comme on dit un pays par
 * sa capitale. Les phrases de la chronique sont écrites une fois pour toutes les époques ; ici, on y remplace les noms de tribu par ceux des villes.
 */
const peoples = new WeakMap<Chronicle, People>();
/** Appelé à chaque heure : la chronique sait de quel monde elle parle. Rien de tout cela ne se garde avec la planète. */
export const listen = (chronicle: Chronicle, p: People): void => void (peoples.get(chronicle) !== p && peoples.set(chronicle, p));

const isNation = (t: Tribe) => t.population > 0 && !!t.city && openTown(t);

export function nationWords(text: string, nations: ReadonlyMap<string, string>): string {
  if (!nations.size || !/[Tt]ribu|\(/.test(text)) return text;
  const NAME = '(\\p{Lu}[\\p{L}]*)', END = '(?![\\p{L}-])';
  const swap = (re: string, make: (city: string, lead: string) => string) =>
    (text = text.replace(new RegExp(re + NAME + END, 'gu'), (all: string, lead: string, name: string) => {
      const city = nations.get(name);
      return city ? make(city, lead) : all;
    }));
  // « Les tribus A, B et C » : chacune par son nom, ville ou tribu.
  text = text.replace(/(?<![\p{L}])([Ll]es|[Dd]es|[Aa]ux) tribus ((?:\p{Lu}\p{L}*(?:, | et ))+\p{Lu}\p{L}*)(?![\p{L}-])/gu, (all: string, lead: string, list: string) => {
    const names = list.split(/, | et /);
    if (!names.some((n) => nations.has(n))) return all;
    const before = /^[Ll]/.test(lead) ? '' : /^[Dd]/.test(lead) ? 'de ' : 'à ';
    const said = names.map((n) => before + (nations.get(n) ?? `la tribu ${n}`));
    const out = `${said.slice(0, -1).join(', ')} et ${said[said.length - 1]}`;
    return /^\p{Lu}/u.test(lead) ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
  // Un camp, un village : on n'en est plus là.
  swap("(?<![\\p{L}])([Dd]u|[Aa]u|[Ll]e) (?:camp|village) de la tribu ", (city, lead) => (/^[Ll]e/.test(lead) ? city : `${/^\p{Lu}/u.test(lead) ? (/^D/.test(lead) ? 'De' : 'À') : /^d/.test(lead) ? 'de' : 'à'} ${city}`));
  swap('(?<![\\p{L}])([Ll]a) tribu ', (city) => city);
  swap('(\\()', (city) => `(${city}`);
  return text;
}

/** Ce que la chronique écrit vraiment. */
export function retell(chronicle: Chronicle, text: string): string {
  const p = peoples.get(chronicle);
  if (!p) return text;
  let nations: Map<string, string> | null = null;
  for (const t of p.tribes) if (isNation(t)) (nations ??= new Map()).set(t.name, t.city);
  return nations ? nationWords(text, nations) : text;
}
