import type { Deed, DeedGroup } from '../society/deeds';
import { DEEDS } from '../society/deeds';
import { tickToDate } from '../core/time';
import { escapeHtml } from './chronicle';
import { icon } from './icons';
import type { Album } from './album/album';
import type { ChosenPanel } from './chosen';
import type { Trials } from './trials';

const GROUPS: [DeedGroup, string][] = [
  ['vivre', 'Vivre'],
  ['savoir', 'Comprendre'],
  ['batir', 'Bâtir'],
  ['monde', 'Se rencontrer'],
];
const KEY = 'carnet';

/** Ce qu'on a déjà vu, toutes planètes confondues : la page et l'an le plus tôt où c'est arrivé. */
type Best = Record<string, number>;
function load(): Best {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return b && typeof b === 'object' ? b : {};
  } catch {
    return {};
  }
}

/** Le carnet : ce qu'il reste à voir sur cette planète, et ce qu'on a vu sur toutes les autres. */
export class CarnetPanel {
  private best = load();
  private deeds: Deed[] = [];
  private seen = 0;
  /** Une planète toute prête : ce qui s'y est passé avant cette heure n'est pas à nous. */
  private since = 0;
  /** Les pages de cette planète, son album, le peuple choisi, ou les défis. */
  private tab: 'pages' | 'album' | 'peuple' | 'defis' = 'pages';
  album: Album | null = null;
  onPick: ((tribe: number) => void) | null = null;

  constructor(private readonly panel: HTMLElement, readonly trials: Trials, readonly chosen: ChosenPanel) {
    panel.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const tab = target.closest<HTMLElement>('[data-tab]')?.dataset.tab as CarnetPanel['tab'] | undefined;
      if (tab) this.tab = tab;
      if (this.trials.click(target) || this.chosen.click(target) || this.album?.click(target) || tab) this.render(!!tab);
      if (target.closest('.close')) this.panel.hidden = true;
      const t = target.closest<HTMLElement>('[data-tribe]');
      if (t) this.onPick?.(Number(t.dataset.tribe));
    });
  }

  get count(): number {
    return this.deeds.length;
  }

  /** Une autre planète : on repart d'une page blanche, mais les records restent. */
  clear(since = 0): void {
    this.since = since;
    this.deeds = [];
    this.seen = 0;
  }

  /** Reçoit l'état de la planète ; renvoie les pages qui viennent de se remplir. */
  update(deeds: Deed[], first: boolean): Deed[] {
    if (deeds.length === this.seen) return [];
    const fresh = deeds.slice(this.seen);
    this.deeds = deeds;
    this.seen = deeds.length;
    for (const d of fresh) {
      if (this.since && d.tick <= this.since) continue;
      // Avant le carnet, on ne sait pas quand c'est arrivé : la page est vue, sans record.
      const year = d.tick < 0 ? 0 : tickToDate(d.tick).year, old = this.best[d.id];
      if (old === undefined || (year && (!old || year < old))) this.best[d.id] = year;
    }
    try {
      localStorage.setItem(KEY, JSON.stringify(this.best));
    } catch {
      /* stockage refusé : le carnet vaut pour cette visite */
    }
    if (!this.panel.hidden) this.render();
    return first ? [] : fresh;
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) this.render();
  }

  /** Ouvre l'onglet des défis. */
  showTrials(): void {
    this.tab = 'defis';
    this.panel.hidden = false;
    this.render(true);
  }

  /** Ouvre l'onglet du peuple choisi. */
  showChosen(): void {
    this.tab = 'peuple';
    this.panel.hidden = false;
    this.render(true);
  }

  refreshChosen(): void {
    if (!this.panel.hidden && this.tab === 'peuple') this.render();
  }

  refreshAlbum(): void {
    if (!this.panel.hidden && this.tab === 'album') this.render();
  }

  /** Le défi en cours a avancé d'une ligne. */
  refreshTrial(): void {
    if (!this.panel.hidden && this.tab === 'defis') this.render();
  }

  private render(fresh = false): void {
    const got = new Map(this.deeds.map((d) => [d.id, d]));
    const ever = DEEDS.filter((d) => this.best[d.id] !== undefined).length;
    const top = fresh ? 0 : this.panel.scrollTop;
    const tab = (key: string, label: string) => `<button data-tab="${key}" aria-pressed="${this.tab === key}">${label}</button>`;
    const head = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Carnet</h2><div class="filter" role="group" aria-label="Que montrer">${tab('pages', 'Pages')}${tab('album', 'Album')}${tab('peuple', 'Mon peuple')}${tab('defis', 'Défis')}</div>`;
    if (this.tab !== 'pages') {
      this.panel.innerHTML = head + (this.tab === 'defis' ? this.trials.render() : this.tab === 'album' ? (this.album?.render() ?? '') : `<div class="chosen">${this.chosen.render()}</div>`);
      this.panel.scrollTop = top;
      return;
    }
    const page = (d: (typeof DEEDS)[number]) => {
      const x = got.get(d.id), best = this.best[d.id];
      const when = !x ? '' : x.tick < 0 ? 'Déjà arrivé' : `An ${tickToDate(x.tick).year}`;
      const record = best ? `Au plus tôt : an ${best}` : '';
      return `<li class="${x ? 'done' : best !== undefined ? 'known' : ''}">
        <span class="sign">${icon(d.icon, 20)}</span>
        <div><b>${d.title}</b><p>${x ? `${when}${x.name ? `, tribu ${x.tribe >= 0 ? `<button class="person-link" data-tribe="${x.tribe}">${escapeHtml(x.name)}</button>` : escapeHtml(x.name)}` : ''}` : d.hint}</p>${record && (!x || x.tick < 0 || tickToDate(x.tick).year !== best) ? `<p class="rec">${record}</p>` : ''}</div>
      </li>`;
    };
    this.panel.innerHTML = `${head}
      <p class="sub">${got.size} page${got.size > 1 ? 's' : ''} sur ${DEEDS.length} pour cette planète, ${ever} en tout. Chaque page remplie donne du souffle pour agir sur la nature.</p>
      <span class="bar"><i style="width:${(got.size / DEEDS.length) * 100}%"></i></span>
      ${GROUPS.map(([g, name]) => {
        const list = DEEDS.filter((d) => d.group === g);
        return `<h3>${name}<span>${list.filter((d) => got.has(d.id)).length}/${list.length}</span></h3><ul>${list.map(page).join('')}</ul>`;
      }).join('')}`;
    this.panel.scrollTop = top;
  }
}
