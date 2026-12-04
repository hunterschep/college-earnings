// All colleges ranked by graduate earnings or by how their majors rank within each field.

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SchoolRow } from '../../lib/rows';
import { money, number, share } from '../../lib/format';
import { CollegeCell, ControlSelect, Empty, Pager, Percentile, Rank, Seg, SelectField, SkeletonRows, StateSelect } from './ui';

const GROUPS = [
  { id: '', label: 'All college types' },
  { id: 'research', label: 'Research universities' },
  { id: 'doctoral', label: 'Doctoral universities' },
  { id: 'masters', label: "Master's universities" },
  { id: 'liberal-arts', label: 'Liberal arts colleges' },
  { id: 'baccalaureate', label: 'Baccalaureate colleges' },
  { id: 'special', label: 'Special focus schools' },
];
const PAGE = 50;

export default function SchoolRankings() {
  const [rows, setRows] = useState<SchoolRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'earn' | 'mix'>('earn');
  const [state, setState] = useState('');
  const [ctl, setCtl] = useState('');
  const [group, setGroup] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    fetch(`/data/schools.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Rankings failed to load (${r.status})`);
        return r.json() as Promise<SchoolRow[]>;
      })
      .then(setRows, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => setPage(0), [mode, state, ctl, group]);

  const states = useMemo(() => [...new Set((rows ?? []).map((r) => r.st))].sort(), [rows]);
  const list = useMemo(() => {
    const key = (r: SchoolRow) => (mode === 'earn' ? r.e[2] : r.mix);
    return (rows ?? [])
      .filter((r) => key(r) != null && (!state || r.st === state) && (!ctl || r.ctl === ctl) && (!group || r.group === group))
      .sort((a, b) => (key(b) as number) - (key(a) as number));
  }, [rows, mode, state, ctl, group]);
  const pageRows = list.slice(page * PAGE, page * PAGE + PAGE);

  return (
    <div class="card overflow-hidden">
      <div class="flex flex-wrap items-center gap-2 border-b border-line p-3">
        <Seg
          label="Rank by"
          value={mode}
          options={[
            { value: 'earn', label: 'Graduate earnings' },
            { value: 'mix', label: 'Within each major' },
          ]}
          onChange={setMode}
        />
        <StateSelect value={state} states={states} onChange={setState} />
        <ControlSelect value={ctl} onChange={setCtl} />
        <SelectField label="College type" value={group} onChange={setGroup}>
          {GROUPS.map((g) => (
            <option value={g.id}>{g.label}</option>
          ))}
        </SelectField>
      </div>
      <p class="border-b border-line bg-sunken/40 px-4 py-2 text-xs text-ink-3" aria-live="polite">
        {mode === 'earn'
          ? 'Median earnings five years after graduating, all majors combined.'
          : "Average percentile of each college's majors against the same major at every other college, weighted by graduates."}
        {rows && ` ${number(list.length)} colleges.`}
      </p>
      {error && <Empty title="Rankings failed to load">{error}. Reload the page to try again.</Empty>}
      {!rows && !error && <SkeletonRows rows={12} />}
      {rows && (
        <div class="overflow-x-auto">
          <table class="dt">
            <thead>
              <tr>
                <th scope="col" class="w-16">
                  Rank
                </th>
                <th scope="col">College</th>
                <th scope="col" data-num>
                  {mode === 'earn' ? '5 years out' : 'Within each major'}
                </th>
                <th scope="col" data-num class="hidden sm:table-cell">
                  {mode === 'earn' ? 'Within each major' : '5 years out'}
                </th>
                <th scope="col" data-num class="hidden md:table-cell">
                  Net price
                </th>
                <th scope="col" data-num class="hidden md:table-cell">
                  Admission rate
                </th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r, idx) => {
                const i = page * PAGE + idx;
                const earn = <span class="font-semibold tnum">{money(r.e[2])}</span>;
                const mix = r.mix != null ? <Percentile value={r.mix} /> : <span class="text-ink-3">-</span>;
                return (
                  <tr>
                    <td>
                      <Rank n={i + 1} />
                    </td>
                    <td class="min-w-[15rem]">
                      <CollegeCell id={r.id} name={r.name} logo={r.logo} url={r.url} st={r.st} ctl={r.ctl} />
                    </td>
                    <td data-num>{mode === 'earn' ? earn : mix}</td>
                    <td data-num class="hidden sm:table-cell">
                      {mode === 'earn' ? mix : earn}
                    </td>
                    <td data-num class="hidden tnum text-ink-2 md:table-cell">
                      {r.net != null ? money(r.net) : '-'}
                    </td>
                    <td data-num class="hidden tnum text-ink-2 md:table-cell">
                      {r.admit != null ? share(r.admit) : '-'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager page={page} size={PAGE} total={list.length} onPage={setPage} noun="colleges" />
    </div>
  );
}
