// All colleges ranked by graduate earnings or by how their majors rank within each field.

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SchoolRow } from '../../lib/rows';
import { control, money, number, ordinal, share } from '../../lib/format';

const GROUPS = [
  { id: '', label: 'All college types' },
  { id: 'research', label: 'Research universities' },
  { id: 'doctoral', label: 'Doctoral universities' },
  { id: 'masters', label: "Master's universities" },
  { id: 'liberal-arts', label: 'Liberal arts colleges' },
  { id: 'baccalaureate', label: 'Baccalaureate colleges' },
  { id: 'special', label: 'Special focus schools' },
];
const PAGE = 100;

export default function SchoolRankings() {
  const [rows, setRows] = useState<SchoolRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'earn' | 'mix'>('earn');
  const [state, setState] = useState('');
  const [ctl, setCtl] = useState('');
  const [group, setGroup] = useState('');
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    fetch(`/data/schools.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`Rankings failed to load (${r.status})`);
        return r.json() as Promise<SchoolRow[]>;
      })
      .then(setRows, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => setShown(PAGE), [mode, state, ctl, group]);

  const states = useMemo(() => [...new Set((rows ?? []).map((r) => r.st))].sort(), [rows]);
  const list = useMemo(() => {
    const key = (r: SchoolRow) => (mode === 'earn' ? r.e[2] : r.mix);
    return (rows ?? [])
      .filter((r) => key(r) != null && (!state || r.st === state) && (!ctl || r.ctl === ctl) && (!group || r.group === group))
      .sort((a, b) => (key(b) as number) - (key(a) as number));
  }, [rows, mode, state, ctl, group]);
  const select = 'h-9 rounded-lg border border-line bg-surface px-2.5 text-sm';

  return (
    <div>
      <div class="flex flex-wrap items-center gap-2 mb-5">
        <div class="seg" role="group" aria-label="Rank by">
          <button type="button" aria-pressed={mode === 'earn'} onClick={() => setMode('earn')}>Graduate earnings</button>
          <button type="button" aria-pressed={mode === 'mix'} onClick={() => setMode('mix')}>Within each major</button>
        </div>
        <select class={select} aria-label="State" value={state} onChange={(e) => setState((e.target as HTMLSelectElement).value)}>
          <option value="">All states</option>
          {states.map((s) => <option value={s}>{s}</option>)}
        </select>
        <select class={select} aria-label="Public or private" value={ctl} onChange={(e) => setCtl((e.target as HTMLSelectElement).value)}>
          <option value="">Public and private</option>
          <option value="public">Public</option>
          <option value="private">Private nonprofit</option>
          <option value="forprofit">For-profit</option>
        </select>
        <select class={select} aria-label="College type" value={group} onChange={(e) => setGroup((e.target as HTMLSelectElement).value)}>
          {GROUPS.map((g) => <option value={g.id}>{g.label}</option>)}
        </select>
      </div>
      <p class="text-sm text-ink-2 mb-3 max-w-2xl" aria-live="polite">
        {mode === 'earn'
          ? 'Median earnings five years after graduating, all majors combined.'
          : "Average percentile of each college's majors against the same major at every other college, weighted by graduates. This rewards colleges that pay well within each major rather than ones that mostly offer high-paying majors."}
        {rows && ` ${number(list.length)} colleges.`}
      </p>
      {error && <p class="panel p-6 text-ink-2">{error}. Reload the page to try again.</p>}
      {!rows && !error && <p class="panel p-6 text-ink-2">Loading rankings...</p>}
      {rows && (
        <div class="panel overflow-x-auto">
          <table class="w-full text-sm">
            <thead class="text-left text-ink-2 border-b border-line">
              <tr>
                <th scope="col" class="py-2.5 pl-4 pr-2 font-semibold w-14">Rank</th>
                <th scope="col" class="py-2.5 px-3 font-semibold">College</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right">{mode === 'earn' ? '5 years out' : 'Majors average'}</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right hidden sm:table-cell">{mode === 'earn' ? 'Majors average' : '5 years out'}</th>
                <th scope="col" class="py-2.5 px-3 font-semibold text-right hidden md:table-cell">Net price</th>
                <th scope="col" class="py-2.5 pl-3 pr-4 font-semibold text-right hidden md:table-cell">Admission rate</th>
              </tr>
            </thead>
            <tbody>
              {list.slice(0, shown).map((r, i) => {
                const earn = money(r.e[2]);
                const mix = r.mix != null ? `${ordinal(r.mix)} pct` : '-';
                return (
                  <tr class="border-b border-line last:border-0">
                    <td class="py-2.5 pl-4 pr-2 font-semibold text-ink-2 tnum">{i + 1}</td>
                    <td class="py-2.5 px-3 min-w-[14rem]">
                      <a class="link font-semibold" href={r.url}>{r.name}</a>
                      <div class="text-xs text-ink-2">{r.st}, {control(r.ctl)}</div>
                    </td>
                    <td class="py-2.5 px-3 text-right font-semibold tnum whitespace-nowrap">{mode === 'earn' ? earn : mix}</td>
                    <td class="py-2.5 px-3 text-right tnum hidden sm:table-cell whitespace-nowrap">{mode === 'earn' ? mix : earn}</td>
                    <td class="py-2.5 px-3 text-right tnum hidden md:table-cell">{r.net != null ? money(r.net) : '-'}</td>
                    <td class="py-2.5 pl-3 pr-4 text-right tnum hidden md:table-cell">{r.admit != null ? share(r.admit) : '-'}</td>
                  </tr>
                );
              })}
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
