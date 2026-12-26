import { tickToDate } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { icon } from './icons';

/** Les petits faits de tous les jours (naissances, morts ordinaires, couples, bagarres, allées et venues des armées) : à part des grands moments. */
const EVERYDAY = /^Naissance de|est morte? de (maladie|vieillesse) |forme un couple|pour vivre avec|^Affrontement entre|fait demi-tour|^L'armée de la tribu \S+ rentre avec|et appelle à l'aide|s'échappe de nuit|rend sa liberté à|, perd sa liberté pour|a fini de rendre le grain|^La récolte manque : .+ achète|: ses éclaireurs cherchent |^Les citoyens de .+ élisent|^Le conseil de .+ choisit|et les siens quittent la tribu|quitte la tribu .+ et s'installe|^La tribu .+ a son école|: .+ y apprend à écrire|des tablettes que l'on recopie|^Pour la première fois, la tribu .+ fête|^(\S+ièmes|\d+es) jeux de|^La rivière déborde encore|^(En plein midi, il fait nuit|Une ombre arrive par|Quelque chose mord)(?!.*on murmure)/;

export const isMajor = (text: string) => !EVERYDAY.test(text);

/**
 * Chronique à l'écran : le dernier grand moment s'affiche quelques secondes sous la date,
 * et le bouton « Chronique » ouvre l'histoire : les grands moments, ou tout.
 */
export class ChronicleView {
  private readonly all: ChronicleEvent[] = [];
  private readonly major: ChronicleEvent[] = [];
  private tickerTimer = 0;
  private everything = false;
  /** Toucher un événement : aller voir la tribu concernée. */
  onPick: ((tribe: number) => void) | null = null;

  constructor(
    private readonly panel: HTMLElement,
    private readonly ticker: HTMLElement,
    button: HTMLButtonElement,
  ) {
    button.addEventListener('click', () => {
      this.panel.hidden = !this.panel.hidden;
      if (!this.panel.hidden) this.renderPanel();
    });
    panel.addEventListener('keydown', (e) => {
      const item = (e.target as HTMLElement).closest<HTMLElement>('li[data-tribe]');
      if (item && e.key === 'Enter' && this.onPick) this.onPick(Number(item.dataset.tribe));
    });
    panel.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('.close')) this.panel.hidden = true;
      const item = target.closest<HTMLElement>('li[data-tribe]');
      if (item && this.onPick) this.onPick(Number(item.dataset.tribe));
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
    this.ticker.hidden = true;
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

  add(events: ChronicleEvent[]): void {
    if (!events.length) return;
    this.all.push(...events);
    if (this.all.length > 500) this.all.splice(0, this.all.length - 500);
    const big = events.filter((e) => isMajor(e.text));
    this.major.push(...big);
    if (this.major.length > 1500) this.major.splice(0, this.major.length - 1500);
    // Le bandeau ne montre que les grands moments : les naissances défileraient sans arrêt.
    const last = big[big.length - 1];
    if (last) {
      this.ticker.innerHTML = `<time>${dateLabel(last.tick)}</time>${escapeHtml(last.text)}`;
      this.ticker.hidden = false;
      clearTimeout(this.tickerTimer);
      this.tickerTimer = window.setTimeout(() => (this.ticker.hidden = true), 7000);
    }
    if (!this.panel.hidden) this.renderPanel();
  }

  /** Les derniers grands moments d'une tribu (ceux qui la concernent ou qui la nomment). */
  historyOf(id: number, name: string, n = 6): ChronicleEvent[] {
    const out: ChronicleEvent[] = [];
    const named = `tribu ${name}`;
    for (let k = this.major.length - 1; k >= 0 && out.length < n; k--) {
      const e = this.major[k];
      if (e.tribe === id || e.text.includes(named)) out.push(e);
    }
    return out;
  }

  private renderPanel(): void {
    const list = this.everything ? this.all : this.major;
    const items = [...list]
      .reverse()
      .slice(0, 400)
      .map((e) => (e.tribe >= 0 ? `<li data-tribe="${e.tribe}" tabindex="0" title="Aller voir cette tribu">` : '<li>') + `<time>${dateLabel(e.tick)}</time>${escapeHtml(e.text)}</li>`)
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
