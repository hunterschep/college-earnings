// /list/: My colleges, a decision board for every college and program on My list. Each row joins
// the user's own notes (application status, the yearly cost from their aid offer, a note) with
// the data: net price at their family income, four years of cost, debt and graduate earnings.
// Signed-in users can share a read-only link (?shared=token), which this island also renders.

import { Fragment } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { createShare, deleteShare, hasSession, loadMe, loadShared, shareUrl, type Me } from '../../lib/account';
import { markSvg } from '../../lib/brand';
import { INCOME_BRACKETS, money, ratio, share as pct, shortMajor, shortSchool } from '../../lib/format';
import { loadSchool, type SchoolData } from '../../lib/load';
import { FIT_LABELS, LOAN_RATE, fit, majorProgram, monthlyPayment, outOfStateExtra, type Fit } from '../../lib/fit';
import type { Profile } from '../../lib/prefs';
import type { ProgramRow } from '../../lib/rows';
import {
  STATUSES,
  awaiting,
  daysUntil,
  dueLabel,
  loadSaved,
  nextDeadline,
  onSavedChange,
  removeSaved,
  replaceSaved,
  toggleSaved,
  updateSaved,
  type SavedItem,
  type Status,
} from '../../lib/saved';
import ProfileForm, { useProfile } from './ProfileForm';
import { SignInDialog } from './SignIn';
import { Empty, Icon, SchoolLogo, Seg, SelectField, SkeletonRows } from './ui';

interface Row {
  item: SavedItem;
  school: SchoolData;
  program?: ProgramRow;
  title: string;
  sub: string;
  earn: (number | null)[];
  /** Yearly cost: the user's offer, else net price at their income, plus out-of-state tuition. */
  yearly: number | null;
  costNote: 'Your offer' | 'Out of state' | null;
  fit: Fit | null;
  debt: number | null;
  /** Four years of cost against first-year pay; lower is better. */
  value: number | null;
}

type Sort = 'status' | 'due' | 'pay' | 'cost' | 'value';

/** A starter list for the empty board: well-known colleges at different stages. */
const EXAMPLE: SavedItem[] = [
  {
    key: 'school:110662',
    kind: 'school',
    name: 'University of California-Los Angeles',
    sub: 'Los Angeles, CA',
    url: '/schools/university-of-california-los-angeles-110662/',
    schoolId: 110662,
    logo: true,
    status: 'admitted',
  },
  {
    key: 'school:170976',
    kind: 'school',
    name: 'University of Michigan-Ann Arbor',
    sub: 'Ann Arbor, MI',
    url: '/schools/university-of-michigan-ann-arbor-170976/',
    schoolId: 170976,
    logo: true,
    status: 'applied',
  },
  {
    key: 'school:228778',
    kind: 'school',
    name: 'The University of Texas at Austin',
    sub: 'Austin, TX',
    url: '/schools/the-university-of-texas-at-austin-228778/',
    schoolId: 228778,
    logo: true,
    status: 'applying',
  },
  {
    key: 'school:204796',
    kind: 'school',
    name: 'Ohio State University-Main Campus',
    sub: 'Columbus, OH',
    url: '/schools/ohio-state-university-main-campus-204796/',
    schoolId: 204796,
    logo: true,
  },
];
const ORDER = Object.keys(STATUSES) as Status[];
const statusRank = (s?: Status) => (s ? ORDER.indexOf(s) : -1);

/**
 * One board row. A saved program shows that program; a saved college shows the reader's intended
 * major there when the college reports it, else all majors.
 */
function buildRow(item: SavedItem, school: SchoolData, profile: Profile): Row {
  const program =
    item.kind === 'program'
      ? school.programs.find((p) => item.key === `program:${p.s}:${p.c}`)
      : item.field
        ? school.programs.find((p) => p.c === item.field)
        : profile.major && majorProgram(school.programs, profile.major.id);
  const earn = program ? program.e : school.earn;
  const net = profile.income >= 0 ? (school.netByIncome[profile.income] ?? school.netPrice) : school.netPrice;
  const extra = outOfStateExtra(profile.state, school);
  const yearly = item.offer ?? (net != null ? net + extra : null);
  return {
    item,
    school,
    program: program || undefined,
    title: shortSchool(school.name),
    sub: program ? shortMajor(program.major) : 'All majors',
    earn,
    yearly,
    costNote: item.offer != null ? 'Your offer' : extra > 0 && net != null ? 'Out of state' : null,
    fit: fit(profile.sat, school.sat, school.admit),
    debt: program?.debt ?? school.debt,
    value: yearly != null && earn[0] ? (yearly * 4) / earn[0] : null,
  };
}

/** What the numbers on the board assume, e.g. "$48-75K income, from MA, Computer Science". */
function profileLine(p: Profile): string {
  const parts = [
    p.income >= 0 ? `${INCOME_BRACKETS[p.income]} income` : 'Average net price',
    p.state && `from ${p.state}`,
    p.major?.name,
    p.sat && `SAT ${p.sat}`,
  ];
  return parts.filter(Boolean).join(', ');
}

function sortRows(rows: Row[], sort: Sort): Row[] {
  const last = (v: number | null, dir: 1 | -1) => (v == null ? Infinity : dir * v);
  const by: Record<Sort, (r: Row) => number> = {
    status: (r) => -statusRank(r.item.status),
    due: (r) => (r.item.due ? daysUntil(r.item.due) : Infinity),
    pay: (r) => last(r.earn[2], -1),
    cost: (r) => last(r.yearly, 1),
    value: (r) => last(r.value, 1),
  };
  return [...rows].sort((a, b) => by[sort](a) - by[sort](b) || a.title.localeCompare(b.title));
}

/** The best row by a measure, ignoring missing values. */
function best(rows: Row[], pick: (r: Row) => number | null, lowest: boolean): Row | undefined {
  return rows
    .filter((r) => pick(r) != null && r.item.status !== 'declined')
    .sort((a, b) => (lowest ? 1 : -1) * ((pick(a) as number) - (pick(b) as number)))[0];
}

function StatusPill({ item, readOnly }: { item: SavedItem; readOnly: boolean }) {
  const value = item.status ?? 'considering';
  if (readOnly)
    return (
      <span class="status inline-flex items-center" data-status={value}>
        {STATUSES[value]}
      </span>
    );
  return (
    <select
      class="status"
      data-status={value}
      aria-label={`Status for ${item.name}`}
      value={value}
      onChange={(e) => updateSaved(item.key, { status: (e.target as HTMLSelectElement).value as Status })}
    >
      {ORDER.map((s) => (
        <option value={s}>{STATUSES[s]}</option>
      ))}
    </select>
  );
}

/** Dollar input for a saved number that saves on blur or Enter; empty clears it. Keyed by the
 * saved value, so a change from elsewhere remounts it. */
function DollarInput({
  item,
  field,
  label,
  placeholder,
  max,
}: {
  item: SavedItem;
  field: 'offer' | 'loans';
  label: string;
  placeholder: string;
  max: number;
}) {
  const [text, setText] = useState(item[field] != null ? String(item[field]) : '');
  // Read the input itself: Enter can blur it before the last keystroke has re-rendered.
  const commit = (raw: string) => {
    const n = Math.round(Number(raw.replace(/[^\d.]/g, '')));
    updateSaved(item.key, { [field]: raw.trim() && Number.isFinite(n) ? Math.min(n, max) : undefined });
  };
  return (
    <label class="block text-sm">
      <span class="mb-1.5 block font-medium">{label}</span>
      <span class="relative block">
        <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">$</span>
        <input
          class="field w-full pl-6 tnum"
          inputMode="numeric"
          placeholder={placeholder}
          value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
          onBlur={(e) => commit((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        />
      </span>
    </label>
  );
}

/** What borrowing the offer's loans for four years means: total, monthly payment, share of pay. */
function LoanMath({ row }: { row: Row }) {
  const loans = row.item.loans;
  if (!loans) return null;
  const total = loans * 4;
  const monthly = monthlyPayment(total);
  const pay = row.earn[0] != null ? row.earn[0] / 12 : null;
  return (
    <p class="rounded-lg bg-white/70 p-3 text-xs leading-relaxed text-ink-2">
      Borrowing <span class="font-semibold text-ink tnum">{money(total)}</span> over four years means about{' '}
      <span class="font-semibold text-ink tnum">{money(monthly)} a month</span> for 10 years
      {pay ? (
        <>
          , <span class="font-semibold text-ink tnum">{Math.round((monthly / pay) * 100)}%</span> of a typical first-year paycheck before taxes
        </>
      ) : null}
      . Assumes a {Math.round(LOAN_RATE * 1000) / 10}% federal loan rate.
    </p>
  );
}

/** For a saved college: which of its majors the row shows. */
function MajorSelect({ row }: { row: Row }) {
  const options = row.school.programs.filter((p) => p.cred === 3 && p.e.some((v) => v != null)).sort((a, b) => a.major.localeCompare(b.major));
  return (
    <label class="block text-sm">
      <span class="mb-1.5 block font-medium">Major to compare here</span>
      <SelectField
        class="w-full"
        label="Major to compare here"
        value={row.item.field ?? ''}
        onChange={(v) => updateSaved(row.item.key, { field: v || undefined })}
      >
        <option value="">{row.item.kind === 'school' ? 'Your profile major, or all majors' : ''}</option>
        {options.map((p) => (
          <option value={p.c}>{shortMajor(p.major)}</option>
        ))}
      </SelectField>
    </label>
  );
}

function DueInput({ item }: { item: SavedItem }) {
  return (
    <label class="block text-sm">
      <span class="mb-1.5 block font-medium">Application deadline</span>
      <input
        class="field w-full tnum"
        type="date"
        value={item.due ?? ''}
        onChange={(e) => updateSaved(item.key, { due: (e.target as HTMLInputElement).value || undefined })}
      />
    </label>
  );
}

function NoteInput({ item }: { item: SavedItem }) {
  const [text, setText] = useState(item.note ?? '');
  return (
    <label class="block text-sm">
      <span class="mb-1.5 block font-medium">Notes</span>
      <textarea
        class="field h-[4.5rem] w-full resize-none py-2"
        maxLength={500}
        placeholder="Visit dates, deadlines, what you liked"
        value={text}
        onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
        onBlur={(e) => {
          const note = (e.target as HTMLTextAreaElement).value.trim();
          if (note !== (item.note ?? '')) updateSaved(item.key, { note: note || undefined });
        }}
      />
    </label>
  );
}

function Detail({ row, readOnly }: { row: Row; readOnly: boolean }) {
  const facts: [string, string][] = [
    ['1 year out', money(row.earn[0])],
    ['5 years out', money(row.earn[2])],
    ['7 years out', money(row.earn[3])],
    ['Typical debt', money(row.debt)],
    ['Admission rate', pct(row.school.admit)],
    ['Graduation rate', pct(row.school.completion)],
  ];
  return (
    <div class="grid gap-5 bg-sunken/40 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_1fr]">
      <dl class="grid grid-cols-3 gap-x-4 gap-y-3 text-sm">
        {facts.map(([k, v]) => (
          <div>
            <dt class="text-xs text-ink-3">{k}</dt>
            <dd class="mt-0.5 font-semibold tnum">{v}</dd>
          </div>
        ))}
        <div class="col-span-3 flex flex-wrap gap-2 pt-1">
          <a class="btn btn-secondary btn-sm" href={row.item.url}>
            Open {row.program ? 'program' : 'college'}
          </a>
          {!readOnly && (
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => removeSaved(row.item.key)}>
              Remove from list
            </button>
          )}
        </div>
      </dl>
      {!readOnly && (
        <div class="space-y-3">
          <div class="grid gap-3 sm:grid-cols-2">
            <DollarInput
              key={`offer-${row.item.offer}`}
              item={row.item}
              field="offer"
              label="Yearly cost from your aid offer"
              placeholder="After grants and scholarships"
              max={200_000}
            />
            <DollarInput
              key={`loans-${row.item.loans}`}
              item={row.item}
              field="loans"
              label="Loans per year in the offer"
              placeholder="Federal and private loans"
              max={100_000}
            />
          </div>
          <LoanMath row={row} />
          <div class="grid gap-3 sm:grid-cols-2">
            <DueInput item={row.item} />
            {row.item.kind === 'school' && <MajorSelect row={row} />}
          </div>
          <NoteInput item={row.item} />
        </div>
      )}
    </div>
  );
}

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
        {rows.length} {rows.length === 1 ? 'choice' : 'choices'}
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
                        <StatusPill item={r.item} readOnly={readOnly} />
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
