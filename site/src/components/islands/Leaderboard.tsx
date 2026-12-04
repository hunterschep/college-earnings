// Full ranking of one major across colleges, with filters kept in the URL.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { control, money, number, ordinal, yearsOut } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import { loadField } from './FieldStrip';
import { Empty, Icon, Pager, SchoolLogo, Seg, SelectField } from './ui';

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
  const [page, setPage] = useState(0);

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
    setPage(0);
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

  return (
    <div class="card overflow-hidden">
      <div class="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <Seg label="Years after graduating" value={f.year} options={YEARS.map((y) => ({ value: y, label: yearsOut(y) }))} onChange={(y) => set({ year: y })} />
        <SelectField label="State" value={f.state} onChange={(v) => set({ state: v })}>
          <option value="">All states</option>
          {states.map((s) => (
            <option value={s}>{s}</option>
          ))}
        </SelectField>
        <SelectField label="Type of school" value={f.ctl} onChange={(v) => set({ ctl: v })}>
          <option value="">Public and private</option>
          <option value="public">Public</option>
          <option value="private">Private nonprofit</option>
          <option value="forprofit">For-profit</option>
        </SelectField>
        <SelectField label="School size" value={f.size} onChange={(v) => set({ size: v })}>
          {SIZES.map((s) => (
            <option value={s.id}>{s.label}</option>
          ))}
        </SelectField>
        <SelectField label="Minimum graduates measured" value={String(f.minCohort)} onChange={(v) => set({ minCohort: Number(v) })}>
          <option value="0">Any cohort size</option>
          <option value="50">50+ graduates measured</option>
          <option value="100">100+ graduates measured</option>
        </SelectField>
        {filtered && (
          <button type="button" class="btn btn-ghost btn-sm" onClick={() => set({ state: '', ctl: '', size: 'any', minCohort: 0 })}>
            <Icon name="x" size={13} />
            Clear filters
          </button>
        )}
      </div>

      <p class="border-b border-line bg-sunken/40 px-4 py-2 text-xs text-ink-3" aria-live="polite">
        {error
          ? `${error}. Showing the top programs only.`
          : loaded
            ? `${number(list.length)} of ${number(total)} ${fieldName} programs with earnings ${yearsOut(f.year, true)}`
            : 'Loading all programs...'}
      </p>

      {list.length === 0 && loaded ? (
        <Empty title="No programs match these filters">Try a different state or clear the filters.</Empty>
      ) : (
        <div class="overflow-x-auto">
          <table class="dt">
            <thead>
              <tr>
                <th scope="col" class="w-16">Rank</th>
                <th scope="col">College</th>
                <th scope="col" data-num>Median earnings</th>
                <th scope="col" data-num class="hidden sm:table-cell">Percentile</th>
                <th scope="col" data-num class="hidden md:table-cell">Median debt</th>
                <th scope="col" data-num class="hidden md:table-cell">Graduates</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(page * PAGE, page * PAGE + PAGE).map((r, idx) => {
                const i = page * PAGE + idx;
                return (
                  <tr>
                    <td>
                      <span class={`rank ${i < 3 ? `rank-${i + 1}` : ''}`}>{i + 1}</span>
                    </td>
                    <td class="min-w-[15rem]">
                      <div class="flex items-center gap-3">
                        <SchoolLogo id={r.s} name={r.name} logo={r.logo} />
                        <div class="min-w-0">
                          <a class="row-link block truncate font-medium" href={r.url}>
                            {r.name}
                          </a>
                          <div class="text-xs text-ink-3">
                            {r.st}, {control(r.ctl)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td data-num class="font-semibold tnum">
                      {money(r.e[yi])}
                    </td>
                    <td data-num class="hidden sm:table-cell">
                      {r.p[yi] != null ? (
                        <span class="pct">
<i>
<b style={{ width: `${r.p[yi]}%` }} />
</i>
{ordinal(r.p[yi] as number)}
</span>
                      ) : (
                        <span class="text-xs text-ink-3 tnum">#{r.r[yi]}</span>
                      )}
                    </td>
                    <td data-num class="hidden tnum text-ink-2 md:table-cell">
                      {r.debt != null ? money(r.debt) : '-'}
                    </td>
                    <td data-num class="hidden tnum text-ink-3 md:table-cell">
                      {r.n[yi] != null ? number(r.n[yi]) : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} size={PAGE} total={list.length} onPage={setPage} noun="programs" />
    </div>
  );
}
