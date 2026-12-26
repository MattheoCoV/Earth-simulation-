/**
 * L'étagère : les planètes gardées dans le navigateur (IndexedDB), d'une visite à l'autre.
 * La fiche (année, population) et la planète elle-même (quelques millions d'octets) sont rangées à part :
 * on peut ainsi montrer la liste sans tout relire.
 */

/** Ce que la liste montre d'une planète gardée. */
export interface Card {
  id: string;
  seed: number;
  tick: number;
  /** Quand on l'a quittée (ms). */
  seen: number;
  population: number;
  tribes: number;
  /** Le peuple le plus nombreux, et son âge (Néolithique…). */
  first: string;
  age: string;
  /** Taille sur l'appareil, en octets. */
  size: number;
  /** La version du site qui l'a écrite. */
  build: string;
}

/** Au-delà, la planète la plus jeune laisse sa place (jamais celle qu'on regarde, ni la dernière quittée). */
export const SHELF = 8;

const NAME = 'planetes';
let opened: Promise<IDBDatabase> | null = null;

const done = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, no) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });

function open(): Promise<IDBDatabase> {
  opened ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('cards', { keyPath: 'id' });
      r.result.createObjectStore('worlds');
    };
    r.onsuccess = () => {
      // Une version plus récente du site, dans un autre onglet, doit pouvoir passer.
      r.result.onversionchange = () => (r.result.close(), (opened = null));
      ok(r.result);
    };
    r.onerror = () => no(r.error);
  }).catch((e) => {
    opened = null;
    throw e;
  });
  return opened;
}

/** Les planètes gardées, la dernière quittée d'abord. */
export async function cards(): Promise<Card[]> {
  const db = await open();
  const all = (await done(db.transaction('cards').objectStore('cards').getAll())) as Card[];
  return all.sort((a, b) => b.seen - a.seen);
}

/** Celles qui doivent laisser leur place quand l'étagère est pleine. */
export function overflow(all: Card[], keep: string, max = SHELF): string[] {
  const recent = all.filter((c) => c.id !== keep).sort((a, b) => b.seen - a.seen)[0]?.id;
  const spare = all.filter((c) => c.id !== keep && c.id !== recent).sort((a, b) => a.tick - b.tick);
  return spare.slice(0, Math.max(0, all.length - max)).map((c) => c.id);
}

/** Range une planète : la fiche et le monde ensemble, ou rien du tout. */
export async function put(card: Card, world: Uint8Array): Promise<void> {
  const db = await open();
  const old = overflow([card, ...(await cards()).filter((c) => c.id !== card.id)], card.id);
  await new Promise<void>((ok, no) => {
    const t = db.transaction(['cards', 'worlds'], 'readwrite');
    t.objectStore('cards').put(card);
    t.objectStore('worlds').put(world, card.id);
    for (const id of old) (t.objectStore('cards').delete(id), t.objectStore('worlds').delete(id));
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error);
  });
}

export async function take(id: string): Promise<Uint8Array> {
  const db = await open();
  const bytes = (await done(db.transaction('worlds').objectStore('worlds').get(id))) as Uint8Array | undefined;
  if (!bytes) throw new Error('Planète introuvable');
  return bytes;
}

export async function remove(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((ok, no) => {
    const t = db.transaction(['cards', 'worlds'], 'readwrite');
    t.objectStore('cards').delete(id);
    t.objectStore('worlds').delete(id);
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => no(t.error);
  });
}

const through = async (bytes: Uint8Array<ArrayBuffer>, by: GenericTransformStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(by as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer());

/** Trois à quatre fois plus petit. Un navigateur trop ancien pour compresser garde la planète telle quelle. */
export async function squeeze(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  return typeof CompressionStream === 'undefined' ? bytes : through(bytes, new CompressionStream('gzip'));
}

export async function unsqueeze(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const packed = bytes[0] === 0x1f && bytes[1] === 0x8b;
  return packed ? through(bytes, new DecompressionStream('gzip')) : bytes;
}
