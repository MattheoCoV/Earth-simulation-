import type { Camera } from '../render/camera';

/**
 * Gestes sur la carte : glisser pour se déplacer, pincer ou molette pour zoomer,
 * toucher/cliquer pour choisir une case.
 */
export function attachMapInput(el: HTMLElement, cam: Camera, onTap: (sx: number, sy: number) => void, onChange: () => void) {
  const pointers = new Map<number, { x: number; y: number }>();
  let downAt = 0;
  let moved = 0;
  let pinchDist = 0;

  const pos = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pinch = () => {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };

  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, pos(e));
    if (pointers.size === 1) {
      downAt = performance.now();
      moved = 0;
    } else if (pointers.size === 2) {
      pinchDist = pinch().d;
      moved = Infinity; // un pincement n'est jamais un « toucher »
    }
  });

  el.addEventListener('pointermove', (e) => {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = pos(e);
    if (pointers.size === 1) {
      cam.panBy(p.x - prev.x, p.y - prev.y);
      moved += Math.hypot(p.x - prev.x, p.y - prev.y);
      pointers.set(e.pointerId, p);
    } else if (pointers.size === 2) {
      const before = pinch();
      pointers.set(e.pointerId, p);
      const after = pinch();
      cam.panBy(after.mx - before.mx, after.my - before.my);
      if (pinchDist > 0) cam.zoomAt(after.d / pinchDist, after.mx, after.my);
      pinchDist = after.d;
    }
    onChange();
  });

  const up = (e: PointerEvent) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (p && pointers.size === 0 && moved < 8 && performance.now() - downAt < 500) onTap(p.x, p.y);
    if (pointers.size === 1) pinchDist = 0;
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', (e) => pointers.delete(e.pointerId));

  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      cam.zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top);
      onChange();
    },
    { passive: false },
  );

  // Safari sur Mac : le pincement du pavé tactile arrive en « gesture », pas en molette.
  let gestureScale = 1;
  const gesture = (e: Event & { scale?: number; clientX?: number; clientY?: number }) => {
    e.preventDefault();
    const scale = e.scale ?? 1;
    if (e.type === 'gesturestart') gestureScale = scale;
    else if (gestureScale > 0 && scale > 0) {
      const r = el.getBoundingClientRect();
      cam.zoomAt(scale / gestureScale, (e.clientX ?? r.left + r.width / 2) - r.left, (e.clientY ?? r.top + r.height / 2) - r.top);
      gestureScale = scale;
      onChange();
    }
  };
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) el.addEventListener(t, gesture as EventListener, { passive: false });
}
