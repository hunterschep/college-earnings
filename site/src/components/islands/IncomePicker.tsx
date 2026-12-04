// "What would we pay?" Pick a family income once; the choice is remembered across pages.

import { useEffect, useState } from 'preact/hooks';
import { INCOME_BRACKETS, money } from '../../lib/format';
import { Icon } from './ui';

export const INCOME_KEY = 'income-bracket';

export function savedIncome(): number {
  const v = Number(localStorage.getItem(INCOME_KEY));
  return Number.isInteger(v) && v >= 0 && v < INCOME_BRACKETS.length ? v : -1;
}

interface Props {
  netByIncome: (number | null)[];
  netPrice: number | null;
  debt: number | null;
  firstYearPay: number | null;
}

export default function IncomePicker({ netByIncome, netPrice, debt, firstYearPay }: Props) {
  const [income, setIncome] = useState(-1);
  useEffect(() => setIncome(savedIncome()), []);

  const choose = (i: number) => {
    setIncome(i);
    if (i < 0) localStorage.removeItem(INCOME_KEY);
    else localStorage.setItem(INCOME_KEY, String(i));
  };

  const yearly = income >= 0 ? netByIncome[income] : netPrice;
  const four = yearly != null ? yearly * 4 : null;
  const options = [{ i: -1, label: 'Average' }, ...INCOME_BRACKETS.map((label, i) => ({ i, label }))];

  return (
    <div class="card p-5 sm:p-6">
      <div class="flex items-center gap-2">
        <span class="grid size-7 place-items-center rounded-lg bg-[color-mix(in_srgb,var(--debt)_12%,transparent)] text-debt-ink">
          <Icon name="wallet" size={14} />
        </span>
        <p class="text-sm font-semibold" id="income-label">
          Your family income
        </p>
      </div>
      <div class="mt-3 grid grid-cols-3 gap-1 rounded-xl border border-line bg-sunken p-1 sm:grid-cols-6" role="group" aria-labelledby="income-label">
        {options.map((o) => (
          <button
            type="button"
            aria-pressed={income === o.i}
            onClick={() => choose(o.i)}
            class={`h-8 rounded-lg text-xs font-medium tnum transition-colors ${
              income === o.i ? 'bg-surface text-ink shadow-[var(--shadow-sm)] ring-1 ring-line' : 'text-ink-2 hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
      <dl class="mt-5 grid grid-cols-3 gap-4">
        <div>
          <dt class="text-xs text-ink-3">{income >= 0 ? 'Your net price per year' : 'Average net price per year'}</dt>
          <dd class="mt-1 text-xl font-semibold tracking-tight tnum">{money(yearly)}</dd>
        </div>
        <div>
          <dt class="text-xs text-ink-3">Four years</dt>
          <dd class="mt-1 text-xl font-semibold tracking-tight tnum">{money(four)}</dd>
        </div>
        <div>
          <dt class="text-xs text-ink-3">Four years vs first-year pay</dt>
          <dd class="mt-1 text-xl font-semibold tracking-tight tnum">{four != null && firstYearPay ? `${(four / firstYearPay).toFixed(1)}x` : 'Not reported'}</dd>
        </div>
      </dl>
      {debt != null && <p class="mt-4 text-sm text-ink-2">Graduates typically leave with {money(debt)} in federal loans.</p>}
      <p class="mt-1.5 text-xs text-ink-3">Net price is the average cost after grants for students with federal aid. Your choice is saved in this browser only.</p>
    </div>
  );
}
