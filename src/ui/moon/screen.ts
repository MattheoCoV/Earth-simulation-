import type { TribeView } from '../../agents/people';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../../core/time';
import { GROUNDS, MODULES, ROLES, type MoonBaseView, type MoonView } from '../../moon/view';
import type { ModuleId } from '../../moon/modules';
import type { MoonScene, Shown } from '../../render3d/moon/scene';
import type { City } from '../../render3d/moon/sky';
import type { Look, Quality } from '../../render3d/view3d';
import { dateLabel, escapeHtml } from '../chronicle';
import { icon } from '../icons';

/** Ce dont la vue a besoin, et que seule la page connaît. */
export interface MoonHost {
  /** La planète, vue du ciel, et ses villes : c'est elle que l'on voit briller là-haut. */
  planet(): { map: HTMLCanvasElement | null; cities: City[] };
  look(): { look: Look; quality: Quality };
  webgl: boolean;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const nice = (s: string) => escapeHtml(s).replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const NOTE: Record<string, string> = { pose: 'rocket', bati: 'hammer', scene: 'moon', ne: 'heart', mort: 'flower-2', secours: 'handshake', ferme: 'x', rouvre: 'rotate-ccw', traite: 'handshake', mairie: 'landmark' };
/** Le jour et la nuit de la Lune, comme on les montre (voir scene.ts). */
const isDay = (tick: number) => (tick % 709) / 709 < 0.7;

/** La Lune, en grand : la base en relief, et sa fiche. */
export class MoonScreen {
  onPerson: ((who: number) => void) | null = null;
  onTown: ((tribe: number) => void) | null = null;
  onToggle: ((open: boolean) => void) | null = null;
  private view: MoonView | null = null;
  private tribes: TribeView[] = [];
  private tick = 0;
  private at = -1;
  private scene: MoonScene | null = null;
  private loading = false;
  private part: ModuleId | '' = '';
  private person = -1;
  private html = '';
  private readonly stage: HTMLElement;
  private readonly card: HTMLElement;
  private readonly head: HTMLElement;
  private readonly tag: HTMLElement;

  constructor(private readonly el: HTMLElement, private readonly button: HTMLButtonElement, private readonly host: MoonHost) {
    el.innerHTML = `<div class="stage"><span class="who" hidden></span></div>
      <header><button class="back">${icon('arrow-left', 19)}<span>Revenir sur Terre</span></button><p class="when"></p></header>
      <div class="sheet"></div>`;
    this.stage = el.querySelector('.stage')!;
    this.card = el.querySelector('.sheet')!;
    this.head = el.querySelector('.when')!;
    this.tag = el.querySelector('.who')!;
    button.addEventListener('click', () => this.open());
    el.querySelector('.back')!.addEventListener('click', () => this.close());
    this.card.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-base], [data-part], [data-person], [data-town], [data-step]');
      if (!b) return;
      if (b.dataset.base) this.go(Number(b.dataset.base));
      else if (b.dataset.step) this.step(Number(b.dataset.step));
      else if (b.dataset.part) (this.part = this.part === b.dataset.part ? '' : (b.dataset.part as ModuleId)), this.render();
      else if (b.dataset.town) this.close(), this.onTown?.(Number(b.dataset.town));
      else if (b.dataset.person) this.look(Number(b.dataset.person));
    });
    this.gestures();
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }
  get visible(): MoonView | null {
    return this.view;
  }
  /** La base où vit cette personne (-1 : elle n'est pas là-haut). */
  baseOf(who: number): number {
    return this.view?.bases.find((b) => b.crew.some((c) => c.who === who))?.id ?? -1;
  }

  open(base = -1, who = -1): void {
    if (!this.view) return;
    const list = this.view.bases;
    if (base >= 0) this.at = base;
    if (!list.some((b) => b.id === this.at)) this.at = (list.find((b) => b.closed < 0) ?? list[0])?.id ?? -1;
    this.person = who;
    const was = this.isOpen;
    this.el.hidden = false;
    this.html = '';
    this.render();
    if (!was) this.onToggle?.(true);
    void this.load();
  }
  close(): void {
    if (!this.isOpen) return;
    this.el.hidden = true;
    this.part = '';
    this.person = -1;
    this.scene?.dispose();
    this.scene = null;
    this.onToggle?.(false);
  }
  clear(): void {
    this.close();
    this.view = null;
    this.at = -1;
    this.button.hidden = true;
  }

  /** Des nouvelles de là-haut. */
  update(view: MoonView | null, tribes: TribeView[], tick: number): void {
    (this.view = view), (this.tribes = tribes), (this.tick = tick);
    const n = view?.bases.filter((b) => b.closed < 0).length ?? 0;
    this.button.hidden = !view;
    const label = !view ? '' : n ? `La Lune<i>${plural(n, 'base', 'bases')}</i>` : `La Lune<i>${view.bases.length ? 'plus personne' : 'une fusée est en route'}</i>`;
    if (this.button.dataset.label !== label) (this.button.dataset.label = label), (this.button.innerHTML = `${icon('moon', 19)}<span>${label}</span>`);
    if (!this.isOpen) return;
    if (!view) return this.close();
    if (!view.bases.some((b) => b.id === this.at)) this.at = view.bases[0]?.id ?? -1;
    this.render();
    this.show();
  }

  private get base(): MoonBaseView | undefined {
    return this.view?.bases.find((b) => b.id === this.at);
  }
  private go(id: number): void {
    (this.at = id), (this.part = ''), (this.person = -1);
    this.render();
    this.card.scrollTop = 0;
    this.show();
  }
  private step(d: number): void {
    const l = this.view?.bases ?? [], k = l.findIndex((b) => b.id === this.at);
    if (l.length) this.go(l[(k + d + l.length) % l.length].id);
  }
  private look(who: number): void {
    this.person = who;
    this.render();
    this.onPerson?.(who);
  }

  private async load(): Promise<void> {
    if (this.scene || this.loading || !this.host.webgl) return this.show();
    this.loading = true;
    try {
      const { MoonScene } = await import('../../render3d/moon/scene');
      if (this.isOpen) {
        const { map, cities } = this.host.planet(), { look, quality } = this.host.look();
        this.scene = new MoonScene(this.stage, look, quality, map, cities);
        this.resize();
        this.show();
      }
    } catch (e) {
      console.error('La Lune ne se dessine pas en relief :', e);
      this.el.classList.add('plain');
    }
    this.loading = false;
  }
  private show(): void {
    const b = this.base, t = b && this.tribes[b.tribe];
    if (!this.scene || !b || !t || !this.view) return;
    const shown: Shown = { base: b, color: t.color, tradition: t.culture.tradition, seed: this.view.seed, rocket: this.view.rockets.some((r) => r.base === b.id && r.leg === 'pose') };
    this.scene.show(shown);
  }
  resize(): void {
    if (!this.scene) return;
    const r = this.card.getBoundingClientRect(), W = this.stage.clientWidth, H = this.stage.clientHeight, side = r.width < 0.7 * W;
    this.scene.setInset({ left: 0, right: side ? W - r.left : 0, top: 44, bottom: side ? 56 : Math.max(0, H - r.top) });
    this.scene.resize();
  }
  frame(now: number, tick: number, paused: boolean): void {
    if (!this.isOpen || !this.scene) return;
    this.scene.frame(now, tick, !paused);
    const c = this.person >= 0 ? this.base?.crew.find((q) => q.who === this.person) : undefined, at = c && this.scene.whereIs(c.who);
    this.tag.hidden = !at;
    if (!at || !c) return;
    if (this.tag.textContent !== c.name) this.tag.textContent = c.name;
    this.tag.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
  }

  /** Tourner autour, s'approcher, toucher quelqu'un ou un bâtiment. */
  private gestures(): void {
    const s = this.stage, on = new Map<number, [number, number]>();
    let moved = 0, wide = 0;
    const gap = () => {
      const [a, b] = [...on.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    s.addEventListener('pointerdown', (e) => {
      s.setPointerCapture(e.pointerId);
      on.set(e.pointerId, [e.clientX, e.clientY]);
      if (on.size === 1) moved = 0;
      if (on.size === 2) wide = gap();
    });
    s.addEventListener('pointermove', (e) => {
      const was = on.get(e.pointerId);
      if (!was) return;
      on.set(e.pointerId, [e.clientX, e.clientY]);
      moved += Math.abs(e.clientX - was[0]) + Math.abs(e.clientY - was[1]);
      if (on.size === 1) return this.scene?.turnBy(e.clientX - was[0]);
      if (on.size === 2) {
        const now = gap();
        if (wide > 0) this.scene?.zoomBy(now / wide);
        wide = now;
      }
    });
    const up = (e: PointerEvent) => {
      const one = on.size === 1;
      if (!on.delete(e.pointerId) || !one || moved > 9 || e.type !== 'pointerup') return;
      const r = s.getBoundingClientRect(), hit = this.scene?.pick(e.clientX - r.left, e.clientY - r.top);
      if (hit?.kind === 'person') this.look(hit.who);
      else if (hit?.kind === 'module') (this.part = hit.id), (this.person = -1), this.render(), this.card.querySelector('.part')?.scrollIntoView({ block: 'nearest' });
      else if (hit?.kind === 'earth') this.close();
      else if (this.person >= 0 || this.part) (this.person = -1), (this.part = ''), this.render();
    };
    s.addEventListener('pointerup', up);
    s.addEventListener('pointercancel', up);
    s.addEventListener('wheel', (e) => (e.preventDefault(), this.scene?.zoomBy(Math.exp(-e.deltaY * 0.0012))), { passive: false });
    new ResizeObserver(() => this.isOpen && this.resize()).observe(this.stage);
  }

  private render(): void {
    const v = this.view, b = this.base;
    if (!v) return;
    const day = isDay(this.tick), year = 1 + Math.floor(this.tick / TICKS_PER_YEAR), when = `An ${year}, jour ${1 + Math.floor((this.tick % TICKS_PER_YEAR) / TICKS_PER_DAY)} · ${day ? 'c’est le jour, il dure deux semaines' : 'c’est la nuit, elle dure deux semaines'}`;
    if (this.head.textContent !== when) this.head.textContent = when;
    const html = (v.bases.length > 1 ? this.globe(v) : '') + (b ? this.sheet(v, b) : this.waiting(v));
    if (html === this.html) return;
    this.html = html;
    const keep = this.card.scrollTop;
    this.card.innerHTML = html;
    this.card.scrollTop = keep;
  }
  private waiting(v: MoonView): string {
    const r = v.rockets[0], t = r && this.tribes[r.tribe];
    return `<h2>La Lune</h2><p class="sub">Personne n’y habite encore.${r && t ? ` Une fusée de ${nice(t.city || t.name)} est partie avec ${plural(r.who, 'personne', 'personnes')} à bord. Elle se pose ${days(r.lands - this.tick)}.` : ''}</p>`;
  }
  /** La face visible, et une lumière par base. */
  private globe(v: MoonView): string {
    const dots = v.bases.map((b) => {
      const t = this.tribes[b.tribe], on = b.id === this.at;
      return `<g data-base="${b.id}"><circle cx="${(50 + 44 * b.u).toFixed(1)}" cy="${(50 + 44 * b.v).toFixed(1)}" r="9" fill="transparent"/>${on ? `<circle cx="${(50 + 44 * b.u).toFixed(1)}" cy="${(50 + 44 * b.v).toFixed(1)}" r="6.4" fill="none" stroke="#f1e8d8" stroke-width="1.4"/>` : ''}<circle cx="${(50 + 44 * b.u).toFixed(1)}" cy="${(50 + 44 * b.v).toFixed(1)}" r="3.6" fill="${b.closed < 0 ? `rgb(${t?.color.join(',')})` : 'none'}" stroke="#14110d" stroke-width="1.2"/></g>`;
    }).join('');
    const rows = v.bases.map((b) => {
      const t = this.tribes[b.tribe];
      return `<li><button data-base="${b.id}" aria-current="${b.id === this.at}"><span class="mark" style="background:rgb(${t?.color.join(',')})"></span><b>${nice(b.name)}</b><i>${b.closed < 0 ? b.crew.length : 'vide'}</i></button></li>`;
    }).join('');
    return `<div class="bases"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#b9b3a6"/>${SEAS}${dots}</svg><ul>${rows}</ul></div>`;
  }

  private sheet(v: MoonView, b: MoonBaseView): string {
    const t = this.tribes[b.tribe], town = nice(t?.city || t?.name || ''), n = b.crew.length, years = Math.floor((this.tick - b.since) / TICKS_PER_YEAR);
    const age = years < 1 ? 'Ouverte cette année' : `Ouverte depuis ${years > 1 ? `${years} ans` : 'un an'}`, kids = b.crew.filter((c) => c.role === 'enfant').length, stay = b.crew.filter((c) => c.stay && c.role !== 'enfant').length;
    const top = `<h2><span class="mark" style="background:rgb(${t?.color.join(',')})"></span>${nice(b.name)}</h2>
      <p class="sub">Base de <button class="link" data-town="${b.tribe}">${town}</button>, ${nice(b.place)}. ${b.closed >= 0 ? `Fermée ${dateLabel(b.closed).toLowerCase()}. La lampe de l’entrée est restée allumée.` : `${age}.`}</p>`;
    const rocket = v.rockets.find((r) => r.base === b.id), part = this.part ? b.parts.find((x) => x.id === this.part) : undefined;
    const fly = rocket && b.closed < 0 ? `<p class="note">${icon('rocket', 17)}<span>${rocket.leg === 'monte' ? `Une fusée arrive ${days(rocket.lands - this.tick)}${rocket.who ? `, avec ${plural(rocket.who, 'personne', 'personnes')}` : ''}${rocket.cargo ? ` et ${MODULES[rocket.cargo].names[1]} en pièces détachées` : rocket.who ? '' : ', avec des vivres'}.` : rocket.leg === 'pose' ? 'La fusée est posée. On décharge, on s’embrasse, on a trois jours.' : `La fusée redescend vers la Terre${rocket.who ? `, avec ${plural(rocket.who, 'personne', 'personnes')}` : ''}.`}</span></p>` : '';
    const dark = b.dark ? `<p class="note bad">${icon('triangle-alert', 17)}<span>Les batteries ont lâché. On attend le jour, tous dans la même cabine.</span></p>` : '';
    const does = part ? `<div class="part"><b>${cap(MODULES[part.id].names[0])}</b><p>${nice(MODULES[part.id].does)}${part.built < 1 ? ` Le chantier en est à ${Math.round(part.built * 100)} %.` : ''}</p></div>` : '';
    const seen = new Map<ModuleId, { n: number; built: number }>();
    for (const x of b.parts) {
      const q = seen.get(x.id) ?? { n: 0, built: 1 };
      (q.n += 1), (q.built = Math.min(q.built, x.built));
      seen.set(x.id, q);
    }
    const parts = [...seen].map(([id, q]) => `<button data-part="${id}" aria-pressed="${id === this.part}">${cap(MODULES[id].names[0].replace(/^(le |la |les |l’)/, ''))}${q.n > 1 ? ` <i>×${q.n}</i>` : ''}${q.built < 1 ? ` <i>${Math.round(q.built * 100)} %</i>` : ''}</button>`).join('');
    const crew = b.crew.map((c) => `<li><button data-person="${c.who}" aria-current="${c.who === this.person}"><b>${escapeHtml(c.name)}</b><i>${ROLES[c.role].names[c.male ? 0 : 1]}, ${c.age} ans</i><span>${nice(cap(c.doing))}</span></button></li>`).join('');
    const ground = `<p class="hint">${nice(GROUNDS[b.ground].why)}</p>`;
    const past = [...b.past].reverse().slice(0, 7).map((x) => `<li>${icon(NOTE[x.what] ?? 'moon', 16)}<div><time>${dateLabel(x.tick)}</time>${nice(x.text)}</div></li>`).join('');
    const all = v.bases.reduce((s, x) => s + x.crew.length, 0), law = v.town ? `<p class="note">${icon('landmark', 17)}<span>Toutes les bases ne font plus qu’une ville, ${nice(v.town.name)} : ${all} habitants, et une seule mairie, celle de ${nice(v.town.mayor)}.</span></p>` : v.pact >= 0 ? `<p class="note">${icon('handshake', 17)}<span>La Lune n’est à personne : c’est écrit et signé, ${dateLabel(v.pact).toLowerCase()}.</span></p>` : '';
    const who = b.closed >= 0 ? '' : `<h3>${n > 1 ? `Ils sont ${n}` : n ? 'Une seule personne' : 'Personne'}${kids ? `, dont ${plural(kids, 'enfant', 'enfants')}` : ''} <i>${stay ? `${stay} ne ${stay > 1 ? 'redescendront' : 'redescendra'} pas` : `${plural(b.beds, 'lit', 'lits')}`}</i></h3><ul class="crew">${crew}</ul>`;
    return `${top}${dark}${fly}${does}${b.closed >= 0 ? '' : this.stocks(b)}<h3>Ce que l’on y a bâti</h3><div class="parts">${parts}</div>${ground}${this.sends(b, town)}${who}<h3>Son histoire</h3><ol class="past">${past}</ol>${law}`;
  }
  private stocks(b: MoonBaseView): string {
    const row = (sign: string, name: string, k: number, text: string) => `<li class="${k < 0.2 ? 'low' : ''}">${icon(sign, 17)}<span>${name}</span><i class="bar"><i style="width:${Math.round(100 * Math.max(0.02, Math.min(1, k)))}%"></i></i><em>${text}</em></li>`;
    const months = (m: number) => (m < 1 ? 'moins d’un mois' : m >= 24 ? 'plus de deux ans' : `${Math.floor(m)} mois`);
    return `<ul class="stocks">${row('droplet', 'Eau', b.water / 12, months(b.water))}${row('wheat', 'Vivres', b.food / 12, months(b.food))}${row('zap', 'Courant', b.dark ? 0 : Math.min(1, b.power / Math.max(1, b.load) / 1.5), b.dark ? 'coupé' : b.power < b.load ? 'il en manque' : 'assez')}</ul>`;
  }
  /** Ce que la ville d'en bas y gagne. */
  private sends(b: MoonBaseView, town: string): string {
    if (b.closed >= 0) return '';
    const has = (id: ModuleId) => b.parts.some((x) => x.id === id && x.built >= 1), out: string[] = [];
    if (b.sentGas >= 0.15) out.push('un gaz qui fait tourner ses centrales sans fumée');
    if (b.sentMetal >= 0.5) out.push('du métal pour ses fonderies');
    if (has('labo') || has('oreille')) out.push(has('oreille') ? 'des mesures que ses savants attendent chaque matin' : 'des pierres qui font avancer ses savants');
    return `<h3>Ce que ${town} y gagne</h3><p class="gain">${out.length ? `Elle reçoit ${out.length > 1 ? `${out.slice(0, -1).join(', ')} et ${out[out.length - 1]}` : out[0]}.` : 'Pour l’instant, des photos, et beaucoup de factures.'}</p>`;
  }
}
/** « dans deux jours », « dans quelques heures ». */
const days = (ticks: number) => (ticks <= 30 ? 'dans quelques heures' : ticks <= 54 ? 'dans deux jours' : 'dans trois jours');
/** Les taches sombres, celles où l'on voyait autrefois un lapin. */
const SEAS = [[34, 34, 14, 11], [58, 30, 9, 8], [66, 44, 11, 9], [30, 58, 10, 14], [54, 66, 8, 6], [44, 48, 8, 5]].map(([x, y, a, b]) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="#8f8a80"/>`).join('') + [[72, 72, 3], [48, 84, 4], [22, 30, 2.4], [80, 58, 2.6], [40, 18, 2], [62, 16, 2.6], [18, 48, 2]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#d5cfc1"/>`).join('');
