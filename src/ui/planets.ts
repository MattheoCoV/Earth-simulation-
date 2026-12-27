import { tickToDate } from '../core/time';
import type { Card } from '../worker/shelf';
import { SHELF, cards, remove, take } from '../worker/shelf';
import { escapeHtml } from './chronicle';
import { icon } from './icons';
import { STARTS, type Start, conquestLink, startRows } from './starts';

const number = (n: number) => n.toLocaleString('fr-FR');

/** « il y a 3 heures » : depuis quand on a quitté une planète. */
export function since(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 2) return "à l'instant";
  if (min < 60) return `il y a ${min} minutes`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} heure${h > 1 ? 's' : ''}`;
  const d = Math.round(h / 24);
  return d === 1 ? 'hier' : `il y a ${d} jours`;
}

export const yearOf = (tick: number) => tickToDate(tick).year;

function line(c: Card): string {
  if (!c.population) return 'Plus personne n’y vit';
  const who = c.tribes > 1 ? `, ${c.tribes} tribus` : '';
  return `${number(c.population)} habitants${who}. ${c.first ? `La plus grande, ${escapeHtml(c.first)} : ${escapeHtml(c.age)}` : ''}`;
}

/** Le panneau « Planètes » : en commencer une nouvelle, reprendre une ancienne, la garder dans un fichier. */
export class PlanetsPanel {
  /** La planète affichée en ce moment. */
  current = '';
  private list: Card[] = [];
  private note = '';
  /** Pourquoi la planète en cours n'est pas gardée ('' : tout va bien). */
  private trouble = '';
  /** Celle qu'on s'apprête à effacer : il faut le confirmer. */
  private leaving = '';
  onNew: (() => void) | null = null;
  onResume: ((id: string) => void) | null = null;
  onTrials: (() => void) | null = null;
  /** Une planète toute prête (voir ui/starts.ts). */
  onStart: ((start: Start) => void) | null = null;
  onFile: ((bytes: Uint8Array<ArrayBuffer>) => void) | null = null;
  /** Ranger la planète en cours avant de la donner ou de relire la liste. */
  onSave: (() => Promise<void>) | null = null;

  constructor(private readonly panel: HTMLElement) {
    panel.addEventListener('click', (e) => void this.click(e));
    panel.addEventListener('change', (e) => void this.pick(e.target as HTMLInputElement));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') panel.hidden = true;
    });
  }

  async toggle(keepNote = false): Promise<void> {
    if (!this.panel.hidden) {
      this.panel.hidden = true;
      return;
    }
    if (!keepNote) this.note = '';
    this.leaving = '';
    this.panel.hidden = false;
    this.render();
    await this.onSave?.();
    await this.refresh();
  }

  say(note: string): void {
    this.note = note;
    if (!this.panel.hidden) this.render();
  }

  warn(trouble: string): void {
    if (trouble === this.trouble) return;
    this.trouble = trouble;
    if (!this.panel.hidden) this.render();
  }

  async refresh(): Promise<void> {
    this.list = await cards().catch(() => []);
    if (!this.panel.hidden) this.render();
  }

  private async click(e: MouseEvent): Promise<void> {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button');
    if (!b) return;
    const id = b.dataset.id ?? '';
    if (b.classList.contains('close')) this.panel.hidden = true;
    else if (b.dataset.start) {
      this.panel.hidden = true;
      this.onStart?.(STARTS.find((s) => s.id === b.dataset.start)!);
    } else if (b.dataset.do === 'new') {
      this.panel.hidden = true;
      this.onNew?.();
    } else if (b.dataset.do === 'trials') {
      this.panel.hidden = true;
      this.onTrials?.();
    } else if (b.dataset.do === 'open') this.panel.querySelector<HTMLInputElement>('input[type=file]')?.click();
    else if (b.dataset.do === 'resume') {
      this.panel.hidden = true;
      if (id !== this.current) this.onResume?.(id);
    } else if (b.dataset.do === 'file') await this.download(id);
    else if (b.dataset.do === 'drop') {
      if (this.leaving !== id) this.leaving = id;
      else {
        this.leaving = '';
        await remove(id).catch(() => this.say("Cette planète n'a pas pu être effacée."));
        await this.refresh();
      }
      this.render();
    }
  }

  private async download(id: string): Promise<void> {
    const card = this.list.find((c) => c.id === id);
    if (!card) return;
    try {
      const url = URL.createObjectURL(new Blob([(await take(id)) as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `monde-${card.seed}-an-${yearOf(card.tick)}.planete`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      this.say("Le fichier n'a pas pu être préparé.");
    }
  }

  private async pick(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file) return;
    this.panel.hidden = true;
    this.onFile?.(new Uint8Array(await file.arrayBuffer()));
  }

  private render(): void {
    const top = this.panel.scrollTop;
    const row = (c: Card) => {
      const here = c.id === this.current;
      const name = `Monde n°${c.seed}`;
      return `<li${here ? ' class="here"' : ''}>
        <button class="go" data-do="resume" data-id="${c.id}">
          <b>${name}, an ${yearOf(c.tick)}</b>
          <span>${line(c)}</span>
          <span>${here ? 'En cours' : `Quittée ${since(Date.now() - c.seen)}`}</span>
        </button>
        <button class="small" data-do="file" data-id="${c.id}" aria-label="Garder ${name} dans un fichier" title="Garder dans un fichier">${icon('download', 18)}</button>
        ${here ? '' : `<button class="small${this.leaving === c.id ? ' sure' : ''}" data-do="drop" data-id="${c.id}" aria-label="Effacer ${name}" title="Effacer">${this.leaving === c.id ? 'Effacer ?' : icon('trash', 18)}</button>`}
      </li>`;
    };
    this.panel.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Planètes</h2>
      <button class="start" data-do="new">${icon('globe', 18)}Nouvelle planète</button>
      ${[this.note, this.trouble].map((n) => (n ? `<p class="note">${n}</p>` : '')).join('')}
      <ul>${this.list.map(row).join('')}</ul>
      <h3>Déjà vécues</h3>
      <div class="starts">${startRows()}</div>
      <h3>Un autre jeu</h3>
      <div class="starts">${conquestLink()}</div>
      <button class="open" data-do="trials">${icon('trophy', 18)}Tenter un défi</button>
      <p class="sub">Chaque planète se garde toute seule sur cet appareil, et reprend où elle en était. Il y a de la place pour ${SHELF} : ensuite, la plus jeune s'efface. Un fichier permet d'en garder une pour toujours ou de l'emporter sur un autre appareil.</p>
      <button class="open" data-do="open">${icon('folder-open', 18)}Ouvrir un fichier</button><input type="file" hidden>`;
    this.panel.scrollTop = top;
  }
}
