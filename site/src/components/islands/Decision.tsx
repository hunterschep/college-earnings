// The board's decision view: once two or more colleges are marked admitted, they line up side by
// side on what matters for the final choice (cost from the offers, loan payments, pay in the
// chosen major, graduation), with the best in each row marked and a way to commit.

import type { Row } from '../../lib/board';
import { markSvg } from '../../lib/brand';
import { monthlyPayment } from '../../lib/fit';
import { money, ratio, share as pct } from '../../lib/format';
import { updateSaved } from '../../lib/saved';
import { SchoolLogo } from './ui';

interface Metric {
  label: string;
  value: (r: Row) => number | null;
  format: (v: number | null) => string;
  /** Whether a lower value is better. */
  lower: boolean;
}

const METRICS: Metric[] = [
  { label: 'Yearly cost', value: (r) => r.yearly, format: money, lower: true },
  { label: 'Four years', value: (r) => (r.yearly != null ? r.yearly * 4 : null), format: money, lower: true },
  {
    label: 'Loan payment a month',
    value: (r) => (r.item.loans ? monthlyPayment(r.item.loans * 4) : null),
    format: (v) => (v == null ? 'Not entered' : money(v)),
    lower: true,
  },
  { label: 'Pay 1 year out', value: (r) => r.earn[0], format: money, lower: false },
  { label: 'Pay 5 years out', value: (r) => r.earn[2], format: money, lower: false },
  { label: 'Graduation rate', value: (r) => r.school.completion, format: (v) => pct(v), lower: false },
  { label: 'Four years against first-year pay', value: (r) => r.value, format: ratio, lower: true },
];

export default function Decision({ rows, readOnly }: { rows: Row[]; readOnly: boolean }) {
  const admitted = rows.filter((r) => r.item.status === 'admitted' || r.item.status === 'committed');
  if (admitted.length < 2) return null;
  const cols = `minmax(var(--col), 1fr) repeat(${admitted.length}, minmax(var(--col), 1fr))`;
  return (
    <section class="mt-10">
      <h2 class="text-lg font-semibold tracking-tight">Your admitted colleges, side by side</h2>
      <p class="mt-1 text-sm text-ink-2">
        What matters for the final choice, using your offers where you entered them. The best in each row is marked.
      </p>
      <div class="card mt-4 overflow-x-auto">
        <div class="window-bar">
          <span class="size-4 shrink-0" dangerouslySetInnerHTML={{ __html: markSvg() }} />
          <span class="font-medium text-ink-2">Decision</span>
        </div>
        <div class="min-w-fit">
          <div class="data-cols grid border-b border-line" style={{ gridTemplateColumns: cols }}>
            <span />
            {admitted.map((r) => (
              <span class="flex items-center gap-2.5 border-l border-line p-3">
                <SchoolLogo id={r.school.id} name={r.school.name} logo={r.school.logo} size="sm" />
                <span class="min-w-0">
                  <span class="block text-sm font-semibold leading-snug">{r.title}</span>
                  <span class="block truncate text-xs text-ink-3">{r.sub}</span>
                </span>
              </span>
            ))}
          </div>
          {METRICS.map((m) => {
            const values = admitted.map(m.value);
            const known = values.filter((v): v is number => v != null);
            // Judge ties on what the reader sees: 93% and 93% are both the best.
            const top = known.length > 1 ? m.format(m.lower ? Math.min(...known) : Math.max(...known)) : null;
            return (
              <div class="data-cols grid border-b border-line text-sm last:border-0" style={{ gridTemplateColumns: cols }}>
                <span class="px-4 py-2.5 text-ink-2">{m.label}</span>
                {values.map((v) => (
                  <span
                    class={`border-l border-line px-3 py-2.5 tnum ${v != null && m.format(v) === top ? 'bg-earn-faint font-semibold text-earn-ink' : ''}`}
                  >
                    {m.format(v)}
                  </span>
                ))}
              </div>
            );
          })}
          {!readOnly && (
            <div class="data-cols grid" style={{ gridTemplateColumns: cols }}>
              <span />
              {admitted.map((r) => (
                <span class="border-l border-line p-3">
                  {r.item.status === 'committed' ? (
                    <span class="status inline-flex items-center" data-status="committed">
                      Committed
                    </span>
                  ) : (
                    <button type="button" class="btn btn-secondary btn-sm w-full" onClick={() => updateSaved(r.item.key, { status: 'committed' })}>
                      Commit here
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
