import type { TribeView } from '../agents/people';
import { nearestStone } from '../mind/tools';
import { tileIndex, type World } from '../world/world';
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
  if (s.horsesHome + s.horsesAway >= 1) out.push(row('paw-print', 'Chevaux dressés', num(s.horsesHome + s.horsesAway), s.horsesAway ? `Dont ${num(s.horsesAway)} avec l’armée` : ''));
  if (s.hides || s.clothed) out.push(row('box', 'Peaux', num(s.hides), s.clothed ? `${some(s.clothed, 'personne')} sur ${num(t.population)} ${s.clothed >= 2 ? 'portent' : 'porte'} un vêtement` : 'Personne n’en porte encore'));
  if (s.equipped || s.spareTools) out.push(row('box', 'Outils', num(s.equipped + s.spareTools), `${num(s.equipped)} en main pour ${some(s.adults, 'adulte')}${s.spareTools ? `, ${num(s.spareTools)} d’avance` : ''}`));
  if (s.jars) out.push(row('box', 'Jarres', num(s.jars), 'Elles gardent le grain au sec'));
  if (t.money.silver >= 1) out.push(row('coins', 'Argent', num(t.money.silver), `De quoi acheter ${some(t.money.silver, 'mesure')} de grain`));
  return out;
}

/** Les armes qu'elle a. */
function weapons(t: TribeView): string[] {
  const s = t.stock, out: string[] = [];
  const metal = s.armsHome + s.armsAway;
  if (metal || t.metal !== 'métal') {
    const where = s.armsAway ? `${num(s.armsHome)} au village, ${num(s.armsAway)} avec l’armée` : '';
    const tin = t.metal === 'bronze' && !s.tin ? 'Il manque de l’étain pour en couler d’autres' : '';
    out.push(row('swords', `Armes de ${t.metal}`, metal ? num(metal) : 'aucune', [where, tin].filter(Boolean).join('. ')));
  }
  if (s.bows) out.push(row('swords', 'Arcs', num(s.bows)));
  if (s.spears) out.push(row('swords', 'Lances', num(s.spears)));
  if (s.rams) out.push(row('shield', 'Béliers', 'sait en bâtir', 'On les construit sur place, pendant un siège'));
  return out;
}

/** Le bois et la pierre ne se gardent pas : on va les prendre autour du camp. */
export function aroundLine(t: TribeView, world: World): string {
  const at = tileIndex(world, t.campX, t.campY);
  const much = (v: number) => (v > 150 ? 'en abondance' : v > 60 ? 'assez' : v > 20 ? 'peu' : 'presque pas');
  const stone = Math.max(world.stone[at], nearestStone(world, at) ? 81 : 0);
  return `Autour du camp : du bois ${much(world.wood[at])}, de la pierre ${much(stone)}${t.stock.tin && t.metal !== 'métal' ? ', et de l’étain à portée' : ''}. On les prend sur place, sans les mettre en réserve.`;
}

export function stockBlock(t: TribeView, world: World | null): string {
  if (!t.population) return '';
  const kept = reserves(t), arms = weapons(t);
  return `<h3>Ses réserves</h3>
    ${kept.length ? `<ul class="stock">${kept.join('')}</ul>` : '<p class="sub">Rien d’avance : elle vit au jour le jour.</p>'}
    ${world ? `<p class="sub around">${aroundLine(t, world)}</p>` : ''}
    <h3>Ses armes</h3>
    ${arms.length ? `<ul class="stock">${arms.join('')}</ul>` : `<p class="sub">Pas encore d’armes${t.stock.equipped ? ', seulement ses outils de pierre' : ''}.</p>`}`;
}
