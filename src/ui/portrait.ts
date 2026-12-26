import { RED_HAIR, redHaired } from '../render/looks';

/** Le hasard d'un visage : toujours le même pour la même personne. */
const hash = (id: number, k: number) => {
  const s = Math.sin(id * 78.233 + k * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const SKINS = ['#e3b48c', '#cf9a6e', '#b57f55', '#94623f', '#6f4629'];
const RED = `rgb(${RED_HAIR.join(',')})`;
const HAIRS = ['#1d1612', '#2c1d14', '#4a2f1c', '#6b4424', '#8a5a2c'];
const GREY = '#b9b4ab', WHITE = '#e4e0d8';

export interface Face {
  id: number;
  /** Sa tribu : les gens d'un même peuple se ressemblent. */
  tribe: number;
  color: [number, number, number];
  male: boolean;
  age: number;
  leader: boolean;
  /** Âge de son peuple s'il a ouvert les temps modernes, 0 sinon : on ne s'habille plus pareil. */
  era?: number;
}

const era = (f: Face) => f.era ?? 0;
const LINEN = '#efe8d9', INK = 'rgba(24,16,10,.55)';
/** Ce que l'on porte au cou et sur les épaules depuis le temps des perruques : jabot, faux col, cravate, col roulé, capuche. */
function dress(f: Face, coat: string, cy: number): { under: string; over: string } {
  const pick = Math.floor(hash(f.id, 21) * 3), n = cy + 17;
  const suit = `<path d="M17 43.5L22.6 41L28 55.5V56H15z" fill="${INK}"/><path d="M39 43.5L33.4 41L28 55.5V56H41z" fill="${INK}"/>`;
  const shirt = `<path d="M22 ${n - 0.6}L28 ${n + 6}L34 ${n - 0.6}L35.6 43L28 56L20.4 43z" fill="${LINEN}"/>`;
  const tie = (tint: string, wide: number) => `<path d="M${28 - wide} ${n + 3.4}h${2 * wide}l-.8 2.4 1.5 7.2h-${2 * wide + 1.4}l1.5-7.2z" fill="${tint}"/>`;
  const tint = `rgb(${f.color.map((c) => Math.round(c * 0.72)).join(',')})`;
  if (era(f) < 12) {
    // Perruques et jabots, robes à col carré.
    const lace = f.male ? `<path d="M23.4 ${n + 1}q4.6 3 9.2 0l1.4 4q-1.6 1.6-2.4 5.6q-3.6 2.6-7.2 0q-.8-4-2.4-5.6z" fill="${LINEN}"/><path d="M24.6 ${n + 5}q3.4 2 6.8 0M25 ${n + 8}q3 1.8 6 0" stroke="rgba(60,40,20,.35)" fill="none"/>` : `<path d="M19.5 44q8.5 7 17 0l1.6 1.4q-10 9-20.2 0z" fill="${LINEN}"/>`;
    return { under: '', over: (f.male ? suit : '') + lace };
  }
  if (f.leader || era(f) < 14) {
    if (f.male) return { under: '', over: shirt + suit + (era(f) < 13 && pick === 0 ? `<path d="M28 ${n + 4.4}l-5-2.2v4.6zM28 ${n + 4.4}l5-2.2v4.6z" fill="${tint}"/>` : tie(era(f) < 13 ? '#2a211b' : tint, era(f) < 13 ? 2.2 : 1.7)) };
    return { under: '', over: era(f) < 13 ? `<path d="M22.6 ${n - 2.6}q5.4 2.6 10.8 0v3.8q-5.4 2.8-10.8 0z" fill="${LINEN}"/><circle cx="28" cy="${n + 3}" r="1.5" fill="#d8a24a"/>` : `<path d="M20.4 43L28 52L35.6 43L33.4 41.4L28 47.4L22.6 41.4z" fill="${LINEN}"/>${suit}<path d="M22.4 ${n - 0.4}q5.6 5 11.2 0" stroke="#f4ecdc" stroke-width="1.3" stroke-dasharray=".1 2" stroke-linecap="round" fill="none"/>` };
  }
  // Depuis la télévision, chacun fait ce qu'il veut.
  if (pick === 0) return { under: '', over: `<path d="M21.4 ${n - 3}q6.6 3.4 13.2 0l.8 4.4q-7.4 3.6-14.8 0z" fill="${coat}"/><path d="M21.4 ${n - 3}q6.6 3.4 13.2 0l.8 4.4q-7.4 3.6-14.8 0z" fill="rgba(40,25,12,.22)"/>` };
  if (pick === 1) return { under: '', over: `<path d="M20.6 42.6L28 51L35.4 42.6L33.2 40.8L28 46.6L22.8 40.8z" fill="${LINEN}"/>` };
  return { under: `<path d="M14.5 46q-2-11 6-14h15q8 3 6 14z" fill="${coat}"/><path d="M14.5 46q-2-11 6-14h15q8 3 6 14z" fill="rgba(40,25,12,.5)"/>`, over: `<path d="M25.4 ${n + 2}v8M30.6 ${n + 2}v6.4" stroke="${LINEN}" stroke-width="1" stroke-linecap="round"/>` };
}

/** Un petit portrait dessiné : la peau de son peuple, des cheveux qui blanchissent, les rides des anciens. */
export function portrait(f: Face, size = 56): string {
  const child = f.age < 13, old = f.age >= 60;
  const skin = SKINS[Math.floor(hash(f.tribe + 1, 2) * 3 + hash(f.id, 1) * 2.99) % SKINS.length];
  const hair = f.age > 72 ? WHITE : f.age > 45 && hash(f.id, 4) < (f.age - 45) / 20 ? GREY : redHaired(f.id) ? RED : HAIRS[Math.floor(hash(f.id, 6) * HAIRS.length)];
  const coat = `rgb(${f.color.join(',')})`;
  const w = child ? 11.5 : 11 + 2 * hash(f.id, 8), jaw = child ? 12 : f.male ? 14 + 2 * hash(f.id, 9) : 13.5;
  const cy = child ? 27 : 25, eye = child ? 1.5 : 1.25, brow = f.male && !child ? 1.6 : 1;
  const style = Math.floor(hash(f.id, 11) * 3);
  const back = !f.male || style === 2 ? `<path d="M${28 - w - 3} ${cy - 3}q-1 ${child ? 12 : 20} 3 ${child ? 14 : 21}h${2 * w}q4-1 3-${child ? 14 : 21}z" fill="${hair}"/>` : '';
  const top = style === 1
    ? `<path d="M${28 - w - 1.5} ${cy + 1}C${28 - w - 3} ${cy - 18} ${28 + w + 3} ${cy - 18} ${28 + w + 1.5} ${cy + 1}C${28 + w - 2} ${cy - 7} ${28 + 2} ${cy - 9} 28 ${cy - 9}C${28 - 4} ${cy - 9} ${28 - w + 1} ${cy - 6} ${28 - w - 1.5} ${cy + 1}z" fill="${hair}"/>`
    : `<path d="M${28 - w - 1.5} ${cy}C${28 - w - 2} ${cy - 17} ${28 + w + 2} ${cy - 17} ${28 + w + 1.5} ${cy}C${28 + w - 1} ${cy - 5} ${28 + 5} ${cy - 8} ${28 - 5} ${cy - 6}Q${28 - w + 1} ${cy - 5} ${28 - w - 1.5} ${cy}z" fill="${hair}"/>`;
  const beard = f.male && f.age > 19 && hash(f.id, 13) < (era(f) >= 14 ? 0.3 : era(f) === 13 ? 0.18 : era(f) >= 10 && era(f) < 12 ? 0.2 : 0.65)
    ? `<path d="M${28 - w} ${cy + 3}Q${28 - w + 1} ${cy + jaw + (old ? 7 : 2)} 28 ${cy + jaw + (old ? 9 : 3)}Q${28 + w - 1} ${cy + jaw + (old ? 7 : 2)} ${28 + w} ${cy + 3}Q${28 + w - 4} ${cy + 6} 28 ${cy + 5.5}Q${28 - w + 4} ${cy + 6} ${28 - w} ${cy + 3}z" fill="${hair}"/>`
    : '';
  const lines = old ? `<path d="M${28 - 6} ${cy - 5.5}h12M${28 - 9} ${cy + 3}l2 1.4M${28 + 9} ${cy + 3}l-2 1.4" stroke="rgba(40,20,10,.35)" fill="none"/>` : '';
  const worn = era(f) >= 10 && !child ? dress(f, coat, cy) : { under: '', over: '' };
  const specs = era(f) >= 11 && !child && hash(f.id, 23) < (f.age > 50 ? 0.5 : era(f) >= 14 ? 0.25 : 0.1) ? `<g fill="rgba(255,255,255,.14)" stroke="#2a1f16" stroke-width="1"><${era(f) >= 14 ? `rect x="${28 - 8.4}" y="${cy - 2.6}" width="7" height="5.4" rx="1.6"/><rect x="${28 + 1.4}" y="${cy - 2.6}" width="7" height="5.4" rx="1.6"` : `circle cx="${28 - 4.8}" cy="${cy}" r="3.4"/><circle cx="${28 + 4.8}" cy="${cy}" r="3.4"`}/><path d="M${28 - 1.4} ${cy}h2.8"/></g>` : '';
  const band = era(f) >= 10 ? '' : f.leader ? `<path d="M${28 - w - 1} ${cy - 5}Q28 ${cy - 10} ${28 + w + 1} ${cy - 5}" stroke="#e2a64b" stroke-width="2.4" fill="none"/><path d="M${28 + w - 2} ${cy - 7}q5-9 2-15q-6 6-4 14z" fill="#f1e8d8"/>` : '';
  return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 56 56" aria-hidden="true">
    <rect width="56" height="56" rx="8" fill="${coat}" opacity=".28"/>
    ${back}${worn.under}
    <path d="M${child ? 16 : 8} 56Q${child ? 17 : 10} 43 28 42Q${child ? 39 : 46} 43 ${child ? 40 : 48} 56z" fill="${coat}"/><path d="M${child ? 16 : 8} 56Q${child ? 17 : 10} 43 28 42Q${child ? 39 : 46} 43 ${child ? 40 : 48} 56z" fill="rgba(50,30,15,.38)"/>
    <path d="M23 ${cy + 10}h10v8q-5 5-10 0z" fill="${skin}"/><path d="M23 ${cy + 12}h10v4q-5 3-10 0z" fill="rgba(40,20,10,.22)"/>
    <path d="M${28 - w} ${cy - 4}Q${28 - w} ${cy - 13} 28 ${cy - 13}Q${28 + w} ${cy - 13} ${28 + w} ${cy - 4}Q${28 + w} ${cy + jaw - 3} 28 ${cy + jaw}Q${28 - w} ${cy + jaw - 3} ${28 - w} ${cy - 4}z" fill="${skin}"/>
    ${worn.over}
    ${beard}
    <circle cx="${28 - 4.8}" cy="${cy}" r="${eye}" fill="#1c130d"/><circle cx="${28 + 4.8}" cy="${cy}" r="${eye}" fill="#1c130d"/>
    <path d="M${28 - 7.5} ${cy - 3.4}h5.2M${28 + 2.3} ${cy - 3.4}h5.2" stroke="${hair}" stroke-width="${brow}" stroke-linecap="round"/>
    <path d="M28 ${cy + 1}l-1.4 4h2.4" stroke="rgba(40,20,10,.4)" fill="none"/>
    <path d="M${28 - 3.2} ${cy + 8.4}q3.2 ${child ? 2.6 : 1.4} 6.4 0" stroke="rgba(70,20,12,.75)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    ${lines}${top}${specs}${band}
  </svg>`;
}
