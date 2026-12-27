import { catchUpArms } from '../modern/catchup';
import { Language } from '../agents/names';
import { People, type Tribe } from '../agents/people';
import { Anomalies } from '../climate/anomaly';
import { Climate } from '../climate/climate';
import { Fire } from '../climate/fire';
import { Chronicle } from '../events/chronicle';
import { Sea } from '../world/sea';
import { Noise3 } from '../world/noise';
import { Waterways } from '../world/waterways';
import { Territory } from '../society/territory';
import { noKit } from '../society/arms';
import { bringAshore } from '../society/monuments';
import { Rng } from './rng';
import { LARGE, blankWith } from './roomy';
import { Simulation } from './simulation';

/**
 * Sauvegarde : toute la planète tient dans une suite d'octets, et repart exactement où elle en était.
 * Rien n'est choisi à la main : on parcourt l'état en entier, y compris le hasard à venir. Une partie
 * reprise vit donc la même histoire que si on ne l'avait jamais quittée (voir tests/save.test.ts).
 *
 * Le site change souvent : une planète d'hier n'a pas les propriétés ajoutées aujourd'hui.
 * complete() les ajoute, avec la valeur qu'elles ont dans un monde tout neuf.
 */

/** À augmenter si un changement ne peut pas être rattrapé par complete() (un tableau dont le sens a changé, par exemple). */
export const SAVE_VERSION = 1;

/** Les objets qui ont des méthodes : le nom écrit dans la sauvegarde ne doit jamais changer. */
const CLASSES: Record<string, { prototype: object }> = { Simulation, People, Language, Climate, Fire, Anomalies, Chronicle, Territory, Sea, Waterways, Noise3, Rng };
const CLASS_NAMES = new Map<object, string>(Object.entries(CLASSES).map(([name, c]) => [c.prototype, name]));

type Typed = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Int32Array | Float32Array | Float64Array | Uint8ClampedArray;
const TYPED = [Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array, Uint8ClampedArray] as const;

const enum Tag {
  Null,
  Undefined,
  False,
  True,
  Int,
  Float,
  Text,
  List,
  Map,
  Set,
  Typed,
  /** Un objet déjà écrit : deux noms pour la même chose restent la même chose. */
  Same,
  Thing,
}

/** Écrit n'importe quelle valeur de la simulation (nombres, textes, listes, tables, objets) en octets. */
export function encode(root: unknown): Uint8Array<ArrayBuffer> {
  let bytes = new Uint8Array(1 << 20);
  let view = new DataView(bytes.buffer);
  let at = 0;
  const texts = new Map<string, number>();
  const shapes = new Map<string, number>();
  const seen = new Map<object, number>();
  const utf8 = new TextEncoder();

  const room = (n: number) => {
    if (at + n <= bytes.length) return;
    const next = new Uint8Array(Math.max(bytes.length * 2, at + n));
    next.set(bytes);
    bytes = next;
    view = new DataView(bytes.buffer);
  };
  const uint = (v: number) => {
    room(5);
    while (v > 127) {
      bytes[at++] = (v & 127) | 128;
      v >>>= 7;
    }
    bytes[at++] = v;
  };
  const tag = (t: Tag) => {
    room(1);
    bytes[at++] = t;
  };
  const text = (s: string) => {
    const known = texts.get(s);
    if (known !== undefined) return uint(known + 1);
    texts.set(s, texts.size);
    uint(0);
    const b = utf8.encode(s);
    uint(b.length);
    room(b.length);
    bytes.set(b, at);
    at += b.length;
  };

  const write = (v: unknown, path: string): void => {
    if (v === null) return tag(Tag.Null);
    switch (typeof v) {
      case 'undefined':
        return tag(Tag.Undefined);
      case 'boolean':
        return tag(v ? Tag.True : Tag.False);
      case 'string':
        tag(Tag.Text);
        return text(v);
      case 'number':
        if (Number.isInteger(v) && Math.abs(v) < 1 << 30 && !Object.is(v, -0)) {
          tag(Tag.Int);
          return uint(v < 0 ? -v * 2 - 1 : v * 2);
        }
        tag(Tag.Float);
        room(8);
        view.setFloat64(at, v, true);
        at += 8;
        return;
      case 'object':
        break;
      default:
        throw new Error(`Sauvegarde impossible : ${path} (${typeof v})`);
    }
    const o = v as object;
    const same = seen.get(o);
    if (same !== undefined) {
      tag(Tag.Same);
      return uint(same);
    }
    seen.set(o, seen.size);
    if (Array.isArray(o)) {
      tag(Tag.List);
      uint(o.length);
      for (let k = 0; k < o.length; k++) write(o[k], path);
    } else if (ArrayBuffer.isView(o)) {
      const kind = TYPED.findIndex((T) => o.constructor === T);
      if (kind < 0) throw new Error(`Sauvegarde impossible : ${path} (${o.constructor.name})`);
      tag(Tag.Typed);
      uint(kind);
      uint(o.byteLength);
      room(o.byteLength);
      bytes.set(new Uint8Array(o.buffer, o.byteOffset, o.byteLength), at);
      at += o.byteLength;
    } else if (o instanceof Map) {
      tag(Tag.Map);
      uint(o.size);
      for (const [a, b] of o) (write(a, path), write(b, path));
    } else if (o instanceof Set) {
      tag(Tag.Set);
      uint(o.size);
      for (const a of o) write(a, path);
    } else {
      const proto = Object.getPrototypeOf(o) as object | null;
      const name = proto === Object.prototype || proto === null ? '' : CLASS_NAMES.get(proto);
      if (name === undefined) throw new Error(`Sauvegarde impossible : ${path} (${o.constructor.name} n'est pas dans CLASSES)`);
      tag(Tag.Thing);
      // La forme (classe et noms des propriétés) n'est écrite qu'une fois : il y a des milliers d'objets pareils.
      const keys = Object.keys(o);
      const id = [name, ...keys].join('\n');
      const shape = shapes.get(id);
      if (shape !== undefined) uint(shape + 1);
      else {
        shapes.set(id, shapes.size);
        uint(0);
        text(name);
        uint(keys.length);
        for (const k of keys) text(k);
      }
      for (const k of keys) write((o as Record<string, unknown>)[k], `${path}.${k}`);
    }
  };
  write(root, 'planète');
  return bytes.slice(0, at);
}

/**
 * Relit ce que encode() a écrit.
 * @param foreign la planète vient d'un fichier : n'importe qui peut l'avoir écrite, ses textes ne doivent rien pouvoir glisser dans la page
 */
export function decode(bytes: Uint8Array, foreign = false): unknown {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const utf8 = new TextDecoder();
  let at = 0;
  const texts: string[] = [];
  const shapes: { proto: object | null; keys: string[]; blank: string; large: string[] | null }[] = [];
  const seen: object[] = [];

  const uint = () => {
    let v = 0, shift = 0, b: number;
    do {
      if (at >= bytes.length) throw new Error('Sauvegarde incomplète');
      b = bytes[at++];
      v |= (b & 127) << shift;
      shift += 7;
    } while (b & 128);
    return v >>> 0;
  };
  const text = () => {
    const known = uint();
    if (known) return texts[known - 1];
    const n = uint();
    let s = utf8.decode(bytes.subarray(at, at + n));
    if (foreign) s = s.replace(/[<>"&]/g, '');
    at += n;
    texts.push(s);
    return s;
  };

  const read = (): unknown => {
    const t = bytes[at++] as Tag;
    switch (t) {
      case Tag.Null:
        return null;
      case Tag.Undefined:
        return undefined;
      case Tag.False:
        return false;
      case Tag.True:
        return true;
      case Tag.Int: {
        const v = uint();
        return v & 1 ? -(v + 1) / 2 : v / 2;
      }
      case Tag.Float:
        at += 8;
        return view.getFloat64(at - 8, true);
      case Tag.Text:
        return text();
      case Tag.List: {
        const out: unknown[] = [];
        seen.push(out);
        for (let n = uint(); n > 0; n--) out.push(read());
        return out;
      }
      case Tag.Map: {
        const out = new Map<unknown, unknown>();
        seen.push(out);
        for (let n = uint(); n > 0; n--) {
          const key = read();
          out.set(key, read());
        }
        return out;
      }
      case Tag.Set: {
        const out = new Set<unknown>();
        seen.push(out);
        for (let n = uint(); n > 0; n--) out.add(read());
        return out;
      }
      case Tag.Typed: {
        const T = TYPED[uint()];
        const n = uint();
        const out = new T(bytes.slice(at, at + n).buffer);
        at += n;
        seen.push(out);
        return out;
      }
      case Tag.Same:
        return seen[uint()];
      case Tag.Thing: {
        const known = uint();
        if (!known) {
          const name = text();
          if (name && !CLASSES[name]) throw new Error(`Sauvegarde illisible : ${name}`);
          const keys: string[] = [];
          for (let n = uint(); n > 0; n--) keys.push(text());
          // Les tribus d'une planète n'ont pas toutes été rangées dans le même ordre : ici, si (voir roomy.ts).
          const alike = shapes.find((s) => s.large && !s.proto && !name && s.keys.length === keys.length && keys.every((k) => s.keys.includes(k)));
          shapes.push({ proto: name ? CLASSES[name].prototype : null, keys, blank: `{${keys.map((k) => `${JSON.stringify(k)}:0`).join()}}`, large: keys.length > LARGE ? alike?.large ?? keys : null });
        }
        const shape = shapes[known ? known - 1 : shapes.length - 1];
        // Né avec toutes ses propriétés : un objet qu'on remplit une par une devient bien plus lent à lire.
        const out = shape.large ? blankWith(shape.large, shape.proto ?? undefined) : (JSON.parse(shape.blank) as Record<string, unknown>);
        if (shape.proto && !shape.large) Object.setPrototypeOf(out, shape.proto);
        seen.push(out);
        for (const k of shape.keys) out[k] = read();
        return out;
      }
      default:
        throw new Error('Sauvegarde illisible');
    }
  };
  return read();
}

/** Une copie de travail d'une valeur toute neuve (chaque tribu a besoin de la sienne). */
const copy = <T>(v: T): T => decode(encode(v)) as T;

/** Ajoute à o les propriétés de fresh qui lui manquent. */
function addMissing(o: object, fresh: object): void {
  const to = o as Record<string, unknown>, from = fresh as Record<string, unknown>;
  for (const k of Object.keys(from)) if (!(k in to)) to[k] = copy(from[k]);
}

/** Complète une planète sauvée par une version plus ancienne du site. */
export function complete(sim: Simulation): void {
  const fresh = new Simulation(1, 128, 64);
  const p = sim.people as unknown as Record<string, unknown> & People;
  const q = fresh.people as unknown as Record<string, unknown> & People;

  // Une colonne nouvelle (un trait, un besoin, un savoir) : la même valeur pour tous, celle d'un nouveau-né.
  const column = (like: Typed): Typed => {
    const T = like.constructor as new (n: number) => Typed;
    return new T(p.capacity).fill(like[like.length - 1]);
  };
  const blanks = p['blank'] as Map<string, number>;
  for (const [key, blank] of q['blank'] as Map<string, number>)
    if (!(key in p)) {
      p[key] = column(q[key] as Typed);
      blanks.set(key, blank);
    }
  const know = p.know as Record<string, Float32Array>;
  for (const [id, like] of Object.entries(q.know)) know[id] ??= column(like) as Float32Array;
  addMissing(p, q);
  addMissing(p.moon, q.moon);

  const newborn = q.tribes[0] as unknown as Record<string, unknown>;
  for (const t of p.tribes as (Tribe & Record<string, unknown>)[]) {
    addMissing(t, newborn);
    for (const f of t.farms) (f.name ??= ''), (f.people ??= 0);
    // Les petites tables d'une tribu (ses manques, ses réserves…) peuvent aussi avoir une ligne de plus.
    for (const [k, v] of Object.entries(newborn)) if (isTable(v) && isTable(t[k])) addMissing(t[k] as object, v as object);
    // Les temps modernes tiennent dans un seul champ, qui a lui-même ses tables (une matière, un effet de plus).
    for (const [k, v] of Object.entries(newborn.modern as object)) if (isTable(v)) addMissing((t.modern as unknown as Record<string, object>)[k], v as object);
  }
  // Les armes emportées par une armée partie avant que l'on sache en faire d'autres.
  for (const a of p.armies) (addMissing(a.kit, noKit()), addMissing(a.loot.kit, noKit()));
  addMissing(sim, fresh);
  catchUpArms(sim.people, sim.tick);
  recount(sim.people);
  // Les vieilles planètes avaient des bâtiments dans la mer.
  for (const t of sim.people.tribes) if (t.population > 0) bringAshore(sim.people, sim.world, t);
}

/** Des enfants morts le jour où leur mère partait se marier étaient encore du voyage : quelques peuples se croyaient plus ou moins nombreux. */
function recount(p: Simulation['people']): void {
  const n = new Array<number>(p.tribes.length).fill(0);
  for (let i = 0; i < p.count; i++) if (p.alive[i]) n[p.tribe[i]]++;
  for (const t of p.tribes) t.population = n[t.id];
}

const isTable = (v: unknown) => !!v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;

/** La planète entière, telle qu'elle est maintenant, et ce que la page en a retenu (courbes, chronique, caméra). */
export const saveSim = (sim: Simulation, page: unknown = null): Uint8Array<ArrayBuffer> => encode({ version: SAVE_VERSION, sim, page });

/** Une planète sauvée, prête à reprendre. */
export function loadSim(bytes: Uint8Array, foreign = false): { sim: Simulation; page: unknown } {
  const saved = decode(bytes, foreign) as { version: number; sim: Simulation; page: unknown };
  if (saved?.version !== SAVE_VERSION || !(saved.sim instanceof Simulation)) throw new Error('Sauvegarde trop ancienne');
  complete(saved.sim);
  return saved;
}
