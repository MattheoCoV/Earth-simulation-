import type { PeopleView } from '../../agents/people';
import { AGES } from '../../mind/inventions';
import type { ChronicleEvent } from '../../events/chronicle';
import { dateLabel, escapeHtml } from '../chronicle';
import { icon } from '../icons';
import { momentKind } from '../moments';
import type { Negative } from './develop.worker';
import { CLOSE, huddle, type Leaf, type Shot, shotOf, spare, wanted } from './roll';
import { dropLeaf, keepLeaf, type Kept, prune, readAlbum } from './store';
import { STYLES, styleOf } from './styles';

/** La taille d'une image, en points. */
export const PRINT_W = 720, PRINT_H = 480;
/** Entre deux essais (le temps que les arbres de cet endroit soient prêts), et entre deux images. */
const RETRY_MS = 90, REST_MS = 5000, TRIES = 24;

/** Dessine cet endroit ; renvoie faux tant que le paysage n'est pas prêt (sauf si `now` dit de s'en contenter). */
export type Paint = (ctx: CanvasRenderingContext2D, s: Shot, w: number, h: number, night: boolean, anyway: boolean) => boolean;

/** L'album de la planète : une image des grands moments, faite comme on savait en faire ce jour-là. */
export class Album {
  on = true;
  paint: Paint | null = null;
  onGo: ((l: Leaf) => void) | null = null;
  /** Une image vient d'être rangée. `fresh` : la première faite de cette manière sur cette planète. */
  onLeaf: ((l: Leaf, fresh: boolean) => void) | null = null;
  onChange: (() => void) | null = null;
  /** Ce que l'on regarde quand on demande une image soi-même. */
  view: (() => Shot | null) | null = null;
  leaves: Kept[] = [];
  private planet = '';
  private queue: Shot[] = [];
  private tries = 0;
  private next = 0;
  private canvas: HTMLCanvasElement | null = null;
  private room: Worker | null = null;
  private readonly baths = new Map<number, { shot: Shot; planet: string }>();
  private readonly urls = new Map<number, string>();
  /** L'image ouverte en grand. */
  private shown = -1;
  private leaving = -1;

  constructor(private readonly big: HTMLElement) {
    big.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, act = t.closest<HTMLElement>('[data-do]')?.dataset.do;
      if (act) this.act(act);
      // (Un toucher à côté de l'image la referme.)
      else if (t === big) this.close();
    });
    let from = 0;
    big.addEventListener('pointerdown', (e) => (from = e.clientX));
    big.addEventListener('pointerup', (e) => Math.abs(e.clientX - from) > 60 && this.turn(e.clientX < from ? -1 : 1));
  }

  // --- Prendre ---

  /** Une autre planète, ou la même reprise plus tôt : on ouvre son livre. */
  async open(planet: string, tick: number, planets: () => Promise<readonly { id: string }[]>): Promise<void> {
    this.close();
    for (const u of this.urls.values()) URL.revokeObjectURL(u);
    this.urls.clear();
    this.planet = planet;
    this.leaves = [];
    this.queue = [];
    try {
      const kept = (await readAlbum(planet)).sort((a, b) => a.tick - b.tick || a.id - b.id);
      if (this.planet !== planet) return;
      // La planète a été gardée un peu avant la dernière image : ce jour-là reviendra.
      for (const l of kept) if (l.tick > tick) void dropLeaf(planet, l.id).catch(() => {});
      this.leaves = [...kept.filter((l) => l.tick <= tick), ...this.leaves];
      this.onChange?.();
      void prune(new Set([planet, ...(await planets()).map((c) => c.id)])).catch(() => {});
    } catch {
      /* rangement refusé (navigation privée) : l'album vaut pour cette visite */
    }
  }

  hear(events: readonly ChronicleEvent[], v: PeopleView, own: number): void {
    if (!this.on) return;
    for (const e of events) {
      // (Une image se peint sur la planète : la Lune a sa propre vue.)
      if (e.about?.base !== undefined) continue;
      const s = shotOf(e, momentKind(e.text), v, own);
      if (!s || !wanted(this.leaves, s) || this.queue.some((q) => q.tribe === s.tribe)) continue;
      this.queue.push(s);
      if (this.queue.length > 2) this.queue.splice(this.queue.indexOf(this.queue.slice(this.tries ? 1 : 0).reduce((a, b) => (b.weight < a.weight ? b : a))), 1);
    }
  }

  /** Une image de ce que l'on regarde, tout de suite. */
  take(): void {
    const s = this.view?.();
    if (!s) return;
    this.queue.unshift({ ...s, mine: true });
    this.tries = this.next = 0;
  }

  /** À chaque image de l'écran : il y a peut-être quelque chose à peindre. */
  step(now: number, v: PeopleView): void {
    const s = this.queue[0];
    if (!s || now < this.next || !this.paint || document.hidden) return;
    // (En accéléré, une petite tribu a pu lever le camp entre-temps.)
    if (!s.mine && s.span === CLOSE) Object.assign(s, huddle(v, s.tribe));
    this.canvas ??= Object.assign(document.createElement('canvas'), { width: PRINT_W, height: PRINT_H });
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!this.paint(ctx, s, PRINT_W, PRINT_H, 'night' in STYLES[styleOf(s.age)], ++this.tries >= TRIES)) return void (this.next = now + RETRY_MS);
    this.queue.shift();
    this.tries = 0;
    this.next = now + REST_MS;
    void this.develop(s);
  }

  private async develop(shot: Shot): Promise<void> {
    const style = styleOf(shot.age), planet = this.planet, id = Date.now() * 100 + (this.baths.size % 100), canvas = this.canvas!, seed = shot.tick % 9973;
    try {
      if (typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap !== 'undefined') {
        this.room ??= this.darkroom();
        this.baths.set(id, { shot, planet });
        const bitmap = await createImageBitmap(canvas);
        this.room.postMessage({ id, bitmap, style, seed } satisfies Negative, [bitmap]);
        return;
      }
      // Un navigateur qui ne sait pas dessiner à part : on le fait ici.
      const ctx = canvas.getContext('2d')!, img = ctx.getImageData(0, 0, PRINT_W, PRINT_H);
      STYLES[style].make({ data: img.data, w: PRINT_W, h: PRINT_H }, seed);
      ctx.putImageData(img, 0, 0);
      canvas.toBlob((blob) => blob && this.keep(id, shot, planet, blob), 'image/jpeg', 0.86);
    } catch (e) {
      this.baths.delete(id);
      console.warn('Image perdue', e);
    }
  }

  private darkroom(): Worker {
    const w = new Worker(new URL('./develop.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }: MessageEvent<{ id: number; blob: Blob | null }>) => {
      const b = this.baths.get(data.id);
      this.baths.delete(data.id);
      if (b && data.blob) this.keep(data.id, b.shot, b.planet, data.blob);
    };
    return w;
  }

  private keep(id: number, shot: Shot, planet: string, blob: Blob): void {
    if (planet !== this.planet) return;
    const leaf: Kept = { ...shot, id, style: styleOf(shot.age), planet, blob }, fresh = !this.leaves.some((l) => l.style === leaf.style);
    this.leaves.push(leaf);
    void keepLeaf(leaf).catch(() => {});
    const extra = spare(this.leaves);
    if (extra >= 0) this.drop(extra);
    this.onLeaf?.(leaf, fresh);
    this.onChange?.();
    if (shot.mine) this.show(id);
  }

  private drop(id: number): void {
    this.leaves = this.leaves.filter((l) => l.id !== id);
    void dropLeaf(this.planet, id).catch(() => {});
    const u = this.urls.get(id);
    if (u) URL.revokeObjectURL(u), this.urls.delete(id);
  }

  // --- Regarder ---

  private url(l: Kept): string {
    let u = this.urls.get(l.id);
    if (!u) this.urls.set(l.id, (u = URL.createObjectURL(l.blob)));
    return u;
  }

  /** La page du carnet : la plus récente d'abord. */
  render(): string {
    const list = [...this.leaves].reverse();
    const keep = `<button class="go" data-album="prendre">${icon('image-plus', 17)}Garder ce que je regarde</button>`;
    if (!list.length)
      return `<p class="sub">Au prochain grand moment, quelqu’un en fera une image, comme on sait en faire à son époque : au charbon sur une paroi, en mosaïque, à l’encre et à l’or, ou avec un appareil photo.</p>${keep}`;
    return `<p class="sub">${list.length} image${list.length > 1 ? 's' : ''} de cette planète. Chaque époque fait les siennes à sa façon.</p>${keep}
      <div class="album">${list.map((l) => `<figure><button data-leaf="${l.id}" aria-label="Voir en grand"><img src="${this.url(l)}" alt="${escapeHtml(l.text)}" width="${PRINT_W}" height="${PRINT_H}" loading="lazy"></button><figcaption><b>${escapeHtml(l.place)}, ${dateLabel(l.tick).replace(/^A/, 'a')}</b><i>${STYLES[l.style].name}</i></figcaption></figure>`).join('')}</div>`;
  }

  /** Un toucher dans la page ; vrai s'il était pour nous. */
  click(t: HTMLElement): boolean {
    if (t.closest('[data-album]')) return this.take(), true;
    const l = t.closest<HTMLElement>('[data-leaf]');
    if (l) this.show(Number(l.dataset.leaf));
    return !!l;
  }

  get opened(): boolean {
    return !this.big.hidden;
  }

  show(id: number): void {
    const l = this.leaves.find((x) => x.id === id);
    if (!l) return this.close();
    if (this.leaving !== id) this.leaving = -1;
    this.shown = id;
    const k = this.leaves.indexOf(l), side = (by: number, name: string, sign: string) => `<button class="turn ${name}" data-do="${name}" aria-label="${by < 0 ? 'Image d’avant' : 'Image d’après'}" ${this.leaves[k + by] ? '' : 'disabled'}>${icon(sign, 24)}</button>`;
    this.big.innerHTML = `<figure class="${l.style}">
      <img src="${this.url(l)}" alt="${escapeHtml(l.text)}" width="${PRINT_W}" height="${PRINT_H}">
      <figcaption><p class="kicker">${STYLES[l.style].name}${l.age >= 0 ? ` · ${escapeHtml(AGES[l.age] ?? '')}` : ''}</p><h2>${escapeHtml(l.place)}, ${dateLabel(l.tick).replace(/^A/, 'a')}</h2><p>${escapeHtml(l.text)}</p>
        <div class="row"><button class="go" data-do="aller">${icon('locate', 17)}Y aller</button><button data-do="garder">${icon('download', 17)}Enregistrer</button><button data-do="jeter">${icon('trash', 17)}${this.leaving === id ? 'Vraiment ?' : 'Jeter'}</button></div>
      </figcaption></figure>
      ${side(-1, 'avant', 'arrow-left')}${side(1, 'apres', 'arrow')}
      <button class="close" data-do="fermer" aria-label="Fermer">${icon('x', 22)}</button>`;
    this.big.hidden = false;
  }

  close(): void {
    this.shown = this.leaving = -1;
    this.big.hidden = true;
  }

  /** Tourner la page : -1 pour remonter le temps. */
  turn(by: number): void {
    const l = this.leaves[this.leaves.findIndex((x) => x.id === this.shown) + by];
    if (this.opened && l) this.show(l.id);
  }

  private act(what: string): void {
    const l = this.leaves.find((x) => x.id === this.shown);
    if (what === 'fermer' || !l) this.close();
    else if (what === 'avant') this.turn(-1);
    else if (what === 'apres') this.turn(1);
    else if (what === 'aller') this.close(), this.onGo?.(l);
    else if (what === 'garder') {
      const a = document.createElement('a');
      a.href = this.url(l);
      a.download = `${l.place.toLowerCase().replace(/[^a-zà-ÿ0-9]+/g, '-')}-${dateLabel(l.tick).toLowerCase().replace(/[^a-z0-9]+/g, '-')}.jpg`;
      a.click();
    } else if (what === 'jeter') {
      if (this.leaving !== l.id) (this.leaving = l.id), this.show(l.id);
      else {
        const k = this.leaves.indexOf(l), near = this.leaves[k + 1] ?? this.leaves[k - 1];
        this.drop(l.id);
        this.onChange?.();
        if (near) this.show(near.id);
        else this.close();
      }
    }
  }
}
