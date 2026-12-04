// The money scale, shared by charts that color by earnings: brick red for the lowest
// values through sand to dark green for the highest. Matches the --ramp-* tile colors.

export const MONEY_STOPS: [number, number, number][] = [
  [180, 80, 58],
  [235, 165, 140],
  [244, 231, 201],
  [169, 207, 174],
  [39, 108, 73],
];

/** Color at t in [0, 1] along the money scale, optionally starting partway up it. */
export function moneyColor(t: number, from = 0): string {
  const stops = MONEY_STOPS.slice(from);
  const pos = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(pos);
  const f = pos - i;
  return `rgb(${stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * f)).join(' ')})`;
}
