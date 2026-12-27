/** Les noms écrits sur la carte se partagent la place : chacun note la sienne, et le suivant l'évite. */
export type Box = [number, number, number, number];
export const hits = (a: Box, b: Box): boolean => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
/** Une place libre pour un nom, en glissant un peu vers le haut ou le bas s'il le faut ; null : il n'y en a pas, il reviendra en zoomant. */
export function settle(taken: Box[], x: number, y: number, w: number, h: number, slides: readonly number[] = [0]): Box | null {
  for (const d of slides) {
    const box: Box = [x, y + d, w, h];
    if (taken.some((b) => hits(b, box))) continue;
    taken.push(box);
    return box;
  }
  return null;
}
/** Le bandeau du haut : rien ne s'écrit dessous. */
export const banner = (width: number): Box => [0, 0, width, 70];
