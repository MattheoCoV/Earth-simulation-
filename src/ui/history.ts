import { shortName } from '../events/nations';
import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { dateLabel, escapeHtml } from './chronicle';
import { icon } from './icons';

interface Tribe {
  id: number;
  name: string;
  color: [number, number, number];
  population: number;
  city?: string;
  ageRank?: number;
  modern?: { open: boolean };
  /** La ville où elle est entrée tout entière (-1 : non). */
  into?: number;
  land: number;
  skills: unknown[];
}

export interface Sample {
  tick: number;
  pops: number[];
  land: number[];
  skills: number[];
}
export interface Mark {
  tick: number;
  kind: number;
  text: string;
  tribe: number;
}

/** Les repères posés sous les courbes : ce qui a pu faire monter ou baisser une population. */
export const MARKS: { re: RegExp; icon: string; label: string }[] = [
  { re: /grande sécheresse frappe/, icon: 'thermometer-sun', label: 'Sécheresse' },
  { re: /hiver terrible s'abat/, icon: 'thermometer-snowflake', label: 'Hiver terrible' },
  { re: /fièvre se déclare|fièvre gagne/, icon: 'biohazard', label: 'Fièvre' },
  { re: /c'est l'empire de/, icon: 'handshake', label: 'Empire' },
  { re: /s'est effondré/, icon: 'swords', label: 'Effondrement' },
  { re: /c'est un royaume/, icon: 'handshake', label: 'Royaume' },
  { re: /c'est la ligue de/, icon: 'handshake', label: 'Ligue' },
  { re: /à la guerre contre/, icon: 'swords', label: 'Guerre' },
  { re: /^Bataille |^L'assaut est donné|monte à l'assaut/, icon: 'swords', label: 'Bataille' },
  { re: /le siège .* commence/, icon: 'tent', label: 'Siège' },
  { re: /deviennent alliées/, icon: 'handshake', label: 'Alliance' },
  { re: /incendie atteint |Grand Feu de l’an|le même feu a/, icon: 'flame', label: 'Incendie' },
  { re: /^Le feu s'éteint enfin/, icon: 'flame', label: 'Ville incendiée' },
  { re: /est devenu une cité/, icon: 'milestone', label: 'Une cité naît' },
  { re: /invente l'écriture/, icon: 'milestone', label: 'Écriture' },
  { re: /entre dans (un nouvel âge|le (Paléolithique|Mésolithique|Néolithique|Chalcolithique)|l'âge du bronze|l'Antiquité|le Moyen Âge|la Renaissance|le siècle des (sciences|Lumières)|la révolution industrielle|l’âge (du moteur|atomique|numérique)|un âge que personne)/, icon: 'milestone', label: 'Nouvel âge' },
  { re: /on prend la vieille prison|décrochent le portrait|Trois jours de barricades|une réponse à tout|des camions s’arrêtent devant/, icon: 'flag', label: 'Révolution' },
  { re: /papiers qui valaient une maison/, icon: 'trending-down', label: 'Crise' },
  { re: /^Le dernier rail|^Le train relie/, icon: 'train', label: 'Chemin de fer' },
  { re: /un deuxième soleil/, icon: 'triangle-alert', label: 'La bombe' },
];

type Measure = 'pops' | 'land' | 'skills';
const MEASURES: { id: Measure; label: string; unit: string }[] = [
  { id: 'pops', label: 'Population', unit: 'habitants' },
  { id: 'land', label: 'Terres', unit: 'cases tenues' },
  { id: 'skills', label: 'Savoirs', unit: 'savoirs' },
];
const RANGES = [0, 50, 10];

export const SAMPLE_DAYS = 30;

/** Un point de chaque courbe. */
export const sampleOf = (tick: number, tribes: Pick<Tribe, 'population' | 'land' | 'skills'>[]): Sample => ({
  tick,
  pops: tribes.map((t) => t.population),
  land: tribes.map((t) => t.land),
  skills: tribes.map((t) => t.skills.length),
});

/** Les repères que ces nouvelles laissent sous les courbes. */
export const marksOf = (events: ChronicleEvent[]): Mark[] =>
  events.flatMap((e) => {
    const kind = MARKS.findIndex((m) => m.re.test(e.text));
    return kind >= 0 ? [{ tick: e.tick, kind, text: e.text, tribe: e.tribe }] : [];
  });

/** Les courbes et les repères, tels qu'on les range avec la planète. */
export const packPast = (samples: Sample[], marks: Mark[]) => ({ samples, marks: marks.map((m) => ({ ...m, kind: MARKS[m.kind].label })) });
/** Au-delà, une vue d'ensemble n'est plus lisible : les autres tribus passent en gris. */
export const COLORED = 8;
/** Au plus un dessin par seconde : en ×20, il arrive plusieurs points par seconde. */
const REDRAW_MS = 1000;

const rgb = (c: number[]) => `rgb(${c.join(',')})`;

/**
 * Les tribus à mettre en couleur : celles qu'on a choisies, sinon les plus grandes du moment.
 * Une tribu garde toujours sa propre couleur ; les autres restent en gris, derrière.
 */
export function highlighted(values: { id: number; value: number; alive: boolean }[], picked: Set<number>, max = COLORED): Set<number> {
  if (picked.size) return new Set(picked);
  const live = values.filter((v) => v.alive);
  return new Set((live.length ? live : values).sort((a, b) => b.value - a.value).slice(0, max).map((v) => v.id));
}

/** Écarte des étiquettes d'au moins gap, sans sortir de [min, max] (tant qu'elles y tiennent). */
export function spread(ys: number[], gap: number, min: number, max: number): number[] {
  const order = ys.map((_, k) => k).sort((a, b) => ys[a] - ys[b]);
  const out = ys.slice();
  let floor = min;
  for (const k of order) floor = (out[k] = Math.max(out[k], floor)) + gap;
  let ceil = max;
  for (const k of order.reverse()) ceil = (out[k] = Math.min(out[k], ceil)) - gap;
  return out;
}

/**
 * Panneau « Histoire », en grand : l'évolution de chaque tribu depuis le début (un point par mois).
 * Avec beaucoup de tribus, on ne colore que les plus grandes, ou celles qu'on choisit dans la liste ;
 * « Une par une » donne à chacune son petit graphique, à la même échelle.
 * Dessous, les grands moments, une ligne par sorte.
 */
export class HistoryView {
  private samples: Sample[] = [];
  private marks: Mark[] = [];
  private tribes: Tribe[] = [];
  private lastSample = -1;
  private caption = '';
  private measure: Measure = 'pops';
  private range = 0;
  private grid = false;
  private readonly picked = new Set<number>();
  private pressing = false;
  private stale = false;
  private drawnAt = 0;
  /** Les repères affichés, regroupés (indices dans marks). */
  private groups: number[][] = [];
  /** Voir toute l'histoire en une minute (voir film.ts). */
  onFilm: (() => void) | null = null;
  /** Aller voir une tribu sur la carte. */
  onPick: ((tribe: number) => void) | null = null;

  constructor(private readonly panel: HTMLElement) {
    panel.addEventListener('click', (e) => this.click(e));
    panel.addEventListener('pointermove', (e) => this.hover(e));
    panel.addEventListener('pointerleave', () => this.hover(null));
    // Pendant un appui, on ne redessine pas : le bouton serait remplacé et le clic perdu.
    panel.addEventListener('pointerdown', () => (this.pressing = true));
    const release = () => setTimeout(() => (this.pressing = false), 0);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('resize', () => !panel.hidden && this.render());
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') panel.hidden = true;
    });
    window.setInterval(() => {
      if (this.stale && !panel.hidden && !this.pressing && performance.now() - this.drawnAt >= REDRAW_MS) this.render();
    }, 250);
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) this.render();
  }

  clear(): void {
    this.samples = [];
    this.marks = [];
    this.tribes = [];
    this.lastSample = -1;
    this.caption = '';
    this.picked.clear();
    if (!this.panel.hidden) this.render();
  }

  /** Les courbes et les repères, pour les retrouver plus tard. */
  pack(): unknown {
    return packPast(this.samples, this.marks);
  }

  restore(saved: unknown): void {
    this.clear();
    const s = saved as { samples: Sample[]; marks: { tick: number; kind: string; text: string; tribe: number }[] };
    this.samples = s.samples;
    // La liste des repères peut avoir changé depuis : on les retrouve par leur nom.
    this.marks = s.marks.map((m) => ({ ...m, kind: MARKS.findIndex((k) => k.label === m.kind) })).filter((m) => m.kind >= 0);
    this.lastSample = this.samples.length ? Math.floor(this.samples[this.samples.length - 1].tick / (SAMPLE_DAYS * TICKS_PER_DAY)) : -1;
    if (!this.panel.hidden) this.render();
  }

  /** Ce qui s'est passé de grand depuis le début, pour le film. */
  get moments(): Mark[] {
    return this.marks;
  }

  /** Un nouvel état de la simulation : un point par mois de jeu. */
  record(tick: number, tribes: Tribe[]): void {
    this.tribes = tribes;
    const bucket = Math.floor(tick / (SAMPLE_DAYS * TICKS_PER_DAY));
    if (bucket === this.lastSample) return;
    this.lastSample = bucket;
    this.samples.push(sampleOf(tick, tribes));
    this.stale = true;
  }

  /** Comment a changé la population d'une tribu depuis environ un an (null si on ne le sait pas encore). */
  trend(tribe: number, tick: number): { delta: number; years: number } | null {
    return this.change(tribe, tick, 'pops');
  }

  private change(tribe: number, tick: number, measure: Measure): { delta: number; years: number } | null {
    if (this.samples.length < 2) return null;
    const goal = tick - TICKS_PER_YEAR;
    let past = this.samples[0];
    for (const s of this.samples) {
      if (s.tick > goal) break;
      past = s;
    }
    const now = this.samples[this.samples.length - 1];
    const years = (now.tick - past.tick) / TICKS_PER_YEAR;
    if (years < 0.25) return null;
    return { delta: (now[measure][tribe] ?? 0) - (past[measure][tribe] ?? 0), years };
  }

  addEvents(events: ChronicleEvent[]): void {
    this.marks.push(...marksOf(events));
  }

  private click(e: MouseEvent): void {
    const t = e.target as HTMLElement;
    if (t.closest('.close')) {
      this.panel.hidden = true;
      return;
    }
    const set = t.closest<HTMLElement>('[data-set]');
    if (set) {
      const [key, value] = set.dataset.set!.split(':');
      if (key === 'measure') this.measure = value as Measure;
      if (key === 'range') this.range = Number(value);
      if (key === 'grid') this.grid = value === '1';
      if (key === 'all') this.picked.clear();
      this.render();
      return;
    }
    if (t.closest('.film-btn')) return this.onFilm?.();
    const go = t.closest<HTMLElement>('[data-go]');
    if (go) {
      this.panel.hidden = true;
      this.onPick?.(Number(go.dataset.go));
      return;
    }
    const pick = t.closest<HTMLElement>('[data-pick]');
    if (pick) {
      this.toggleTribe(Number(pick.dataset.pick));
      return;
    }
    const m = t.closest<HTMLElement>('[data-mark]');
    if (m) {
      const list = this.groups[Number(m.dataset.mark)] ?? [];
      const shown = list.slice(-4);
      this.caption =
        shown.map((k) => `<span><time>${dateLabel(this.marks[k].tick)}</time>${escapeHtml(this.marks[k].text)}</span>`).join('') +
        (list.length > shown.length ? `<span class="more">et ${list.length - shown.length} de plus dans cette période (choisissez 10 ans pour les séparer).</span>` : '');
      const cap = this.panel.querySelector('.caption');
      if (cap) cap.innerHTML = this.caption;
      return;
    }
    // Toucher une courbe : choisir sa tribu.
    const near = t.closest('svg.chart') ? this.nearest(e) : null;
    if (near !== null) this.toggleTribe(near);
  }

  private toggleTribe(id: number): void {
    if (this.grid) {
      // Depuis les petits graphiques, on passe à la vue d'ensemble centrée sur cette tribu.
      this.grid = false;
      this.picked.clear();
      this.picked.add(id);
    } else if (!this.picked.delete(id)) this.picked.add(id);
    this.render();
  }

  /** Les points à dessiner : la période choisie, sans plus de points que de pixels. */
  private window(width: number): Sample[] {
    const last = this.samples[this.samples.length - 1].tick;
    const from = this.range ? last - this.range * TICKS_PER_YEAR : 0;
    const inside = this.samples.filter((s) => s.tick >= from);
    const stride = Math.max(1, Math.ceil(inside.length / Math.max(60, width / 2)));
    return inside.filter((_, k) => k % stride === 0 || k === inside.length - 1);
  }

  /** L'échelle commune à toutes les courbes affichées. */
  private scale(samples: Sample[], W: number, H: number, pad: { l: number; r: number; t: number; b: number }) {
    const last = samples[samples.length - 1].tick;
    const t0 = this.range ? Math.max(0, last - this.range * TICKS_PER_YEAR) : 0;
    const t1 = Math.max(t0 + TICKS_PER_YEAR, last);
    let top = 0;
    for (const s of samples) for (const v of s[this.measure]) if (v > top) top = v;
    const step = niceStep(top / 4);
    const max = Math.max(step, Math.ceil(top / step) * step);
    return {
      t0, t1, step, max,
      x: (tick: number) => pad.l + ((tick - t0) / (t1 - t0)) * (W - pad.l - pad.r),
      y: (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b),
    };
  }

  /** La courbe d'une tribu : elle commence à sa fondation et s'arrête à sa disparition. */
  private line(k: number, samples: Sample[], x: (t: number) => number, y: (v: number) => number) {
    const pts: string[] = [];
    let end: { x: number; y: number } | null = null;
    for (const s of samples) {
      if (k >= s.pops.length) continue;
      const dead = s.pops[k] === 0;
      if (dead && !pts.length) break;
      const at = { x: x(s.tick), y: y(dead ? 0 : s[this.measure][k]) };
      pts.push(`${at.x.toFixed(1)},${at.y.toFixed(1)}`);
      end = at;
      if (dead) break;
    }
    return pts.length > 1 && end ? { points: pts.join(' '), end } : null;
  }

  private geo: { samples: Sample[]; W: number; x: (t: number) => number; y: (v: number) => number } | null = null;

  private render(): void {
    this.stale = false;
    this.drawnAt = performance.now();
    const scroll = this.panel.scrollTop;
    const listScroll = this.panel.querySelector('.tribe-list')?.scrollTop ?? 0;
    const seg = (key: string, label: string, items: [string, string, boolean][]) =>
      `<div class="seg" role="group" aria-label="${label}">${items.map(([v, l, on]) => `<button data-set="${key}:${v}" aria-pressed="${on}">${l}</button>`).join('')}</div>`;
    const head = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Histoire</h2><button class="film-btn">${icon('film', 18)}Voir le film de la planète</button>
      <div class="tools">
        ${seg('measure', 'Quoi montrer', MEASURES.map((m) => [m.id, m.label, m.id === this.measure]))}
        ${seg('grid', 'Présentation', [['0', 'Ensemble', !this.grid], ['1', 'Une par une', this.grid]])}
        ${seg('range', 'Période', RANGES.map((r) => [String(r), r ? `${r} ans` : 'Tout', r === this.range]))}
      </div>`;
    this.geo = null;
    if (this.samples.length < 2) {
      this.panel.innerHTML = `${head}<p class="sub">Les courbes apparaîtront au bout d'un mois de jeu.</p>`;
      return;
    }
    this.panel.innerHTML = head + (this.grid ? this.cards() : this.overview());
    this.panel.scrollTop = scroll;
    const list = this.panel.querySelector('.tribe-list');
    if (list) list.scrollTop = listScroll;
  }

  private now(): { id: number; value: number; alive: boolean }[] {
    const s = this.samples[this.samples.length - 1];
    return this.tribes.map((t, k) => ({ id: t.id, value: s[this.measure][k] ?? 0, alive: t.population > 0 }));
  }

  private overview(): string {
    const inner = this.panel.clientWidth - 40;
    const wide = inner > 760;
    const W = Math.max(260, wide ? inner - 280 : inner);
    const lanesH = MARKS.length * 24;
    const H = wide ? Math.max(240, this.panel.clientHeight - lanesH - 230) : 250;
    const pad = { l: 36, r: wide ? 110 : 84, t: 10, b: 26 };
    const samples = this.window(W);
    const { t0, t1, step, max, x, y } = this.scale(samples, W, H, pad);
    this.geo = { samples, W, x, y };

    let grid = '';
    for (let v = step; v <= max; v += step) grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pad.l - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`;
    const years = (t1 - t0) / TICKS_PER_YEAR;
    const every = niceStep(years / (wide ? 8 : 4));
    for (let yr = Math.ceil(t0 / TICKS_PER_YEAR / every) * every; yr <= t1 / TICKS_PER_YEAR; yr += every)
      grid += `<text x="${x(yr * TICKS_PER_YEAR)}" y="${H - 8}" class="ax" text-anchor="middle">an ${yr + 1}</text>`;
    grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(0)}" y2="${y(0)}" class="base"/>`;

    const now = this.now();
    const lit = highlighted(now, this.picked);
    let back = '', front = '';
    const ends: { x: number; y: number; name: string; color: string }[] = [];
    this.tribes.forEach((t, k) => {
      const l = this.line(k, samples, x, y);
      if (!l) return;
      if (!lit.has(t.id)) {
        back += `<polyline points="${l.points}" class="faded"/>`;
        return;
      }
      const color = rgb(t.color);
      front += `<polyline points="${l.points}" fill="none" stroke="${color}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>`;
      ends.push({ ...l.end, name: t.population ? shortName(t) : `${t.name} †`, color });
    });
    // Les noms au bout des courbes, écartés pour ne pas se chevaucher et reliés à leur courbe.
    const ys = spread(ends.map((e) => e.y), 15, pad.t + 4, H - pad.b);
    const labels = ends
      .map((e, k) => {
        const lx = Math.min(e.x + 18, W - pad.r + 18);
        return `<circle cx="${e.x}" cy="${e.y}" r="3" fill="${e.color}"/><path d="M${e.x + 4} ${e.y}L${lx - 4} ${ys[k]}" stroke="${e.color}" opacity=".6"/><text x="${lx}" y="${ys[k] + 4}" class="lbl">${escapeHtml(e.name)}</text>`;
      })
      .join('');
    const m = MEASURES.find((q) => q.id === this.measure)!;
    const svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${m.label} de chaque tribu au fil des années, en ${m.unit}">${grid}${back}${front}${labels}<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${y(0)}" visibility="hidden"/></svg>`;

    const alive = now.filter((n) => n.alive).length;
    const rest = this.tribes.length - lit.size;
    const sub = this.picked.size
      ? `${this.picked.size > 1 ? `${this.picked.size} tribus choisies` : 'Une tribu choisie'}, les autres en gris.`
      : rest > 0
        ? `En couleur, les ${lit.size} plus grandes tribus. Touchez-en d'autres dans la liste pour les comparer.`
        : 'Touchez une tribu dans la liste pour la mettre en avant.';
    return `<p class="sub">${m.label} (${m.unit}). ${sub}</p>
      <div class="cols" style="${wide ? `--w:${W}px` : ''}">
        <div class="main"><div class="plot">${svg}<div class="tip" hidden></div></div>
          <div class="lanes" style="width:${W}px;height:${lanesH}px">${this.lanes(t0, x, W - pad.r)}</div>
          <div class="caption">${this.caption || 'Touchez un repère pour savoir ce qui s’est passé.'}</div></div>
        <div class="side"><div class="side-head"><h3>${alive} tribu${alive > 1 ? 's' : ''} vivante${alive > 1 ? 's' : ''}</h3>${this.picked.size ? '<button class="reset" data-set="all:1">Tout montrer</button>' : ''}</div>${this.list(now, lit)}</div>
      </div>`;
  }

  /** La liste des tribus : la légende, le classement et le choix de ce qu'on met en avant. */
  private list(now: { id: number; value: number; alive: boolean }[], lit: Set<number>): string {
    const tick = this.samples[this.samples.length - 1].tick;
    const rows = [...now]
      .sort((a, b) => Number(b.alive) - Number(a.alive) || b.value - a.value)
      .map(({ id, value, alive }) => {
        const t = this.tribes[id];
        const c = alive ? this.change(id, tick, this.measure) : null;
        const delta = c?.delta ? `<i class="${c.delta < 0 ? 'down' : ''}" title="En un an">${c.delta > 0 ? '+' : '−'}${Math.abs(c.delta)}</i>` : '<i></i>';
        return `<li class="${alive ? '' : 'gone'}"><button data-pick="${id}" aria-pressed="${this.picked.has(id)}"><span class="sw ${lit.has(id) ? '' : 'off'}" style="--c:${rgb(t.color)}"></span><span class="nm">${escapeHtml(shortName(t))}</span>${delta}<b>${alive ? value : (t.into ?? -1) >= 0 ? 'réunie' : 'disparue'}</b></button>${alive ? `<button class="go" data-go="${id}" aria-label="Voir ${escapeHtml(shortName(t))} sur la carte" title="Voir sur la carte">${icon('locate', 15)}</button>` : ''}</li>`;
      })
      .join('');
    return `<ul class="tribe-list">${rows}</ul>`;
  }

  /** Les grands moments, une ligne par sorte ; ceux qui se touchent sont regroupés. */
  private lanes(t0: number, x: (t: number) => number, right: number): string {
    this.groups = [];
    let html = '';
    const names = [...this.picked].map((id) => shortName(this.tribes[id])).filter(Boolean) as string[];
    MARKS.forEach((kind, row) => {
      let open: { at: number; list: number[] } | null = null;
      const found: { at: number; list: number[] }[] = [];
      this.marks.forEach((m, k) => {
        if (m.kind !== row || m.tick < t0) return;
        if (this.picked.size && !this.picked.has(m.tribe) && !names.some((n) => m.text.includes(n))) return;
        const at = x(m.tick);
        if (open && at - open.at < 36) open.list.push(k);
        else found.push((open = { at, list: [k] }));
      });
      html += `<div class="lane" style="top:${row * 24}px;width:${right}px"><span title="${kind.label}">${icon(kind.icon, 15, kind.label)}</span></div>`;
      for (const g of found) {
        const id = this.groups.push(g.list) - 1;
        const colors = [...new Set(g.list.map((k) => (this.tribes[this.marks[k].tribe] ? rgb(this.tribes[this.marks[k].tribe].color) : 'var(--muted)')))].slice(0, 3);
        const label = `${kind.label}, ${dateLabel(this.marks[g.list[0]].tick)}${g.list.length > 1 ? `, ${g.list.length} fois` : ''}`;
        html += `<button class="mark-btn" data-mark="${id}" style="left:${g.at}px;top:${row * 24}px" title="${label}" aria-label="${label}">${g.list.length > 1 ? `<b>${g.list.length}</b>` : ''}${colors.map((c) => `<span style="background:${c}"></span>`).join('')}</button>`;
      }
    });
    return html;
  }

  /** « Une par une » : un petit graphique par tribu, tous à la même échelle. */
  private cards(): string {
    const inner = this.panel.clientWidth - 40;
    const cols = Math.max(2, Math.floor((inner + 12) / 232));
    const W = Math.floor((inner - (cols - 1) * 12) / cols) - 26;
    const H = 84;
    const pad = { l: 2, r: 5, t: 6, b: 4 };
    const samples = this.window(W);
    const { x, y, max, t0, t1 } = this.scale(samples, W, H, pad);
    const m = MEASURES.find((q) => q.id === this.measure)!;
    const cards = this.now()
      .sort((a, b) => Number(b.alive) - Number(a.alive) || b.value - a.value)
      .map(({ id, value, alive }) => {
        const t = this.tribes[id];
        const l = this.line(id, samples, x, y);
        if (!l && !alive) return ''; // disparue avant la période affichée
        return `<button class="card ${alive ? '' : 'gone'}" data-pick="${id}"><span class="card-head"><span class="sw" style="--c:${rgb(t.color)}"></span><span class="nm">${escapeHtml(shortName(t))}</span><b>${alive ? value : (t.into ?? -1) >= 0 ? 'réunie' : 'disparue'}</b></span>
          <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><line x1="0" x2="${W}" y1="${y(max)}" y2="${y(max)}" class="grid"/><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" class="base"/>${
            l ? `<polyline points="${l.points}" fill="none" stroke="${rgb(t.color)}" stroke-width="2" stroke-linejoin="round"/><circle cx="${l.end.x}" cy="${l.end.y}" r="3" fill="${rgb(t.color)}"/>` : ''
          }</svg></button>`;
      })
      .join('');
    return `<p class="sub">${m.label} de chaque tribu, à la même échelle : de 0 à ${max} ${m.unit}, de l'an ${Math.floor(t0 / TICKS_PER_YEAR) + 1} à l'an ${Math.floor(t1 / TICKS_PER_YEAR) + 1}. Touchez-en une pour la voir en grand.</p>
      <div class="cards" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${cards}</div>`;
  }

  /** Le point du temps sous le pointeur, et la position verticale, dans le graphique. */
  private under(e: MouseEvent): { s: Sample; k: number; py: number } | null {
    const svg = this.panel.querySelector<SVGSVGElement>('svg.chart');
    if (!svg || !this.geo) return null;
    const r = svg.getBoundingClientRect();
    if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) return null;
    const px = e.clientX - r.left;
    let k = 0;
    this.geo.samples.forEach((s, j) => {
      if (Math.abs(this.geo!.x(s.tick) - px) < Math.abs(this.geo!.x(this.geo!.samples[k].tick) - px)) k = j;
    });
    return { s: this.geo.samples[k], k, py: e.clientY - r.top };
  }

  /** La tribu dont la courbe passe le plus près du pointeur, ou null. */
  private nearest(e: MouseEvent): number | null {
    const at = this.under(e);
    if (!at || !this.geo) return null;
    let best: number | null = null, bestD = 16;
    for (const t of this.tribes) {
      if (!at.s.pops[t.id]) continue;
      const d = Math.abs(this.geo.y(at.s[this.measure][t.id]) - at.py);
      if (d < bestD) (bestD = d), (best = t.id);
    }
    return best;
  }

  /** Survol : une ligne verticale et les chiffres des tribus à cette date, la plus proche en premier plan. */
  private hover(e: PointerEvent | null): void {
    const tip = this.panel.querySelector<HTMLElement>('.tip');
    const cross = this.panel.querySelector<SVGLineElement>('.cross');
    if (!tip || !cross || !this.geo) return;
    const at = e && this.under(e);
    if (!e || !at) {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
      return;
    }
    const { x, W } = this.geo;
    const cx = x(at.s.tick);
    cross.setAttribute('x1', String(cx));
    cross.setAttribute('x2', String(cx));
    cross.setAttribute('visibility', 'visible');
    const near = this.nearest(e);
    const lit = highlighted(this.now(), this.picked);
    const all = this.tribes.filter((t) => at.s.pops[t.id] > 0).sort((a, b) => at.s[this.measure][b.id] - at.s[this.measure][a.id]);
    const shown = all.filter((t) => lit.has(t.id) || t.id === near).slice(0, 12);
    const rows = shown
      .map((t) => `<li class="${t.id === near ? 'near' : ''}"><span class="sw" style="--c:${rgb(t.color)}"></span>${escapeHtml(shortName(t))}<b>${at.s[this.measure][t.id]}</b></li>`)
      .join('');
    const more = all.length - shown.length;
    tip.innerHTML = `<time>${dateLabel(at.s.tick)}</time><ul>${rows}</ul>${more > 0 ? `<p>et ${more} autre${more > 1 ? 's' : ''} en gris</p>` : ''}`;
    tip.hidden = false;
    tip.style.left = `${cx > W / 2 ? cx - tip.offsetWidth - 12 : cx + 12}px`;
  }
}

/** Un pas de graduation rond (1, 2, 5, 10, 20…), entier. */
export function niceStep(raw: number): number {
  if (raw <= 1) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const n = raw / p;
  return Math.round((n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p);
}
