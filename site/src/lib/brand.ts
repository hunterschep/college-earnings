// The brand mark as SVG markup, shared by the header logo, favicons, app icons and share
// images: a tile of three ridges, peach, sand and sage, like the landscape on the home page.
// The colors run up the site's earnings scale, from the low end to the high end.

export const BRAND = {
  navy: '#1b2b4b',
  paper: '#f5f3ef',
  green: '#2f7d55',
  peach: '#edbb9f',
  sand: '#f3e0b3',
  sage: '#aecfab',
  ridge: '#9a8676',
};

// Ridge lines on a 32-unit grid, left edge to right edge.
const RIDGES = [
  'M0 15.6C3.8 11.6 8.2 10.2 12.4 11.3S21.6 16.4 26 15.4S30.4 13.2 32 12.4',
  'M0 23.6C4.6 22.4 9 21.9 13.2 20.4S22.4 17.6 27 19.4S30.8 21 32 21.4',
];

interface MarkOptions {
  /** Square corners, for maskable app icons (the platform applies its own shape). */
  maskable?: boolean;
}

export function markSvg({ maskable = false }: MarkOptions = {}): string {
  const r = maskable ? 0 : 7.5;
  // Each band fills from its ridge down to the tile's (rounded) bottom edge, so no clip path is needed.
  const fill = (ridge: string) => (r ? `${ridge}V${32 - r}A${r} ${r} 0 0 1 ${32 - r} 32H${r}A${r} ${r} 0 0 1 0 ${32 - r}Z` : `${ridge}V32H0Z`);
  const [upper, lower] = RIDGES;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">` +
    `<rect width="32" height="32" rx="${r}" fill="${BRAND.peach}"/>` +
    `<path d="${fill(upper)}" fill="${BRAND.sand}"/>` +
    `<path d="${fill(lower)}" fill="${BRAND.sage}"/>` +
    RIDGES.map((d) => `<path d="${d}" fill="none" stroke="${BRAND.ridge}" stroke-width="0.9"/>`).join('') +
    `<rect x="0.5" y="0.5" width="31" height="31" rx="${Math.max(r - 0.5, 0)}" fill="none" stroke="rgb(28 25 23 / 0.12)"/>` +
    `</svg>`
  );
}
