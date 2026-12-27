import type { TribeView } from '../agents/people';
import { type War, weight } from '../society/annals';
import { icon } from './icons';
import { cap } from './lore/model';
import { placeName } from './lore/sheets';
import { outcome, pages, span } from './lore/wars';

/** Remarque les guerres qui viennent de finir. */
export class WarWatch {
  private open = new Set<number>();
  /** @param start vrai quand on ouvre une planète : ce qui est déjà fini n'est pas une nouvelle. */
  look(wars: War[], start: boolean): War[] {
    const done = start ? [] : wars.filter((w) => w.end >= 0 && this.open.has(w.id));
    this.open = new Set(wars.filter((w) => w.end < 0).map((w) => w.id));
    return done;
  }
}

/** Mérite-t-elle une page entière ? Celles de notre peuple, sinon les très grandes. */
export const worthPage = (w: War, own: number): boolean => (own >= 0 ? w.sides.some((s) => s.includes(own)) && w.deeds.length > 0 : weight(w) >= 90);

type Pair = [number, number];
/** Les comptes, camp contre camp : ce que l'on a envoyé, perdu, gagné, pris. */
export function ledgerOf(w: War): [string, Pair][] {
  const count = (kinds: string[]): Pair => [0, 1].map((k) => w.deeds.filter((d) => kinds.includes(d.kind) && d.won === k).length) as Pair;
  const sent = w.deeds.filter((d) => d.kind !== 'mer').reduce<Pair>((s, d) => [s[0] + d.men[0], s[1] + d.men[1]], [0, 0]);
  return ([
    ['Morts', w.dead],
    ['Combattants engagés', sent],
    ['Batailles gagnées', count(['plaine', 'assaut', 'secours', 'mer'])],
    ['Villes prises', count(['prise', 'sac'])],
    ['Navires perdus', w.sunk],
  ] as [string, Pair][]).filter(([, v]) => v[0] + v[1] > 0);
}

/** La fin d'une guerre : une page, le jour de la paix, avec les comptes des deux camps. */
export class WarEndPage {
  onBook: (() => void) | null = null;
  onSee: ((tribe: number) => void) | null = null;
  private tribe = -1;

  constructor(private readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!b) return;
      el.hidden = true;
      if (b.dataset.tribe) this.onSee?.(Number(b.dataset.tribe));
      else if (b.dataset.go === 'livre') this.onBook?.();
      else if (b.dataset.go === 'voir') this.onSee?.(this.tribe);
    });
  }

  close(): void {
    this.el.hidden = true;
  }

  show(w: War, tribes: TribeView[], own: number): void {
    const [A, B] = [tribes[w.a], tribes[w.b]], ours = w.sides.findIndex((s) => s.includes(own));
    this.tribe = w.won === 1 ? w.b : w.a;
    const head = (t: TribeView, k: number) => `<th scope="col"><span class="mark" style="background:rgb(${t.color.join(',')})"></span>${placeName(t)}${w.sides[k].length > 1 ? `<small>et ${w.sides[k].length - 1} ${w.sides[k].length > 2 ? 'alliées' : 'alliée'}</small>` : ''}</th>`;
    const says = ours < 0 ? outcome(w, tribes) : w.won < 0 ? 'Personne n’a gagné. On rentre quand même.' : w.won === ours ? 'Nous l’avons emporté.' : 'Nous avons perdu.';
    // Les pages qui ont compté : une ville prise, puis les batailles les plus dures, remises dans l'ordre.
    const best = [...w.deeds].sort((x, y) => Number(y.kind === 'prise') - Number(x.kind === 'prise') || y.dead[0] + y.dead[1] - x.dead[0] - x.dead[1]).slice(0, 4).sort((x, y) => x.tick - y.tick);
    this.el.innerHTML = `<button class="close" aria-label="Fermer">${icon('x', 20)}</button>
      <p class="kicker">${cap(span(w))}</p>
      <h2>${cap(w.name)}</h2>
      <p class="says">${says}</p>
      <table><thead><tr>${head(A, 0)}<th></th>${head(B, 1)}</tr></thead><tbody>${ledgerOf(w).map(([name, v]) => `<tr><td>${v[0].toLocaleString('fr-FR')}</td><th scope="row">${name}</th><td>${v[1].toLocaleString('fr-FR')}</td></tr>`).join('')}</tbody></table>
      ${pages(best, w, tribes)}
      <div class="row"><button class="go" data-go="livre">Le livre des guerres</button><button data-go="voir">Aller voir</button></div>`;
    this.el.hidden = false;
    this.el.scrollTop = 0;
  }
}
