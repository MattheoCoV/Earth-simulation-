import { describe, expect, it } from 'vitest';
import { greying, wearOf } from '../src/render/wear';

/** Les habitants s'habillent comme leur époque. */
describe('Vêtements de chaque époque', () => {
  const blue = [70, 90, 240], red = [230, 60, 50];
  const crowd = (rank: number, female: boolean, color = blue) => Array.from({ length: 300 }, (_, id) => wearOf(id, rank, female, 30, true, color)!);

  it('des peaux d’abord, puis des étoffes, et plus personne torse nu dans une ville moderne', () => {
    expect(wearOf(5, 4, true, 30, true, blue)).toBeNull();
    // À l'Antiquité, qui n'a plus de vêtement se voit encore.
    expect(wearOf(5, 7, true, 30, false, blue)).toBeNull();
    for (const rank of [8, 10, 11, 12, 13, 14, 15, 16]) for (const dressed of [true, false]) expect(wearOf(5, rank, false, 30, dressed, blue)).not.toBeNull();
    expect(crowd(12, false).every((w) => w.legs && w.sleeves)).toBe(true);
  });

  it('la mode change : robes longues, casquettes, puis bras nus et jeans', () => {
    expect(crowd(9, true).every((w) => w.gown === 2)).toBe(true);
    expect(crowd(12, false).filter((w) => w.hat).length).toBeGreaterThan(150);
    expect(crowd(16, false).some((w) => w.hat)).toBe(false);
    expect(crowd(16, true).filter((w) => w.legs).length).toBeGreaterThan(150);
    expect(crowd(16, false).filter((w) => !w.sleeves).length).toBeGreaterThan(80);
    // Une ville n'est pas une armée : il y a bien des tenues différentes.
    expect(new Set(crowd(16, false).map((w) => w.coatCss + w.legsCss)).size).toBeGreaterThan(12);
  });

  it('on reconnaît encore la couleur de chaque ville', () => {
    const mean = (color: number[], c: number) => crowd(16, false, color).reduce((n, w) => n + w.coat[c], 0) / 300;
    expect(mean(blue, 2) - mean(red, 2)).toBeGreaterThan(40);
    expect(mean(red, 0) - mean(blue, 0)).toBeGreaterThan(40);
  });

  it('on grisonne plus tard quand on vit plus vieux', () => {
    const grey = (years: number, rank: number) => Array.from({ length: 500 }, (_, id) => greying(id, years, rank)).filter(Boolean).length / 500;
    expect(grey(42, 3)).toBeGreaterThan(0.7);
    expect(grey(42, 16)).toBe(0);
    expect(grey(75, 16)).toBe(1);
  });
});
