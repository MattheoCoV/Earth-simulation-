import { tickToDate } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { icon } from './icons';

/**
 * Chronique à l'écran : le dernier événement s'affiche quelques secondes sous la date,
 * et le bouton « Chronique » ouvre l'histoire complète.
 */
export class ChronicleView {
  private readonly all: ChronicleEvent[] = [];
  private tickerTimer = 0;

  constructor(
    private readonly panel: HTMLElement,
    private readonly ticker: HTMLElement,
    button: HTMLButtonElement,
  ) {
    button.addEventListener('click', () => {
      this.panel.hidden = !this.panel.hidden;
      if (!this.panel.hidden) this.renderPanel();
    });
    panel.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.close')) this.panel.hidden = true;
    });
  }

  clear(): void {
    this.all.length = 0;
    this.ticker.hidden = true;
    if (!this.panel.hidden) this.renderPanel();
  }

  add(events: ChronicleEvent[]): void {
    if (!events.length) return;
    this.all.push(...events);
    if (this.all.length > 500) this.all.splice(0, this.all.length - 500);
    const last = events[events.length - 1];
    this.ticker.innerHTML = `<time>${dateLabel(last.tick)}</time>${escapeHtml(last.text)}`;
    this.ticker.hidden = false;
    clearTimeout(this.tickerTimer);
    this.tickerTimer = window.setTimeout(() => (this.ticker.hidden = true), 6000);
    if (!this.panel.hidden) this.renderPanel();
  }

  private renderPanel(): void {
    const items = [...this.all]
      .reverse()
      .map((e) => `<li><time>${dateLabel(e.tick)}</time>${escapeHtml(e.text)}</li>`)
      .join('');
    this.panel.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Chronique</h2><ol>${items || '<li>Rien encore.</li>'}</ol>`;
  }
}

function dateLabel(tick: number): string {
  const d = tickToDate(tick);
  return `An ${d.year}, ${d.season.toLowerCase()}`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
