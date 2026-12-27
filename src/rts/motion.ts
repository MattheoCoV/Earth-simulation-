import { Act } from './battle';
import type { KindId } from './units';

/** Où en est le corps d'un soldat, en angles (radians) et en parts de sa taille. */
export interface Motion {
  /** Hauteur des hanches, buste penché en avant, jambes gauche et droite, bras gauche et droit (négatif : levé devant). */
  hip: number;
  lean: number;
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  /** Longueur du bras droit : il se replie quand il tire la corde à lui. */
  foldR: number;
  /** L'arme : 0 au repos, 1 pointée ; et de combien elle avance (ou recule) dans la main. */
  level: number;
  thrust: number;
  /** La corde de l'arc, 0 détendue, 1 tirée à la joue. Y a-t-il une flèche dessus ? */
  draw: number;
  nocked: boolean;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const clamp = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Les gestes, calés sur le vrai combat : la corde se tire pendant qu'on vise et se lâche à l'instant où la flèche part,
 * la lance arrive au bout de sa course quand le coup porte.
 * @param at part du geste accomplie (0..1), `gait` : phase de la marche, `speed` : 0 arrêté, 1 au pas, 2 à la course.
 */
export function motionOf(kind: KindId, act: Act, at: number, gait: number, speed: number, breath: number, out: Motion): Motion {
  const t = clamp(at), walk = Math.min(1, speed), run = clamp(speed - 1);
  out.hip = 0.46 + Math.abs(Math.cos(gait)) * 0.018 * walk;
  out.lean = 0.03 + 0.07 * walk + 0.16 * run + 0.012 * Math.sin(breath);
  const swing = Math.sin(gait) * walk * mix(0.55, 0.95, run);
  out.legL = swing;
  out.legR = -swing;
  out.armL = -swing * 0.7;
  out.armR = swing * 0.7;
  out.foldR = 1;
  out.level = out.thrust = out.draw = 0;
  out.nocked = false;
  const shooter = kind === 'archer', gunner = kind === 'mousquetaire';
  if (shooter || gunner) {
    out.armL = -0.95;
    out.armR = -0.6 + swing * 0.3;
  } else {
    // Le bouclier devant soi, la lance droite.
    out.armL = -1.05;
    out.armR = -0.75;
  }
  if (act === Act.Strike || act === Act.Recover) {
    if (shooter || gunner) {
      // Au couteau ou à la crosse : le bras droit s'arme, puis s'abat.
      const up = act === Act.Strike ? ease(clamp(t / 0.6)) - 1.7 * ease(clamp((t - 0.7) / 0.3)) : -0.7 * (1 - ease(clamp(t / 0.5)));
      out.armR = -1.2 - 1.1 * up;
      out.lean += 0.14 - 0.1 * up;
    } else {
      const back = act === Act.Strike ? ease(clamp(t / 0.65)) : 0, hit = act === Act.Strike ? ease(clamp((t - 0.68) / 0.32)) : 1 - ease(clamp(t / 0.55));
      out.level = act === Act.Strike ? Math.min(1, t * 4) : 1;
      out.thrust = -0.17 * back * (1 - hit) + 0.34 * hit;
      out.armR = mix(-1.0, -1.45, hit);
      out.lean += 0.1 + 0.16 * hit - 0.06 * back * (1 - hit);
    }
    out.legL = mix(out.legL, -0.42, 1 - run);
    out.legR = mix(out.legR, 0.38, 1 - run);
  } else if (act === Act.Aim) {
    out.level = Math.min(1, t * 2.5);
    out.legL = -0.24;
    out.legR = 0.28;
    if (shooter) {
      out.draw = ease(clamp((t - 0.22) / 0.62));
      out.nocked = true;
      out.armL = mix(-1.0, -1.62, out.level);
      out.armR = -1.55;
      out.foldR = mix(0.95, 0.42, out.draw);
      out.lean = -0.05 - 0.05 * out.draw;
    } else {
      out.armL = mix(-0.95, -1.5, out.level);
      out.armR = -1.25;
      out.foldR = 0.7;
      out.lean = 0.1 * out.level;
    }
  } else if (act === Act.Reload) {
    if (shooter) {
      // La corde vibre, puis la main va chercher une flèche dans le dos.
      out.level = 1 - ease(clamp((t - 0.12) / 0.2));
      out.armL = mix(-1.0, -1.62, out.level);
      const reach = Math.sin(Math.PI * clamp((t - 0.25) / 0.6));
      out.armR = mix(-0.8, -2.9, reach);
      out.nocked = t > 0.85;
    } else if (gunner) {
      // Le recul, puis la baguette que l'on pousse trois fois dans le canon.
      const kick = 1 - ease(clamp(t / 0.06));
      out.level = 1 - ease(clamp((t - 0.05) / 0.08));
      out.thrust = -0.1 * kick;
      out.lean = -0.1 * kick;
      out.armL = mix(-0.9, -1.5, out.level);
      out.armR = t > 0.2 && t < 0.85 ? -1.75 + 0.45 * Math.sin(t * 46) : -1.0;
      out.foldR = 0.85;
    }
  }
  return out;
}

export const newMotion = (): Motion => ({ hip: 0, lean: 0, legL: 0, legR: 0, armL: 0, armR: 0, foldR: 1, level: 0, thrust: 0, draw: 0, nocked: false });

/** La chute, 0 debout, 1 à terre : lente au départ, puis un petit rebond. */
export function falling(since: number, long = 0.5): number {
  const t = clamp(since / long);
  return t < 0.82 ? (t / 0.82) ** 2.2 : 1 - 0.05 * Math.sin(((t - 0.82) / 0.18) * Math.PI);
}
