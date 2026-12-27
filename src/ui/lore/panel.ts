import type { PeopleView, TribeView } from '../../agents/people';
import { EDIFICES } from '../../modern/edifices';
import type { EdificeId } from '../../modern/ids';
import { drawBuilding } from '../../render/building-sprites';
import { tribePalette } from '../../render/materials';
import { Biome } from '../../world/biomes';
import { escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { knowing } from './model';
import { economyPage, legend, peoplesPage, PERIODS, SHELVES, shelfPage, timelinePage, treeHome, treePage, type Column, type Period, type Shelf } from './pages';
import { powersPage } from './powers';
import { sheet, type Lore } from './sheets';
import { warsPage } from './wars';
import { figuresPage } from '../figures';

type Tab = 'arbre' | 'fiches' | 'economie' | 'peuples' | 'puissances' | 'guerres' | 'figures' | 'frise';
const TABS: [Tab, string][] = [['arbre', 'Arbre'], ['fiches', 'Encyclopédie'], ['economie', 'Économie'], ['peuples', 'Peuples'], ['puissances', 'Puissances'], ['guerres', 'Guerres'], ['figures', 'Figures'], ['frise', 'Frise']];

/**
 * Le panneau « Savoirs » : ce que les peuples savent, fabriquent et bâtissent, et ce qui les distingue.
 * Il ne redessine que ce qui a changé, et jamais sous un doigt posé : un bouton remplacé perd son clic.
 */
export class LorePanel {
  private v: PeopleView | null = null;
  private tick = 0;
  private tab: Tab = 'arbre';
  /** La tribu choisie (-1 : la plus avancée). */
  private who = -1;
  private open = '';
  private back: string[] = [];
  private shelf: Shelf = 'batiments';
  private sort: Column = 'pop';
  private period: Period = 'tout';
  private pressing = false;
  private drawnAt = 0;
  private shown = { head: '', body: '', side: '' };
  private homed = false;
  /** Aller voir une tribu sur la carte. */
  onPick: ((tribe: number) => void) | null = null;
  /** Aller voir quelqu'un sur la carte. */
  onPerson: ((who: number) => void) | null = null;
  /** Le peuple que l'on a choisi (-1 : aucun) : ses figures passent devant. */
  own = -1;

  constructor(private readonly panel: HTMLElement) {
    panel.innerHTML = '<div class="head"></div><div class="page"><div class="body" data-keep="body"></div><aside class="sheet" data-keep="sheet" hidden></aside></div>';
    panel.addEventListener('click', (e) => this.click(e));
    panel.addEventListener('change', (e) => {
      const s = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-who]');
      if (s) (this.who = Number(s.value)), (this.homed = false), this.render();
    });
    panel.addEventListener('pointerdown', (e) => {
      this.pressing = true;
      this.grab(e);
    });
    const release = () => setTimeout(() => (this.pressing = false), 0);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('resize', () => !panel.hidden && this.render());
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || panel.hidden) return;
      if (this.open) this.show('');
      else panel.hidden = true;
    });
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) (this.homed = false), this.render();
  }
  /** Ouvrir sur une tribu, depuis sa fiche. */
  openOn(tribe: number, tab: Tab = 'economie', key = ''): void {
    this.who = tribe;
    this.tab = tab;
    this.open = key;
    this.homed = false;
    this.panel.hidden = false;
    this.render();
  }
  /** La page des grandes figures, ouverte sur l'une d'elles. */
  openFigure(who: number): void {
    this.openOn(this.who, 'figures');
    const li = this.panel.querySelector<HTMLElement>(`#figure-${who}`);
    if (!li) return;
    li.classList.add('found');
    li.scrollIntoView({ block: 'center' });
  }
  clear(): void {
    this.v = null;
    this.who = -1;
    this.open = '';
    this.back = [];
    this.homed = false;
  }

  /** Reçoit l'état de la planète, plusieurs fois par seconde : on ne redessine qu'une fois par seconde et demie. */
  update(v: PeopleView, tick: number): void {
    this.v = v;
    this.tick = tick;
    if (!this.panel.hidden && !this.pressing && !this.panel.querySelector('select:focus') && performance.now() - this.drawnAt > 1500) this.render();
  }

  private get small(): boolean {
    return window.innerWidth <= 720;
  }
  private lore(): Lore | null {
    const v = this.v;
    if (!v) return null;
    const alive = v.tribes.filter((t) => t.population > 0), t = (this.who >= 0 && v.tribes[this.who]?.population > 0 ? v.tribes[this.who] : null) ?? lead(alive);
    return t ? { v, tick: this.tick, t } : null;
  }

  private show(key: string, keep = true): void {
    if (key && this.open && keep && key !== this.open) this.back.push(this.open);
    if (!key) this.back = [];
    this.open = key;
    // Une fiche de bâtiment ou de métier s'ouvre dans l'encyclopédie, une technique dans l'arbre ; ailleurs, elle s'ouvre à côté.
    if (this.tab === 'fiches' && (key[0] === 'b' || key[0] === 'm' || key[0] === 'x')) this.shelf = key[0] === 'b' ? 'batiments' : key[0] === 'm' ? 'metiers' : 'matieres';
    this.render();
    if (key) this.panel.querySelector('.sheet')!.scrollTop = 0;
    if (key && this.tab === 'arbre') this.reveal();
  }

  private click(e: MouseEvent): void {
    const at = (sel: string) => (e.target as HTMLElement).closest<HTMLElement>(sel);
    if (at('.close')) return void (this.panel.hidden = true);
    if (at('.shut')) return this.show('');
    if (at('.back')) {
      const was = this.back.pop() ?? '';
      return this.show(was, false);
    }
    const tab = at('[data-tab]')?.dataset.tab as Tab | undefined;
    if (tab) {
      this.tab = tab;
      this.open = '';
      this.back = [];
      this.homed = false;
      this.render();
      this.panel.querySelector('.body')!.scrollTop = 0;
      return;
    }
    const shelf = at('[data-shelf]')?.dataset.shelf as Shelf | undefined;
    if (shelf) return (this.shelf = shelf), (this.open = ''), (this.back = []), this.render();
    const period = at('[data-period]')?.dataset.period as Period | undefined;
    if (period) return (this.period = period), this.render();
    const sort = at('[data-sort]')?.dataset.sort as Column | undefined;
    if (sort) return (this.sort = sort), this.render();
    const key = at('[data-open]')?.dataset.open;
    if (key) return this.show(key === this.open ? '' : key);
    const person = at('[data-person]')?.dataset.person;
    if (person) {
      this.panel.hidden = true;
      return this.onPerson?.(Number(person));
    }
    const tribe = at('[data-tribe]')?.dataset.tribe;
    if (tribe) {
      this.panel.hidden = true;
      this.onPick?.(Number(tribe));
    }
  }

  /** Amène la case choisie sous les yeux, quand un renvoi mène à l'autre bout de l'arbre. */
  private reveal(): void {
    const tree = this.panel.querySelector<HTMLElement>('.tree'), node = tree?.querySelector<HTMLElement>('.node.open');
    if (!tree || !node) return;
    // Sur un téléphone, la fiche couvre le bas de l'arbre.
    const tall = this.small ? tree.clientHeight * 0.38 : tree.clientHeight, x = node.offsetLeft, y = node.offsetTop, w = node.offsetWidth, h = node.offsetHeight;
    const left = x < tree.scrollLeft + 20 || x + w > tree.scrollLeft + tree.clientWidth - 20 ? x - (tree.clientWidth - w) / 2 : tree.scrollLeft;
    const top = y < tree.scrollTop + 40 || y + h > tree.scrollTop + tall - 10 ? y - (tall - h) / 2 : tree.scrollTop;
    if (left !== tree.scrollLeft || top !== tree.scrollTop) tree.scrollTo({ left, top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /** À la souris, on tire l'arbre comme une carte. (Au doigt, le navigateur le fait déjà.) */
  private grab(e: PointerEvent): void {
    const tree = (e.target as HTMLElement).closest<HTMLElement>('.tree');
    if (!tree || e.pointerType !== 'mouse' || e.button !== 0) return;
    const from = { x: e.clientX, y: e.clientY, l: tree.scrollLeft, t: tree.scrollTop };
    let far = false;
    const move = (m: PointerEvent) => {
      const dx = m.clientX - from.x, dy = m.clientY - from.y;
      if (!far && Math.hypot(dx, dy) < 5) return;
      far = true;
      tree.classList.add('drag');
      tree.scrollLeft = from.l - dx;
      tree.scrollTop = from.t - dy;
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      tree.classList.remove('drag');
      // Un arbre que l'on vient de tirer n'ouvre pas la case sous la souris.
      if (far) window.addEventListener('click', (c) => (c.stopPropagation(), c.preventDefault()), { capture: true, once: true });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  private render(): void {
    this.drawnAt = performance.now();
    const l = this.lore();
    const seg = (data: string, list: [string, string][], now: string, label: string) => `<div class="seg" role="group" aria-label="${label}">${list.map(([k, w]) => `<button data-${data}="${k}" aria-pressed="${k === now}">${w}</button>`).join('')}</div>`;
    const alive = this.v?.tribes.filter((t) => t.population > 0) ?? [];
    const pick = l && this.tab !== 'peuples' && this.tab !== 'puissances' && this.tab !== 'guerres' && this.tab !== 'figures' && this.tab !== 'frise'
      ? `<label class="who"><span class="sw" style="--c:rgb(${l.t.color.join(',')})"></span><select data-who aria-label="Quel peuple regarder">${[...alive].sort((a, b) => b.population - a.population).map((t) => `<option value="${t.id}"${t.id === l.t.id ? ' selected' : ''}>${escapeHtml(t.city || t.name)}, ${t.population} hab.</option>`).join('')}</select></label>` : '';
    const more = this.tab === 'fiches' ? seg('shelf', SHELVES, this.shelf, 'Rayon') : this.tab === 'frise' ? seg('period', PERIODS, this.period, 'Quoi montrer') : this.tab === 'arbre' ? legend : '';
    this.put('head', `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Savoirs</h2><div class="tools">${seg('tab', TABS, this.tab, 'Page')}${pick}${more}</div>`);
    if (!l) return this.put('body', '<p class="sub">Personne n’est encore né ici.</p>'), this.put('side', '');
    const body =
      this.tab === 'arbre' ? treePage(l, this.open, this.small)
      : this.tab === 'fiches' ? shelfPage(l, this.shelf, this.open)
      : this.tab === 'economie' ? economyPage(l)
      : this.tab === 'peuples' ? peoplesPage(l, this.sort)
      : this.tab === 'puissances' ? powersPage(l)
      : this.tab === 'guerres' ? warsPage(l)
      : this.tab === 'figures' ? figuresPage(l.v.figures, l.v.tribes, this.own)
      : timelinePage(l, this.period);
    this.panel.querySelector('.body')!.classList.toggle('flat', this.tab === 'arbre');
    this.put('body', body);
    this.put('side', this.open ? `<div class="bar-top">${this.back.length ? `<button class="back">${icon('arrow-left', 18)}Retour</button>` : '<span></span>'}<button class="shut" aria-label="Fermer la fiche">${icon('x', 18)}</button></div>${sheet(l, this.open)}` : '');
    if (this.tab === 'arbre' && !this.homed) {
      const tree = this.panel.querySelector<HTMLElement>('.tree')!;
      tree.scrollLeft = treeHome(l.t, this.small, tree.clientWidth);
      this.homed = true;
    }
    this.draw(l);
  }

  /** Remplace un morceau du panneau, seulement s'il a changé, sans perdre l'endroit où l'on était. */
  private put(part: 'head' | 'body' | 'side', html: string): void {
    const el = this.panel.querySelector<HTMLElement>(part === 'side' ? '.sheet' : `.${part}`)!;
    if (part === 'side') el.hidden = !html;
    if (this.shown[part] === html) return;
    this.shown[part] = html;
    const kept = [el, ...el.querySelectorAll<HTMLElement>('[data-keep]')].map((x) => [x.dataset.keep, x.scrollLeft, x.scrollTop] as const);
    el.innerHTML = html;
    for (const [k, left, top] of kept) {
      const now = k === el.dataset.keep ? el : el.querySelector<HTMLElement>(`[data-keep="${k}"]`);
      if (now) (now.scrollLeft = left), (now.scrollTop = top);
    }
    // Sur un téléphone, les pages ne tiennent pas toutes sur une ligne : celle que l'on lit reste en vue.
    const on = part === 'head' && el.querySelector<HTMLElement>('[data-tab][aria-pressed="true"]'), row = on && on.parentElement;
    if (on && row) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2;
  }

  /** Les bâtiments, dessinés comme sur la carte, à la façon du peuple choisi (ou de celui de `data-of`). */
  private draw(l: Lore): void {
    for (const c of this.panel.querySelectorAll<HTMLCanvasElement>('canvas[data-draw]')) {
      const t = l.v.tribes[Number(c.dataset.of)] ?? l.t;
      if (c.dataset.done === String(t.id)) continue;
      c.dataset.done = String(t.id);
      const ctx = c.getContext('2d')!, id = c.dataset.draw as EdificeId;
      ctx.clearRect(0, 0, c.width, c.height);
      // Une merveille monte bien plus haut qu'une usine : on recule pour la voir entière.
      const size = EDIFICES[id].wonder ? Math.min(c.width * 0.42, c.height * 0.45) : Math.min(c.width * 0.5, c.height * 0.72) * Math.min(1, 0.75 + EDIFICES[id].wide * 0.35);
      drawBuilding(ctx, t.culture, id, tribePalette({ culture: t.culture, color: t.color }, Biome.Grassland, true), c.width / 2, c.height * 0.74, size, 0.35, 1);
    }
  }
}

const lead = (list: TribeView[]) => list.reduce<TribeView | null>((a, b) => (!a || knowing(b) > knowing(a) || (knowing(b) === knowing(a) && b.population > a.population) ? b : a), null);
