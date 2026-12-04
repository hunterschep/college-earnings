// "What would we pay?" Pick a family income once; the choice is remembered across pages.

import { useEffect, useState } from 'preact/hooks';
import { INCOME_BRACKETS, money } from '../../lib/format';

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

  return (
    <div class="panel p-5 sm:p-6">
      <label class="block text-sm font-semibold" for="income-picker">
        Your family income
      </label>
      <select
        id="income-picker"
        class="mt-2 h-10 w-full sm:w-72 rounded-lg border border-line bg-surface px-3"
        value={String(income)}
        onChange={(e) => choose(Number((e.target as HTMLSelectElement).value))}
      >
        <option value="-1">Choose to see your price</option>
        {INCOME_BRACKETS.map((b, i) => (
          <option value={String(i)}>{b} a year</option>
        ))}
      </select>
      <dl class="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3">
        <div>
          <dt class="text-sm text-ink-2">{income >= 0 ? 'Your net price per year' : 'Average net price per year'}</dt>
          <dd class="text-2xl font-semibold">{money(yearly)}</dd>
        </div>
        <div>
          <dt class="text-sm text-ink-2">Four years</dt>
          <dd class="text-2xl font-semibold">{money(four)}</dd>
        </div>
        <div>
          <dt class="text-sm text-ink-2">Four years vs first-year pay</dt>
          <dd class="text-2xl font-semibold">{four != null && firstYearPay ? `${(four / firstYearPay).toFixed(1)}x` : 'Not reported'}</dd>
        </div>
      </dl>
      {debt != null && <p class="mt-4 text-sm text-ink-2">Graduates typically leave with {money(debt)} in federal loans.</p>}
      <p class="mt-2 text-xs text-ink-3">Net price is the average cost after grants for students with federal aid. Your choice is saved in this browser only.</p>
    </div>
  );
}
