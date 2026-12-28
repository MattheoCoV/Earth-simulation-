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
  {
    id: 'champs', file: 'premiers-champs.planete', sign: 'wheat', title: 'Les premiers champs', year: 161, size: 3.8,
    about: 'Quelques villages viennent de naître au bord de leurs champs. Autour d’eux, neuf tribus sur treize chassent encore.',
    arrival: 'La tribu Tridai sème depuis trente-cinq ans. Presque toutes ses voisines suivent encore le gibier.',
  },
  {
    id: 'cites', file: 'premieres-cites.planete', sign: 'landmark', title: 'Les premières cités', year: 131, size: 4,
    about: 'Eiei, 571 habitants, a l’écriture, des lois et une merveille. Sa voisine Kreiol lui a juré fidélité.',
    arrival: 'On vient de loin voir le pavillon des écrits d’Eiei. Sa voisine Kreiol, à l’abri d’une tour de bois, lui a juré fidélité.',
  },
  {
    id: 'chateaux', file: 'temps-des-chateaux.planete', sign: 'castle', title: 'Le temps des châteaux', year: 221, size: 4.7,
    about: 'Près de 3 000 habitants, une ville libre qui se gouverne seule, des comtes dans leurs châteaux. Elle demande un bon téléphone.',
    arrival: 'Chiate est gouvernée par ses citoyens. Deux comtes, dans leurs châteaux, lui doivent fidélité.',
  },
  {
    id: 'caravelles', file: 'temps-des-caravelles.planete', sign: 'compass', title: 'Le temps des caravelles', year: 236, size: 5.3,
    about: 'La même planète, quinze ans plus tard. Chiate a ses canons, ses arquebuses et sa compagnie, et l’on a déjà nommé deux terres nouvelles. 4 500 habitants : pour un très bon téléphone ou un ordinateur.',
    arrival: 'Des navires de Chiate sont revenus d’une côte que personne n’avait dessinée. Vetchat, elle, s’est entourée d’un fort en étoile. La carte « Monde connu » montre ce qu’il reste à trouver.',
  },
  {
    id: 'vapeur', file: 'temps-de-la-vapeur.planete', sign: 'factory', title: 'Le temps de la vapeur', year: 271, size: 7.4,
    about: 'Toujours la même planète. À Tartur, les cheminées poussent et les champs se vident. Les trains, eux, restent à inventer. 7 600 habitants : plutôt pour un ordinateur.',
    arrival: 'Un vapeur de Chiate vient de découvrir Tartur, 1 600 habitants, qui se croyait seule au monde et vit déjà au sifflet de ses usines. Le bouton Savoirs montre l’arbre des inventions, et ce qu’il manque pour la suite.',
  },
  {
    id: 'moderne', file: 'monde-moderne.planete', sign: 'rocket', title: 'Le monde moderne', year: 287, size: 8.5,
    about: 'Toujours la même planète. Quatre villes ont des fusées, un réseau et des centrales, pendant que huit tribus vivent encore de la chasse et de la cueillette. 8 500 habitants : pour un bon ordinateur.',
    arrival: 'Il y a cinq ans, quelqu’un de Tartur a marché sur la Lune. Vetchat a des robots dans ses usines, le ciel a pris presque un degré, et cinq villes gardent la bombe sans oser s’en servir. Touchez une ville pour voir de quoi elle vit.',
  },
];

const row = (key: string, sign: string, title: string, year: number, about: string) =>
  `<button data-start="${key}">${icon(sign, 24)}<span><b>${title}<i>An ${year}</i></b>${about}</span></button>`;

/** Les planètes déjà vécues, une ligne chacune. */
export const startRows = () => STARTS.map((s) => row(s.id, s.sign, s.title, s.year, s.about)).join('');

/** Le mode Conquête est une page à part (voir src/rts/) : la planète en cours se garde avant qu'on la quitte. */
export const conquestLink = () => `<a class="conquest" href="./conquete.html">${icon('swords', 24)}<span><b>Conquête<i>À l’essai</i></b>Commandez une armée contre une autre. Première étape : la bataille seule, sans ville.</span></a>`;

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
      <p>Une planète, quelques tribus, et l’histoire qu’elles se font toutes seules. À quel moment voulez-vous arriver ?</p>
      <div class="starts">${row('', 'flame', 'Avant le premier feu', 1, 'Une planète neuve et quelques bandes de chasseurs. Personne ne sait ce qui va leur arriver.')}${startRows()}${conquestLink()}</div>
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
