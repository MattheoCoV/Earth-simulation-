/**
 * La finesse du dessin suit ce que l'appareil peut faire.
 * Une grande ville a des milliers de choses à peindre : si les images arrivent trop lentement pendant un moment, on peint avec des pixels
 * un peu plus gros, plutôt que de laisser l'écran saccader. Dès que tout va bien depuis longtemps, on revient au plus fin.
 */
const LEVELS = [1, 0.75, 0.55];
/** Au-delà de tant de millisecondes par image, c'est trop lent ; en dessous, il reste de la marge (un téléphone qui économise sa batterie ne dessine que toutes les 33 ms). */
const SLOW = 62, QUICK = 36;
/** Il faut tant d'images lentes de suite pour décider ; et tant d'images rapides. */
const PATIENCE = 24, CALM = 400;

export class Sharpness {
  private level = 0;
  private slow = 0;
  private quick = 0;
  /** Revenir au plus fin a déjà échoué : on attend deux fois plus longtemps avant de réessayer. */
  private wait = CALM;

  get scale(): number {
    return LEVELS[this.level];
  }

  /** `dt` : le temps depuis l'image d'avant, quand les deux ont été dessinées. Dit si la finesse vient de changer. */
  frame(dt: number): boolean {
    // Un onglet qui revient, une planète qui s'ouvre : cela ne dit rien du dessin.
    if (dt > 1500) return false;
    this.slow = dt > SLOW ? this.slow + 1 : Math.max(0, this.slow - 2);
    this.quick = dt < QUICK ? this.quick + 1 : 0;
    if (this.slow >= PATIENCE && this.level < LEVELS.length - 1) {
      this.level++;
      this.slow = this.quick = 0;
      this.wait = Math.min(this.wait * 2, 6400);
      return true;
    }
    if (this.quick >= this.wait && this.level > 0) {
      this.level--;
      this.slow = this.quick = 0;
      return true;
    }
    return false;
  }
}
