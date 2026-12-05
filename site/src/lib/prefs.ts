// Preferences kept in this browser and, when signed in, in the account (lib/account.ts listens
// for PREFS_EVENT): the family income used for net price.

import { INCOME_BRACKETS } from './format';
import { track } from './analytics';
import { readStored, writeStored } from './storage';

const INCOME_KEY = 'income-bracket';
export const PREFS_EVENT = 'prefs-change';

/** The family income bracket picked for net price, 0-4, or -1 for the average. */
export function savedIncome(): number {
  const raw = readStored(INCOME_KEY);
  const v = raw === null ? -1 : Number(raw);
  return Number.isInteger(v) && v >= 0 && v < INCOME_BRACKETS.length ? v : -1;
}

/** Remember the bracket here; `fromAccount` skips sending it back to the account it came from. */
export function saveIncome(i: number, fromAccount = false) {
  writeStored(INCOME_KEY, i < 0 ? null : String(i));
  if (fromAccount) return;
  track('income_pick', { bracket: i });
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { income: i } }));
}
