import { type Medal, MEDALS, TRIAL, TRIALS, type TrialDef, type TrialView, askOf, scoreOf } from '../society/trials';
import { icon } from './icons';
import { STARTS } from './starts';

const KEY = 'defis';
type Best = Record<string, { medal: Medal; score: number }>;
function load(): Best {
  try {
    const b = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return b && typeof b === 'object' ? b : {};
  } catch {
    return {};
  }
}

const placeOf = (d: TrialDef) => {
  const s = STARTS.find((x) => x.id === d.place);
  return s ? `${s.title}, an ${s.year}` : 'Planète neuve';
};
const cup = (medal: Medal, size = 18) => `<span class="cup m${medal}">${icon('trophy', size)}</span>`;

/** Les défis : la liste, les médailles déjà gagnées (toutes planètes confondues), et l'étiquette de celui qui est en cours. */
export class Trials {
  view: TrialView | null = null;
  private best = load();
  private shown = '';
  /** Une fin déjà lue : l'étiquette peut disparaître. */
  private read = '';
  /** Celui dont on lit le détail. */
  private open = '';
  onStart: ((d: TrialDef) => void) | null = null;
  onDrop: (() => void) | null = null;
  /** Il vient de finir : de quoi l'annoncer. */
  onEnd: ((d: TrialDef, v: TrialView, record: boolean) => void) | null = null;
  onOpen: (() => void) | null = null;
  /** Quelque chose menace le défi, et l'on peut encore y faire quelque chose. */
  onDanger: ((d: TrialDef, v: TrialView) => void) | null = null;

  constructor(private readonly chip: HTMLElement) {
    chip.addEventListener('click', () => {
      if (this.view?.state === 'fini') this.read = this.keyOf(this.view);
      this.draw();
      this.onOpen?.();
    });
  }

  private keyOf = (v: TrialView) => `${v.id}/${v.from}/${v.state}`;

  /** L'état reçu de la planète. Vrai si la liste mérite d'être redessinée. */
  update(v: TrialView | null, first: boolean): boolean {
    const was = this.view, d = v && TRIAL.get(v.id);
    this.view = d ? v : null;
    if (first && v?.state === 'fini') this.read = this.keyOf(v);
    if (d && v && !first && v.state === 'fini' && was?.state === 'cours') {
      const old = this.best[d.id], better = !old || v.medal > old.medal || (v.medal === old.medal && (d.kind === 'vite' ? v.score < old.score : v.score > old.score));
      if (better && Number.isFinite(v.score)) {
        this.best[d.id] = { medal: v.medal, score: v.score };
        try {
          localStorage.setItem(KEY, JSON.stringify(this.best));
        } catch {
          /* stockage refusé : la médaille vaut pour cette visite */
        }
      }
      this.onEnd?.(d, v, better && !!v.medal);
    }
    if (d && v && !first && v.danger >= 0 && (was?.danger ?? -1) < 0) this.onDanger?.(d, v);
    this.draw();
    return was?.line !== this.view?.line;
  }

  private draw(): void {
    const v = this.view, d = v && TRIAL.get(v.id), off = !v || !d || this.read === this.keyOf(v);
    const html = off ? '' : `${cup(v.medal, 20)}<span><b>${d.title}</b>${v.line}</span>`;
    if (html === this.shown) return;
    this.shown = html;
    this.chip.hidden = off;
    this.chip.innerHTML = html;
  }

  get medals(): number {
    return Object.values(this.best).filter((b) => b.medal).length;
  }

  click(t: HTMLElement): boolean {
    const go = t.closest<HTMLElement>('[data-trial]');
    if (t.closest('[data-drop-trial]')) this.onDrop?.();
    else if (go) this.onStart?.(TRIAL.get(go.dataset.trial!)!);
    else if (t.closest('[data-look]')) {
      const id = t.closest<HTMLElement>('[data-look]')!.dataset.look!;
      this.open = this.open === id ? '' : id;
    } else return false;
    return true;
  }

  render(): string {
    const row = (d: TrialDef) => {
      const best = this.best[d.id], now = this.view?.id === d.id && this.view.state === 'cours' ? this.view : null, open = now || this.open === d.id;
      const tiers = ([0, 1, 2] as const).map((k) => `<span class="${(best?.medal ?? 0) > k ? 'won' : ''}">${cup((k + 1) as Medal, 15)}${askOf(d, k)}</span>`).join('');
      return `<li class="trial${now ? ' now' : ''}">
        <button class="look" data-look="${d.id}" aria-expanded="${!!open}"><span class="sign${best?.medal ? ` m${best.medal}` : ''}">${icon(best?.medal ? 'trophy' : d.icon, 20)}</span><span><b>${d.title}</b><i>${best?.medal ? `Médaille ${best.medal === 1 ? 'de bronze' : `d’${MEDALS[best.medal]}`} : ${scoreOf(d, best.score)}` : placeOf(d)}</i></span></button>
        ${open ? `<div class="more"><p>${d.about}</p><p class="tiers">${tiers}</p><p class="hint">${d.hint}</p>${now ? `<p class="line">${now.line}. ${now.gestures ? `${now.gestures} geste${now.gestures > 1 ? 's' : ''} sur la nature.` : 'Aucun geste sur la nature.'}</p><button class="quit" data-drop-trial>Renoncer</button>` : `<button class="try" data-trial="${d.id}">${icon('play', 16)}${best ? 'Retenter' : 'Tenter'}</button><span class="where">${placeOf(d)}</span>`}</div>` : ''}
      </li>`;
    };
    return `<p class="sub">Six défis, toujours sur les mêmes planètes. On n’y commande personne : on n’a que ses pouvoirs, et le souffle qu’ils coûtent. La planète en cours est gardée avant de partir.</p><ul class="trials">${TRIALS.map(row).join('')}</ul>`;
  }
}
