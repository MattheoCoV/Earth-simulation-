/** Ce que veulent dire les gestes, sans rien savoir de la bataille. */
export interface Hands {
  /** Un appui bref. `twice` : le deuxième d'affilée ; `more` : ajouter à ce qui est choisi. */
  tap(x: number, y: number, how: { touch: boolean; twice: boolean; more: boolean }): void;
  /** Le clic droit : un ordre, sans passer par la sélection. */
  order(x: number, y: number): void;
  /** Un cadre tiré à la souris ou au doigt. */
  box(x0: number, y0: number, x1: number, y1: number, more: boolean): void;
  /** Le paysage suit le doigt, d'un point de l'écran à l'autre. */
  pan(x0: number, y0: number, x1: number, y1: number): void;
  zoom(factor: number, x: number, y: number): void;
  key(e: KeyboardEvent): void;
}

const SLOP = 9;

/**
 * Au doigt : glisser déplace la vue, pincer zoome, toucher choisit ou commande ; avec le bouton « Cadre », glisser entoure des troupes.
 * À la souris : bouton gauche pour choisir ou tirer un cadre, bouton droit pour ordonner (ou, en glissant, pour déplacer la vue), molette pour zoomer.
 */
export class Controls {
  /** Le prochain glissement du doigt tire un cadre. */
  framing = false;
  /** Où est la souris (null : dehors), pour faire défiler la vue au bord de l'écran. */
  mouse: { x: number; y: number } | null = null;
  private readonly held = new Set<string>();

  constructor(private readonly el: HTMLElement, private readonly lasso: HTMLElement, hands: Hands) {
    const at = new Map<number, { x: number; y: number; x0: number; y0: number }>();
    let mode: 'none' | 'tap' | 'pan' | 'box' | 'pinch' = 'none', button = 0, tapped = { at: 0, x: 0, y: 0 };
    const pos = (e: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const draw = (p: { x: number; y: number; x0: number; y0: number } | null) => {
      lasso.hidden = !p;
      if (p) Object.assign(lasso.style, { left: `${Math.min(p.x, p.x0)}px`, top: `${Math.min(p.y, p.y0)}px`, width: `${Math.abs(p.x - p.x0)}px`, height: `${Math.abs(p.y - p.y0)}px` });
    };
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      const p = pos(e);
      at.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
      button = e.button;
      mode = at.size === 1 ? 'tap' : 'pinch';
      draw(null);
    });
    el.addEventListener('pointermove', (e) => {
      const p = pos(e), was = at.get(e.pointerId);
      if (e.pointerType === 'mouse') this.mouse = p;
      if (!was) return;
      const old = { x: was.x, y: was.y };
      if (mode === 'pinch' && at.size >= 2) {
        const [a, b] = [...at.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y), m0 = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        Object.assign(was, p);
        const d1 = Math.hypot(a.x - b.x, a.y - b.y), m1 = [(a.x + b.x) / 2, (a.y + b.y) / 2];
        hands.pan(m0[0], m0[1], m1[0], m1[1]);
        if (d0 > 8) hands.zoom(d1 / d0, m1[0], m1[1]);
        return;
      }
      Object.assign(was, p);
      if (mode === 'tap' && Math.hypot(p.x - was.x0, p.y - was.y0) > (e.pointerType === 'mouse' ? 5 : SLOP)) {
        mode = e.pointerType === 'mouse' ? (button === 0 ? 'box' : 'pan') : this.framing ? 'box' : 'pan';
        if (mode === 'pan') (old.x = was.x0), (old.y = was.y0);
      }
      if (mode === 'pan') hands.pan(old.x, old.y, p.x, p.y);
      else if (mode === 'box') draw(was);
    });
    const up = (e: PointerEvent, drop: boolean) => {
      const p = at.get(e.pointerId);
      at.delete(e.pointerId);
      if (!p || drop) return void (at.size || ((mode = 'none'), draw(null)));
      const more = e.shiftKey || e.ctrlKey || e.metaKey;
      if (mode === 'box') hands.box(Math.min(p.x, p.x0), Math.min(p.y, p.y0), Math.max(p.x, p.x0), Math.max(p.y, p.y0), more);
      else if (mode === 'tap') {
        if (button === 2) hands.order(p.x, p.y);
        else if (button === 0) {
          const now = performance.now(), twice = now - tapped.at < 340 && Math.hypot(p.x - tapped.x, p.y - tapped.y) < 26;
          tapped = { at: twice ? 0 : now, x: p.x, y: p.y };
          hands.tap(p.x, p.y, { touch: e.pointerType !== 'mouse', twice, more });
        }
      }
      draw(null);
      // Le doigt qui reste après un pincement déplace encore la vue, il ne commande rien.
      mode = at.size ? 'pan' : 'none';
    };
    el.addEventListener('pointerup', (e) => up(e, false));
    el.addEventListener('pointercancel', (e) => up(e, true));
    el.addEventListener('pointerleave', () => (this.mouse = null));
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = pos(e);
      hands.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), p.x, p.y);
    }, { passive: false });
    // Safari sur Mac : le pincement du pavé tactile arrive en « gesture ».
    let scale = 1;
    for (const t of ['gesturestart', 'gesturechange', 'gestureend'])
      el.addEventListener(t, (e) => {
        e.preventDefault();
        const g = e as Event & { scale?: number; clientX?: number; clientY?: number }, p = pos({ clientX: g.clientX ?? 0, clientY: g.clientY ?? 0 });
        if (t === 'gesturechange' && g.scale && scale > 0) hands.zoom(g.scale / scale, p.x, p.y);
        scale = g.scale ?? 1;
      }, { passive: false });
    window.addEventListener('keydown', (e) => {
      this.held.add(e.key);
      hands.key(e);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.key));
    window.addEventListener('blur', () => this.held.clear());
  }

  /** De combien de pixels la vue doit glisser à cette image : les flèches du clavier, ou la souris au bord. */
  drift(dt: number): [number, number] {
    const { held, mouse, el } = this, w = el.clientWidth, h = el.clientHeight, edge = 7;
    let x = (held.has('ArrowRight') ? 1 : 0) - (held.has('ArrowLeft') ? 1 : 0), y = (held.has('ArrowDown') ? 1 : 0) - (held.has('ArrowUp') ? 1 : 0);
    if (mouse && this.lasso.hidden && document.hasFocus()) {
      x += mouse.x < edge ? -1 : mouse.x > w - edge ? 1 : 0;
      y += mouse.y < edge ? -1 : mouse.y > h - edge ? 1 : 0;
    }
    return [Math.sign(x) * dt * 0.7, Math.sign(y) * dt * 0.7];
  }
}
