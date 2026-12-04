// The brand mark as SVG markup, shared by the header logo, favicons, app icons and share
// images: a navy tile holding an earnings distribution (a normal curve) whose top tail,
// past the 76th percentile, turns green. It says what the site measures: where graduates
// land, and who lands on the high end.

export const BRAND = {
  navy: '#1b2b4b',
  paper: '#f5f3ef',
  green: '#2f7d55',
};

// The curve on a 32-unit grid: mean 16, standard deviation 4.2, peak 17 units tall.
const MEAN = 16;
const SD = 4.2;
const curveY = (x: number) => 25.5 - 17 * Math.exp(-((x - MEAN) ** 2) / (2 * SD * SD));
const curve = (from: number, to: number, steps: number) =>
  'M' +
  Array.from({ length: steps + 1 }, (_, i) => {
    const x = from + ((to - from) * i) / steps;
    return `${x.toFixed(2)} ${curveY(x).toFixed(2)}`;
  }).join('L');
const SPLIT = MEAN + 0.7 * SD;
const STROKE = 'fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"';
const GLYPH =
  `<path d="${curve(3, SPLIT, 36)}" stroke="${BRAND.paper}" ${STROKE}/>` +
  `<path d="${curve(SPLIT, 29, 18)}" stroke="${BRAND.green}" ${STROKE}/>`;

interface MarkOptions {
  /** Square corners and extra padding, for maskable app icons. */
  maskable?: boolean;
}

export function markSvg({ maskable = false }: MarkOptions = {}): string {
  const radius = maskable ? 0 : 7.5;
  // Maskable icons shrink the glyph into the safe zone.
  const scale = maskable ? 0.72 : 0.84;
  const shift = (32 - 32 * scale) / 2;
  // The curve's ink spans y 6.5 to 27.5 on the grid, one unit below center: lift it.
  const lift = shift - scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${radius}" fill="${BRAND.navy}"/><g transform="translate(${shift} ${lift}) scale(${scale})">${GLYPH}</g></svg>`;
}
