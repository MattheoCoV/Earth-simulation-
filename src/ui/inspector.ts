import { BIOMES, Biome } from '../world/biomes';
import { latitude, tileIndex, type World } from '../world/world';

/** Panneau d'informations sur la case touchée. */
export function renderInspector(el: HTMLElement, world: World, x: number, y: number): void {
  const i = tileIndex(world, x, y);
  const b = world.biome[i] as Biome;
  const lat = latitude(Math.floor(y), world.height);
  const elev = world.elevation[i];
  const rows: [string, number][] = [
    ['Plantes comestibles', world.plants[i]],
    ['Gibier', world.game[i]],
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
      <dt>Température moyenne</dt><dd>${world.temperature[i].toFixed(0)} °C</dd>
      <dt>Humidité</dt><dd>${Math.round(world.moisture[i] * 100)} %</dd>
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
