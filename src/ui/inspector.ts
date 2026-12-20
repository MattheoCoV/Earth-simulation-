import type { ClimateView } from '../climate/climate';
import { BIOMES, Biome } from '../world/biomes';
import { latitude, tileIndex, type World } from '../world/world';

/** Panneau d'informations sur la case touchée. */
export function renderInspector(el: HTMLElement, world: World, climate: ClimateView | null, x: number, y: number): void {
  const i = tileIndex(world, x, y);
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
