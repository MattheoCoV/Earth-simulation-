import { shortName } from '../events/nations';
import type { PeopleView } from '../agents/people';
import type { BattleView } from '../society/war';
import { escapeHtml } from './chronicle';
import { icon } from './icons';

const WHERE: Record<BattleView['kind'], string> = { plaine: 'Bataille', assaut: 'Assaut du rempart', secours: 'Les secours arrivent', mer: 'Bataille en mer' };

/** Le bandeau d'une bataille en cours : qui se bat, à combien, et un bouton pour y aller. */
export class BattleBanner {
  onWatch: ((b: BattleView) => void) | null = null;
  onSkip: (() => void) | null = null;
  onNever: (() => void) | null = null;
  private battle: BattleView | null = null;
  private html = '';
  private readonly text: HTMLElement;
  private readonly go: HTMLElement;
  private readonly never: HTMLElement;
  /** Batailles que l'on a fermées : on n'en reparle plus. */
  private readonly closed = new Set<number>();

  constructor(private readonly el: HTMLElement) {
    // Les boutons ne sont jamais redessinés : un clic se perdrait pendant que les chiffres changent.
    el.innerHTML = `${icon('swords', 20)}<p></p>
      <button class="go" data-battle="watch">${icon('eye', 16)}Regarder</button>
      <button class="shut" data-battle="skip" aria-label="Fermer" title="Reprendre">${icon('x', 18)}</button>
      <button class="never" data-battle="never">Ne plus ralentir pour les batailles</button>`;
    this.text = el.querySelector('p')!;
    this.go = el.querySelector('.go')!;
    this.never = el.querySelector('.never')!;
    el.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>('[data-battle]')?.dataset.battle;
      if (!act || !this.battle) return;
      if (act === 'watch') return this.onWatch?.(this.battle);
      this.closed.add(this.battle.id);
      (act === 'never' ? this.onNever : this.onSkip)?.();
      this.hide();
    });
  }

  /**
   * @param id la bataille pour laquelle le temps ralentit (-1 : aucune) ;
   * @param slow vrai si le jeu va de toute façon assez lentement pour voir les gens se battre.
   */
  update(v: PeopleView, id: number, watching: boolean, slow: boolean): void {
    const b = v.battles.find((x) => x.id === id) ?? (slow ? v.battles.find((x) => x.end < 0) : undefined);
    if (!b || this.closed.has(b.id)) return this.hide();
    this.battle = b;
    const name = (t: number) => {
      const o = v.tribes[t];
      return `<b><span class="mark" style="background:rgb(${o.color.join(',')})"></span>${escapeHtml(shortName(o))}</b>`;
    };
    const dead = b.dead[0] + b.dead[1];
    const s = dead > 1 ? 's' : '', toll = b.kind === 'mer' ? `${dead} navire${s} coulé${s}` : `${dead} mort${s}`;
    const state = b.end < 0 ? `${b.men[0] - b.dead[0]} contre ${b.men[1] - b.dead[1]}${b.kind === 'mer' ? ' navires' : ''}` : `${b.won ? 'Les assaillants l’emportent' : 'Les défenseurs l’emportent'}, ${toll}`;
    const html = `<span class="what">${WHERE[b.kind]}</span>${name(b.a)} contre ${name(b.b)}<span class="score">${state}</span>`;
    if (html !== this.html) this.text.innerHTML = this.html = html;
    this.go.hidden = watching;
    this.never.hidden = id < 0 || watching;
    this.el.hidden = false;
  }

  private hide(): void {
    this.battle = null;
    this.el.hidden = true;
  }

  clear(): void {
    this.closed.clear();
    this.hide();
  }
}
