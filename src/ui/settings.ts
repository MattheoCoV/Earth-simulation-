import type { Look } from '../render3d/view3d';
import { icon } from './icons';

export interface SettingsState {
  webgl: boolean;
  mode3d: boolean;
  look: Look;
  high: boolean;
  slowForBattles: boolean;
  aiOn: boolean;
}

/** Les styles de la vue en relief (voir Look dans render3d/view3d.ts). */
export const LOOKS: { id: Look; key: string; name: string; about: string }[] = [
  { id: '16', key: '16', name: '16 bits', about: 'Gros pixels et contours noirs' },
  { id: '32', key: '32', name: '32 bits', about: 'Pixels fins, plus de couleurs' },
  { id: '64', key: '64', name: '64 bits', about: 'Image nette et lissée' },
  { id: 'real', key: 'reel', name: 'Réaliste', about: 'En perspective, inclinable' },
];

/** Tout ce qui se règle une fois pour toutes : la vue, le confort, et les aides. */
export function renderSettings(s: SettingsState): string {
  const seg = (set: string, now: string, list: [string, string][]) =>
    `<div class="seg" role="group">${list.map(([v, l]) => `<button data-set="${set}" data-value="${v}" aria-pressed="${v === now}">${l}</button>`).join('')}</div>`;
  const row = (go: string, sign: string, name: string, about: string) => `<li><button data-go="${go}">${icon(sign, 19)}<span><b>${name}</b>${about}</span></button></li>`;
  return `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Réglages</h2>
    ${s.webgl ? `<h3>Vue</h3>${seg('vue', s.mode3d ? '3d' : '2d', [['3d', 'En relief'], ['2d', 'Carte à plat']])}` : ''}
    ${
      s.mode3d
        ? `<h3>Style</h3><ul class="looks">${LOOKS.map((l) => `<li><button data-set="style" data-value="${l.id}" aria-pressed="${l.id === s.look}"><b>${l.name}</b><span>${l.about}</span></button></li>`).join('')}</ul>
    <h3>Qualité</h3>${seg('qualite', s.high ? 'haute' : 'legere', [['haute', 'Haute'], ['legere', 'Légère']])}<p class="sub">Légère : moins d’ombres et d’arbres, pour rester fluide sur téléphone.</p>`
        : ''
    }
    <label class="choice"><input type="checkbox" data-battles ${s.slowForBattles ? 'checked' : ''}>Ralentir quand une bataille commence</label>
    <ul class="links">
      ${row('legende', 'circle-help', 'Légende', 'Ce que veulent dire les signes et les dessins')}
      ${row('partage', 'link', 'Partager cette planète', 'Un lien qui la rouvre telle qu’elle est née')}
      ${row('ia', 'cpu', 'IA locale', s.aiOn ? 'Allumée : les chefs délibèrent avec Ollama' : 'Faire délibérer les chefs avec Ollama, sur ordinateur')}
    </ul>`;
}
