import { TICKS_PER_DAY, TICKS_PER_YEAR } from '../core/time';
import type { ChronicleEvent } from '../events/chronicle';
import { dateLabel, escapeHtml } from './chronicle';
import { icon } from './icons';

interface Tribe {
  id: number;
  name: string;
  color: [number, number, number];
  population: number;
}

/** Les repères posés sous les courbes : ce qui a pu faire monter ou baisser une population. */
const MARKS: { re: RegExp; icon: string; label: string }[] = [
  { re: /grande sécheresse frappe/, icon: 'thermometer-sun', label: 'Sécheresse' },
  { re: /hiver terrible s'abat/, icon: 'thermometer-snowflake', label: 'Hiver terrible' },
  { re: /fièvre se déclare|fièvre gagne/, icon: 'biohazard', label: 'Fièvre' },
  { re: /c'est un royaume/, icon: 'handshake', label: 'Royaume' },
  { re: /c'est la ligue de/, icon: 'handshake', label: 'Ligue' },
  { re: /à la guerre contre/, icon: 'swords', label: 'Guerre' },
  { re: /deviennent alliées/, icon: 'handshake', label: 'Alliance' },
  { re: /incendie atteint le camp/, icon: 'flame', label: 'Incendie' },
  { re: /est devenu une cité/, icon: 'milestone', label: 'Une cité naît' },
  { re: /invente l'écriture/, icon: 'milestone', label: 'Écriture' },
  { re: /entre dans (un nouvel âge|le (Paléolithique|Mésolithique|Néolithique|Chalcolithique)|l'âge du bronze|l'Antiquité)/, icon: 'milestone', label: 'Nouvel âge' },
];

const SAMPLE_DAYS = 30;

/**
 * Panneau « Histoire » : la population de chaque tribu depuis le début (un point par mois),
 * avec, dessous, les grands moments qui expliquent les creux et les bosses.
 * Survoler ou toucher le graphique donne les chiffres d'une date ; toucher un repère dit ce qui s'est passé.
 */
export class HistoryView {
  private samples: { tick: number; pops: number[] }[] = [];
  private marks: { tick: number; kind: number; text: string; tribe: number }[] = [];
  private tribes: Tribe[] = [];
  private lastSample = -1;
  private caption = '';

  constructor(private readonly panel: HTMLElement) {
    panel.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.close')) this.panel.hidden = true;
      const m = t.closest<HTMLElement>('[data-mark]');
      if (m) {
        const mk = this.marks[Number(m.dataset.mark)];
        this.caption = `<time>${dateLabel(mk.tick)}</time>${escapeHtml(mk.text)}`;
        const cap = this.panel.querySelector('.caption');
        if (cap) cap.innerHTML = this.caption;
      }
    });
    panel.addEventListener('pointermove', (e) => this.hover(e));
    panel.addEventListener('pointerleave', () => this.hover(null));
  }

  toggle(): void {
    this.panel.hidden = !this.panel.hidden;
    if (!this.panel.hidden) this.render();
  }

  clear(): void {
    this.samples = [];
    this.marks = [];
    this.lastSample = -1;
    this.caption = '';
    if (!this.panel.hidden) this.render();
  }

  /** Un nouvel état de la simulation : un point par mois de jeu. */
  record(tick: number, tribes: Tribe[]): void {
    this.tribes = tribes;
    const bucket = Math.floor(tick / (SAMPLE_DAYS * TICKS_PER_DAY));
    if (bucket === this.lastSample) return;
    this.lastSample = bucket;
    this.samples.push({ tick, pops: tribes.map((t) => t.population) });
    if (!this.panel.hidden) this.render();
  }

  /** Comment a changé la population d'une tribu depuis environ un an (null si on ne le sait pas encore). */
  trend(tribe: number, tick: number): { delta: number; years: number } | null {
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
    return { delta: (now.pops[tribe] ?? 0) - (past.pops[tribe] ?? 0), years };
  }

  addEvents(events: ChronicleEvent[]): void {
    for (const e of events) {
      const kind = MARKS.findIndex((m) => m.re.test(e.text));
      if (kind >= 0) this.marks.push({ tick: e.tick, kind, text: e.text, tribe: e.tribe });
    }
  }

  private geometry() {
    const W = Math.max(260, this.panel.clientWidth - 40);
    const H = 230;
    const pad = { l: 34, r: 86, t: 10, b: 26 };
    const maxTick = Math.max(TICKS_PER_YEAR, this.samples.length ? this.samples[this.samples.length - 1].tick : 0);
    let maxPop = 10;
    for (const s of this.samples) for (const v of s.pops) if (v > maxPop) maxPop = v;
    maxPop = Math.ceil(maxPop / 10) * 10;
    const x = (tick: number) => pad.l + (tick / maxTick) * (W - pad.l - pad.r);
    const y = (v: number) => pad.t + (1 - v / maxPop) * (H - pad.t - pad.b);
    return { W, H, pad, maxTick, maxPop, x, y };
  }

  private render(): void {
    const head = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button><h2>Histoire</h2><p class="sub">Population de chaque tribu depuis le début.</p>`;
    if (this.samples.length < 2) {
      this.panel.innerHTML = `${head}<p class="sub">Les courbes apparaîtront au bout d'un mois de jeu.</p>`;
      return;
    }
    const { W, H, pad, maxTick, maxPop, x, y } = this.geometry();
    // Grille discrète : trois lignes de population, des années en bas.
    let grid = '';
    for (let k = 1; k <= 3; k++) {
      const v = Math.round((maxPop * k) / 3);
      grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${pad.l - 6}" y="${y(v) + 4}" class="ax" text-anchor="end">${v}</text>`;
    }
    const years = maxTick / TICKS_PER_YEAR;
    const step = years > 60 ? 20 : years > 25 ? 10 : years > 8 ? 5 : 1;
    for (let yr = 0; yr <= years; yr += step) grid += `<text x="${x(yr * TICKS_PER_YEAR)}" y="${H - 8}" class="ax" text-anchor="middle">${yr === 0 ? 'an 1' : `an ${yr + 1}`}</text>`;
    grid += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(0)}" y2="${y(0)}" class="base"/>`;
    // Une courbe par tribu, nommée au bout (plus besoin de légende).
    let lines = '';
    const ends: { y: number; name: string; color: string; x: number }[] = [];
    this.tribes.forEach((t, k) => {
      const pts: string[] = [];
      let last: { tick: number; v: number } | null = null;
      for (const s of this.samples) {
        if (k >= s.pops.length) continue;
        const v = s.pops[k];
        pts.push(`${x(s.tick).toFixed(1)},${y(v).toFixed(1)}`);
        last = { tick: s.tick, v };
        if (v === 0) break; // une tribu disparue s'arrête là
      }
      if (pts.length < 2 || !last) return;
      const color = `rgb(${t.color.join(',')})`;
      lines += `<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      ends.push({ y: y(last.v), name: last.v ? t.name : `${t.name} †`, color, x: x(last.tick) });
    });
    // Les noms au bout des courbes, écartés pour ne pas se chevaucher.
    ends.sort((a, b) => a.y - b.y);
    for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 14) ends[k].y = ends[k - 1].y + 14;
    let labels = '';
    for (const e of ends) labels += `<circle cx="${e.x}" cy="${e.y}" r="2.5" fill="${e.color}"/><text x="${Math.min(e.x + 6, W - pad.r + 6)}" y="${e.y + 4}" class="lbl">${escapeHtml(e.name)}</text>`;
    const svg = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Population de chaque tribu au fil des années">${grid}${lines}${labels}<line class="cross" x1="0" x2="0" y1="${pad.t}" y2="${y(0)}" visibility="hidden"/></svg>`;
    // Les repères, sous le graphique, à leur date.
    // Les repères proches ne se chevauchent pas : ils s'empilent sur plusieurs rangées.
    const rowEnds: number[] = [];
    const marks = this.marks
      .map((m, k) => {
        const t = this.tribes.find((tr) => tr.id === m.tribe);
        const c = t ? `rgb(${t.color.join(',')})` : 'currentColor';
        const mx = x(m.tick);
        let row = rowEnds.findIndex((end) => mx - end >= 24);
        if (row < 0) row = rowEnds.push(-Infinity) - 1;
        rowEnds[row] = mx;
        return `<button class="mark-btn" data-mark="${k}" style="left:${mx}px;top:${row * 30}px" title="${MARKS[m.kind].label}" aria-label="${MARKS[m.kind].label}, ${dateLabel(m.tick)}"><span style="background:${c}"></span>${icon(MARKS[m.kind].icon, 14)}</button>`;
      })
      .join('');
    const legend = MARKS.map((m) => `<span>${icon(m.icon, 14)}${m.label}</span>`).join('');
    this.panel.innerHTML = `${head}<div class="plot">${svg}<div class="tip" hidden></div></div><div class="marks" style="width:${W}px;height:${Math.max(1, rowEnds.length) * 30}px">${marks}</div>
      <p class="caption">${this.caption || 'Touchez un repère pour savoir ce qui s’est passé.'}</p><div class="mark-legend">${legend}</div>`;
  }

  /** Survol : une ligne verticale et les chiffres de chaque tribu à cette date. */
  private hover(e: PointerEvent | null): void {
    const svg = this.panel.querySelector<SVGSVGElement>('svg.chart');
    const tip = this.panel.querySelector<HTMLElement>('.tip');
    const cross = svg?.querySelector<SVGLineElement>('.cross');
    if (!svg || !tip || !cross) return;
    const r = svg.getBoundingClientRect();
    if (!e || e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) {
      tip.hidden = true;
      cross.setAttribute('visibility', 'hidden');
      return;
    }
    const { x, pad, W } = this.geometry();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = this.samples[0];
    for (const s of this.samples) if (Math.abs(x(s.tick) - px) < Math.abs(x(best.tick) - px)) best = s;
    const cx = x(best.tick);
    cross.setAttribute('x1', String(cx));
    cross.setAttribute('x2', String(cx));
    cross.setAttribute('visibility', 'visible');
    const rows = this.tribes
      .map((t, k) => ({ t, v: best.pops[k] }))
      .filter((o) => o.v !== undefined && (o.v > 0 || this.samples.some((s) => s.tick <= best.tick && (s.pops[this.tribes.indexOf(o.t)] ?? 0) > 0)))
      .sort((a, b) => b.v - a.v)
      .map((o) => `<li><span class="sw" style="background:rgb(${o.t.color.join(',')})"></span>${escapeHtml(o.t.name)}<b>${o.v || 'disparue'}</b></li>`)
      .join('');
    tip.innerHTML = `<time>${dateLabel(best.tick)}</time><ul>${rows}</ul>`;
    tip.hidden = false;
    const left = (cx / W) * r.width;
    tip.style.left = `${left > r.width / 2 ? left - tip.offsetWidth - 10 : left + 10}px`;
    void pad;
  }
}
