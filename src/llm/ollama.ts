/**
 * Client minimal pour Ollama (une IA qui tourne sur l'ordinateur de l'utilisateur).
 * Tout se passe entre la page et http://localhost:11434 : rien ne part sur Internet.
 */

export interface AiSettings {
  on: boolean;
  url: string;
  model: string;
}

const KEY = 'earth-sim-ia-locale';
export const DEFAULT_URL = 'http://localhost:11434';

export function loadSettings(): AiSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<AiSettings>;
    return { on: !!s.on, url: s.url || DEFAULT_URL, model: s.model ?? '' };
  } catch {
    return { on: false, url: DEFAULT_URL, model: '' };
  }
}

export function saveSettings(s: AiSettings): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

const base = (url: string) => url.replace(/\/+$/, '');

/** Les modèles installés ; une erreur claire si Ollama ne répond pas (pas lancé, ou site non autorisé). */
export async function listModels(url: string): Promise<string[]> {
  let res: Response;
  try {
    res = await fetch(`${base(url)}/api/tags`, { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new Error('injoignable');
  }
  if (res.status === 403) throw new Error('refusé');
  if (!res.ok) throw new Error(`erreur ${res.status}`);
  const data = (await res.json()) as { models?: { name: string }[] };
  return (data.models ?? []).map((m) => m.name);
}

/** Une question, une réponse en JSON qui suit le schéma donné. */
export async function askJson<T>(s: AiSettings, system: string, user: string, schema: object, timeoutMs = 40000): Promise<T> {
  const res = await fetch(`${base(s.url)}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: s.model,
      stream: false,
      format: schema,
      options: { temperature: 0.8, num_predict: 300 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`erreur ${res.status}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return JSON.parse(data.message?.content ?? '{}') as T;
}

/** Du texte libre (pour raconter). */
export async function askText(s: AiSettings, system: string, user: string, timeoutMs = 90000): Promise<string> {
  const res = await fetch(`${base(s.url)}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: s.model,
      stream: false,
      options: { temperature: 0.9, num_predict: 500 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`erreur ${res.status}`);
  const data = (await res.json()) as { message?: { content?: string } };
  return (data.message?.content ?? '').trim();
}
