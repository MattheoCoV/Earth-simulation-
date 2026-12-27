import type { Leaf } from './roll';

/**
 * Le livre d'images de chaque planète, dans le navigateur (IndexedDB), à part de la planète elle-même :
 * une image perdue n'abîme pas une planète, et une planète reste légère à garder.
 */
export type Kept = Leaf & { planet: string; blob: Blob };

let opened: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open('album', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('leaves', { keyPath: ['planet', 'id'] });
    r.onsuccess = () => ((r.result.onversionchange = () => (r.result.close(), (opened = null))), ok(r.result));
    r.onerror = () => no(r.error);
  }).catch((e) => {
    opened = null;
    throw e;
  });
  return opened;
}
const done = <T>(r: IDBRequest<T>) => new Promise<T>((ok, no) => ((r.onsuccess = () => ok(r.result)), (r.onerror = () => no(r.error))));
const all = (planet: string) => IDBKeyRange.bound([planet, 0], [planet, Number.MAX_SAFE_INTEGER]);
const leavesOf = async (mode: IDBTransactionMode) => (await open()).transaction('leaves', mode).objectStore('leaves');

export const readAlbum = async (planet: string): Promise<Kept[]> => done((await leavesOf('readonly')).getAll(all(planet)) as IDBRequest<Kept[]>);
export const keepLeaf = async (l: Kept): Promise<void> => void (await done((await leavesOf('readwrite')).put(l)));
export const dropLeaf = async (planet: string, id: number): Promise<void> => void (await done((await leavesOf('readwrite')).delete([planet, id])));
/** Les livres des planètes que l'on n'a plus. */
export async function prune(planets: ReadonlySet<string>): Promise<void> {
  const s = await leavesOf('readwrite');
  for (const key of (await done(s.getAllKeys())) as [string, number][]) if (!planets.has(key[0])) s.delete(key);
}
