import type { FireView } from '../climate/fire';
import { ACTION_LABELS, type Action, type PeopleView } from '../agents/people';
import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import { latitude, tileIndex, type World } from '../world/world';
import { icon } from './icons';
import { dateLabel, escapeHtml } from './chronicle';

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
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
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
            .map(([k, v]) => `<li><span>${k}</span>${meter(v / 255)}</li>`)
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
export function renderPerson(el: HTMLElement, v: PeopleView, k: number, following = -1): void {
  const t = v.tribes[v.tribe[k]];
  const male = v.sex[k] === 1;
  const leader = v.leaders[v.tribe[k]] === v.id[k];
  // Un besoin pressant (faim, soif…) vire au rouge ; une réserve qui s'épuise aussi.
  const bar = (label: string, value: number, bad = true) =>
    `<li><span>${label}</span>${meter(value, bad ? (value > 0.7 ? 'bad' : '') : value < 0.3 ? 'bad' : 'good')}</li>`;
  const reason = v.reasons[k] ? ` <span class="why">(${v.reasons[k]})</span>` : '';
  el.innerHTML = `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${v.names[k]}</h2>
    <p class="sub">${male ? 'Homme' : 'Femme'}, ${v.age[k] < 1 ? 'nouveau-né' + (male ? '' : 'e') : Math.floor(v.age[k]) + ' ans'} · tribu ${t.name}${v.generation[k] ? ` · ${v.generation[k] + 1}<sup>e</sup> génération` : ''}${leader ? ` · ${male ? 'chef' : 'cheffe'} de la tribu` : ''}</p>
    ${v.family[k] ? `<p class="sub">${v.family[k]}</p>` : ''}
    <p class="traits">${cap(v.traits[k].join(', '))}.${v.fame[k] ? ` <span class="fame">Connu${male ? '' : 'e'} : ${v.fame[k]}.</span>` : ''}</p>
    <button class="follow" data-follow="${v.id[k]}" aria-pressed="${following === v.id[k]}">${icon('locate', 16)}${following === v.id[k] ? 'Suivi par la caméra' : 'Suivre'}</button>
    <p class="doing">${male ? 'Il' : 'Elle'} ${ACTION_LABELS[v.action[k] as Action]}${reason}.</p>
    ${facts(v.knows[k], t.words, t.beliefs)}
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

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Une jauge de 0 à 1. */
function meter(v: number, tone = ''): string {
  const pct = Math.round(Math.max(0, Math.min(1, v)) * 100);
  return `<span class="bar ${tone}" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></span>`;
}

/** Ce qu'il sait, les mots de sa tribu, ses croyances : en lignes étiquetées. */
function facts(knows: string, words: Record<string, string>, beliefs: { kind: string; name: string }[]): string {
  const rows: [string, string][] = [];
  if (knows) rows.push(['Savoirs', cap(knows)]);
  const w = wordsLine(words);
  if (w) rows.push(['Sa langue', w]);
  const b = beliefsLine(beliefs);
  if (b) rows.push(['Croyances', b]);
  return rows.length ? `<dl class="facts">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : '';
}

/** Quelques mots de la langue de la tribu, en commençant par ceux des découvertes. */
function wordsLine(words: Record<string, string>): string {
  const order = ['feu', 'pierre taillée', 'graine', 'troupeau', 'hutte', 'vêtement', 'eau', 'viande', 'soleil', 'enfant'];
  const shown = order.filter((c) => words[c]).slice(0, 4).map((c) => `<span class="nw">${c}\u00a0«\u00a0<i>${words[c]}</i>\u00a0»</span>`);
  return shown.join(', ');
}

const SPIRIT: Record<string, string> = { feu: 'l’esprit du feu', nourriture: 'l’esprit qui nourrit', ancetres: 'les ancêtres' };

/** Les croyances de la tribu. */
function beliefsLine(beliefs: { kind: string; name: string }[]): string {
  if (!beliefs.length) return '';
  return beliefs.map((b) => `<i>${b.name}</i>, ${SPIRIT[b.kind] ?? b.kind}`).join(' ; ');
}

const STATUS_TONE: Record<string, string> = { 'en guerre': 'war', alliée: 'ally', méfiante: 'cold', amicale: 'warm', neutre: '' };

/** Fiche d'une tribu : qui la guide, ce qu'elle traverse, ce qu'elle sait, et ce qu'elle pense de ses voisines. */
/** Le récit du conteur (IA locale) : pas d'IA, un bouton, en cours, ou le texte. */
export interface SagaView {
  ai: boolean;
  loading?: boolean;
  text?: string;
  error?: string;
}

export function renderTribe(el: HTMLElement, v: PeopleView, id: number, history: { tick: number; text: string }[] = [], saga: SagaView = { ai: false }): void {
  const t = v.tribes[id];
  if (!t) return;
  const has: string[] = [];
  if (t.campFire > 0) has.push('un feu au camp');
  if (t.shelter > 0.2) has.push('des abris');
  if (t.store > 0.3) has.push('des réserves');
  if (t.field > 0) has.push('un champ');
  if (t.herd >= 1) has.push(`${Math.floor(t.herd)} bête${t.herd >= 2 ? 's' : ''}`);
  const trials: string[] = [];
  if (t.hardship.includes('secheresse')) trials.push(`<li>${icon('thermometer-sun', 18)}<span>Une grande sécheresse frappe sa région.</span></li>`);
  if (t.hardship.includes('froid')) trials.push(`<li>${icon('thermometer-snowflake', 18)}<span>Un hiver terrible s'est abattu sur elle.</span></li>`);
  if (t.sick) trials.push(`<li>${icon('biohazard', 18)}<span>La fièvre court dans le camp : ${t.sick} malade${t.sick > 1 ? 's' : ''}.</span></li>`);
  const rows: [string, string][] = [];
  if (t.chief) rows.push(['Guidée par', v.leaders[id] >= 0 ? `<button class="person-link" data-person="${v.leaders[id]}">${t.chief}</button>` : t.chief]);
  if (t.age) rows.push(['Âge', t.age]);
  if (t.capacity > 0) rows.push(['Ses terres', `${t.land ? `${t.land} case${t.land > 1 ? 's' : ''} où ses gens chassent et cueillent tous les jours, ` : ''}de quoi nourrir environ ${t.capacity} personnes${t.population > t.capacity ? ' : elle est à l’étroit, il naît moins d’enfants' : ''}`]);
  if (has.length) rows.push(['Possède', cap(has.join(', '))]);
  if (t.found) rows.push(['Sait faire', cap(t.found)]);
  const w = wordsLine(t.words);
  if (w) rows.push(['Sa langue', w]);
  const b = beliefsLine(t.beliefs);
  if (b) rows.push(['Croyances', b]);
  const neighbours = t.ties
    .map((tie) => {
      const o = v.tribes[tie.id];
      return `<li>
        <button class="tribe-link" data-tribe="${o.id}"><span class="mark" style="background:rgb(${o.color.join(',')})"></span>${o.name}</button>
        <span class="status ${STATUS_TONE[tie.status]}">${tie.status === 'en guerre' ? icon('swords', 15) : tie.status === 'alliée' ? icon('handshake', 15) : ''}${tie.status}</span>
        ${tie.why ? `<p>${tie.why}.</p>` : ''}
      </li>`;
    })
    .join('');
  el.innerHTML = `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2><span class="mark" style="background:rgb(${t.color.join(',')})"></span>Tribu ${t.name}</h2>
    <p class="sub">${t.population ? `${t.population} personne${t.population > 1 ? 's' : ''}${t.village ? ' · un village' : ''}` : 'Disparue'}</p>
    ${trials.length ? `<ul class="trials">${trials.join('')}</ul>` : ''}
    ${rows.length ? `<dl class="facts">${rows.map(([k, val]) => `<dt>${k}</dt><dd>${val}</dd>`).join('')}</dl>` : ''}
    <h3>Ses voisines</h3>
    ${neighbours ? `<ul class="ties">${neighbours}</ul>` : `<p class="sub">Elle n'a encore rencontré personne.</p>`}
    ${
      saga.ai
        ? `<h3>Le conteur raconte</h3>${
            saga.text
              ? `<div class="saga">${saga.text.split(/\n+/).map((l) => `<p>${escapeHtml(l)}</p>`).join('')}</div>`
              : saga.loading
                ? `<p class="sub">Le conteur rassemble ses souvenirs…</p>`
                : `${saga.error ? `<p class="sub">${escapeHtml(saga.error)}</p>` : ''}<button class="saga-btn link-btn" data-saga="${id}">${icon('book-open', 14)}Écouter son histoire</button>`
          }`
        : ''
    }
    ${history.length ? `<h3>Son histoire récente</h3><ol class="story">${history.map((e) => `<li><time>${dateLabel(e.tick)}</time>${escapeHtml(e.text)}</li>`).join('')}</ol>` : ''}`;
  el.hidden = false;
}

/** Ce que veulent dire les signes de la carte et de la barre du haut. */
export function renderLegend(): string {
  const row = (sign: string, text: string) => `<li><span class="sign">${sign}</span><span>${text}</span></li>`;
  const line = (color: string, dash: boolean) =>
    `<svg width="28" height="10" aria-hidden="true"><line x1="2" y1="5" x2="26" y2="5" stroke="${color}" stroke-width="2" stroke-linecap="round" ${dash ? 'stroke-dasharray="5 4"' : ''}/></svg>`;
  const veil = (c: string) => `<span class="veil" style="background:radial-gradient(circle, rgba(${c},.7), rgba(${c},0) 70%)"></span>`;
  return `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2>Légende</h2>
    <h3>Ce qu'a une tribu</h3>
    <ul class="legend">
      ${row(icon('flame', 16), 'Un feu brûle au camp.')}
      ${row(icon('beef', 16), 'Assez de réserves pour tenir plusieurs jours.')}
      ${row(icon('wheat', 16), 'Un champ semé.')}
      ${row(icon('paw-print', 16), 'Un troupeau.')}
    </ul>
    <h3>Ce qu'elle traverse</h3>
    <ul class="legend warn">
      ${row(icon('swords', 16), 'En guerre.')}
      ${row(icon('biohazard', 16), 'Une fièvre court dans le camp.')}
      ${row(icon('thermometer-sun', 16), 'Une grande sécheresse.')}
      ${row(icon('thermometer-snowflake', 16), 'Un hiver terrible.')}
    </ul>
    <h3>Sur la carte</h3>
    <ul class="legend">
      ${row(line('rgb(143,179,106)', false), 'Deux tribus alliées.')}
      ${row(line('rgb(217,105,74)', true), 'Deux tribus en guerre.')}
      ${row(veil('214,160,80'), 'Une région frappée par la sécheresse (vue de loin).')}
      ${row(veil('190,215,240'), 'Une région prise par le grand froid (vue de loin).')}
      ${row('<span class="terr"></span>', 'Les terres d’une tribu, à sa couleur : là où ses gens chassent et cueillent tous les jours.')}
      ${row(line('rgba(86,204,242,0.8)', true), 'Le pays qu’elle parcourt de temps en temps.')}
    </ul>
    <p class="sub">Touchez le nom d'une tribu pour ouvrir sa fiche, un habitant pour la sienne, une case pour ce qu'elle contient.</p>`;
}
