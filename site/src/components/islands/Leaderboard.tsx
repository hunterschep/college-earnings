// Full ranking of one major across colleges, with filters kept in the URL.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { control, money, number, ordinal, yearsOut } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import { loadField } from './FieldStrip';

const YEARS = [1, 4, 5, 7];
const SIZES = [
  { id: 'any', label: 'Any size', test: () => true },
  { id: 'small', label: 'Under 5,000 students', test: (n: number | null) => n != null && n < 5000 },
  { id: 'mid', label: '5,000 to 15,000', test: (n: number | null) => n != null && n >= 5000 && n < 15000 },
  { id: 'large', label: '15,000 or more', test: (n: number | null) => n != null && n >= 15000 },
];
const PAGE = 50;

interface Filters {
  year: number;
  state: string;
  ctl: string;
  size: string;
  minCohort: number;
}

function readFilters(): Filters {
  const q = new URLSearchParams(window.location.search);
  const year = Number(q.get('year'));
  return {
    year: YEARS.includes(year) ? year : 5,
    state: q.get('state') ?? '',
    ctl: q.get('control') ?? '',
    size: q.get('size') ?? 'any',
    minCohort: Number(q.get('cohort')) || 0,
  };
}

function writeFilters(f: Filters) {
  const q = new URLSearchParams();
  if (f.year !== 5) q.set('year', String(f.year));
  if (f.state) q.set('state', f.state);
  if (f.ctl) q.set('control', f.ctl);
  if (f.size !== 'any') q.set('size', f.size);
  if (f.minCohort) q.set('cohort', String(f.minCohort));
  const s = q.toString();
  history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
}

interface Props {
  fieldId: string;
  fieldName: string;
  initial: ProgramRow[];
}

export default function Leaderboard({ fieldId, fieldName, initial }: Props) {
  const [rows, setRows] = useState<ProgramRow[]>(initial);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState<Filters>({ year: 5, state: '', ctl: '', size: 'any', minCohort: 0 });
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    setF(readFilters());
    loadField(fieldId).then(
      (d) => {
        setRows(d.rows);
        setLoaded(true);
      },
      (e: Error) => setError(e.message),
    );
  }, [fieldId]);

  useEffect(() => {
    if (loaded) writeFilters(f);
    setShown(PAGE);
  }, [f, loaded]);

  const yi = YEARS.indexOf(f.year);
  const states = useMemo(() => [...new Set(rows.map((r) => r.st))].sort(), [rows]);
  const sizeTest = SIZES.find((s) => s.id === f.size)?.test ?? (() => true);
  const list = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            r.e[yi] != null &&
            (!f.state || r.st === f.state) &&
            (!f.ctl || r.ctl === f.ctl) &&
            sizeTest(r.size) &&
            (r.n[yi] ?? 0) >= f.minCohort,
        )
        .sort((a, b) => (b.e[yi] as number) - (a.e[yi] as number)),
    [rows, f, yi],
  );
  const total = rows.filter((r) => r.e[yi] != null).length;
  const filtered = f.state || f.ctl || f.size !== 'any' || f.minCohort > 0;
  const set = (patch: Partial<Filters>) => setF((cur) => ({ ...cur, ...patch }));
  const select = 'h-9 rounded-lg border border-line bg-surface px-2.5 text-sm';

  return (
    <div>
      <div class="flex flex-wrap items-center gap-2 mb-5">
        <div class="seg" role="group" aria-label="Years after graduating">
          {YEARS.map((y) => (
            <button type="button" aria-pressed={y === f.year} onClick={() => set({ year: y })}>
              {yearsOut(y)}
            </button>
          ))}
        </div>
        <select class={select} aria-label="State" value={f.state} onChange={(e) => set({ state: (e.target as HTMLSelectElement).value })}>
          <option value="">All states</option>
          {states.map((s) => (
            <option value={s}>{s}</option>
          ))}
        </select>
        <select class={select} aria-label="Type of school" value={f.ctl} onChange={(e) => set({ ctl: (e.target as HTMLSelectElement).value })}>
          <option value="">Public and private</option>
          <option value="public">Public</option>
          <option value="private">Private nonprofit</option>
          <option value="forprofit">For-profit</option>
        </select>
        <select class={select} aria-label="School size" value={f.size} onChange={(e) => set({ size: (e.target as HTMLSelectElement).value })}>
          {SIZES.map((s) => (
            <option value={s.id}>{s.label}</option>
          ))}
        </select>
        <select
          class={select}
          aria-label="Minimum graduates measured"
          value={String(f.minCohort)}
          onChange={(e) => set({ minCohort: Number((e.target as HTMLSelectElement).value) })}
        >
          <option value="0">Any cohort size</option>
          <option value="50">50+ graduates measured</option>
          <option value="100">100+ graduates measured</option>
        </select>
        {filtered && (
          <button type="button" class="text-sm link ml-1" onClick={() => set({ state: '', ctl: '', size: 'any', minCohort: 0 })}>
            Clear filters
          </button>
        )}
      </div>

      {error && <p class="text-sm text-ink-2 mb-4">{error}. Showing the top programs only.</p>}
      <p class="text-sm text-ink-2 mb-3" aria-live="polite">
        {loaded
          ? `${number(list.length)} of ${number(total)} ${fieldName} programs with earnings ${yearsOut(f.year, true)}`
          : 'Loading all programs...'}
      </p>

      {list.length === 0 && loaded ? (
        <p class="panel p-8 text-center text-ink-2">No programs match these filters. Try a different state or clear the filters.</p>
      ) : (
        <div class="panel overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-left text-ink-2 border-b border-line">
              <tr>
                <th scope="col" class="py-2.5 pl-4 pr-2 font-semibold w-14">Rank</th>
                <th scope="col" class="py-2.5 px-3 font-semibold">College</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right">Median earnings</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">Nationally</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right hidden md:table-cell">Median debt</th>
                <th scope="col" class="py-2.5 pl-3 pr-4 font-semibold text-right hidden md:table-cell">Measured</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, shown).map((r, i) => (
                <tr class={`border-b border-line last:border-0 ${i < 3 ? 'bg-earn-faint/50' : ''}`}>
                  <td class="py-2.5 pl-4 pr-2 font-semibold tnum text-ink-2">{i + 1}</td>
                  <td class="py-2.5 px-3 min-w-[14rem]">
                    <a class="link font-semibold" href={r.url}>{r.name}</a>
                    <div class="text-xs text-ink-2">
                      {r.st}, {control(r.ctl)}
                    </div>
                  </td>
                  <td class="py-2.5 px-3 text-right font-semibold tnum whitespace-nowrap">{money(r.e[yi])}</td>
                  <td class="py-2.5 px-3 text-right hidden sm:table-cell whitespace-nowrap">
                    {r.p[yi] != null ? <span class="chip">{ordinal(r.p[yi] as number)} pct</span> : <span class="text-ink-2 tnum">#{r.r[yi]}</span>}
                  </td>
                  <td class="py-2.5 px-3 text-right tnum hidden md:table-cell">{r.debt != null ? money(r.debt) : '-'}</td>
                  <td class="py-2.5 pl-3 pr-4 text-right tnum text-ink-2 hidden md:table-cell">{r.n[yi] != null ? number(r.n[yi]) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.length > shown && (
        <button type="button" class="mt-4 btn btn-quiet" onClick={() => setShown((n) => n + PAGE * 2)}>
          Show more ({number(list.length - shown)} left)
        </button>
      )}
    </div>
  );
}
