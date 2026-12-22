import type { CouncilRequest } from '../society/council-ai';
import { escapeHtml } from './chronicle';
import { formatDate } from './format';

/** Une question posée à l'IA locale, et ce qu'elle est devenue. */
export interface JournalEntry {
  request: CouncilRequest;
  /** 'waiting' en réflexion, 'yes'/'no' répondu, 'late' réponse arrivée trop tard, 'failed' pas de réponse. */
  state: 'waiting' | 'yes' | 'no' | 'late' | 'failed';
  speech: string;
  seconds: number;
}

/** Les plus anciennes questions s'effacent au-delà. */
export const JOURNAL_MAX = 100;

export function addEntry(journal: JournalEntry[], request: CouncilRequest): JournalEntry {
  const entry: JournalEntry = { request, state: 'waiting', speech: '', seconds: 0 };
  journal.unshift(entry);
  if (journal.length > JOURNAL_MAX) journal.length = JOURNAL_MAX;
  return entry;
}

const VERDICT = {
  guerre: { yes: 'Oui, la tribu part en guerre', no: 'Non, pas de guerre pendant un an' },
  paix: { yes: 'Oui, le chef propose la paix', no: 'Non, pas de paix pendant un an' },
  alliance: { yes: 'Oui, le chef propose une alliance', no: "Non, pas d'alliance pendant un an" },
};

function verdict(e: JournalEntry): string {
  if (e.state === 'waiting') return 'Le conseil délibère…';
  const chief = e.request.facts.male ? 'le chef' : 'la cheffe';
  if (e.state === 'failed') return `Pas de réponse, ${chief} a suivi son instinct`;
  if (e.state === 'late') return `Réponse arrivée trop tard, ${chief} a suivi son instinct`;
  return VERDICT[e.request.kind][e.state].replace('le chef', chief);
}

/** Mêmes seuils que ce qui est dit à l'IA. */
const instinct = (lean: number) => (lean >= 1 ? 'plutôt oui' : lean > 0.75 ? 'hésitant' : 'plutôt non');

/** Le journal, de la question la plus récente à la plus ancienne. */
export function renderJournal(journal: JournalEntry[]): string {
  if (!journal.length)
    return `<h3>Décisions de l'IA</h3><p class="sub">Aucune question pour l'instant. Un chef consulte l'IA quand une guerre, une paix ou une alliance se pose vraiment, au plus une fois par an et par tribu.</p>`;
  const items = journal.map((e) => {
    const f = e.request.facts;
    return `<li class="${e.state}">
      <time>${formatDate(e.request.tick)}</time>
      <p class="q">${escapeHtml(f.question)}</p>
      <p class="sub">${escapeHtml(f.chief)}, ${f.male ? 'chef' : 'cheffe'} de la tribu ${escapeHtml(f.tribe)} (${escapeHtml(f.traits.join(', '))})</p>
      <p class="v">${verdict(e)}</p>
      ${e.speech ? `<p class="said">« ${escapeHtml(e.speech)} »</p>` : ''}
      <details data-id="${e.request.id}"><summary>Ce qui a pesé</summary><ul>
        ${f.reasons.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}
        <li>son instinct : ${instinct(f.lean)}</li>
        ${e.seconds ? `<li>temps de réflexion : ${e.seconds < 1 ? "moins d'une seconde" : `${Math.round(e.seconds)} s`}</li>` : ''}
      </ul></details>
    </li>`;
  });
  return `<h3>Décisions de l'IA</h3><ol class="ai-journal">${items.join('')}</ol>`;
}
