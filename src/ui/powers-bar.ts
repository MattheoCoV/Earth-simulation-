import { BREATH_MAX } from '../society/deeds';
import { POWER, POWERS, type PowerId, type PowerResult } from '../society/powers';
import { icon } from './icons';

/**
 * Les gestes sur la nature : on en choisit un, puis on touche l'endroit.
 * La barre reste ouverte tant qu'on veut continuer.
 */
export class PowersBar {
  chosen: PowerId | null = null;
  private breath = -1;
  private noteTimer = 0;
  onChange: (() => void) | null = null;

  constructor(
    private readonly el: HTMLElement,
    private readonly button: HTMLButtonElement,
  ) {
    el.innerHTML = `<div class="powers-head"><span class="breath" title="Le souffle : chaque page du carnet en donne, et chaque dizaine d’années aussi">${icon('wind', 18)}<span class="dots"></span><b></b></span><p role="status"></p><button class="shut" aria-label="Fermer">${icon('x', 18)}</button></div>
      <div class="cards">${POWERS.map((p) => `<button data-power="${p.id}" class="${p.tone}" aria-pressed="false" title="${p.about}">${icon(p.icon, 22)}<span>${p.name}</span><i>${p.cost}</i></button>`).join('')}</div>`;
    button.addEventListener('click', () => this.toggle());
    el.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.shut')) return this.toggle(false);
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-power]')?.dataset.power as PowerId | undefined;
      if (id) this.choose(this.chosen === id ? null : id);
    });
    this.say('');
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  toggle(open = !this.open): void {
    this.el.hidden = !open;
    this.button.classList.toggle('active', open);
    this.button.setAttribute('aria-expanded', String(open));
    if (!open) this.choose(null);
  }

  choose(id: PowerId | null): void {
    this.chosen = id;
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-power]')) b.setAttribute('aria-pressed', String(b.dataset.power === id));
    document.body.classList.toggle('aiming', !!id);
    this.say('');
    this.onChange?.();
  }

  update(breath: number): void {
    if (breath === this.breath) return;
    this.breath = breath;
    this.el.querySelector('.dots')!.innerHTML = Array.from({ length: BREATH_MAX }, (_, k) => `<i class="${k < breath ? 'on' : ''}"></i>`).join('');
    this.el.querySelector('.breath b')!.textContent = String(breath);
    for (const b of this.el.querySelectorAll<HTMLElement>('[data-power]')) b.classList.toggle('poor', POWER.get(b.dataset.power as PowerId)!.cost > breath);
    const badge = this.button.querySelector('.badge');
    if (badge) badge.textContent = String(breath);
  }

  /** Ce que vient de faire un geste, quelques secondes. */
  result(r: PowerResult): void {
    this.say(r.text, r.ok ? 'good' : 'bad');
    clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => this.say(''), 5000);
  }

  private say(text: string, tone = ''): void {
    const p = this.el.querySelector('p')!;
    p.className = tone;
    p.textContent = text || (this.chosen ? `${POWER.get(this.chosen)!.about} Touchez l’endroit sur la carte.` : 'Choisissez un geste, puis l’endroit. Personne n’obéit : chaque tribu réagit à sa façon.');
  }
}
