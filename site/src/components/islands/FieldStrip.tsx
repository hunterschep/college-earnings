// Every program in a field as one dot, placed by median earnings. One school is
// highlighted. Data comes from /data/fields/{cip}.json, shared by all pages for the field.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { clip, money, rank as rankLabel, shortSchool, yearsOut } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import { linear, niceDomain, niceTicks, swarm } from '../../lib/scale';
import type { FieldYear } from '../../lib/types';
import { Seg } from './ui';
import { cached, loadJson } from '../../lib/load';

const YEARS = [1, 4, 5, 7];

interface FieldData {
  id: string;
  name: string;
  years: FieldYear[];
  rows: ProgramRow[];
}

/** A field's distribution and programs; shared with the leaderboard and embed card. */
export const loadField = cached((id: string) => loadJson<FieldData>(`/data/fields/${encodeURIComponent(id)}.json`, 'Field'));

interface Props {
  fieldId: string;
  highlight?: number | null;
  year?: number;
  showYears?: boolean;
  height?: number;
}

export default function FieldStrip({ fieldId, highlight = null, year: initialYear = 5, showYears = true, height = 190 }: Props) {
  const [data, setData] = useState<FieldData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState(initialYear);
  const [width, setWidth] = useState(0); // measured from the container before drawing
  const narrow = width > 0 && width < 500;
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setData(null);
    loadField(fieldId).then(setData, (e: Error) => setError(e.message));
  }, [fieldId]);

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const yi = YEARS.indexOf(year);
  const chart = useMemo(() => {
    if (!data || width === 0) return null;
    const rows = data.rows.filter((r) => r.e[yi] != null).sort((a, b) => (a.e[yi] as number) - (b.e[yi] as number));
    if (rows.length === 0) return null;
    const values = rows.map((r) => r.e[yi] as number);
    const nat = data.years[yi]?.nat?.[1] ?? null;
    const [d0, d1] = niceDomain(Math.min(...values, nat ?? Infinity), Math.max(...values, nat ?? -Infinity), 5);
    const pad = 14;
    const x = linear([d0, d1], [pad, width - pad]);
    const r = rows.length > 600 ? 2.6 : rows.length > 150 ? 3.2 : 4;
    const mid = height / 2 + 8;
    const ys = swarm(values.map(x), r, height / 2 - 34);
    return { rows, values, x, r, mid, ys, nat, ticks: niceTicks(d0, d1, width < 500 ? 3 : 5) };
  }, [data, yi, width, height]);

  const hiIndex = chart ? chart.rows.findIndex((r) => r.s === highlight) : -1;
  const hi = hiIndex >= 0 && chart ? chart.rows[hiIndex] : null;

  return (
    <div>
      {showYears && (
        <div class="mb-4">
          <Seg
            label="Years after graduating"
            value={year}
            options={YEARS.map((y) => ({ value: y, label: narrow ? `${y} ${y === 1 ? 'year' : 'years'}` : yearsOut(y) }))}
            onChange={setYear}
          />
        </div>
      )}
      <div ref={box} class="relative w-full" style={{ height: `${height + 28}px` }}>
        {error && <p class="py-10 text-center text-sm text-ink-2">{error}</p>}
        {!error && !chart && (
          <div class="absolute inset-0 grid place-items-center text-sm text-ink-3">
            {data ? (
              `No programs report earnings ${yearsOut(year)}.`
            ) : (
              <div class="h-16 w-3/4 animate-pulse rounded-full bg-sunken" role="status" aria-label="Loading programs" />
            )}
          </div>
        )}
        {chart && (
          <svg
            width={width}
            height={height + 28}
            onClick={(e) => {
              // Dots carry their row index; the URL comes from the data, never from the DOM.
              const i = (e.target as Element).getAttribute('data-i');
              if (i != null) window.location.href = chart.rows[Number(i)].url;
            }}
            role="img"
            aria-label={`${chart.rows.length} ${data?.name} programs by median earnings ${yearsOut(year, true)}${
              hi ? `. ${hi.name}: ${money(hi.e[yi])}, ${rankLabel(hi.r[yi], chart.rows.length)}` : ''
            }`}
          >
            {chart.ticks.map((t, ti) => (
              <g>
                <line x1={chart.x(t)} x2={chart.x(t)} y1={22} y2={height} stroke="var(--line)" />
                <text
                  x={chart.x(t)}
                  y={height + 20}
                  text-anchor={ti === 0 ? 'start' : ti === chart.ticks.length - 1 ? 'end' : 'middle'}
                  font-size="12"
                  fill="var(--ink-3)"
                  class="tnum"
                >
                  {money(t, true)}
                </text>
              </g>
            ))}
            {chart.nat != null && (
              <g>
                <line
                  x1={chart.x(chart.nat)}
                  x2={chart.x(chart.nat)}
                  y1={20}
                  y2={height}
                  stroke="var(--ink-3)"
                  stroke-width="1.5"
                  stroke-dasharray="3 3"
                />
                <text
                  x={chart.x(chart.nat)}
                  y={13}
                  text-anchor={chart.x(chart.nat) > width / 2 ? 'end' : 'start'}
                  dx={chart.x(chart.nat) > width / 2 ? -6 : 6}
                  font-size="11.5"
                  font-weight="500"
                  fill="var(--ink-2)"
                >
                  {narrow ? 'National median' : 'Typical graduate nationally'} {money(chart.nat, true)}
                </text>
              </g>
            )}
            <g aria-hidden="true">
              {chart.rows.map((row, i) =>
                i === hiIndex ? null : (
                  <circle
                    key={row.s}
                    cx={chart.x(chart.values[i])}
                    cy={chart.mid + chart.ys[i]}
                    r={chart.r}
                    fill="var(--earn)"
                    fill-opacity="0.42"
                    class="strip-dot"
                    data-i={i}
                    data-tip={`${row.name}|${money(row.e[yi])}, ${rankLabel(row.r[yi], chart.rows.length)}`}
                  />
                ),
              )}
            </g>
            {hi && (
              <g>
                <circle cx={chart.x(chart.values[hiIndex])} cy={chart.mid + chart.ys[hiIndex]} r={13} fill="var(--primary)" fill-opacity="0.12" />
                <circle
                  cx={chart.x(chart.values[hiIndex])}
                  cy={chart.mid + chart.ys[hiIndex]}
                  r={7}
                  fill="var(--primary)"
                  stroke="var(--surface)"
                  stroke-width="2.5"
                  data-tip={`${hi.name}|${money(hi.e[yi])}, ${rankLabel(hi.r[yi], chart.rows.length)}`}
                />
                <HighlightLabel
                  x={chart.x(chart.values[hiIndex])}
                  y={chart.mid + chart.ys[hiIndex] - 16}
                  width={width}
                  text={`${clip(shortSchool(hi.name), 30)} ${money(hi.e[yi], true)}`}
                />
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

function HighlightLabel({ x, y, width, text }: { x: number; y: number; width: number; text: string }) {
  const w = text.length * 6.9 + 20;
  const left = Math.min(Math.max(4, x - w / 2), width - w - 4);
  return (
    <g>
      <rect x={left} y={y - 19} width={w} height={24} rx={12} fill="var(--primary)" />
      <text x={left + w / 2} y={y - 3} text-anchor="middle" font-size="12.5" font-weight="600" fill="var(--primary-ink)">
        {text}
      </text>
    </g>
  );
}
