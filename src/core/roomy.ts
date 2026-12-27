/**
 * De grands objets qui se lisent vite.
 *
 * Au-delà de 128 propriétés, le moteur de JavaScript range un objet comme un dictionnaire : à chaque lecture, il y cherche le nom.
 * Une tribu a plus de quatre cents propriétés, les habitants plus de cent trente, et la simulation les lit des millions de fois par jour :
 * mesuré sur une planète de 7 000 habitants, une année y passait presque deux fois plus de temps.
 *
 * Un constructeur, lui, réserve d'avance la place de tout ce qu'il écrit sur « this », jusqu'à 252 propriétés, et autant à côté.
 * Celui d'ici fait donc semblant d'en écrire beaucoup, puis pose les vraies. Rien d'autre ne change : c'est un objet ordinaire,
 * avec les mêmes propriétés dans le même ordre (voir tests/roomy.test.ts, qui vérifie que le moteur est du même avis).
 */
type Slots = Record<string, unknown>;
type Mould = new (keys: readonly string[], from: Slots | null) => object;

/** Ce que le moteur garde vite : 252 places dans l'objet, autant à côté. */
export const ROOM = 504;
/** En dessous, un objet ordinaire est déjà rapide. */
export const LARGE = 100;

const moulds = new Map<object, Mould>();
function mouldOf(proto: object): Mould {
  let made = moulds.get(proto);
  if (made) return made;
  made = function (this: Slots, keys: readonly string[], from: Slots | null) {
    // Jamais exécuté : ces 256 écritures ne servent qu'à réserver la place.
    if (!keys) {
      this.r0 = this.r1 = this.r2 = this.r3 = this.r4 = this.r5 = this.r6 = this.r7 = this.r8 = this.r9 = this.r10 = this.r11 = this.r12 = this.r13 = this.r14 = this.r15 = 0;
      this.r16 = this.r17 = this.r18 = this.r19 = this.r20 = this.r21 = this.r22 = this.r23 = this.r24 = this.r25 = this.r26 = this.r27 = this.r28 = this.r29 = this.r30 = this.r31 = 0;
      this.r32 = this.r33 = this.r34 = this.r35 = this.r36 = this.r37 = this.r38 = this.r39 = this.r40 = this.r41 = this.r42 = this.r43 = this.r44 = this.r45 = this.r46 = this.r47 = 0;
      this.r48 = this.r49 = this.r50 = this.r51 = this.r52 = this.r53 = this.r54 = this.r55 = this.r56 = this.r57 = this.r58 = this.r59 = this.r60 = this.r61 = this.r62 = this.r63 = 0;
      this.r64 = this.r65 = this.r66 = this.r67 = this.r68 = this.r69 = this.r70 = this.r71 = this.r72 = this.r73 = this.r74 = this.r75 = this.r76 = this.r77 = this.r78 = this.r79 = 0;
      this.r80 = this.r81 = this.r82 = this.r83 = this.r84 = this.r85 = this.r86 = this.r87 = this.r88 = this.r89 = this.r90 = this.r91 = this.r92 = this.r93 = this.r94 = this.r95 = 0;
      this.r96 = this.r97 = this.r98 = this.r99 = this.r100 = this.r101 = this.r102 = this.r103 = this.r104 = this.r105 = this.r106 = this.r107 = this.r108 = this.r109 = this.r110 = this.r111 = 0;
      this.r112 = this.r113 = this.r114 = this.r115 = this.r116 = this.r117 = this.r118 = this.r119 = this.r120 = this.r121 = this.r122 = this.r123 = this.r124 = this.r125 = this.r126 = this.r127 = 0;
      this.r128 = this.r129 = this.r130 = this.r131 = this.r132 = this.r133 = this.r134 = this.r135 = this.r136 = this.r137 = this.r138 = this.r139 = this.r140 = this.r141 = this.r142 = this.r143 = 0;
      this.r144 = this.r145 = this.r146 = this.r147 = this.r148 = this.r149 = this.r150 = this.r151 = this.r152 = this.r153 = this.r154 = this.r155 = this.r156 = this.r157 = this.r158 = this.r159 = 0;
      this.r160 = this.r161 = this.r162 = this.r163 = this.r164 = this.r165 = this.r166 = this.r167 = this.r168 = this.r169 = this.r170 = this.r171 = this.r172 = this.r173 = this.r174 = this.r175 = 0;
      this.r176 = this.r177 = this.r178 = this.r179 = this.r180 = this.r181 = this.r182 = this.r183 = this.r184 = this.r185 = this.r186 = this.r187 = this.r188 = this.r189 = this.r190 = this.r191 = 0;
      this.r192 = this.r193 = this.r194 = this.r195 = this.r196 = this.r197 = this.r198 = this.r199 = this.r200 = this.r201 = this.r202 = this.r203 = this.r204 = this.r205 = this.r206 = this.r207 = 0;
      this.r208 = this.r209 = this.r210 = this.r211 = this.r212 = this.r213 = this.r214 = this.r215 = this.r216 = this.r217 = this.r218 = this.r219 = this.r220 = this.r221 = this.r222 = this.r223 = 0;
      this.r224 = this.r225 = this.r226 = this.r227 = this.r228 = this.r229 = this.r230 = this.r231 = this.r232 = this.r233 = this.r234 = this.r235 = this.r236 = this.r237 = this.r238 = this.r239 = 0;
      this.r240 = this.r241 = this.r242 = this.r243 = this.r244 = this.r245 = this.r246 = this.r247 = this.r248 = this.r249 = this.r250 = this.r251 = this.r252 = this.r253 = this.r254 = this.r255 = 0;
    }
    for (const k of keys) this[k] = from ? from[k] : 0;
  } as unknown as Mould;
  (made as unknown as { prototype: object }).prototype = proto;
  moulds.set(proto, made);
  return made;
}

/** Un objet tout neuf avec ces propriétés (à zéro), rapide à lire même s'il en a des centaines. */
export const blankWith = (keys: readonly string[], proto: object = Object.prototype): Slots => new (mouldOf(proto))(keys, null) as Slots;

/** Le même objet, rapide à lire. `like` : un objet déjà fait, dont on suit l'ordre des propriétés (deux objets rangés pareil se lisent encore plus vite). */
export function roomy<T extends object>(o: T, like?: object): T {
  const keys = Object.keys(o), order = like ? Object.keys(like).filter((k) => k in o) : [];
  const known = new Set(order);
  return new (mouldOf(Object.getPrototypeOf(o) as object))(like ? [...order, ...keys.filter((k) => !known.has(k))] : keys, o as Slots) as T;
}
