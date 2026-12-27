/**
 * La fluidité, mesurée pendant la bataille sur l'appareil de celui qui joue. C'est elle qui dira si le jeu peut rester
 * une page web : deux cents soldats à l'écran, trente images par seconde.
 */
export class Meter {
  private gaps: number[] = [];
  private last = -Infinity;
  /** Le plus de soldats vus à l'écran en même temps. */
  most = 0;
  /** Images par seconde, sur la dernière seconde. */
  now = 0;
  private recent: number[] = [];

  /** Une image vient d'être dessinée. Une pause ou une page cachée ne compte pas. */
  frame(at: number, soldiers: number, counts: boolean): void {
    const gap = at - this.last;
    this.last = at;
    if (gap <= 0 || gap > 1000) return void (this.recent.length = 0);
    this.recent.push(gap);
    let sum = this.recent.reduce((s, g) => s + g, 0);
    while (sum > 1000 && this.recent.length > 1) sum -= this.recent.shift()!;
    this.now = (1000 * this.recent.length) / sum;
    if (!counts) return;
    this.gaps.push(gap);
    this.most = Math.max(this.most, soldiers);
  }

  reset(): void {
    this.gaps = [];
    this.recent = [];
    this.most = 0;
  }

  /** En moyenne, et dans les moments les plus chargés (les cinq images les plus lentes sur cent). null : trop court pour juger. */
  result(): { mean: number; worst: number; most: number } | null {
    if (this.gaps.length < 60) return null;
    const sorted = [...this.gaps].sort((a, b) => b - a), slow = sorted.slice(0, Math.max(1, Math.round(sorted.length * 0.05)));
    const rate = (list: number[]) => (1000 * list.length) / list.reduce((s, g) => s + g, 0);
    return { mean: rate(sorted), worst: rate(slow), most: this.most };
  }
}
