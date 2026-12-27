import type { People, Tribe, TribeView } from '../agents/people';
import type { Chronicle } from './chronicle';

/**
 * Quand une tribu devient un pays.
 * Dès que son village est une cité et qu'il a un nom, la carte, les fiches et la chronique ne disent plus « la tribu Bialial » : elles disent Tartur,
 * comme on dit un pays par sa capitale. Sinon, on chercherait en vain sur la carte la tribu dont parle le carnet.
 * Les phrases de la chronique sont écrites une fois pour toutes les époques ; ici, on y remplace les noms de tribu par ceux des villes.
 */
const peoples = new WeakMap<Chronicle, People>();
/** Appelé à chaque heure : la chronique sait de quel monde elle parle. Rien de tout cela ne se garde avec la planète. */
export const listen = (chronicle: Chronicle, p: People): void => void (peoples.get(chronicle) !== p && peoples.set(chronicle, p));

const isNation = (t: Tribe) => t.population > 0 && !!t.city;

/** « la tribu A », « les tribus A, B et C », « les tribus A, B, C et 4 autres ». */
export function named(list: readonly { name: string }[]): string {
  if (list.length === 1) return `la tribu ${list[0].name}`;
  const few = list.slice(0, list.length > 4 ? 3 : 4).map((t) => t.name), rest = list.length - few.length;
  return `les tribus ${rest ? `${few.join(', ')} et ${rest} autres` : `${few.slice(0, -1).join(', ')} et ${few.at(-1)}`}`;
}

/** « Les greniers d’Eiei », et non « de Eiei ». */
const elided = (text: string, nations: ReadonlyMap<string, string>): string =>
  text.replace(/(?<![\p{L}])([Dd])e ([AEIOUÉÈÊ]\p{L}*)(?![\p{L}-])/gu, (all: string, d: string, name: string) => ([...nations.values()].includes(name) ? `${d}’${name}` : all));

export function nationWords(text: string, nations: ReadonlyMap<string, string>): string {
  if (!nations.size) return text;
  if (!/[Tt]ribu|\(/.test(text)) return elided(text, nations);
  const NAME = '(\\p{Lu}[\\p{L}]*)', END = '(?![\\p{L}-])';
  const swap = (re: string, make: (city: string, lead: string) => string) =>
    (text = text.replace(new RegExp(re + NAME + END, 'gu'), (all: string, lead: string, name: string) => {
      const city = nations.get(name);
      return city ? make(city, lead) : all;
    }));
  // « Les tribus A, B et C » : chacune par son nom, ville ou tribu.
  text = text.replace(/(?<![\p{L}])([Cc]hez les|[Ll]es|[Dd]es|[Aa]ux) tribus ((?:\p{Lu}\p{L}*(?:, | et ))+\p{Lu}\p{L}*)(?![\p{L}-])(?: et (\d+) autres)?/gu, (all: string, lead: string, list: string, more?: string) => {
    const names = list.split(/, | et /);
    if (!names.some((n) => nations.has(n))) return all;
    const home = /^[Cc]hez/.test(lead);
    const before = home ? 'chez ' : /^[Ll]/.test(lead) ? '' : /^[Dd]/.test(lead) ? 'de ' : 'à ';
    const said = names.map((n) => (home && nations.has(n) ? `à ${nations.get(n)}` : before + (nations.get(n) ?? `la tribu ${n}`)));
    if (more) said.push(`${before}${more} autres peuples`);
    const out = `${said.slice(0, -1).join(', ')} et ${said[said.length - 1]}`;
    return /^\p{Lu}/u.test(lead) ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
  // « Elle part de chez la tribu A » : on part d'une ville.
  swap('(?<![\\p{L}])([Dd])e chez la tribu ', (city, lead) => `${lead}e ${city}`);
  // « Chez la tribu A et la tribu B » : on est chez des gens, mais à une ville.
  text = text.replace(/(?<![\p{L}])([Cc])hez (la tribu \p{Lu}\p{L}*(?:(?:, | et )la tribu \p{Lu}\p{L}*)*)(?![\p{L}-])/gu, (all: string, c: string, list: string) => {
    const names = list.split(/, | et /).map((s) => s.slice('la tribu '.length));
    if (!names.some((n) => nations.has(n))) return all;
    const said = names.map((n) => (nations.has(n) ? `à ${nations.get(n)}` : `chez la tribu ${n}`));
    const out = said.length > 1 ? `${said.slice(0, -1).join(', ')} et ${said[said.length - 1]}` : said[0];
    return c === 'C' ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
  swap('(?<![\\p{L}])([Dd])ans la tribu ', (city, lead) => `${lead === 'D' ? 'À' : 'à'} ${city}`);
  // Un camp, un village : on n'en est plus là.
  swap("(?<![\\p{L}])([Dd]u|[Aa]u|[Ll]e) (?:camp|village) de la tribu ", (city, lead) => (/^[Ll]e/.test(lead) ? city : `${/^\p{Lu}/u.test(lead) ? (/^D/.test(lead) ? 'De' : 'À') : /^d/.test(lead) ? 'de' : 'à'} ${city}`));
  swap('(?<![\\p{L}])([Ll]a) tribu ', (city) => city);
  swap('(\\()', (city) => `(${city}`);
  return elided(text, nations);
}

/** Les mêmes noms à l'écran : la fiche d'une ville, le bandeau d'une bataille. */
export function nationsOf(tribes: readonly TribeView[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const t of tribes) if (t.population > 0 && t.city && !tribes.some((o) => o !== t && o.city === t.city && o.population > t.population)) out.set(t.name, t.city);
  return out;
}
/** Le nom court d'un peuple : sa ville, s'il en a une. */
export const shortName = (t: { name: string; city?: string; population: number } | undefined): string =>
  !t ? '' : t.population > 0 && t.city ? t.city : t.name;

/** « À Tartur, on dort tout habillé », mais « Chez la tribu Vewe, on dort tout habillé » : on est à une ville, et chez des gens. */
const athome = (text: string) => text.replace(/(^|[.!?»…] )À (?=la tribu \p{Lu}\p{L}*,)/gu, '$1Chez ');

/** Ce que la chronique écrit vraiment. */
export function retell(chronicle: Chronicle, text: string): string {
  const p = peoples.get(chronicle);
  if (!p) return athome(text);
  let nations: Map<string, string> | null = null;
  // (Une vieille planète peut avoir deux villes du même nom : seule la plus grande se passe de sa tribu.)
  for (const t of p.tribes) if (isNation(t) && !p.tribes.some((o) => o !== t && o.city === t.city && o.population > t.population)) (nations ??= new Map()).set(t.name, t.city);
  return athome(nations ? nationWords(text, nations) : text);
}
