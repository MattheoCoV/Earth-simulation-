import { escapeHtml } from './chronicle';
import { icon } from './icons';
import { renderJournal, type JournalEntry } from './ai-journal';
import type { AiSettings } from '../llm/ollama';

export interface AiStatus {
  /** 'off' pas testé, 'ok' connecté, 'error' problème. */
  state: 'off' | 'testing' | 'ok' | 'error';
  models: string[];
  message: string;
  /** Questions posées et réponses reçues depuis l'ouverture. */
  asked: number;
  answered: number;
}

/** Le panneau « IA locale » : réglages, état de la connexion, et comment installer Ollama. */
export function renderAiPanel(s: AiSettings, st: AiStatus, journal: JournalEntry[] = []): string {
  const origin = location.origin;
  const models = st.models.length ? st.models : s.model ? [s.model] : [];
  const status =
    st.state === 'ok'
      ? `<p class="ai-status ok">${icon('check', 16)}Ollama répond. ${st.models.length} modèle${st.models.length > 1 ? 's' : ''} installé${st.models.length > 1 ? 's' : ''}.${st.asked ? ` Conseils tenus : ${st.answered} sur ${st.asked}.` : ''}</p>`
      : st.state === 'testing'
        ? `<p class="ai-status">Connexion à Ollama…</p>`
        : st.state === 'error'
          ? `<p class="ai-status error">${escapeHtml(st.message)}</p>`
          : '';
  return `
    <button class="close" aria-label="Fermer">${icon('x', 20)}</button>
    <h2>IA locale</h2>
    <p class="sub">Avec Ollama sur ton ordinateur, les chefs réfléchissent vraiment avant une guerre, une paix ou une alliance, et un conteur peut raconter l'histoire d'une tribu. Le reste de la vie quotidienne garde le cerveau rapide. Rien ne part sur Internet.</p>
    <form class="ai-form">
      <label class="ai-switch"><input type="checkbox" name="on" ${s.on ? 'checked' : ''}> Faire réfléchir les chefs avec l'IA locale</label>
      <label>Adresse d'Ollama<input name="url" value="${escapeHtml(s.url)}" spellcheck="false" autocomplete="off"></label>
      <label>Modèle<select name="model">${models.length ? models.map((m) => `<option ${m === s.model ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('') : '<option value="">(aucun trouvé)</option>'}</select></label>
      <button type="button" class="ai-test link-btn">${icon('rotate-ccw', 14)}Tester la connexion</button>
    </form>
    ${status}
    ${renderJournal(journal)}
    <h3>Installer Ollama</h3>
    <ol class="ai-steps">
      <li>Sur Mac, ouvre ce site dans Chrome : Safari bloque la connexion à Ollama.</li>
      <li>Télécharge Ollama sur <a href="https://ollama.com/download" target="_blank" rel="noopener">ollama.com</a> et installe-le.</li>
      <li>Dans un terminal, installe un petit modèle qui parle bien français, par exemple : <code>ollama pull gemma3:4b</code></li>
      <li>Autorise ce site à lui parler. Quitte Ollama, puis relance-le avec la variable <code>OLLAMA_ORIGINS=${escapeHtml(origin)}</code>.
        <ul>
          <li>Windows : <code>setx OLLAMA_ORIGINS "${escapeHtml(origin)}"</code> puis relance Ollama.</li>
          <li>Mac : <code>launchctl setenv OLLAMA_ORIGINS "${escapeHtml(origin)}"</code> puis relance Ollama (à refaire après un redémarrage du Mac).</li>
          <li>Linux : <code>OLLAMA_ORIGINS=${escapeHtml(origin)} ollama serve</code></li>
        </ul>
      </li>
      <li>Reviens ici, touche « Tester la connexion ». Si le navigateur demande l'accès aux appareils du réseau local, accepte.</li>
    </ol>
    <p class="sub">Sur téléphone, ça ne marche pas : l'IA tourne sur l'ordinateur. Pendant qu'un chef réfléchit (quelques secondes), le temps s'arrête.</p>`;
}
