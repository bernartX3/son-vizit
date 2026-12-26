import { box, repeat, sides, strip } from './parts.js';

/** Orman evinin beşik çatısı: mahya x boyunca, üçgen alınlıklar yola bakar. */
export function evCatisi({ width = 6, depth = 5.8 }) {
  const rise = 1.55;
  const eave = 0.5;
  const angle = Math.atan2(rise, depth / 2);
  const slope = (depth / 2 + eave) / Math.cos(angle);
  const boards = 7;
  const rows = 9;
  return [
    ...sides.flatMap(s => repeat(boards, i => {
      const along = slope * (i + .5) / boards;
      const z = along * Math.cos(angle), y = rise + .06 - along * Math.sin(angle);
      // Üstteki tahta alttakinin üstüne biner, yağmur içeri akmasın.
      return box('wood', [width + 1, .035, slope / boards + .07], [0, y + (i % 2) * .008, s * z],
        [.62, .55, .68, .58, .64, .53, .6][(i + (s > 0 ? 3 : 0)) % 7], [s * (angle - .05), 0, 0], .008);
    })),
    box('wood', [width + 1.04, .06, .3], [0, rise + .1, 0], .5),
    ...sides.flatMap(s => repeat(rows, i => {
      const h = rise / rows, y = h * (i + .5);
      const wide = depth * (1 - (i + .1) / rows);
      return wide > .1 ? strip('wood', [.12, h + .012, wide], [s * (width / 2 + .08), y, 0], .56 + (i * 5 % 4) * .05) : [];
    })),
    box('concrete', [.62, 2.3, .62], [width * .22, 1.35, -depth * .2], .72, null, .02),
    box('concrete', [.76, .12, .76], [width * .22, 2.52, -depth * .2], .85, null, .02),
  ];
}
