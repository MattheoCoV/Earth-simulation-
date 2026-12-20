import type { FireView } from '../climate/fire';
import { ACTION_LABELS, type Action, type PeopleView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import { latitude, tileIndex, type World } from '../world/world';

/** Panneau d'informations sur la case touchée. */
export function renderInspector(
  el: HTMLElement,
  world: World,
  climate: ClimateView | null,
  x: number,
  y: number,
  burnt?: Uint8Array,
  fire?: FireView,
): void {
  const i = tileIndex(world, x, y);
  const k = fire ? fire.tiles.indexOf(i) : -1;
  const fireLabel =
    k >= 0 && fire!.flame[k] > 0 ? 'en feu !' : k >= 0 && fire!.ember[k] > 12 ? 'braises encore chaudes' : burnt && burnt[i] > 40 ? (burnt[i] > 160 ? 'brûlé récemment' : 'repousse après un feu') : '';
  const b = world.biome[i] as Biome;
  const lat = latitude(Math.floor(y), world.height);
  const elev = world.elevation[i];
  const rows: [string, number][] = [
    ['Plantes comestibles', climate ? (climate.plants[i] * world.plants[i]) / 255 : world.plants[i]],
    ['Gibier', climate ? climate.game[i] : world.game[i]],
    ['Bois', world.wood[i]],
    ['Pierre', world.stone[i]],
    ['Eau douce', world.freshwater[i]],
  ];
  el.innerHTML = `
    <button class="close" aria-label="Fermer">×</button>
    <h2>${BIOMES[b].name}</h2>
    <dl>
      <dt>Latitude</dt><dd>${Math.abs(lat).toFixed(0)}° ${lat >= 0 ? 'N' : 'S'}</dd>
      <dt>${elev >= 0 ? 'Altitude' : 'Profondeur'}</dt><dd>${Math.round(Math.abs(elev)).toLocaleString('fr-FR')} m</dd>
      ${climate ? `<dt>Température actuelle</dt><dd>${climate.temperature[i] - 64} °C</dd>` : ''}
      <dt>Température moyenne</dt><dd>${world.temperature[i].toFixed(0)} °C</dd>
      ${climate ? `<dt>Pluie cette semaine</dt><dd>${rainLabel(climate.rain[i])}</dd>` : ''}
      ${climate && elev >= 0 && climate.snow[i] > 5 ? `<dt>Neige</dt><dd>${snowLabel(climate.snow[i])}</dd>` : ''}
      ${fireLabel ? `<dt>Feu</dt><dd>${fireLabel}</dd>` : ''}
      ${climate && elev < 0 && climate.seaIce[i] > 128 ? `<dt>Banquise</dt><dd>oui</dd>` : ''}
    </dl>
    ${
      elev >= 0
        ? `<ul class="res">${rows
            .map(([k, v]) => `<li><span>${k}</span><meter min="0" max="255" value="${v}"></meter></li>`)
            .join('')}</ul>`
        : ''
    }`;
  el.hidden = false;
}

function rainLabel(v: number): string {
  if (v < 15) return 'aucune';
  if (v < 70) return 'faible';
  if (v < 150) return 'moyenne';
  return 'forte';
}

function snowLabel(v: number): string {
  if (v < 60) return 'légère';
  if (v < 180) return 'épaisse';
  return 'très épaisse';
}

/** Panneau d'un habitant : qui il est, son caractère, ce qu'il fait et pourquoi, comment il va. */
export function renderPerson(el: HTMLElement, v: PeopleView, k: number): void {
  const t = v.tribes[v.tribe[k]];
  const male = v.sex[k] === 1;
  const leader = v.leaders[v.tribe[k]] === v.id[k];
  const bar = (label: string, value: number, bad = true) =>
    `<li><span>${label}</span><meter min="0" max="1" low="0.4" high="0.7" optimum="${bad ? 0 : 1}" value="${value.toFixed(2)}"></meter></li>`;
  const reason = v.reasons[k] ? ` <span class="why">(${v.reasons[k]})</span>` : '';
  el.innerHTML = `
    <button class="close" aria-label="Fermer">×</button>
    <h2><span class="dot" style="background:rgb(${t.color.join(',')})"></span>${v.names[k]}</h2>
    <p class="sub">${male ? 'Homme' : 'Femme'}, ${v.age[k] < 1 ? 'nouveau-né' + (male ? '' : 'e') : Math.floor(v.age[k]) + ' ans'} · tribu ${t.name}${v.generation[k] ? ` · ${v.generation[k] + 1}<sup>e</sup> génération` : ''}${leader ? ` · ${male ? 'doyen' : 'doyenne'}, guide la tribu` : ''}</p>
    ${v.family[k] ? `<p class="sub">${v.family[k]}</p>` : ''}
    <p class="traits">${v.traits[k].map((w) => `<span>${w}</span>`).join('')}</p>
    ${v.knows[k] ? `<p class="sub">🔥 ${male ? 'Il' : 'Elle'} ${v.knows[k]}.</p>` : ''}
    ${wordsLine(t.words)}
    ${beliefsLine(t.beliefs)}
    <p class="doing">${male ? 'Il' : 'Elle'} ${ACTION_LABELS[v.action[k] as Action]}${reason}.</p>
    <ul class="res">
      ${bar('Faim', v.hunger[k])}
      ${bar('Soif', v.thirst[k])}
      ${bar('Fatigue', v.fatigue[k])}
      ${bar('Froid', v.cold[k])}
      ${bar('Solitude', v.loneliness[k])}
      ${bar('Envie de nouveauté', v.boredom[k])}
      ${bar('Provisions', v.provisions[k], false)}
      ${bar('Santé', v.health[k], false)}
    </ul>`;
  el.hidden = false;
}

/** Quelques mots de la langue de la tribu, en commençant par ceux des découvertes. */
function wordsLine(words: Record<string, string>): string {
  const order = ['feu', 'pierre taillée', 'graine', 'troupeau', 'hutte', 'vêtement', 'eau', 'viande', 'soleil', 'enfant'];
  const shown = order.filter((c) => words[c]).slice(0, 4).map((c) => `${c} « <i>${words[c]}</i> »`);
  return shown.length ? `<p class="sub">🗣️ Dans sa langue : ${shown.join(', ')}</p>` : '';
}

const SPIRIT: Record<string, string> = { feu: 'l’esprit du feu', nourriture: 'l’esprit qui nourrit', ancetres: 'les ancêtres' };

/** Les croyances de la tribu. */
function beliefsLine(beliefs: { kind: string; name: string }[]): string {
  if (!beliefs.length) return '';
  return `<p class="sub">✨ Sa tribu croit en ${beliefs.map((b) => `<i>${b.name}</i> (${SPIRIT[b.kind] ?? b.kind})`).join(', ')}</p>`;
}
