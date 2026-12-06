// Up to four colleges side by side: summary rows, then every major any of them offers.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { markSvg } from '../../lib/brand';
import { FIT_LABELS, fit, outOfStateExtra, siblingId } from '../../lib/fit';
import { INCOME_BRACKETS, money, ordinal, share, shortMajor, shortSchool, yearsOut } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import { hasSession, loadMe, saveCompares } from '../../lib/account';
import { compareIds, loadSaved } from '../../lib/saved';
import { track } from '../../lib/analytics';
import { savedIncome } from '../../lib/prefs';
import { useProfile } from './ProfileForm';
import { ResultIcon, useSearch } from './Search';
import { Icon, SchoolLogo, Seg, SelectField } from './ui';
import { loadSchool, type SchoolData } from '../../lib/load';

const YEARS = [1, 4, 5, 7];
const MAX = 4;
const SUGGESTED = [
  { label: 'Harvard, Stanford, MIT', sub: 'Private research universities', ids: [166027, 243744, 166683] },
  { label: 'UCLA, USC, UC Berkeley', sub: 'California, public and private', ids: [110662, 123961, 110635] },
  { label: 'Michigan, Ohio State, Penn State', sub: 'Big Ten flagships', ids: [170976, 204796, 214777] },
];

/** Ramp step 1-5 for an earnings value on a shared scale. */
function step(v: number, lo: number, hi: number): number {
  if (hi <= lo) return 3;
  return Math.min(5, Math.max(1, Math.ceil(((v - lo) / (hi - lo)) * 5)));
}

function idsFromUrl(): number[] {
  const raw = new URLSearchParams(window.location.search).get('s') ?? '';
  return [
    ...new Set(
      raw
        .split(',')
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0),
    ),
  ].slice(0, MAX);
}

/** Signed-in users can keep this comparison on their account (shown on /account/). */
function SaveComparison({ ids, names }: { ids: number[]; names: string[] }) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(hasSession()), []);
  useEffect(() => setState('idle'), [ids.join(',')]);
  if (!signedIn) return null;
  const save = async () => {
    setState('saving');
    const me = await loadMe();
    if (!me) return setState('error');
    const name = names.join(' vs ').slice(0, 60);
    const others = me.compares.filter((c) => c.ids.join(',') !== ids.join(','));
    try {
      await saveCompares([{ name, ids }, ...others].slice(0, 20));
      me.compares = [{ name, ids }, ...others];
      setState('saved');
    } catch {
      setState('error');
    }
  };
  return (
    <button type="button" class="btn btn-secondary btn-sm" disabled={state === 'saving' || state === 'saved'} onClick={() => void save()}>
      {state === 'saved' ? 'Saved to your account' : state === 'error' ? "Couldn't save, try again" : 'Save comparison'}
    </button>
  );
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
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  // Colleges on the reader's list, for the empty state's "Compare my colleges".
  const [mine, setMine] = useState<number[]>([]);
  const ready = useRef(false);
  const { results } = useSearch(query, ['school'], 6);
  const profile = useProfile();
  const majorIds = profile.major ? [profile.major.id, siblingId(profile.major.id)] : [];

  useEffect(() => {
    setIds(idsFromUrl());
    setIncome(savedIncome());
    setMine(compareIds(loadSaved(), MAX));
    ready.current = true;
  }, []);

  useEffect(() => {
    if (ready.current) history.replaceState(null, '', ids.length ? `?s=${ids.join(',')}` : window.location.pathname);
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
    // The reader's intended major (or its near-identical code) is pinned in its own group on top.
    const mine = rows.filter((r) => majorIds.includes(r.cip));
    const fam = new Map<string, typeof rows>();
    for (const r of rows) {
      if (mine.includes(r)) continue;
      const k = r.cip.slice(0, 2);
      fam.set(k, [...(fam.get(k) ?? []), r]);
    }
    const byFamily = [...fam.entries()]
      .map(([k, list]) => ({ key: k, family: families[k] ?? 'Other', rows: list.sort((a, b) => b.best - a.best) }))
      .sort((a, b) => b.rows.length - a.rows.length);
    return mine.length ? [{ key: 'mine', family: 'Your major', rows: mine }, ...byFamily] : byFamily;
  }, [schools, yi, sharedOnly, families, cred, majorIds.join()]);

  const allRows = groups.flatMap((g) => g.rows);
  const values = allRows.flatMap((r) => [...r.cells.values()].map((p) => p.e[yi])).filter((v): v is number => v != null);
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 1;
  const contested = allRows.filter((r) => [...r.cells.values()].filter((p) => p.e[yi] != null).length > 1);
  const wins = new Map(schools.map((s) => [s.id, contested.filter((r) => r.cells.get(s.id)?.e[yi] === r.best).length]));
  const leader = schools.length > 1 ? [...schools].sort((a, b) => (wins.get(b.id) ?? 0) - (wins.get(a.id) ?? 0))[0] : null;
  const cols = `minmax(8.5rem, 1.15fr) repeat(${Math.max(schools.length, 1)}, minmax(8.5rem, 1fr))`;

  const add = (id: number) => {
    setQuery('');
    setIds((list) => (list.includes(id) || list.length >= MAX ? list : [...list, id]));
    track('compare', { n: ids.length + 1 });
  };
  const toggle = (key: string) =>
    setCollapsed((set) => {
      const next = new Set(set);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const summary: { label: string; render: (s: SchoolData) => string }[] = [
    { label: `Median earnings, ${yearsOut(year)}`, render: (s) => money(s.earn[yi]) },
    {
      label: `${income < 0 ? 'Average net price' : `Net price, income ${INCOME_BRACKETS[income]}`}${profile.state ? `, from ${profile.state}` : ''}`,
      render: (s) => {
        const net = income < 0 ? s.netPrice : s.netByIncome[income];
        const extra = outOfStateExtra(profile.state, s);
        return net == null ? money(null) : `${money(net + extra)}${extra > 0 ? ' with out-of-state tuition' : ''}`;
      },
    },
    { label: 'Median debt', render: (s) => money(s.debt) },
    { label: 'Admission rate', render: (s) => share(s.admit) },
    { label: 'Graduation rate', render: (s) => share(s.completion) },
    ...(profile.sat != null
      ? [
          {
            label: `Your fit, SAT ${profile.sat}`,
            render: (s: SchoolData) => {
              const f = fit(profile.sat, s.sat, s.admit);
              return f ? FIT_LABELS[f] : 'No SAT data';
            },
          },
        ]
      : []),
  ];

  return (
    <div class="min-h-[85vh] space-y-4">
      <div class="card flex flex-wrap items-center gap-2 p-3">
        <div class="relative w-full sm:w-60">
          <Icon name="plus" size={15} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            placeholder={ids.length >= MAX ? 'Remove a college to add another' : 'Add a college'}
            disabled={ids.length >= MAX}
            aria-label="Add a college"
            class="field w-full pl-9 disabled:opacity-60"
            autocomplete="off"
          />
          {results.length > 0 && (
            <ul class="glass absolute z-30 mt-1.5 w-full rounded-xl p-1">
              {results.map((r) => (
                <li>
                  <button
                    type="button"
                    class="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-sunken"
                    onClick={() => add(Number(r.id.slice(1)))}
                  >
                    <ResultIcon r={r} />
                    <span class="min-w-0">
                      <span class="block truncate text-sm font-medium">{r.name}</span>
                      <span class="block truncate text-xs text-ink-3">{r.sub}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Seg label="Years after graduating" value={year} options={YEARS.map((y) => ({ value: y, label: yearsOut(y) }))} onChange={setYear} />
        <SelectField label="Family income for net price" value={String(income)} onChange={(v) => setIncome(Number(v))}>
          <option value="-1">Any family income</option>
          {INCOME_BRACKETS.map((b, i) => (
            <option value={String(i)}>Family income {b}</option>
          ))}
        </SelectField>
        <SelectField label="Degree level" value={String(cred)} onChange={(v) => setCred(Number(v))}>
          <option value="3">Bachelor's majors</option>
          <option value="5">Master's programs</option>
          <option value="7">Professional programs</option>
          <option value="6">Doctoral programs</option>
        </SelectField>
        <label class="ml-1 inline-flex cursor-pointer items-center gap-2 text-sm text-ink-2">
          <input type="checkbox" class="peer sr-only" checked={sharedOnly} onChange={(e) => setSharedOnly((e.target as HTMLInputElement).checked)} />
          <span class="relative h-5 w-9 rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-primary peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-primary" />
          Shared majors only
        </label>
      </div>

      {errors.length > 0 && <p class="text-sm text-debt-ink">{errors.join('. ')}.</p>}

      {ids.length === 0 ? (
        <div class="backdrop rounded-2xl p-3 sm:p-8 lg:p-10">
          <div class="pane mx-auto max-w-2xl p-6 text-center sm:p-8">
            <p class="text-lg font-semibold">Add up to four colleges</p>
            <p class="mt-1 text-sm text-ink-2">Search above, or start from your list or one of these sets.</p>
            {mine.length >= 2 && (
              <button type="button" class="btn mt-5" onClick={() => setIds(mine)}>
                Compare my colleges
              </button>
            )}
          </div>
          <div class="mx-auto mt-4 grid max-w-4xl gap-3 sm:grid-cols-3">
            {SUGGESTED.map((g) => (
              <button type="button" class="card lift p-4 text-left" onClick={() => setIds(g.ids)}>
                <span class="flex -space-x-2">
                  {g.ids.map((id) => (
                    <span class="rounded-[10px] ring-2 ring-surface">
                      <SchoolLogo id={id} name="" logo size="md" />
                    </span>
                  ))}
                </span>
                <span class="mt-3 block text-sm font-semibold">{g.label}</span>
                <span class="mt-0.5 block text-xs text-ink-3">{g.sub}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div class="backdrop space-y-4 rounded-2xl p-3 sm:p-6 lg:p-8">
          {leader && contested.length > 0 && (
            <div class="pane flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
              <p class="text-sm">
                <span class="font-semibold">{shortSchool(leader.name)}</span> pays the most in {wins.get(leader.id)} of {contested.length} majors
                offered by more than one of these colleges, {yearsOut(year, true)}.
              </p>
              <div class="ml-auto flex flex-wrap gap-3">
                {schools.map((s) => (
                  <span class="inline-flex items-center gap-1.5 text-xs text-ink-2">
                    <SchoolLogo id={s.id} name={s.name} logo={s.logo} size="xs" />
                    <span class="max-w-[10rem] truncate">{shortSchool(s.name)}</span>
                    <span class="font-semibold text-ink tnum">{wins.get(s.id)}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div class="card overflow-hidden">
            <div class="window-bar">
              <span class="size-4 shrink-0" dangerouslySetInnerHTML={{ __html: markSvg() }} />
              <span class="truncate font-medium text-ink-2">Compare / {schools.map((s) => shortSchool(s.name)).join(', ')}</span>
              {schools.length > 1 && (
                <span class="ml-auto shrink-0">
                  <SaveComparison ids={schools.map((s) => s.id)} names={schools.map((s) => s.name)} />
                </span>
              )}
            </div>
            <div class="max-h-[calc(100vh-11rem)] overflow-auto">
              <div class="min-w-fit">
                <div class="sticky top-0 z-20 grid border-b border-line bg-[var(--glass)] backdrop-blur-xl" style={{ gridTemplateColumns: cols }}>
                  <div class="sticky left-0 bg-surface/80 p-4 text-xs text-ink-3 backdrop-blur-xl">
                    {schools.length} of {MAX} colleges
                  </div>
                  {ids.map((id) => {
                    const s = data.get(id);
                    return (
                      <div class="relative flex flex-col gap-2 border-l border-line p-4 sm:flex-row sm:items-start sm:gap-2.5">
                        {s ? (
                          <>
                            <SchoolLogo id={s.id} name={s.name} logo={s.logo} />
                            <div class="min-w-0 flex-1 pr-6 [overflow-wrap:anywhere]">
                              <a class="block text-sm font-semibold leading-tight hover:text-ink-2" href={s.url} title={s.name}>
                                {shortSchool(s.name)}
                              </a>
                              <div class="text-xs text-ink-3">
                                {s.city}, {s.state}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div class="h-9 flex-1 animate-pulse rounded-lg bg-sunken" />
                        )}
                        <button
                          type="button"
                          class="absolute right-2 top-2 grid size-7 place-items-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink"
                          aria-label={`Remove ${s?.name ?? 'college'}`}
                          onClick={() => setIds((list) => list.filter((x) => x !== id))}
                        >
                          <Icon name="x" size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                {summary.map((row) => (
                  <div class="grid border-b border-line text-sm" style={{ gridTemplateColumns: cols }}>
                    <div class="sticky left-0 bg-surface/90 px-4 py-2.5 text-ink-2 backdrop-blur">{row.label}</div>
                    {schools.map((s) => (
                      <div class="border-l border-line px-4 py-2.5 font-semibold tnum">{row.render(s)}</div>
                    ))}
                  </div>
                ))}
                {groups.map((g) => (
                  <div>
                    <button
                      type="button"
                      class="sticky left-0 flex items-center gap-1.5 px-4 pb-2 pt-5 text-sm font-semibold hover:text-ink-2"
                      aria-expanded={!collapsed.has(g.key)}
                      onClick={() => toggle(g.key)}
                    >
                      <Icon name="chevronDown" size={14} class={`text-ink-3 transition-transform ${collapsed.has(g.key) ? '-rotate-90' : ''}`} />
                      {g.family}
                      <span class="font-normal text-ink-3">{g.rows.length}</span>
                    </button>
                    {!collapsed.has(g.key) &&
                      g.rows.map((r) => (
                        <div class="grid text-sm" style={{ gridTemplateColumns: cols }}>
                          <div class="sticky left-0 bg-surface/90 px-4 py-1.5 leading-tight backdrop-blur">
                            <a class="text-ink-2 hover:text-ink" href={r.url} title={r.name}>
                              {shortMajor(r.name)}
                            </a>
                          </div>
                          {schools.map((s) => {
                            const p = r.cells.get(s.id);
                            const v = p?.e[yi] ?? null;
                            const best = v === r.best && r.cells.size > 1;
                            return (
                              <div class="px-1.5 py-1">
                                {v != null && p ? (
                                  <a
                                    href={p.url}
                                    class={`tile-${step(v, lo, hi)} flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 transition-transform hover:scale-[1.02] ${
                                      best ? 'ring-2 ring-primary ring-offset-2 ring-offset-surface' : ''
                                    }`}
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
          </div>
          {schools.length > 0 && (
            <p class="px-1 text-xs text-ink-2">
              Tiles show median earnings {yearsOut(year, true)} and the program's percentile among the same major nationally, on one color scale from
              red (lowest) to green (highest). A dark ring marks the highest in each row.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
