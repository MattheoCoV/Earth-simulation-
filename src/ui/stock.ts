import type { TribeView } from '../agents/people';
import { CREW, PIECES, PIECE_NAMES, type Piece } from '../society/arms';
import { ORES, ORE_NAMES } from '../society/ores';
import { MATERIALS, type Material, around } from '../society/materials';
import type { World } from '../world/world';
import { icon } from './icons';

/** Les réserves et les armes d'une tribu, dans sa fiche. */

const num = (n: number) => Math.floor(n).toLocaleString('fr-FR');
const some = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n >= 2 ? many : one}`;

/** « 12 jours », « 5 mois », « 2 ans » : de quoi tenir. */
export function lasting(days: number): string {
  if (days < 1) return 'moins d’un jour';
  if (days < 60) return some(days, 'jour');
  if (days < 720) return `${Math.floor(days / 30)} mois`;
  return some(days / 360, 'an');
}

/** Une ligne : ce que c'est, combien, une précision, et une jauge si la quantité a un maximum. */
function row(sign: string, name: string, value: string, note = '', full = -1, bad = false): string {
  const bar = full < 0 ? '' : `<span class="bar ${bad ? 'bad' : ''}"><i style="width:${Math.round(Math.max(0, Math.min(1, full)) * 100)}%"></i></span>`;
  return `<li>${icon(sign, 17)}<span class="n">${name}</span><b>${value}</b>${note ? `<span class="note">${note}</span>` : ''}${bar}</li>`;
}

/** Ce qu'elle garde. */
function reserves(t: TribeView): string[] {
  const s = t.stock, out: string[] = [];
  if (s.food >= 0.3) out.push(row('beef', t.dries ? 'Viande séchée et cueillette' : 'Viande et cueillette', some(s.food, 'mesure'), `De quoi nourrir tout le monde ${lasting(s.foodDays)}`, s.foodFull, s.foodDays < 2));
  if (s.grain >= 0.3) out.push(row('wheat', 'Grain', some(s.grain, 'mesure'), `De quoi nourrir tout le monde ${lasting(s.grainDays)}${s.grainFull > 1 ? '. Il y en a trop pour l’abriter, une partie se perd' : ''}`, s.grainFull, s.grainFull > 1 || s.grainDays < 15));
  if (s.carried >= 1) out.push(row('users', 'Provisions portées', some(s.carried, 'mesure'), 'Ce que chacun garde sur soi'));
  if (t.herd >= 1) out.push(row('paw-print', 'Troupeau', some(t.herd, 'bête')));
  if (t.modern.cattle >= 1) out.push(row('milk', 'Bêtes des fermes', num(t.modern.cattle), 'Nourries avec le grain en trop, elles donnent du lait et de la viande', t.modern.meadow));
  if (s.horsesHome + s.horsesAway >= 1) out.push(row('paw-print', 'Chevaux dressés', num(s.horsesHome + s.horsesAway), s.horsesAway ? `Dont ${num(s.horsesAway)} avec l’armée` : ''));
  if (s.hides || s.clothed) out.push(row('box', 'Peaux', num(s.hides), s.clothed ? `${some(s.clothed, 'personne')} sur ${num(t.population)} ${s.clothed >= 2 ? 'portent' : 'porte'} un vêtement` : 'Personne n’en porte encore'));
  if (s.equipped || s.spareTools) out.push(row('box', 'Outils', num(s.equipped + s.spareTools), `${num(s.equipped)} en main pour ${some(s.adults, 'adulte')}${s.spareTools ? `, ${num(s.spareTools)} d’avance` : ''}`));
  if (s.jars && !t.modern.uniform) out.push(row('box', 'Jarres', num(s.jars), 'Elles gardent le grain au sec'));
  if (t.money.silver >= 1) out.push(row('coins', 'Argent', num(t.money.silver), `De quoi acheter ${some(t.money.silver, 'mesure')} de grain`));
  return out;
}

const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
const PIECE_ICON: Record<Piece, string> = { spears: 'swords', bows: 'swords', slings: 'swords', shields: 'shield', armour: 'shield', chariots: 'paw-print', crossbows: 'target', mail: 'shield', guns: 'flame', cannons: 'flame', arquebuses: 'target', muskets: 'target', pistols: 'flame' };
const PIECE_NOTE: Partial<Record<Piece, string>> = { chariots: `Deux chevaux et ${CREW} personnes par char`, shields: 'De bois et de cuir : ils arrêtent les flèches', armour: 'De cuir épais', crossbows: 'Lentes à tendre, mais elles percent une cotte', mail: 'Un hiver de forge chacune', guns: 'Du bruit, de la fumée, et rien ne les arrête', cannons: 'Aucun rempart ne leur tient tête longtemps', arquebuses: 'Une crosse, une mèche, et quelques semaines pour apprendre', muskets: 'Lourds, sur leur fourche : aucune armure ne les arrête', pistols: 'Un seul coup, d’une main, à cheval' };

/** Le métal et le sel : ce qu'elle garde, et s'il y a une mine à portée. */
function ores(t: TribeView): string[] {
  const s = t.stock;
  return ORES.filter((o) => s.ores[o] >= 1 || (s.lodes.includes(o) && (o === 'salt' ? t.village : t.metal !== 'métal'))).map((o) =>
    row(o === 'salt' ? 'box' : 'mountain', cap(ORE_NAMES[o]), s.ores[o] < 1 ? 'aucune réserve' : some(s.ores[o], o === 'salt' ? 'pain' : 'lingot'), s.lodes.includes(o) ? (o === 'salt' ? 'Elle en récolte sur ses terres' : 'Il y a une mine sur ses terres') : o === 'salt' ? 'Il vient d’ailleurs. La viande salée se garde deux fois plus longtemps' : 'Il vient d’ailleurs'),
  );
}

/** Celles d'une armée en uniforme : des fusils, et ce qui sort des usines. */
function arsenal(t: TribeView): string[] {
  const m = t.modern, s = t.stock, away = Math.floor(s.kitAway.muskets), all = Math.floor(s.kit.muskets) + away, out: string[] = [];
  const add = (sign: string, n: number, name: string, note: string) => n && out.push(row(sign, name, num(n), note));
  add('target', all, 'Fusils', [away ? `${num(all - away)} à la caserne, ${num(away)} avec l’armée` : '', m.uniform === 'habit' ? 'Tirés par rangs, au commandement' : m.uniform === 'capote' ? 'Rayés : ils tuent de très loin, et chacun s’enterre' : 'À répétition'].filter(Boolean).join('. '));
  add('flame', m.park.guns, 'Pièces d’artillerie', 'Elles tirent par-dessus l’horizon');
  add('shield', m.park.tanks, 'Chars', 'Ils passent sur le fil de fer et les tranchées');
  add('plane', m.park.planes, 'Avions', m.planes > 1 ? 'À réaction' : 'À hélice');
  add('target', m.park.drones, 'Drones', 'Personne à bord');
  const shells = m.stock.armes ?? 0;
  out.push(row('box', 'Fusils et obus en réserve', shells < 1 ? 'presque rien' : some(shells, 'caisse'), m.short ? 'Pas assez pour une vraie guerre : ses canons compteront leurs coups' : 'De quoi tenir plusieurs batailles', -1, m.short));
  return out;
}

/** Les armes qu'elle a. */
function weapons(t: TribeView): string[] {
  if (t.modern.uniform) return arsenal(t);
  const s = t.stock, out: string[] = [];
  const metal = s.armsHome + s.armsAway;
  if (metal || t.metal !== 'métal') {
    const where = s.armsAway ? `${num(s.armsHome)} au village, ${num(s.armsAway)} avec l’armée` : '';
    const lack = s.missing ? `Il manque ${s.missing === 'tin' ? 'de l’étain' : `du ${ORE_NAMES[s.missing]}`} pour en forger d’autres` : '';
    out.push(row('swords', `Armes ${t.metal === 'fer' ? 'de fer' : `de ${t.metal}`}`, metal ? num(metal) : 'aucune', [where, lack].filter(Boolean).join('. ')));
  }
  for (const k of PIECES) {
    const here = Math.floor(s.kit[k]), away = Math.floor(s.kitAway[k]);
    if (here + away) out.push(row(PIECE_ICON[k], cap(PIECE_NAMES[k][1]), num(here + away), [away ? `${num(here)} au village, ${num(away)} avec l’armée` : '', PIECE_NOTE[k] ?? ''].filter(Boolean).join('. ')));
  }
  if (s.engines) out.push(row('shield', 'Trébuchets', 'sait en bâtir', 'On les monte devant le rempart, avec les arbres du pays'));
  if (s.rams) out.push(row('shield', 'Béliers', 'sait en bâtir', 'On les construit sur place, pendant un siège'));
  return out;
}

const MATERIAL: Record<Material, [icon: string, name: string]> = { wood: ['tree', 'Bois'], stone: ['mountain', 'Pierre'], clay: ['box', 'Argile'] };

/** Bois, pierre, argile : ce qu'il y a au tas, et si le pays en donne. */
function materials(t: TribeView, world: World | null): string[] {
  const out: string[] = [];
  for (const what of MATERIALS) {
    const { have, goal } = t.stock.materials[what];
    if (have < 1 && goal <= 0) continue;
    const near = world ? richness(t, world, what) : '';
    out.push(row(MATERIAL[what][0], MATERIAL[what][1], have < 1 ? 'aucune charge' : some(have, 'charge'), near, goal > 0 ? have / goal : -1, have < 0.2 * goal));
  }
  return out;
}

/** Ce qu'on trouve autour du camp. */
function richness(t: TribeView, world: World, what: Material): string {
  const v = around(world, t, what);
  return `${v > 0.55 ? 'Il y en a beaucoup' : v > 0.25 ? 'Il y en a' : v > 0.12 ? 'Il y en a peu' : 'Il n’y en a presque pas'} autour du camp`;
}

export function stockBlock(t: TribeView, world: World | null): string {
  if (!t.population) return '';
  const kept = [...reserves(t), ...materials(t, world), ...ores(t)], arms = weapons(t);
  return `<h3>Ses réserves</h3>
    ${kept.length ? `<ul class="stock">${kept.join('')}</ul>` : '<p class="sub">Rien d’avance : elle vit au jour le jour.</p>'}
    <h3>Ses armes</h3>
    ${arms.length ? `<ul class="stock">${arms.join('')}</ul>` : `<p class="sub">Pas encore d’armes${t.stock.equipped ? ', seulement ses outils de pierre' : ''}.</p>`}`;
}
