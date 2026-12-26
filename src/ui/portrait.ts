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
  const beard = f.male && f.age > 19 && hash(f.id, 13) < 0.65
    ? `<path d="M${28 - w} ${cy + 3}Q${28 - w + 1} ${cy + jaw + (old ? 7 : 2)} 28 ${cy + jaw + (old ? 9 : 3)}Q${28 + w - 1} ${cy + jaw + (old ? 7 : 2)} ${28 + w} ${cy + 3}Q${28 + w - 4} ${cy + 6} 28 ${cy + 5.5}Q${28 - w + 4} ${cy + 6} ${28 - w} ${cy + 3}z" fill="${hair}"/>`
    : '';
  const lines = old ? `<path d="M${28 - 6} ${cy - 5.5}h12M${28 - 9} ${cy + 3}l2 1.4M${28 + 9} ${cy + 3}l-2 1.4" stroke="rgba(40,20,10,.35)" fill="none"/>` : '';
  const band = f.leader ? `<path d="M${28 - w - 1} ${cy - 5}Q28 ${cy - 10} ${28 + w + 1} ${cy - 5}" stroke="#e2a64b" stroke-width="2.4" fill="none"/><path d="M${28 + w - 2} ${cy - 7}q5-9 2-15q-6 6-4 14z" fill="#f1e8d8"/>` : '';
  return `<svg class="face" width="${size}" height="${size}" viewBox="0 0 56 56" aria-hidden="true">
    <rect width="56" height="56" rx="8" fill="${coat}" opacity=".28"/>
    ${back}
    <path d="M${child ? 16 : 8} 56Q${child ? 17 : 10} 43 28 42Q${child ? 39 : 46} 43 ${child ? 40 : 48} 56z" fill="${coat}"/><path d="M${child ? 16 : 8} 56Q${child ? 17 : 10} 43 28 42Q${child ? 39 : 46} 43 ${child ? 40 : 48} 56z" fill="rgba(50,30,15,.38)"/>
    <path d="M23 ${cy + 10}h10v8q-5 5-10 0z" fill="${skin}"/><path d="M23 ${cy + 12}h10v4q-5 3-10 0z" fill="rgba(40,20,10,.22)"/>
    <path d="M${28 - w} ${cy - 4}Q${28 - w} ${cy - 13} 28 ${cy - 13}Q${28 + w} ${cy - 13} ${28 + w} ${cy - 4}Q${28 + w} ${cy + jaw - 3} 28 ${cy + jaw}Q${28 - w} ${cy + jaw - 3} ${28 - w} ${cy - 4}z" fill="${skin}"/>
    ${beard}
    <circle cx="${28 - 4.8}" cy="${cy}" r="${eye}" fill="#1c130d"/><circle cx="${28 + 4.8}" cy="${cy}" r="${eye}" fill="#1c130d"/>
    <path d="M${28 - 7.5} ${cy - 3.4}h5.2M${28 + 2.3} ${cy - 3.4}h5.2" stroke="${hair}" stroke-width="${brow}" stroke-linecap="round"/>
    <path d="M28 ${cy + 1}l-1.4 4h2.4" stroke="rgba(40,20,10,.4)" fill="none"/>
    <path d="M${28 - 3.2} ${cy + 8.4}q3.2 ${child ? 2.6 : 1.4} 6.4 0" stroke="rgba(70,20,12,.75)" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    ${lines}${top}${band}
  </svg>`;
}
