// The editable parts of a board row: status, aid offer and loans (with what the loans cost per
// month), deadline, the major shown at a college, and notes.

import { useState } from 'preact/hooks';
import { LOAN_RATE, monthlyPayment } from '../../lib/fit';
import { money, share as pct, shortMajor } from '../../lib/format';
import { ORDER, type Row } from '../../lib/board';
import { STATUSES, removeSaved, updateSaved, type SavedItem, type Status, TASKS, type Task } from '../../lib/saved';
import { SelectField } from './ui';

export function StatusPill({ item, readOnly }: { item: SavedItem; readOnly: boolean }) {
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

/** The application checklist: what's been sent for this college. Read-only on a shared list. */
function Checklist({ item, readOnly }: { item: SavedItem; readOnly: boolean }) {
  const done = new Set(item.done ?? []);
  const steps = Object.entries(TASKS) as [Task, string][];
  const toggle = (t: Task) => {
    const next = done.has(t) ? [...done].filter((x) => x !== t) : [...done, t];
    updateSaved(item.key, { done: next.length ? steps.map(([k]) => k).filter((k) => next.includes(k)) : undefined });
  };
  return (
    <fieldset>
      <legend class="text-sm font-medium">
        Application checklist{' '}
        <span class="font-normal text-ink-3 tnum">
          {done.size} of {steps.length}
        </span>
      </legend>
      <div class="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {steps.map(([t, label]) => (
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" class="size-4 accent-[var(--primary)]" checked={done.has(t)} disabled={readOnly} onChange={() => toggle(t)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** How much of the checklist is done, beside the status: "3 of 6 sent". */
export function ChecklistProgress({ item }: { item: SavedItem }) {
  const n = item.done?.length ?? 0;
  return n ? (
    <span class="text-[11px] text-ink-3 tnum">
      {n} of {Object.keys(TASKS).length} done
    </span>
  ) : null;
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

export function Detail({ row, readOnly }: { row: Row; readOnly: boolean }) {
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
      <div class="space-y-4">
        <dl class="grid grid-cols-3 gap-x-4 gap-y-3 text-sm">
          {facts.map(([k, v]) => (
            <div>
              <dt class="text-xs text-ink-3">{k}</dt>
              <dd class="mt-0.5 font-semibold tnum">{v}</dd>
            </div>
          ))}
        </dl>
        {row.item.kind !== 'major' && <Checklist item={row.item} readOnly={readOnly} />}
        <div class="flex flex-wrap gap-2">
          <a class="btn btn-secondary btn-sm" href={row.item.url}>
            Open {row.program ? 'program' : 'college'}
          </a>
          {!readOnly && (
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => removeSaved(row.item.key)}>
              Remove from list
            </button>
          )}
        </div>
      </div>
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
