import type { PeopleView, TribeView } from '../agents/people';
import { RANKS } from '../borders/ranks';
import type { PostView } from '../borders/view';
import { nationWords, nationsOf } from '../events/nations';
import { tiledLand } from '../render/ages';
import { drawBuilding } from '../render/building-sprites';
import { tribePalette } from '../render/materials';
import { DISH_Y } from '../render/post-shapes';
import { DISH_SIZE, FORM_OF, postSign } from '../render/posts';
import { capital } from '../veins/kinds';
import type { Biome } from '../world/biomes';
import { dateLabel, escapeHtml } from './chronicle';
import { icon } from './icons';

/** Les tours des frontières à l'écran : la liste dans l'onglet « Monde » de leur ville, et la fiche de chacune. */
const city = (t: TribeView) => escapeHtml(t.city || t.name);
const link = (t: TribeView) => `<button class="tribe-link" data-tribe="${t.id}"><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${city(t)}</button>`;
const many = (n: number, w: string) => `${n} ${w}${n > 1 ? 's' : ''}`;
/** Ce qu'elle regarde, en deux mots. */
const facing = (v: PeopleView, o: PostView) => (o.over >= 0 && v.tribes[o.over] ? city(v.tribes[o.over]) : o.why === 'cote' ? 'la mer' : 'la route de la forêt');
const state = (o: PostView) =>
  o.lit > 0 ? 'son feu brûle' : o.built < 1 ? `en chantier, ${Math.round(o.built * 100)} %` : !o.men ? 'vide' : many(o.men, 'garde');

/** Ses tours, et celles que l'on a bâties pour la regarder, elle. */
export function postBlock(v: PeopleView, t: TribeView): string {
  const own = v.posts.filter((o) => o.tribe === t.id && o.ruin < 0), others = v.posts.filter((o) => o.over === t.id && o.ruin < 0 && o.tribe !== t.id);
  if (!own.length && !others.length) return '';
  const row = (o: PostView, note: string) => `<li><button class="vein-link" data-post="${o.id}">${postSign(o.rank, v.tribes[o.tribe].color, 20)}<span>${escapeHtml(capital(o.name))}</span><i>${note}</i></button></li>`;
  return `<h3>Ses frontières</h3><ul class="vein-list">${own.map((o) => row(o, `face à ${facing(v, o)}, ${state(o)}`)).join('')}${others.map((o) => row(o, `${city(v.tribes[o.tribe])} la regarde`)).join('')}</ul>`;
}

/** À quoi elle sert, en une phrase. */
function use(o: PostView): string {
  if (o.why === 'cote') return o.rank < 3 ? 'Elle guette les pirates et les flottes, et prévient les pêcheurs quand un banc passe.' : 'Elle surveille la mer, et ce qui vole au-dessus.';
  if (o.why === 'route') return 'Les brigands n’aiment pas être regardés : on vole moins sur la route, et on les attrape plus souvent.';
  if (o.rank === 0) return 'Elle voit venir une armée et allume son feu. La ville a le temps de fermer ses portes, et d’appeler ses amis.';
  if (o.rank === 4) return 'Elle voit les avions de très loin : on les attend en l’air.';
  return `Elle voit venir une armée, allume son feu, et peut lui prendre environ ${RANKS[o.rank].holds} jours.`;
}

export function renderPost(o: PostView, v: PeopleView): string {
  const t = v.tribes[o.tribe], O = o.over >= 0 ? v.tribes[o.over] : null, foe = o.foe >= 0 ? v.tribes[o.foe] : null, ruin = o.ruin >= 0;
  const trial = ruin ? '' : foe ? [icon('swords', 18), `L’armée de ${city(foe)} est à ses pieds.`] : o.lit > 0 ? [icon('flame', 18), 'Son feu d’alarme brûle : quelqu’un vient.'] : o.built < 1 ? [icon('hammer', 18), `On y travaille encore : ${Math.round(o.built * 100)} %.`] : !o.men ? [icon('moon', 18), 'Il n’y a personne là-haut en ce moment.'] : '';
  const rows: [string, string][] = [
    [ruin ? 'Qui la gardait' : 'À qui', link(t)],
    [ruin ? 'Elle regardait' : 'Elle regarde', O ? link(O) : capital(facing(v, o))],
    ...(ruin ? [['Vide depuis', o.ruin < 1 ? 'quelques mois' : many(o.ruin, 'an')] as [string, string]] : [
      ['Qui y vit', `${many(o.men, 'garde')}${o.men < o.room ? ` sur ${o.room}` : ''}${o.lead >= 0 ? `, que commande <button class="person-link" data-person="${o.lead}">${escapeHtml(o.leader)}</button>` : ''}`] as [string, string],
      ...(o.toll > 0.05 ? [['À la barrière', `${o.toll.toFixed(1).replace('.', ',')} d’argent par mois, payés par ceux qui passent`] as [string, string]] : []),
      ...(o.calm ? [['Ces temps-ci', 'Rien ne vient plus de ce côté. On parle de la fermer.'] as [string, string]] : []),
    ]),
  ];
  return nationWords(`<button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2 class="vein-title">${postSign(o.rank, t.color, 34)}<span>${escapeHtml(capital(o.name))}<i>${ruin ? 'Une ruine' : capital(o.what)}</i></span></h2>
    <canvas class="post-pic" width="560" height="300" role="img" aria-label="${escapeHtml(capital(o.name))}"></canvas>
    ${trial ? `<ul class="trials"><li>${trial[0]}<span>${trial[1]}</span></li></ul>` : ''}
    ${ruin ? '' : `<p class="sub">${use(o)}</p>`}
    <dl class="facts">${rows.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl>
    ${o.past.length ? `<h3>Son histoire</h3><ul class="vein-past">${[...o.past].reverse().map((n) => `<li><i>${dateLabel(n.tick)}</i>${escapeHtml(capital(n.text))}</li>`).join('')}</ul>` : ''}`, nationsOf(v.tribes));
}

/** Son portrait : le même dessin que sur la carte, en grand, sur l'herbe de son pays. */
export function paintPost(c: HTMLCanvasElement, o: PostView, t: TribeView, land: Biome): void {
  const g = c.getContext('2d')!, pal = tribePalette(t, land, o.rank > 0 && tiledLand(t)), size = o.rank < 2 ? 124 : o.rank === 4 ? 112 : 158, x = c.width / 2, y = c.height * (o.rank < 2 || o.rank === 4 ? 0.8 : 0.68), ruin = o.ruin >= 0;
  const sky = g.createLinearGradient(0, 0, 0, c.height);
  for (const [k, q] of [[0, '#c9bfa0'], [0.42, '#e0cfa4'], [0.43, '#8f9660'], [1, '#6f7a4a']] as const) sky.addColorStop(k, q);
  g.fillStyle = sky;
  g.fillRect(0, 0, c.width, c.height);
  // La ligne des collines, et la route par où l'on viendrait.
  g.fillStyle = '#a3a273';
  g.beginPath();
  g.moveTo(0, c.height * 0.43);
  for (let k = 0; k <= 14; k++) g.lineTo((k / 14) * c.width, c.height * (0.39 - 0.05 * Math.sin(k * 1.3 + o.id) - 0.03 * Math.sin(k * 2.9 + o.id * 2)));
  g.lineTo(c.width, c.height * 0.44);
  g.fill();
  if (o.why === 'cote') { g.fillStyle = '#7fa0a6'; g.fillRect(0, c.height * 0.36, c.width, c.height * 0.12); }
  else {
    g.strokeStyle = 'rgba(196,168,118,0.9)';
    g.lineWidth = 15;
    g.beginPath();
    g.moveTo(-10, c.height * 1.02);
    g.bezierCurveTo(c.width * 0.3, c.height * 0.8, c.width * 0.62, c.height * 0.72, c.width * 0.86, c.height * 0.43);
    g.stroke();
  }
  if (ruin) g.filter = 'saturate(0.45) brightness(0.86)';
  drawBuilding(g, t.culture, FORM_OF[o.rank], pal, x, y, size, 0.4, ruin ? (o.rank < 2 ? 0.5 : 0.8) : Math.max(0.12, o.built));
  if (o.rank === 4 && o.built >= 1 && !ruin) drawBuilding(g, t.culture, 'posteantenne', pal, x - 0.04 * size, y - (DISH_Y * 0.81 + 0.05) * size, DISH_SIZE * size, 0.6);
  g.filter = 'none';
}
