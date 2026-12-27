import type { Ship } from './ships';

/**
 * Les navires de fer, vus de côté : le vapeur et ses mâts qui ne servent plus à rien, le cargo et ses boîtes, le cuirassé et ses tourelles,
 * le porte-avions et sa piste, le sous-marin et son kiosque.
 */
export type Steamer = 'vapeur' | 'cargo' | 'cuirassé' | 'porteavions' | 'sousmarin';
/** Les cheminées de chacun : [le long, hauteur du sommet], pour la fumée. */
export const FUNNELS: Record<Steamer, [number, number][]> = { vapeur: [[-0.02, 0.34], [0.13, 0.34]], cargo: [[-0.36, 0.36]], cuirassé: [[-0.05, 0.36], [0.08, 0.36]], porteavions: [[0.03, 0.36]], sousmarin: [] };
export const isSteamer = (rig: string | undefined): rig is Steamer => rig !== undefined && rig in FUNNELS;
/** Les couleurs des boîtes d'un cargo. */
export const CRATES: [number, number, number][] = [[176, 72, 52], [58, 98, 128], [206, 158, 66], [92, 124, 84], [196, 190, 178]];

export function drawSteamer(ctx: CanvasRenderingContext2D, L: number, s: Ship, rig: Steamer): void {
  const tribe = `rgb(${s.color.join()})`, war = rig === 'cuirassé' || rig === 'porteavions', rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(L * x, -L * (y + h), L * w, L * h);
  };
  if (rig === 'sousmarin') {
    // Un dos rond qui dépasse à peine, un kiosque, un canon, et deux tuyaux pour voir et respirer.
    ctx.fillStyle = 'rgb(62,72,78)';
    ctx.beginPath();
    ctx.ellipse(0, L * 0.005, L * 0.5, L * 0.062, 0, Math.PI, 0);
    ctx.fill();
    rect(-0.44, -0.01, 0.86, 0.016, 'rgb(118,130,134)');
    rect(-0.08, 0.04, 0.17, 0.085, 'rgb(78,90,96)');
    rect(-0.08, 0.1, 0.17, 0.022, tribe);
    rect(0, 0.12, 0.014, 0.1, 'rgb(120,130,134)');
    rect(0.04, 0.12, 0.012, 0.07, 'rgb(120,130,134)');
    rect(0.18, 0.05, 0.13, 0.014, 'rgb(48,56,60)');
    return;
  }
  if (rig === 'porteavions') {
    // La piste dépasse des deux bouts ; l'îlot est tout seul au milieu.
    rect(-0.36, 0.07, 0.76, 0.05, 'rgb(96,102,106)');
    rect(-0.51, 0.115, 1.03, 0.026, 'rgb(70,72,76)');
    rect(-0.47, 0.137, 0.94, 0.007, 'rgb(214,206,180)');
    rect(-0.03, 0.14, 0.15, 0.13, 'rgb(136,142,146)');
    rect(-0.01, 0.21, 0.11, 0.026, 'rgb(52,62,70)');
    for (const x of [-0.42, -0.32, -0.22, 0.24, 0.36]) {
      rect(x - 0.035, 0.15, 0.075, 0.019, 'rgb(172,178,170)');
      rect(x - 0.035, 0.15, 0.014, 0.036, tribe);
      rect(x + 0.002, 0.163, 0.022, 0.012, 'rgb(74,92,104)');
    }
  } else if (rig === 'cargo') {
    for (let k = 0; k < 7; k++)
      for (let h = 0; h < 2 + ((k * 5) % 2); h++) {
        const c = CRATES[(k * 3 + h * 2) % CRATES.length];
        rect(-0.24 + k * 0.095, 0.08 + h * 0.062, 0.088, 0.056, `rgb(${c.join()})`);
      }
    rect(-0.45, 0.08, 0.14, 0.2, 'rgb(236,234,228)');
    rect(-0.46, 0.24, 0.16, 0.045, 'rgb(64,78,92)');
  } else {
    rect(-0.26, 0.08, war ? 0.46 : 0.56, 0.075, war ? 'rgb(150,154,156)' : 'rgb(238,232,216)');
    if (!war) for (let k = 0; k < 8; k++) rect(-0.23 + k * 0.066, 0.105, 0.028, 0.022, 'rgb(70,64,58)');
    ctx.strokeStyle = war ? 'rgb(96,100,102)' : 'rgb(92,68,44)';
    ctx.lineWidth = Math.max(0.7, L * 0.016);
    ctx.beginPath();
    for (const x of war ? [-0.14, 0.2] : [-0.32, 0.34]) ctx.moveTo(L * x, -L * 0.08), ctx.lineTo(L * x, -L * (war ? 0.44 : 0.42));
    ctx.stroke();
    if (war) {
      // Deux tourelles, et leurs canons qui dépassent.
      for (const [x, d] of [[0.32, 1], [-0.36, -1]]) {
        rect(x - 0.05, 0.075, 0.1, 0.055, 'rgb(122,126,130)');
        ctx.strokeStyle = 'rgb(74,78,82)';
        ctx.lineWidth = Math.max(0.8, L * 0.02);
        ctx.beginPath();
        ctx.moveTo(L * x, -L * 0.108);
        ctx.lineTo(L * (x + 0.15 * d), -L * 0.122);
        ctx.stroke();
      }
    }
  }
  for (const [x, top] of FUNNELS[rig]) {
    rect(x - 0.032, 0.1, 0.064, top - 0.1, war ? 'rgb(118,122,126)' : 'rgb(44,40,40)');
    rect(x - 0.034, top - 0.11, 0.068, 0.055, tribe);
  }
  // La coque de fer : droite, sombre, rouge sous la ligne de flottaison.
  const hull = (top: number, foot: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-L * 0.49, -L * top);
    ctx.lineTo(L * 0.5, -L * (top + (rig === 'cargo' ? 0.03 : 0.015)));
    ctx.lineTo(L * (0.47 - 0.05 * (foot + 0.08)), L * foot);
    ctx.lineTo(-L * 0.44, L * foot);
    ctx.closePath();
    ctx.fill();
  };
  hull(0.085, 0.075, 'rgb(136,52,42)');
  hull(0.085, 0.045, war ? 'rgb(108,114,118)' : rig === 'cargo' ? 'rgb(38,58,72)' : 'rgb(38,36,40)');
  rect(-0.48, 0.062, 0.97, 0.016, war ? 'rgb(172,176,178)' : 'rgb(226,218,200)');
  if (s.sail === 'roulée') return;
  // La fumée reste derrière.
  for (const [x, top] of FUNNELS[rig])
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = `rgba(${rig === 'cargo' ? '150,146,142' : '92,86,82'},${0.42 * (1 - k / 6)})`;
      ctx.beginPath();
      ctx.arc(L * (x - 0.07 * k - 0.012 * s.roll * k), -L * (top + 0.03 + 0.045 * k), L * (0.035 + 0.018 * k), 0, Math.PI * 2);
      ctx.fill();
    }
}
