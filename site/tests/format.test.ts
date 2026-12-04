import { describe, expect, it } from 'vitest';
import { money, ordinal, premium, share, topShare } from '../src/lib/format';
import { niceTicks, swarm } from '../src/lib/scale';

describe('format', () => {
  it('formats money in full and compact', () => {
    expect(money(105665)).toBe('$105,665');
    expect(money(105665, true)).toBe('$106K');
    expect(money(1_250_000, true)).toBe('$1.3M');
    expect(money(null)).toBe('Not reported');
  });
  it('builds ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 92, 100].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '92nd', '100th',
    ]);
  });
  it('never shows Top 0%', () => {
    expect(topShare(1, 1200)).toBe('Top 1%');
    expect(topShare(24, 299)).toBe('Top 9%');
  });
  it('formats shares and premiums', () => {
    expect(share(0.1666)).toBe('17%');
    expect(premium(120, 100)).toBe('+20%');
    expect(premium(90, 100)).toBe('-10%');
    expect(premium(90, null)).toBe('');
  });
});

describe('scale', () => {
  it('makes round ticks', () => {
    expect(niceTicks(34000, 272000, 5)).toEqual([50000, 100000, 150000, 200000, 250000]);
  });
  it('stacks dots that share a column and keeps loners on the line', () => {
    const ys = swarm([0, 0, 0, 100], 3, 100);
    expect(ys[0]).toBe(0);
    expect(ys[1]).toBe(-7);
    expect(ys[2]).toBe(7);
    expect(ys[3]).toBe(0);
  });
  it('compresses tall stacks', () => {
    const ys = swarm(Array(41).fill(0), 3, 35);
    expect(Math.max(...ys.map(Math.abs))).toBeLessThanOrEqual(35);
  });
});
