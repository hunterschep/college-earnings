// Every major at a school, sortable, with a year switch.

import { useMemo, useState } from 'preact/hooks';
import { money, ordinal, yearsOut } from '../../lib/format';

const YEARS = [1, 4, 5, 7];

export interface MajorRow {
  name: string;
  cred: number;
  degree: string;
  url: string;
  e: (number | null)[];
  p: (number | null)[];
  r: (number | null)[];
  of: number[];
  debt: number | null;
}

type SortKey = 'name' | 'earn' | 'pct' | 'debt';

export default function MajorsTable({ rows: allRows, year: initialYear = 5 }: { rows: MajorRow[]; year?: number }) {
  const degrees = [...new Map(allRows.map((r) => [r.cred, r.degree])).entries()].sort((a, b) => (a[0] === 3 ? -1 : b[0] === 3 ? 1 : a[0] - b[0]));
  const [cred, setCred] = useState(degrees[0]?.[0] ?? 3);
  const rows = useMemo(() => allRows.filter((r) => r.cred === cred), [allRows, cred]);
  const [year, setYear] = useState(initialYear);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'earn', desc: true });
  const yi = YEARS.indexOf(year);

  const sorted = useMemo(() => {
    const val = (r: MajorRow): number | string | null =>
      sort.key === 'name' ? r.name : sort.key === 'earn' ? r.e[yi] : sort.key === 'pct' ? r.p[yi] : r.debt;
    return [...rows].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (va == null && vb == null) return a.name.localeCompare(b.name);
      if (va == null) return 1;
      if (vb == null) return -1;
      const cmp = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number);
      return sort.desc ? -cmp : cmp;
    });
  }, [rows, sort, yi]);

  const max = Math.max(1, ...rows.map((r) => r.e[yi] ?? 0));
  const header = (key: SortKey, label: string, align = 'text-right') => (
    <th scope="col" class={`py-2.5 px-3 font-semibold ${align}`} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button
        type="button"
        class="inline-flex items-center gap-1 hover:text-ink"
        onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'name' }))}
      >
        {label}
        <span aria-hidden="true" class="text-ink-3">{sort.key === key ? (sort.desc ? '↓' : '↑') : ''}</span>
      </button>
    </th>
  );

  return (
    <div>
      <div class="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div class="seg" role="group" aria-label="Years after graduating">
          {YEARS.map((y) => (
            <button type="button" aria-pressed={y === year} onClick={() => setYear(y)}>
              {yearsOut(y)}
            </button>
          ))}
        </div>
        {degrees.length > 1 && (
          <div class="seg" role="group" aria-label="Degree level">
            {degrees.map(([c, label]) => (
              <button type="button" aria-pressed={c === cred} onClick={() => setCred(c)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <p class="text-sm text-ink-2">{rows.length} {cred === 3 ? 'majors' : 'programs'} with reported earnings</p>
      </div>
      <div class="panel overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="text-left text-ink-2 border-b border-line">
            <tr>
              {header('name', cred === 3 ? 'Major' : 'Program', 'text-left')}
              {header('earn', 'Median earnings')}
              {header('pct', 'Among peers')}
              {header('debt', 'Median debt')}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr class="border-b border-line last:border-0 hover:bg-earn-faint/60">
                <td class="py-2.5 px-3 min-w-[12rem]">
                  <a class="link font-medium" href={r.url}>{r.name}</a>
                </td>
                <td class="py-2.5 px-3 text-right min-w-[11rem]">
                  {r.e[yi] != null ? (
                    <span class="inline-flex items-center justify-end gap-2 w-full">
                      <span class="hidden sm:block h-2.5 rounded-r bg-earn/60" style={{ width: `${((r.e[yi] as number) / max) * 5}rem` }} />
                      <span class="font-semibold tnum">{money(r.e[yi])}</span>
                    </span>
                  ) : (
                    <span class="text-ink-3">Not reported</span>
                  )}
                </td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                  {r.p[yi] != null ? (
                    <span class="chip" title={`#${r.r[yi]} of ${r.of[yi]} programs`}>{ordinal(r.p[yi] as number)} pct</span>
                  ) : r.r[yi] != null ? (
                    <span class="text-ink-2 tnum">#{r.r[yi]} of {r.of[yi]}</span>
                  ) : (
                    <span class="text-ink-3">-</span>
                  )}
                </td>
                <td class="py-2.5 px-3 text-right tnum">{r.debt != null ? money(r.debt) : <span class="text-ink-3">-</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
