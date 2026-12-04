// College marks: the college's own website icon when we have one (data/logos, served at
// /logos/{id}.png), otherwise its initials on a neutral tile.

const STOP = new Set(['of', 'the', 'and', 'at', 'in', 'for', 'a', '&', 'campus', 'main']);

export function initials(name: string): string {
  const words = name
    .replace(/[-–,/()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP.has(w.toLowerCase()) && /^[A-Za-z]/.test(w));
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0].toUpperCase())
    .join('');
}

export const logoUrl = (id: number) => `/logos/${id}.png`;

/** Tile classes shared by the Astro and Preact versions, by size. */
export const MARK_SIZES = {
  xs: 'size-6 rounded-md text-[0.5rem]',
  sm: 'size-7 rounded-lg text-[0.5625rem]',
  md: 'size-9 rounded-lg text-[0.6875rem]',
  lg: 'size-12 rounded-xl text-sm',
  xl: 'size-16 rounded-xl text-lg',
} as const;
export type MarkSize = keyof typeof MARK_SIZES;
export const MARK_BASE = 'relative grid shrink-0 place-items-center overflow-hidden font-semibold tracking-tight ring-1 ring-inset';
export const MARK_LOGO = 'bg-white ring-black/[0.07]';
export const MARK_INITIALS = 'bg-sunken text-ink-2 ring-line';
