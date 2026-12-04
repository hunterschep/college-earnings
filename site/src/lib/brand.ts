// The brand mark as SVG markup, shared by the header logo, favicons, app icons and share
// images: a flat forest-green tile with a drawn "CE" monogram. The middle bar of the E carries the
// earnings color, the only accent in the mark.

export const BRAND = {
  green: '#1f4636',
  paper: '#f5f3ef',
  accent: '#e07a45',
};

interface MarkOptions {
  /** Square corners and extra padding, for maskable app icons. */
  maskable?: boolean;
}

export function markSvg({ maskable = false }: MarkOptions = {}): string {
  const radius = maskable ? 0 : 7.5;
  // Glyphs are drawn on a 32-unit grid; maskable icons shrink them into the safe zone.
  const scale = maskable ? 0.72 : 1;
  const shift = (32 - 32 * scale) / 2;
  const glyphs =
    `<path d="M15.18 11.91A5.5 5.5 0 1 0 15.18 20.09" fill="none" stroke="${BRAND.paper}" stroke-width="3"/>` +
    `<path d="M18.5 9h8.5v3h-5.5v8h5.5v3h-8.5z" fill="${BRAND.paper}"/>` +
    `<rect x="22.5" y="14.5" width="4.5" height="3" fill="${BRAND.accent}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="${radius}" fill="${BRAND.green}"/><g transform="translate(${shift} ${shift}) scale(${scale})">${glyphs}</g></svg>`;
}
