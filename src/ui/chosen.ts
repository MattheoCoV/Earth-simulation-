import type { TribeView } from '../agents/people';
import { TICKS_PER_YEAR, tickToDate } from '../core/time';
import { ADVICES, ADVICE_COST, type ChosenView, type GoalView } from '../society/chosen';
import { ADVICE_IDS, type AdviceId } from '../society/wishes';
import { escapeHtml } from './chronicle';
import { icon } from './icons';

const yearOf = (tick: number) => tickToDate(tick).year;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n > 1 ? more : one}`;
const first = (n: number) => (n === 1 ? '1<sup>er</sup>' : `${n}<sup>e</sup>`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « au gouvernement », « à la cheffe Oum ». */
const to = (who: string) => (who.startsWith('le ') ? `au ${who.slice(3)}` : `à ${who}`);
/** « encore 12 ans », « encore quelques mois ». */
const left = (until: number, now: number) => {
  const y = Math.ceil((until - now) / TICKS_PER_YEAR);
  return until - now < TICKS_PER_YEAR ? 'encore quelques mois' : `encore ${many(y, 'an')}`;
};
/** Ce que l'on peut attendre de lui, en un mot. */
const moodWord = (v: number) => (v >= 0.68 ? 'volontiers' : v >= 0.42 ? 'peut-être' : 'sûrement pas');

/**
 * Votre peuple : l'onglet du carnet où l'on choisit pour qui l'on espère, ce que l'on espère, et ce que l'on souffle à celui qui le mène.
 * Une étiquette au-dessus de la carte dit où il en est.
 */
export class ChosenPanel {
  view: ChosenView | null = null;
  private tribes: TribeView[] = [];
  private tick = 0;
  private breath = 0;
  private shown = '';
  /** On relit la liste des peuples pour en choisir un autre. */
  private picking = false;
  onChoose: ((tribe: number) => void) | null = null;
  onAim: ((k: number) => void) | null = null;
  onWhisper: ((id: AdviceId) => void) | null = null;
  onOpen: (() => void) | null = null;
  /** Une ambition vient de finir, bien ou mal. */
  onDone: ((title: string, won: boolean, breath: number, name: string) => void) | null = null;

  constructor(private readonly chip: HTMLElement) {
    chip.addEventListener('click', () => this.onOpen?.());
  }

  /** L'état reçu de la planète. Vrai si l'onglet mérite d'être redessiné. */
  update(v: ChosenView | null | undefined, tribes: TribeView[], tick: number, breath: number, start: boolean): boolean {
    const was = this.view, spent = breath !== this.breath;
    this.tribes = tribes;
    this.tick = tick;
    this.breath = breath;
    if (start) (this.picking = false), (this.view = null);
    if (v !== undefined) {
      this.view = v;
      const end = v?.done[v.done.length - 1];
      if (v && end && !start && was?.goal && was.tribe === v.tribe && end.tick > (was.done[was.done.length - 1]?.tick ?? -1)) this.onDone?.(end.title, end.won, was.goal.breath, this.nameOf(v.tribe));
    }
    this.draw();
    return v !== undefined || spent;
  }

  private nameOf = (id: number) => {
    const t = this.tribes[id];
    return t ? t.city || t.name : '';
  };
  private mark = (id: number) => `<span class="mark" style="background:rgb(${this.tribes[id]?.color.join(',') ?? '0,0,0'})"></span>`;

  private draw(): void {
    const v = this.view, g = v?.goal;
    const line = !v ? '' : v.gone ? (v.into >= 0 ? `Ses gens vivent à ${escapeHtml(this.nameOf(v.into))}` : 'Il n’en reste que des souvenirs') : g ? g.id === 'bouches' ? cap(g.line) : `${g.title}${g.line ? `, ${g.line}` : ''}` : 'Une ambition à choisir';
    const html = v ? `${icon(g?.icon ?? 'flag', 20)}<span><b>${this.mark(v.tribe)}${escapeHtml(this.nameOf(v.tribe))}</b>${line}${g ? `<i class="way"><i style="width:${Math.round(g.part * 100)}%"></i></i>` : ''}</span>` : '';
    if (html === this.shown) return;
    this.shown = html;
    this.chip.hidden = !v;
    this.chip.innerHTML = html;
  }

  click(t: HTMLElement): boolean {
    const own = t.closest<HTMLElement>('[data-own]'), aim = t.closest<HTMLElement>('[data-aim]'), say = t.closest<HTMLElement>('[data-say]');
    if (own) {
      this.picking = false;
      this.onChoose?.(Number(own.dataset.own));
    } else if (t.closest('[data-other]')) this.picking = !this.picking;
    else if (aim) this.onAim?.(Number(aim.dataset.aim));
    else if (say) this.onWhisper?.(say.dataset.say as AdviceId);
    else return false;
    return true;
  }

  render(): string {
    const v = this.view;
    if (!v || this.picking) return this.list();
    const name = escapeHtml(this.nameOf(v.tribe));
    const head = `<p class="mine">${this.mark(v.tribe)}<b>${name}</b><span>Votre peuple depuis l’an ${yearOf(v.since)}</span></p>`;
    if (v.gone)
      return `${head}<p>${v.into >= 0 ? `Ce n’est plus un peuple à part. Ses familles vivent à ${escapeHtml(this.nameOf(v.into))}, où l’on reconnaît encore leur accent.` : 'Ce peuple s’est éteint. Personne n’a rien fait de mal, et il n’en reste que ce que raconte la chronique.'}</p>
        ${v.into >= 0 ? `<button class="try" data-own="${v.into}">Continuer avec ${escapeHtml(this.nameOf(v.into))}</button> ` : ''}<button class="${v.into >= 0 ? 'quit' : 'try'}" data-other>Choisir un autre peuple</button>${this.past(v)}`;
    return `${head}
      <ul class="ranks">${v.ranks.map((r) => `<li${r.at === 1 ? ' class="first"' : ''}><b>${first(r.at)}</b>${r.name}</li>`).join('')}</ul>
      <h3>Son ambition${v.goal ? `<span>${left(v.goal.until, this.tick)}</span>` : ''}</h3>
      ${v.goal ? this.goal(v.goal) : this.offers(v.offers)}
      <h3>Souffler une idée</h3>
      ${this.advices(v)}
      ${this.past(v)}
      <button class="quit" data-other>Changer de peuple</button>`;
  }

  private goal(g: GoalView): string {
    return `<div class="goal">${icon(g.icon, 22)}<div><b>${g.title}</b><p>${g.about}</p>${g.line ? `<span class="bar"><i style="width:${Math.round(g.part * 100)}%"></i></span><p class="line">${cap(g.line)}</p>` : ''}<p class="foot"><span>${many(g.breath, 'souffle')} si l’on y arrive</span><button class="plain" data-aim="-1">Renoncer</button></p></div></div>`;
  }

  private offers(list: GoalView[]): string {
    if (!list.length) return '<p class="sub">Rien ne lui vient pour l’instant. Laissez passer quelques jours.</p>';
    return `<ul class="offers">${list.map((g, k) => `<li><button data-aim="${k}">${icon(g.icon, 22)}<span><b>${g.title}</b><span>${g.about}</span><i>${g.line ? `${cap(g.line)} · ` : ''}${many(g.years, 'an')} · ${many(g.breath, 'souffle')}</i></span></button></li>`).join('')}</ul>`;
  }

  private advices(v: ChosenView): string {
    const wait = v.next - this.tick, poor = this.breath < ADVICE_COST, still = wait > 0 || poor;
    const note = v.said ? `<p class="said">${v.said}</p>` : '';
    const state = wait > 0 ? `On pourra lui parler de nouveau dans ${wait < TICKS_PER_YEAR ? 'quelques mois' : many(Math.ceil(wait / TICKS_PER_YEAR), 'an')}.` : poor ? `Il faut ${ADVICE_COST} souffles pour se faire entendre.` : `${ADVICE_COST} souffles, un seul si l’idée ne prend pas.`;
    return `<p class="sub">La nuit, on peut parler ${escapeHtml(to(v.leader).replace("'", '’'))}. Au matin, on y croit comme à une idée à soi, ou l’on a tout oublié. ${state}</p>${note}
      <ul class="advices">${ADVICE_IDS.map((id) => {
        const d = ADVICES[id], m = v.moods[id], on = v.advice === id;
        return `<li class="${on ? 'on' : ''}"><button data-say="${id}"${still || on ? ' disabled' : ''}>${icon(d.icon, 20)}<span><b>${d.name}</b><span>${d.gives}</span><i>${on ? `Suivi, ${left(v.until, this.tick)}` : `${cap(moodWord(m.v))} : ${v.pronoun} ${m.why}`}</i></span></button></li>`;
      }).join('')}</ul>`;
  }

  private past(v: ChosenView): string {
    if (!v.done.length) return '';
    const won = v.done.filter((d) => d.won).length;
    return `<h3>Ce qu’il a voulu<span>${won}/${v.done.length}</span></h3><ul class="past">${[...v.done].reverse().map((d) => `<li class="${d.won ? 'won' : ''}">${icon(d.won ? 'check' : 'x', 16)}<span>${d.title}</span><time>An ${yearOf(d.tick)}</time></li>`).join('')}</ul>`;
  }

  private list(): string {
    const all = this.tribes.filter((t) => t.population > 0).sort((a, b) => b.population - a.population), now = this.view?.tribe ?? -1;
    return `<p class="sub">Choisissez pour qui vous espérez. Vous ne lui donnerez aucun ordre : vous aurez une ambition pour lui, et parfois une idée à souffler à celui qui le mène. Le reste lui appartient.</p>
      <ul class="folks">${all.map((t) => `<li><button data-own="${t.id}"${t.id === now ? ' aria-pressed="true"' : ''}>${this.mark(t.id)}<b>${escapeHtml(t.city || t.name)}</b><span>${many(t.population, 'habitant')}</span></button></li>`).join('')}</ul>
      ${now >= 0 ? `<p class="foot"><button class="quit" data-other>Garder ${escapeHtml(this.nameOf(now))}</button><button class="plain" data-own="-1">N’en suivre aucun</button></p>` : ''}`;
  }
}
