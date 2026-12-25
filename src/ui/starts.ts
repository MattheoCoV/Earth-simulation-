import { icon } from './icons';

/**
 * Les départs : depuis le tout début, ou sur une planète qui a déjà vécu.
 * Celles-ci sont de vraies parties, laissées seules pendant des dizaines d'années (voir scripts/planetes.ts) :
 * rien n'y est mis en scène, et tout ce que raconte leur chronique est arrivé.
 */
export interface Start {
  id: string;
  /** Le fichier, dans public/planetes. */
  file: string;
  sign: string;
  title: string;
  /** L'année où l'on arrive, et ce qu'on y trouve. */
  year: number;
  about: string;
  /** Ce que dit la caméra en arrivant. */
  arrival: string;
  /** Taille du fichier, en millions d'octets. */
  size: number;
}

export const STARTS: readonly Start[] = [
  { id: 'champs', file: 'premiers-champs.planete', sign: 'wheat', title: 'Les premiers champs', year: 81, about: 'Des villages naissent là où quelqu’un a remarqué que les graines repoussent.', arrival: 'Ils savent faire le feu et commencent à semer.', size: 3.7 },
  { id: 'cites', file: 'premieres-cites.planete', sign: 'landmark', title: 'Les premières cités', year: 131, about: 'Des greniers, des scribes, des remparts, et des voisins qui regardent le grain.', arrival: 'Des cités.', size: 3.7 },
  { id: 'chateaux', file: 'temps-des-chateaux.planete', sign: 'castle', title: 'Le temps des châteaux', year: 191, about: 'Des royaumes, des comtés, des chevaliers, et des milliers de gens qui travaillent la terre.', arrival: 'Des royaumes.', size: 3.7 },
];

const row = (key: string, sign: string, title: string, year: number, about: string) =>
  `<button data-start="${key}">${icon(sign, 24)}<span><b>${title}<i>An ${year}</i></b>${about}</span></button>`;

/** Les planètes déjà vécues, une ligne chacune. */
export const startRows = () => STARTS.map((s) => row(s.id, s.sign, s.title, s.year, s.about)).join('');

/** Le premier écran, pour qui n'a encore aucune planète : par où commencer ? */
export class Welcome {
  /** null : depuis le tout début. */
  onChoose: ((start: Start | null) => void) | null = null;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const key = (e.target as HTMLElement).closest<HTMLElement>('[data-start]')?.dataset.start;
      if (key === undefined) return;
      this.el.hidden = true;
      this.onChoose?.(STARTS.find((s) => s.id === key) ?? null);
    });
  }

  show(): void {
    this.el.innerHTML = `<div class="sheet">
      <img src="./icones/icone-512.png" alt="" width="150" height="150">
      <h1>Earth simulation</h1>
      <p>Une planète, quelques tribus, et l’histoire qu’elles se font toutes seules. À quel moment veux-tu arriver ?</p>
      <div class="starts">${row('', 'flame', 'Avant le premier feu', 1, 'Une planète neuve et quelques bandes de chasseurs. Personne ne sait ce qui va leur arriver.')}${startRows()}</div>
      <p class="sub">Les autres planètes ont déjà vécu, sans que personne y touche. On peut en changer à tout moment avec le bouton Planètes.</p>
    </div>`;
    this.el.hidden = false;
  }
}

/** Va chercher une planète toute prête, en disant où en est le téléchargement (de 0 à 1). */
export async function fetchStart(s: Start, progress: (part: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  const r = await fetch(`./planetes/${s.file}`);
  if (!r.ok || !r.body) throw new Error(`Planète introuvable (${r.status})`);
  // La taille annoncée peut manquer, ou être celle d'avant compression : on se fie à celle qu'on connaît.
  const total = s.size * 1e6, parts: Uint8Array[] = [];
  let got = 0;
  for (const reader = r.body.getReader(); ; ) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    progress(Math.min(0.99, (got += value.length) / total));
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const p of parts) (out.set(p, at), (at += p.length));
  return out;
}
