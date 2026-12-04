// Up to four colleges side by side: summary rows, then every major any of them offers.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { INCOME_BRACKETS, money, ordinal, share, yearsOut } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import { savedIncome } from './IncomePicker';
import { useSearch } from './Search';

const YEARS = [1, 4, 5, 7];
const MAX = 4;

interface SchoolData {
  id: number;
  name: string;
  city: string;
  state: string;
  url: string;
  earn: (number | null)[];
  netPrice: number | null;
  netByIncome: (number | null)[];
  debt: number | null;
  admit: number | null;
  completion: number | null;
  size: number | null;
  pct5: number | null;
  programs: ProgramRow[];
}

const cache = new Map<number, Promise<SchoolData>>();
function loadSchool(id: number): Promise<SchoolData> {
  if (!cache.has(id)) {
    cache.set(
      id,
      fetch(`/data/schools/${id}.json`).then((r) => {
        if (!r.ok) throw new Error(`College ${id} not found`);
        return r.json() as Promise<SchoolData>;
      }),
    );
  }
  return cache.get(id)!;
}

/** Ramp step 1-5 for an earnings value on a shared scale. */
function step(v: number, lo: number, hi: number): number {
  if (hi <= lo) return 3;
  return Math.min(5, Math.max(1, Math.ceil(((v - lo) / (hi - lo)) * 5)));
}

function idsFromUrl(): number[] {
  const raw = new URLSearchParams(window.location.search).get('s') ?? '';
  return [...new Set(raw.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, MAX);
}

export default function CompareGrid({ families }: { families: Record<string, string> }) {
  const [ids, setIds] = useState<number[]>([]);
  const [data, setData] = useState<Map<number, SchoolData>>(new Map());
  const [errors, setErrors] = useState<string[]>([]);
  const [year, setYear] = useState(5);
  const [income, setIncome] = useState(-1);
  const [sharedOnly, setSharedOnly] = useState(false);
  const [cred, setCred] = useState(3);
  const [query, setQuery] = useState('');
  const { results } = useSearch(query, ['school']);

  useEffect(() => {
    setIds(idsFromUrl());
    setIncome(savedIncome());
  }, []);

  useEffect(() => {
    history.replaceState(null, '', ids.length ? `?s=${ids.join(',')}` : window.location.pathname);
    ids.forEach((id) => {
      if (data.has(id)) return;
      loadSchool(id).then(
        (d) => setData((m) => new Map(m).set(id, d)),
        (e: Error) => {
          setErrors((list) => [...list, e.message]);
          setIds((list) => list.filter((x) => x !== id));
        },
      );
    });
  }, [ids]);

  const schools = ids.map((id) => data.get(id)).filter((d): d is SchoolData => d != null);
  const yi = YEARS.indexOf(year);

  const groups = useMemo(() => {
    const byCip = new Map<string, { name: string; url: string; cells: Map<number, ProgramRow> }>();
    for (const s of schools) {
      for (const p of s.programs) {
        if (p.cred !== cred) continue;
        if (!byCip.has(p.c)) byCip.set(p.c, { name: p.major, url: p.majorUrl, cells: new Map() });
        byCip.get(p.c)!.cells.set(s.id, p);
      }
    }
    const rows = [...byCip.entries()]
      .map(([cip, r]) => ({ cip, ...r, best: Math.max(...[...r.cells.values()].map((p) => p.e[yi] ?? -1)) }))
      .filter((r) => !sharedOnly || r.cells.size === schools.length)
      .filter((r) => r.best > 0);
    const fam = new Map<string, typeof rows>();
    for (const r of rows) {
      const k = r.cip.slice(0, 2);
      fam.set(k, [...(fam.get(k) ?? []), r]);
    }
    return [...fam.entries()]
      .map(([k, list]) => ({ family: families[k] ?? 'Other', rows: list.sort((a, b) => b.best - a.best) }))
      .sort((a, b) => b.rows.length - a.rows.length);
  }, [schools, yi, sharedOnly, families, cred]);

  const values = groups.flatMap((g) => g.rows.flatMap((r) => [...r.cells.values()].map((p) => p.e[yi]))).filter((v): v is number => v != null);
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 1;
  const cols = `minmax(11rem, 1.2fr) repeat(${Math.max(schools.length, 1)}, minmax(9.5rem, 1fr))`;

  const add = (id: number) => {
    setQuery('');
    setIds((list) => (list.includes(id) || list.length >= MAX ? list : [...list, id]));
  };

  const summary: { label: string; render: (s: SchoolData) => string }[] = [
    { label: `Median earnings, ${yearsOut(year)}`, render: (s) => money(s.earn[yi]) },
    { label: income < 0 ? 'Average net price' : `Net price, income ${INCOME_BRACKETS[income]}`, render: (s) => money(income < 0 ? s.netPrice : s.netByIncome[income]) },
    { label: 'Median debt', render: (s) => money(s.debt) },
    { label: 'Admission rate', render: (s) => share(s.admit) },
    { label: 'Graduation rate', render: (s) => share(s.completion) },
  ];

  return (
    <div class="min-h-[85vh]">
      <div class="flex flex-wrap items-center gap-2 mb-6">
        <div class="relative w-full sm:w-80">
          <input
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            placeholder={ids.length >= MAX ? 'Remove a college to add another' : 'Add a college'}
            disabled={ids.length >= MAX}
            aria-label="Add a college"
            class="h-10 w-full rounded-lg border border-line bg-surface px-3 outline-none focus:border-earn disabled:opacity-60"
          />
          {results.length > 0 && (
            <ul class="absolute z-30 mt-1 w-full rounded-xl border border-line bg-surface p-1 shadow-xl">
              {results.slice(0, 6).map((r) => (
                <li>
                  <button type="button" class="w-full rounded-lg px-3 py-2 text-left hover:bg-earn-faint" onClick={() => add(Number(r.id.slice(1)))}>
                    <span class="font-semibold">{r.name}</span>
                    <span class="block text-xs text-ink-2">{r.sub}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div class="seg" role="group" aria-label="Years after graduating">
          {YEARS.map((y) => (
            <button type="button" aria-pressed={y === year} onClick={() => setYear(y)}>
              {yearsOut(y)}
            </button>
          ))}
        </div>
        <select
          class="h-9 rounded-lg border border-line bg-surface px-2.5 text-sm"
          aria-label="Family income for net price"
          value={String(income)}
          onChange={(e) => setIncome(Number((e.target as HTMLSelectElement).value))}
        >
          <option value="-1">Any family income</option>
          {INCOME_BRACKETS.map((b, i) => (
            <option value={String(i)}>Family income {b}</option>
          ))}
        </select>
        <select
          class="h-9 rounded-lg border border-line bg-surface px-2.5 text-sm"
          aria-label="Degree level"
          value={String(cred)}
          onChange={(e) => setCred(Number((e.target as HTMLSelectElement).value))}
        >
          <option value="3">Bachelor's majors</option>
          <option value="5">Master's programs</option>
          <option value="7">Professional programs</option>
          <option value="6">Doctoral programs</option>
        </select>
        <label class="inline-flex items-center gap-2 text-sm">
          <input type="checkbox" checked={sharedOnly} onChange={(e) => setSharedOnly((e.target as HTMLInputElement).checked)} />
          Shared majors only
        </label>
      </div>

      {errors.length > 0 && <p class="mb-4 text-sm text-ink-2">{errors.join('. ')}.</p>}

      {ids.length === 0 ? (
        <div class="panel p-10 text-center">
          <p class="text-lg font-semibold">Add up to four colleges to compare</p>
          <p class="mt-1 text-ink-2">Search above. You'll see every major they offer, side by side.</p>
        </div>
      ) : (
        <div class="panel overflow-x-auto">
          <div class="min-w-fit">
            <div class="grid border-b border-line" style={{ gridTemplateColumns: cols }}>
              <div class="sticky left-0 bg-surface p-4" />
              {ids.map((id) => {
                const s = data.get(id);
                return (
                  <div class="p-4 border-l border-line">
                    {s ? (
                      <>
                        <a class="link font-semibold leading-tight" href={s.url}>{s.name}</a>
                        <div class="text-xs text-ink-2">{s.city}, {s.state}</div>
                      </>
                    ) : (
                      <div class="text-sm text-ink-3">Loading...</div>
                    )}
                    <button type="button" class="mt-2 text-xs link text-ink-2" onClick={() => setIds((list) => list.filter((x) => x !== id))}>
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
            {summary.map((row) => (
              <div class="grid border-b border-line text-sm" style={{ gridTemplateColumns: cols }}>
                <div class="sticky left-0 bg-surface px-4 py-2.5 text-ink-2">{row.label}</div>
                {schools.map((s) => (
                  <div class="px-4 py-2.5 border-l border-line font-semibold tnum">{row.render(s)}</div>
                ))}
              </div>
            ))}
            {groups.map((g) => (
              <div>
                <div class="sticky left-0 px-4 pt-5 pb-2 text-sm font-semibold text-ink">{g.family}</div>
                {g.rows.map((r) => (
                  <div class="grid text-sm" style={{ gridTemplateColumns: cols }}>
                    <div class="sticky left-0 bg-surface px-4 py-1.5 leading-tight">
                      <a class="link" href={r.url}>{r.name}</a>
                    </div>
                    {schools.map((s) => {
                      const p = r.cells.get(s.id);
                      const v = p?.e[yi] ?? null;
                      return (
                        <div class="px-1.5 py-1">
                          {v != null && p ? (
                            <a
                              href={p.url}
                              class={`tile-${step(v, lo, hi)} flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 ${v === r.best && r.cells.size > 1 ? 'ring-2 ring-mark' : ''}`}
                              data-tip={`${s.name}|${r.name}|${money(v)}${p.p[yi] != null ? `, ${ordinal(p.p[yi] as number)} percentile` : ''}`}
                            >
                              <span class="font-semibold tnum">{money(v, true)}</span>
                              {p.p[yi] != null && <span class="text-xs tnum">{ordinal(p.p[yi] as number)}</span>}
                            </a>
                          ) : (
                            <span class="block px-2.5 py-1.5 text-xs text-ink-3">{p ? 'Not reported' : '-'}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            ))}
            <div class="h-3" />
          </div>
        </div>
      )}
      {schools.length > 0 && (
        <p class="mt-4 text-sm text-ink-2">
          Tiles show median earnings {yearsOut(year, true)} and the program's percentile among the same major nationally. A yellow ring marks
          the highest in each row.
        </p>
      )}
    </div>
  );
}
