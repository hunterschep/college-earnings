// /list/: My colleges, a decision board for every college and program on My list. Each row joins
// the user's own notes (application status, the yearly cost from their aid offer, a note) with
// the data: net price at their family income, four years of cost, debt and graduate earnings.
// Signed-in users can share a read-only link (?shared=token), which this island also renders.

import { Fragment } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { createShare, deleteShare, hasSession, loadMe, loadShared, shareUrl, type Me } from '../../lib/account';
import { EXAMPLE, ORDER, best, buildRow, profileLine, sortRows, type Row, type Sort } from '../../lib/board';
import { markSvg } from '../../lib/brand';
import { FIT_LABELS, monthlyPayment } from '../../lib/fit';
import { count, money, ratio, shortSchool } from '../../lib/format';
import { loadSchool, type SchoolData } from '../../lib/load';
import type { Profile } from '../../lib/prefs';
import {
  STATUSES,
  awaiting,
  checklistLeft,
  deadlinesIcs,
  dueLabel,
  loadSaved,
  nextDeadline,
  onSavedChange,
  replaceSaved,
  toggleSaved,
  type SavedItem,
} from '../../lib/saved';
import { Detail, StatusPill } from './BoardDetail';
import Decision from './Decision';
import ProfileForm, { useProfile } from './ProfileForm';
import { SignInDialog } from './SignIn';
import { ChecklistProgress, Empty, Icon, SchoolLogo, Seg, SkeletonRows } from './ui';

function ShareControl({ me, onChange }: { me: Me; onChange: (token: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const toggle = async () => onChange(me.share ? (await deleteShare(), null) : await createShare());
  const copy = async () => {
    await navigator.clipboard.writeText(shareUrl(me.share!));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div class="relative">
      <button type="button" class="btn btn-ghost btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="share" size={14} />
        Share
      </button>
      {open && (
        <div class="glass absolute right-0 top-9 z-30 w-72 rounded-xl p-4 text-left text-sm text-ink reveal">
          <p class="font-medium">Share a read-only link</p>
          <p class="mt-1 text-xs text-ink-2">
            Anyone with the link sees your colleges, statuses and offers, priced with your income, state and major. Notes and SAT stay private.
          </p>
          {me.share ? (
            <>
              <input class="field mt-3 w-full text-xs" readOnly value={shareUrl(me.share)} onFocus={(e) => (e.target as HTMLInputElement).select()} />
              <div class="mt-2 flex gap-2">
                <button type="button" class="btn btn-sm flex-1" onClick={() => void copy()}>
                  {copied ? 'Copied' : 'Copy link'}
                </button>
                <button type="button" class="btn btn-ghost btn-sm" onClick={() => void toggle()}>
                  Turn off
                </button>
              </div>
            </>
          ) : (
            <button type="button" class="btn btn-sm mt-3 w-full" onClick={() => void toggle()}>
              Create link
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Summary({ rows, signedIn, readOnly, onSignIn }: { rows: Row[]; signedIn: boolean; readOnly: boolean; onSignIn: () => void }) {
  // The standouts; a college that wins several shows once, with each fact it wins on.
  const wins = [
    { label: 'Best value', row: best(rows, (r) => r.value, true), fact: (r: Row) => `${ratio(r.value)} cost to first-year pay` },
    { label: 'Highest pay', row: best(rows, (r) => r.earn[2], false), fact: (r: Row) => `${money(r.earn[2])} five years out` },
    { label: 'Lowest yearly cost', row: best(rows, (r) => r.yearly, true), fact: (r: Row) => `${money(r.yearly)} a year` },
    {
      label: 'Lowest loan payment',
      row: best(rows, (r) => (r.item.loans ? monthlyPayment(r.item.loans * 4) : null), true),
      fact: (r: Row) => `${money(monthlyPayment((r.item.loans ?? 0) * 4))} a month after graduating`,
    },
  ];
  const picks: { labels: string[]; facts: string[]; row: Row }[] = [];
  for (const w of wins) {
    if (!w.row) continue;
    const same = picks.find((p) => p.row === w.row);
    if (same) (same.labels.push(w.label), same.facts.push(w.fact(w.row)));
    else picks.push({ labels: [w.label], facts: [w.fact(w.row)], row: w.row });
  }
  const counts = ORDER.map((s) => ({ s, n: rows.filter((r) => (r.item.status ?? 'considering') === s).length })).filter((c) => c.n > 0);
  const soonest = nextDeadline(rows.map((r) => r.item));
  const next = rows.find((r) => r.item === soonest);
  return (
    <div class="pane p-5">
      <p class="text-xs text-ink-3">{readOnly ? 'Their list' : 'Your list'}</p>
      <p class="mt-1 text-2xl font-semibold tracking-tight tnum">
        {[count(rows.filter((r) => !r.program).length, 'college'), count(rows.filter((r) => r.program).length, 'program')]
          .filter((t) => !t.startsWith('0 '))
          .join(', ')}
      </p>
      <div class="mt-3 flex flex-wrap gap-1.5">
        {counts.map((c) => (
          <span class="status inline-flex items-center gap-1" data-status={c.s}>
            {STATUSES[c.s]} <span class="tnum">{c.n}</span>
          </span>
        ))}
      </div>
      {next && (
        <p class="mt-4 rounded-xl bg-white/60 p-3 text-sm">
          <span class="block text-xs text-ink-3">Next deadline</span>
          <span class="font-medium">{next.title}</span>
          <span class="block text-xs text-ink-2">{dueLabel(next.item.due as string)}</span>
          {checklistLeft(next.item) && <span class="mt-1.5 block text-xs text-ink-2">{checklistLeft(next.item)}</span>}
        </p>
      )}
      <dl class="mt-5 space-y-3 border-t border-white/70 pt-4">
        {picks.map((p) => (
          <div>
            <dt class="text-xs text-ink-3">{p.labels.join(', ')}</dt>
            <dd class="mt-1 flex items-start gap-2 text-sm">
              <SchoolLogo id={p.row.school.id} name={p.row.school.name} logo={p.row.school.logo} size="sm" />
              <span class="min-w-0">
                <span class="block truncate font-medium">{p.row.title}</span>
                {p.facts.map((f) => (
                  <span class="block text-xs text-ink-2 tnum">{f}</span>
                ))}
              </span>
            </dd>
          </div>
        ))}
      </dl>
      {!readOnly && !signedIn && (
        <div class="mt-5 border-t border-white/70 pt-4 print:hidden">
          <p class="text-xs text-ink-2">Saved in this browser. Sign in to keep it on every device and share it with family or a counselor.</p>
          <button type="button" class="btn btn-sm mt-3 w-full" onClick={onSignIn}>
            Sign in, no password
          </button>
        </div>
      )}
    </div>
  );
}

/** Downloads the board's upcoming deadlines as a calendar file. */
function downloadDeadlines(items: SavedItem[]) {
  const url = URL.createObjectURL(new Blob([deadlinesIcs(items, location.origin)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'college-deadlines.ics' });
  a.click();
  URL.revokeObjectURL(url);
}

export default function Board() {
  const token = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('shared') : null;
  const readOnly = token != null;
  const [items, setItems] = useState<SavedItem[] | null>(null);
  const [data, setData] = useState<Map<number, SchoolData>>(new Map());
  const mine = useProfile();
  const [shared, setShared] = useState<Profile>({ income: -1, state: '', major: null, sat: null });
  const [editing, setEditing] = useState(false);
  const [sort, setSort] = useState<Sort>('status');
  const [open, setOpen] = useState<string | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [dialog, setDialog] = useState(false);
  const [error, setError] = useState('');
  // A shared list uses its owner's income, home state and major, so the numbers match theirs.
  const profile: Profile = readOnly ? shared : mine;

  useEffect(() => {
    if (token) {
      void loadShared(token).then((list) => {
        if (!list) return setError("This link doesn't work any more. Ask for a new one.");
        setItems(list.items);
        setShared({ income: list.income ?? -1, state: list.state, major: list.major, sat: null });
      });
      return;
    }
    const sync = () => setItems(loadSaved());
    sync();
    if (hasSession()) void loadMe().then(setMe);
    return onSavedChange(sync);
  }, []);

  const colleges = useMemo(() => (items ?? []).filter((i) => i.kind !== 'major' && i.schoolId != null), [items]);
  const majors = (items ?? []).filter((i) => i.kind === 'major');

  useEffect(() => {
    const missing = [...new Set(colleges.map((i) => i.schoolId as number))].filter((id) => !data.has(id));
    if (!missing.length) return;
    Promise.all(missing.map(loadSchool))
      .then((loaded) => setData((d) => new Map([...d, ...loaded.map((s) => [s.id, s] as const)])))
      .catch((e: Error) => setError(e.message));
  }, [colleges]);

  const rows = sortRows(
    colleges.filter((i) => data.has(i.schoolId as number)).map((i) => buildRow(i, data.get(i.schoolId as number)!, profile)),
    sort,
  );
  // Colleges most often similar to the ones on the list, that aren't on it yet.
  const suggestions = useMemo(() => {
    if (readOnly) return [];
    const onList = new Set(colleges.map((i) => i.schoolId));
    const seen = new Map<number, { s: SchoolData['similar'][number]; n: number }>();
    for (const r of rows)
      for (const s of r.school.similar ?? []) {
        if (onList.has(s.id)) continue;
        const e = seen.get(s.id) ?? { s, n: 0 };
        e.n++;
        seen.set(s.id, e);
      }
    return [...seen.values()]
      .sort((a, b) => b.n - a.n || (b.s.earn ?? 0) - (a.s.earn ?? 0))
      .slice(0, 4)
      .map((e) => e.s);
  }, [rows.length, colleges]);
  const compare = [...new Set(rows.filter((r) => r.item.status !== 'declined').map((r) => r.school.id))].slice(0, 4);

  if (error) return <Empty title="Couldn't load this list">{error}</Empty>;
  if (items === null) return <SkeletonRows rows={6} />;
  if (!colleges.length)
    return (
      <div class="backdrop rounded-2xl p-3 sm:p-10">
        <div class="pane mx-auto max-w-lg p-6 text-center sm:p-8">
          <div class="mx-auto grid size-11 place-items-center rounded-xl bg-white/80 text-ink">
            <Icon name="bookmark" />
          </div>
          <h2 class="mt-4 text-lg font-semibold">{readOnly ? 'Nothing on this list yet' : 'Build your college list'}</h2>
          {!readOnly && (
            <>
              <p class="mt-2 text-sm text-ink-2">
                Save colleges and programs as you browse. Each one lands here with its cost at your family income, what graduates earn, and room for
                your application status, aid offer and notes.
              </p>
              <div class="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" class="btn" onClick={() => document.dispatchEvent(new CustomEvent('open-search'))}>
                  <Icon name="search" size={15} />
                  Find a college
                </button>
                <button type="button" class="btn btn-secondary" onClick={() => replaceSaved(EXAMPLE.map((i) => ({ ...i, at: Date.now() })))}>
                  Try it with four examples
                </button>
              </div>
              <p class="mt-3 text-xs text-ink-3">Examples go on your list like any college, so you can edit or remove them.</p>
            </>
          )}
        </div>
      </div>
    );

  return (
    <>
      <div class="backdrop grid items-start gap-4 rounded-2xl p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6 lg:p-8">
        <div class="card overflow-hidden">
          <div class="window-bar flex-wrap">
            <span class="size-4 shrink-0" dangerouslySetInnerHTML={{ __html: markSvg() }} />
            <span class="font-medium text-ink-2">{readOnly ? 'Shared list' : 'My colleges'}</span>
            <span class="ml-auto flex items-center gap-1 print:hidden">
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => window.print()}>
                <Icon name="file" size={14} />
                Print
              </button>
              {!readOnly && nextDeadline(items) && (
                <button type="button" class="btn btn-ghost btn-sm" onClick={() => downloadDeadlines(items)}>
                  <Icon name="calendar" size={14} />
                  Add deadlines to calendar
                </button>
              )}
              {!readOnly && (
                <button type="button" class="btn btn-ghost btn-sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                  <Icon name="sliders" size={14} />
                  Your profile
                </button>
              )}
              {me && !readOnly && <ShareControl me={me} onChange={(share) => setMe({ ...me, share })} />}
              {compare.length > 1 && (
                <a class="btn btn-ghost btn-sm" href={`/compare/?s=${compare.join(',')}`}>
                  <Icon name="compare" size={14} />
                  Compare
                </a>
              )}
            </span>
          </div>
          <div class="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5 print:hidden">
            <Seg
              label="Sort by"
              value={sort}
              options={[
                { value: 'status', label: 'Status' },
                { value: 'due', label: 'Deadline' },
                { value: 'pay', label: 'Pay' },
                { value: 'cost', label: 'Cost' },
                { value: 'value', label: 'Value' },
              ]}
              onChange={setSort}
            />
            <p class="hidden truncate text-xs text-ink-3 sm:block">{profileLine(profile)}</p>
          </div>
          {editing && (
            <div class="border-b border-line bg-sunken/40 p-4 sm:p-5">
              <ProfileForm />
              <p class="mt-3 text-xs text-ink-3">
                Fit compares your SAT with each college's average and its admission rate. It's a rough guide, not a prediction.
              </p>
            </div>
          )}
          {rows.length < colleges.length && <SkeletonRows rows={Math.min(3, colleges.length - rows.length)} />}
          <table class="dt">
            <thead>
              <tr>
                <th scope="col">College</th>
                <th scope="col" class="hidden sm:table-cell">
                  Status
                </th>
                {profile.sat != null && (
                  <th scope="col" class="hidden md:table-cell" title="Your SAT against the college's average and its admission rate">
                    Fit
                  </th>
                )}
                <th scope="col" data-num>
                  Yearly cost
                </th>
                <th scope="col" data-num class="hidden md:table-cell">
                  4 years
                </th>
                <th scope="col" data-num class="hidden sm:table-cell">
                  5 years out
                </th>
                <th scope="col" data-num class="hidden lg:table-cell" title="Four years of cost against first-year pay">
                  Cost to pay
                </th>
                <th scope="col" class="w-10">
                  <span class="sr-only">Details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const expanded = open === r.item.key;
                return (
                  <Fragment key={r.item.key}>
                    <tr class={expanded ? 'bg-sunken/40' : ''}>
                      <td class="w-full max-w-0">
                        <span class="flex items-center gap-3">
                          <SchoolLogo id={r.school.id} name={r.school.name} logo={r.school.logo} />
                          <span class="min-w-0">
                            <a class="block truncate font-medium hover:underline" href={r.item.url}>
                              {r.title}
                            </a>
                            <span class="block truncate text-xs text-ink-3">
                              {r.sub}
                              {r.item.due && awaiting(r.item.status) ? ` · ${dueLabel(r.item.due)}` : r.item.note ? ` · ${r.item.note}` : ''}
                            </span>
                            <span class="mt-1.5 flex items-center gap-1.5 sm:hidden">
                              <StatusPill item={r.item} readOnly={readOnly} />
                              <ChecklistProgress item={r.item} />
                              {r.fit && (
                                <span class="fit" data-fit={r.fit}>
                                  {FIT_LABELS[r.fit]}
                                </span>
                              )}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td class="hidden sm:table-cell">
                        <span class="flex flex-col items-start gap-1">
                          <StatusPill item={r.item} readOnly={readOnly} />
                          <ChecklistProgress item={r.item} />
                        </span>
                      </td>
                      {profile.sat != null && (
                        <td class="hidden md:table-cell">
                          {r.fit && (
                            <span class="fit" data-fit={r.fit}>
                              {FIT_LABELS[r.fit]}
                            </span>
                          )}
                        </td>
                      )}
                      <td data-num class="tnum">
                        <span class="font-semibold">{money(r.yearly)}</span>
                        {r.costNote && (
                          <span class={`block text-[11px] ${r.costNote === 'Your offer' ? 'text-earn-ink' : 'text-debt-ink'}`}>{r.costNote}</span>
                        )}
                      </td>
                      <td data-num class="hidden text-ink-2 tnum md:table-cell">
                        {r.yearly != null ? money(r.yearly * 4) : money(null)}
                      </td>
                      <td data-num class="hidden font-semibold tnum sm:table-cell">
                        {money(r.earn[2])}
                      </td>
                      <td data-num class="hidden tnum lg:table-cell">
                        {ratio(r.value)}
                      </td>
                      <td>
                        <button
                          type="button"
                          class="btn btn-ghost btn-icon size-8"
                          aria-expanded={expanded}
                          aria-label={`${expanded ? 'Hide' : 'Show'} details for ${r.title}`}
                          onClick={() => setOpen(expanded ? null : r.item.key)}
                        >
                          <Icon name="chevronDown" size={15} class={expanded ? 'rotate-180' : ''} />
                        </button>
                      </td>
                    </tr>
                    {expanded && (
                      <tr>
                        <td colSpan={profile.sat != null ? 8 : 7} class="!p-0">
                          <Detail row={r} readOnly={readOnly} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <Summary rows={rows} signedIn={me != null} readOnly={readOnly} onSignIn={() => setDialog(true)} />
      </div>

      <Decision rows={rows} readOnly={readOnly} />

      {suggestions.length > 0 && (
        <section class="mt-10">
          <h2 class="text-lg font-semibold tracking-tight">You might also compare</h2>
          <p class="mt-1 text-sm text-ink-2">Colleges like the ones on your list, by type, selectivity, size and earnings.</p>
          <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {suggestions.map((s) => (
              <div class="card flex flex-col p-4">
                <span class="flex items-center gap-3">
                  <SchoolLogo id={s.id} name={s.name} logo={s.logo} />
                  <span class="min-w-0">
                    <a class="block truncate font-medium hover:underline" href={s.url}>
                      {shortSchool(s.name)}
                    </a>
                    <span class="block truncate text-xs text-ink-3">{s.sub}</span>
                  </span>
                </span>
                <span class="mt-3 text-sm text-ink-2">
                  <span class="font-semibold text-ink tnum">{money(s.earn)}</span> five years out
                </span>
                <button
                  type="button"
                  class="btn btn-secondary btn-sm mt-3"
                  onClick={() =>
                    toggleSaved({ key: `school:${s.id}`, kind: 'school', name: s.name, sub: s.sub, url: s.url, schoolId: s.id, logo: s.logo })
                  }
                >
                  <Icon name="plus" size={14} />
                  Add to my colleges
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {majors.length > 0 && (
        <section class="mt-10">
          <h2 class="text-lg font-semibold tracking-tight">Majors you saved</h2>
          <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {majors.map((m) => (
              <a class="card lift flex items-center justify-between gap-3 p-4" href={m.url}>
                <span class="min-w-0">
                  <span class="block truncate font-medium">{m.name}</span>
                  <span class="block text-xs text-ink-3">{m.sub}</span>
                </span>
                <Icon name="chevronRight" size={15} class="text-ink-3" />
              </a>
            ))}
          </div>
        </section>
      )}
      <SignInDialog open={dialog} onClose={() => setDialog(false)} />
    </>
  );
}
