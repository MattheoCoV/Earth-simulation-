import { tickToDate } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { icon } from './icons';
import { kindOf } from './moments';

/** Les petits faits de tous les jours (naissances, morts d'une seule personne, surnoms, couples, bagarres, allées et venues des armées) : à part des grands moments. */
const EVERYDAY = /^Naissance d|^[^.:]+ \([^)]+\) est morte? .+ (?:à \d+ ans?|avant d’avoir un an)\.$|^On appelle désormais |n’appelle plus .+ que «|forme un couple|pour vivre avec|^Affrontement entre|fait demi-tour|^L'armée d(e la tribu |e |')\S+ rentre avec|et appelle à l'aide|s'échappe de nuit|rend sa liberté à|, perd sa liberté pour|a fini de rendre le grain|^La récolte manque : .+ achète|: ses éclaireurs cherchent |^Les citoyens de .+ élisent|^Le conseil de .+ choisit|et les siens quittent |quitte (?!les cendres).+ et s'installe|^(La tribu )?\S+ a son école|: .+ y apprend à écrire|des tablettes que l'on recopie|^Pour la première fois, .+ fête|^(\S+ièmes|\d+es) jeux d|^La rivière déborde encore|^(En plein midi, il fait nuit|Une ombre arrive par|Quelque chose mord)(?!.*on murmure)/;

export const isMajor = (text: string) => !EVERYDAY.test(text);

/**
 * La chronique, ouverte par son bouton : les grands moments, ou tout, année par année.
 */
export class ChronicleView {
  private readonly all: ChronicleEvent[] = [];
  private readonly major: ChronicleEvent[] = [];
  private everything = false;
  /** Toucher un événement : aller voir la tribu concernée. */
  onPick: ((tribe: number) => void) | null = null;
  /** Toucher une ligne qui parle d'une grande figure : lire sa vie. */
  onFigure: ((who: number) => void) | null = null;
  /** Une ligne qui vient de la Lune : on y va. */
  onMoon: ((base: number, who: number) => void) | null = null;

  constructor(
    private readonly panel: HTMLElement,
    button: HTMLButtonElement,
  ) {
    button.addEventListener('click', () => {
      this.panel.hidden = !this.panel.hidden;
      if (!this.panel.hidden) this.renderPanel();
    });
    panel.addEventListener('keydown', (e) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('li[data-tribe]');
      if (item && e.key === 'Enter') item.click();
    });
    panel.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('.close')) this.panel.hidden = true;
      const item = target.closest<HTMLElement>('li[data-tribe]');
      if (item?.dataset.moon) this.onMoon?.(Number(item.dataset.moon), Number(item.dataset.who));
      else if (item?.dataset.figure) this.onFigure?.(Number(item.dataset.figure));
      else if (item && this.onPick) this.onPick(Number(item.dataset.tribe));
      const f = target.closest<HTMLElement>('[data-filter]');
      if (f) {
        this.everything = f.dataset.filter === 'tout';
        this.renderPanel();
      }
    });
  }

  clear(): void {
    this.all.length = 0;
    this.major.length = 0;
    if (!this.panel.hidden) this.renderPanel();
  }

  /** Ce que la page a déjà raconté, pour le retrouver plus tard. */
  pack(): ChronicleEvent[][] {
    return [this.all, this.major];
  }

  restore([all, major]: ChronicleEvent[][]): void {
    this.clear();
    this.all.push(...all);
    this.major.push(...major);
    if (!this.panel.hidden) this.renderPanel();
  }

  /** Range les nouvelles, et renvoie celles qui comptent (les naissances défileraient sans arrêt). */
  add(events: ChronicleEvent[]): ChronicleEvent[] {
    if (!events.length) return [];
    this.all.push(...events);
    if (this.all.length > 500) this.all.splice(0, this.all.length - 500);
    const big = events.filter((e) => isMajor(e.text));
    this.major.push(...big);
    if (this.major.length > 1500) this.major.splice(0, this.major.length - 1500);
    if (!this.panel.hidden) this.renderPanel();
    return big;
  }

  /** Les derniers grands moments d'une tribu (ceux qui la concernent ou qui la nomment). */
  historyOf(id: number, name: string, n = 6, city = ''): ChronicleEvent[] {
    const out: ChronicleEvent[] = [];
    // Une fois la tribu devenue un pays, on ne l'appelle plus que par sa ville (voir events/nations.ts).
    const named = `tribu ${name}`, there = city ? new RegExp(`(?<![\\p{L}])${city}(?![\\p{L}-])`, 'u') : null;
    for (let k = this.major.length - 1; k >= 0 && out.length < n; k--) {
      const e = this.major[k];
      if (e.tribe === id || e.text.includes(named) || there?.test(e.text)) out.push(e);
    }
    return out;
  }

  private renderPanel(): void {
    const list = this.everything ? this.all : this.major;
    let year = 0;
    const items = [...list]
      .reverse()
      .slice(0, 400)
      .map((e) => {
        const d = tickToDate(e.tick), kind = kindOf(e);
        const head = d.year !== year ? `<li class="year">An ${(year = d.year)}</li>` : '';
        const row = e.tribe >= 0 ? `<li class="${kind.tone}" data-tribe="${e.tribe}"${e.about ? (e.about.base === undefined ? ` data-figure="${e.about.who}"` : ` data-moon="${e.about.base}" data-who="${e.about.who}"`) : ''} tabindex="0" title="${e.about ? (e.about.base === undefined ? 'Lire sa vie' : 'Voir la Lune') : 'Aller voir cette tribu'}">` : `<li class="${kind.tone}">`;
        return `${head}${row}${icon(kind.icon, 17)}<div><time>${d.season}</time>${escapeHtml(e.text)}</div></li>`;
      })
      .join('');
    const tab = (key: string, label: string, on: boolean) => `<button data-filter="${key}" aria-pressed="${on}">${label}</button>`;
    this.panel.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Chronique</h2>
      <div class="filter" role="group" aria-label="Que montrer">${tab('grands', 'Grands moments', !this.everything)}${tab('tout', 'Tout', this.everything)}</div>
      <ol>${items || '<li>Rien encore.</li>'}</ol>`;
  }
}

export function dateLabel(tick: number): string {
  const d = tickToDate(tick);
  return `An ${d.year}, ${d.season.toLowerCase()}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
