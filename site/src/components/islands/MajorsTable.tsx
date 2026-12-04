// Every major at a school, sortable, with year and degree switches. Shows the top
// LIMIT rows until the reader asks for the rest.

import { useMemo, useState } from 'preact/hooks';
import { money, ordinal, shortMajor, yearsOut } from '../../lib/format';
import { Icon, Seg } from './ui';

const YEARS = [1, 4, 5, 7];
const LIMIT = 15;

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
  const [showAll, setShowAll] = useState(false);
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
  const header = (key: SortKey, label: string, num = true, extra = '') => (
    <th scope="col" data-num={num || undefined} class={extra} aria-sort={sort.key === key ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" class="sort" onClick={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : key !== 'name' }))}>
        {label}
        {sort.key === key && <Icon name="chevronDown" size={12} class={sort.desc ? '' : 'rotate-180'} />}
      </button>
    </th>
  );
  const reported = rows.filter((r) => r.e[yi] != null).length;

  return (
    <div class="card overflow-hidden">
      <div class="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <Seg label="Years after graduating" value={year} options={YEARS.map((y) => ({ value: y, label: yearsOut(y) }))} onChange={setYear} />
        {degrees.length > 1 && <Seg label="Degree level" value={cred} options={degrees.map(([c, label]) => ({ value: c, label }))} onChange={setCred} />}
        <p class="ml-auto px-1 text-xs text-ink-3">
          {reported} of {rows.length} {cred === 3 ? 'majors' : 'programs'} report earnings {yearsOut(year)}
        </p>
      </div>
      <div class="overflow-x-auto">
        <table class="dt">
          <thead>
            <tr>
              {header('name', cred === 3 ? 'Major' : 'Program', false)}
              {header('earn', 'Median earnings')}
              {header('pct', 'Among peers')}
              {header('debt', 'Median debt', true, 'hidden sm:table-cell')}
            </tr>
          </thead>
          <tbody>
            {(showAll ? sorted : sorted.slice(0, LIMIT)).map((r) => (
              <tr>
                <td class="min-w-[13rem]">
                  <a class="row-link font-medium" href={r.url} title={r.name}>
                    {shortMajor(r.name)}
                  </a>
                </td>
                <td data-num class="min-w-[10rem]">
                  {r.e[yi] != null ? (
                    <span class="inline-flex w-full items-center justify-end gap-3">
                      <span class="hidden h-1.5 w-20 overflow-hidden rounded-full bg-sunken sm:block">
                        <span class="block h-full rounded-full bg-earn" style={{ width: `${((r.e[yi] as number) / max) * 100}%` }} />
                      </span>
                      <span class="font-semibold tnum">{money(r.e[yi])}</span>
                    </span>
                  ) : (
                    <span class="text-xs text-ink-3">Not reported</span>
                  )}
                </td>
                <td data-num class="whitespace-nowrap">
                  {r.p[yi] != null ? (
                    <span class="pct" title={`#${r.r[yi]} of ${r.of[yi]} programs`}>
<i>
<b style={{ width: `${r.p[yi]}%` }} />
</i>
{ordinal(r.p[yi] as number)}
</span>
                  ) : r.r[yi] != null ? (
                    <span class="text-xs text-ink-2 tnum">
                      #{r.r[yi]} of {r.of[yi]}
                    </span>
                  ) : (
                    <span class="text-ink-3">-</span>
                  )}
                </td>
                <td data-num class="hidden tnum text-ink-2 sm:table-cell">
                  {r.debt != null ? money(r.debt) : <span class="text-ink-3">-</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sorted.length > LIMIT && (
        <div class="border-t border-line px-4 py-3 text-center">
          <button type="button" class="btn btn-ghost btn-sm" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
            {showAll ? 'Show fewer' : `Show all ${sorted.length} ${cred === 3 ? 'majors' : 'programs'}`}
            <Icon name="chevronDown" size={14} class={showAll ? 'rotate-180' : ''} />
          </button>
        </div>
      )}
    </div>
  );
}
