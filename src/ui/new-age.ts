import type { TribeView } from '../agents/people';
import { AGES } from '../mind/inventions';
import { EDIFICES } from '../modern/edifices';
import type { EdificeId } from '../modern/ids';
import { drawBuilding } from '../render/building-sprites';
import type { Kind } from '../render/buildings';
import { tribePalette } from '../render/materials';
import { veinSign } from '../render/veins';
import { VEINS, type VeinKind, capital } from '../veins/kinds';
import { Biome } from '../world/biomes';
import { escapeHtml } from './chronicle';
import { icon } from './icons';
import { bare, standing, treeOf } from './lore/model';

/**
 * Le passage d'un âge : une page, le jour où cela arrive, qui dit ce que l'époque change et ce qu'elle ouvre.
 * Tout vient des tableaux du jeu (savoirs, bâtiments, gisements) ; seuls l'allure et le ton de chaque âge sont écrits ici.
 */
interface Face {
  /** Trois bâtiments qui le résument. */
  town: [Kind, Kind, Kind];
  says: string;
  /** Ce que l'on commence à chercher sous terre. */
  seeks: VeinKind[];
  /** Avant les Lumières, les bâtiments ne sont pas dans le tableau des ouvrages : on les dit ici. */
  builds?: string[];
}
export const FACES: Face[] = [
  { town: ['camp', 'camp', 'camp'], says: 'On marche, on mange, on a peur la nuit. C’est déjà beaucoup.', seeks: [] },
  { town: ['camp', 'chasse', 'camp'], says: 'Une pierre bien taillée, un feu que l’on ne laisse plus mourir. Ce que l’un trouve, les autres le gardent.', seeks: ['obsidienne'] },
  { town: ['camp', 'chasse', 'camp'], says: 'On enterre ses morts, on peint ses mains sur la roche, on coud. Pour la première fois, quelqu’un fait une chose qui ne sert à rien, et tout le monde vient la voir.', seeks: [] },
  { town: ['chasse', 'camp', 'camp'], says: 'L’arc tue de loin, le filet pêche tout seul, et la pirogue passe là où le chemin s’arrête.', seeks: [] },
  { town: ['village', 'grenier', 'ferme'], says: 'On a semé, et l’on attend. Ceux qui marchaient depuis toujours ont une porte, un grenier, et des voisins.', seeks: ['sel'], builds: ['Maisons', 'Grenier', 'Port', 'Rempart', 'Temple ou palais'] },
  { town: ['village', 'potier', 'grenier'], says: 'Une pierre verte a coulé dans le feu. Elle prend la forme que l’on veut, et tout le monde en veut.', seeks: ['cuivre'], builds: ['Forge', 'Four de potier', 'Canaux'] },
  { town: ['village', 'forge', 'tannerie'], says: 'Il faut deux métaux, qui ne viennent jamais du même endroit. On apprend donc à voyager, à compter, et à se méfier.', seeks: ['etain'], builds: ['Tannerie', 'Égouts'] },
  { town: ['cite', 'temple', 'palais'], says: 'Une ville a un nom, des murs et des dettes écrites. Même les morts continuent de donner des ordres.', seeks: ['fer', 'or', 'gemmes'], builds: ['Moulin à eau', 'Aqueduc', 'Atelier de tissage', 'Brasserie'] },
  { town: ['etage', 'moulin', 'tour'], says: 'La charrue retourne les terres lourdes, la roue du moulin travaille à la place des bras, et chacun a juré fidélité à quelqu’un.', seeks: ['salpetre'], builds: ['Château', 'Moulin à vent', 'Halle', 'Bains', 'Hospice', 'Armurerie', 'Fonderie'] },
  { town: ['etage', 'hotel', 'bastion'], says: 'Un livre coûte moins cher qu’un mouton. Un paysan armé d’un tube de fer arrête un chevalier. Et la mer a un autre bord.', seeks: [], builds: ['Imprimerie', 'Fort en étoile'] },
  { town: ['hotel', 'academie', 'manufacture'], says: 'On ne demande plus ce qu’en dit le vieux livre : on pèse, on mesure, et l’on recommence devant témoins.', seeks: ['charbon'] },
  { town: ['facade', 'filature', 'hautfourneau'], says: 'Dans les cafés, on discute du prix du pain, de l’âme, et du droit des rois à décider des deux. Sous les collines, quelqu’un remonte du charbon.', seeks: [] },
  { town: ['rangee', 'gare', 'usine'], says: 'La machine ne dort pas. Les champs se vident, les cheminées montent, et il est la même heure pour tout le monde.', seeks: [] },
  { town: ['immeuble', 'bureaux', 'aerodrome'], says: 'On va plus vite qu’un cheval, puis plus haut qu’un oiseau. La nuit recule au bout d’un fil.', seeks: ['petrole', 'bauxite'] },
  { town: ['residence', 'nucleaire', 'aeroport'], says: 'On a ouvert la plus petite chose du monde. Il en est sorti de quoi éclairer une ville, et de quoi l’effacer.', seeks: ['uranium'] },
  { town: ['verre', 'serveurs', 'eoliennes'], says: 'Une puce grosse comme un ongle en sait plus que toutes les bibliothèques. On lui demande surtout son chemin.', seeks: ['terresrares'] },
  { town: ['jardin', 'reacteur', 'serrehaute'], says: 'On allume un soleil dans une bouteille, on nettoie le ciel, et l’on regarde plus haut.', seeks: [] },
];

/** Quelqu'un vient de changer d'âge. */
export interface Step {
  tribe: number;
  age: number;
  /** Personne n'y était encore entré. */
  first: boolean;
}

/** Suit l'âge de chacun d'un instant à l'autre. */
export class AgeWatch {
  private ages = new Map<number, number>();
  private top = 0;

  /** Qui a changé d'âge depuis la dernière fois ? (`start` : la planète vient de s'ouvrir, on ne fait que lire.) */
  look(tribes: TribeView[], start: boolean): Step[] {
    if (start) (this.ages = new Map()), (this.top = 0);
    const out: Step[] = [];
    let top = this.top;
    for (const t of tribes) {
      if (t.population <= 0) continue;
      const was = this.ages.get(t.id);
      this.ages.set(t.id, Math.max(was ?? 0, t.ageRank));
      top = Math.max(top, t.ageRank);
      // (Une tribu qui se sépare emporte l'âge de sa mère : elle n'entre nulle part.)
      if (!start && was !== undefined && t.ageRank > was) out.push({ tribe: t.id, age: t.ageRank, first: t.ageRank > this.top });
    }
    this.top = top;
    // Deux le même jour : la plus grande passe pour la première.
    const folk = new Map(tribes.map((t) => [t.id, t.population]));
    out.sort((a, b) => b.age - a.age || folk.get(b.tribe)! - folk.get(a.tribe)!);
    out.forEach((s, k) => k && (s.first = false));
    return out;
  }
}

const some = (list: string[], most: number) => {
  // (« et un autre » prendrait la place de son nom : autant l’écrire.)
  const shown = list.length <= most + 1 ? list.length : most;
  return `${list.slice(0, shown).join(', ')}${list.length > shown ? `, et ${list.length - shown} autres` : ''}`;
};

/** Ce que cet âge ouvre à ce peuple. */
export function opens(t: TribeView, age: number): { title: string; html: string }[] {
  const nodes = treeOf().nodes.filter((n) => n.age === age).map((n) => ({ n, known: standing(t, n.key).state === 'su' }));
  const list = (army: boolean) => nodes.filter((x) => (x.n.field === 'armée') === army).sort((a, b) => Number(b.known) - Number(a.known)).map((x) => (x.known ? `<b>${escapeHtml(x.n.name)}</b>` : escapeHtml(x.n.name)));
  const built = (Object.keys(EDIFICES) as EdificeId[]).filter((e) => EDIFICES[e].era === age), name = (e: EdificeId) => escapeHtml(bare(EDIFICES[e].names[0]));
  const wonders = built.filter((e) => EDIFICES[e].wonder);
  return [
    { title: 'À apprendre', html: some(list(false), 7) },
    { title: 'À bâtir', html: some([...(FACES[age].builds ?? []), ...built.filter((e) => !EDIFICES[e].wonder).map(name)], 7) },
    { title: 'Merveilles', html: wonders.length ? `${wonders.map(name).join(', ')}. ${wonders.length > 1 ? 'Une seule de chaque' : 'Une seule'} au monde` : '' },
    { title: 'Pour se battre', html: some(list(true), 6) },
    { title: 'Sous la terre', html: FACES[age].seeks.map((k) => `<span class="vein">${veinSign(k, 18)}${capital(VEINS[k].name)}</span>`).join('') },
  ].filter((x) => x.html);
}

export class NewAgePage {
  onTree: ((tribe: number) => void) | null = null;
  onSee: ((tribe: number) => void) | null = null;
  private tribe = -1;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      el.hidden = true;
      if (b.dataset.go === 'arbre') this.onTree?.(this.tribe);
      else if (b.dataset.go === 'voir') this.onSee?.(this.tribe);
    });
  }

  close(): void {
    this.el.hidden = true;
  }

  show(t: TribeView, s: Step, date: string): void {
    this.tribe = t.id;
    this.el.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button>
      <p class="kicker"><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${escapeHtml(t.city || t.name)} · ${date}</p>
      <h2>${AGES[s.age]}</h2>
      <canvas width="960" height="372" role="img" aria-label="Trois bâtiments de cet âge"></canvas>
      <p class="says">${FACES[s.age].says}</p>
      ${s.first ? `<p class="first">${icon('milestone', 17)}Personne au monde n’y était encore entré.</p>` : ''}
      <dl>${opens(t, s.age).map((o) => `<div><dt>${o.title}</dt><dd>${o.html}</dd></div>`).join('')}</dl>
      <div class="row"><button class="go" data-go="voir">Aller voir</button><button data-go="arbre">L’arbre des savoirs</button></div>`;
    this.el.hidden = false;
    this.el.scrollTop = 0;
    this.paint(t, s.age);
  }

  /** Trois bâtiments côte à côte, à la façon de ce peuple. */
  private paint(t: TribeView, age: number): void {
    const c = this.el.querySelector('canvas')!, g = c.getContext('2d')!, pal = tribePalette({ culture: t.culture, color: t.color }, Biome.Grassland, age >= 7);
    const ground = g.createLinearGradient(0, 200, 0, 350);
    ground.addColorStop(0, 'rgba(122,132,82,0)');
    ground.addColorStop(0.35, 'rgba(122,132,82,0.55)');
    ground.addColorStop(1, 'rgba(96,104,66,0.2)');
    g.fillStyle = ground;
    g.beginPath();
    g.ellipse(480, 272, 470, 70, 0, 0, Math.PI * 2);
    g.fill();
    const big = (k: Kind) => (k in EDIFICES ? EDIFICES[k as EdificeId].wide : 0.8);
    // Celui du milieu devant, les deux autres un peu en retrait.
    for (const [k, x, y, size] of [[0, 178, 250, 132], [2, 782, 250, 132], [1, 480, 272, 146]] as const) drawBuilding(g, t.culture, FACES[age].town[k], pal, x, y, size * Math.min(1, 0.72 + big(FACES[age].town[k]) * 0.3), k === 0 ? 0.5 : k === 2 ? -0.5 : 0.15);
  }
}
