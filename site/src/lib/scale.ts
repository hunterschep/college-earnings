// Small chart math: linear scales, nice ticks and a beeswarm layout.

export function linear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v: number) => r0 + (v - d0) * k;
}

/** Round tick values covering [min, max], about `count` of them. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const ticks: number[] = [];
  for (let t = Math.ceil(min / step) * step; t <= max + 1e-9; t += step) ticks.push(Math.round(t));
  return ticks;
}

export function niceDomain(min: number, max: number, count = 5): [number, number] {
  const ticks = niceTicks(min, max, count);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : Math.max(1, Math.abs(min) * 0.1);
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
}

/**
 * Beeswarm offsets: dots are bucketed by x into columns one diameter wide and stacked
 * outward from the center line. Tall stacks are compressed to fit maxHalf.
 */
export function swarm(xs: number[], r: number, maxHalf: number): number[] {
  const step = 2 * r + 1;
  const cols = new Map<number, number>();
  const slot = xs.map((x) => {
    const col = Math.round(x / step);
    const i = cols.get(col) ?? 0;
    cols.set(col, i + 1);
    return i;
  });
  const tallest = Math.max(1, ...cols.values());
  const half = Math.ceil((tallest - 1) / 2) * step;
  const squeeze = half > maxHalf ? maxHalf / half : 1;
  return slot.map((i) => (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * step * squeeze);
}

/**
 * Smoothed density from 21 quantiles (0th, 5th, ... 100th): each 5% step spreads evenly
 * over its range, then a Gaussian of width sigma smooths the steps.
 */
export function quantileDensity(q: number[], grid: number[], sigma: number): number[] {
  const raw = grid.map((v) => {
    for (let i = 0; i < 20; i++) if (v >= q[i] && v < q[i + 1]) return 0.05 / Math.max(q[i + 1] - q[i], 1);
    return 0;
  });
  const step = grid[1] - grid[0];
  const reach = Math.ceil((3 * sigma) / step);
  return raw.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -reach; k <= reach; k++) {
      const j = i + k;
      if (j < 0 || j >= grid.length) continue;
      const w = Math.exp(-(((k * step) / sigma) ** 2) / 2);
      sum += raw[j] * w;
      weight += w;
    }
    return sum / weight;
  });
}
