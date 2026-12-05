// The reader's profile, kept in this browser and, when signed in, in the account (lib/account.ts
// listens for PREFS_EVENT): family income for net price, home state for in-state tuition, the
// major they intend to study, and their SAT score. Every page that can use it does: net price at
// their income, out-of-state cost, how they compare with a college's students, and what their
// major pays there.

import { INCOME_BRACKETS } from './format';
import { track } from './analytics';
import { readStored, writeStored } from './storage';

export interface Major {
  /** Field id, as in /data/fields/{id}.json: "1107" or "2201-7". */
  id: string;
  name: string;
}

export interface Profile {
  /** Family income bracket, 0-4, or -1 for the average. */
  income: number;
  /** Home state as a two-letter code, or '' when not set. */
  state: string;
  major: Major | null;
  /** SAT total, 400-1600, or null. */
  sat: number | null;
}

export const PREFS_EVENT = 'prefs-change';

const KEYS = { income: 'income-bracket', state: 'home-state', major: 'intended-major', sat: 'sat-score' } as const;

const isState = (v: unknown): v is string => typeof v === 'string' && /^[A-Z]{2}$/.test(v);
export const isSat = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 400 && (v as number) <= 1600;
const isMajor = (v: unknown): v is Major => {
  const m = v as Partial<Major> | null;
  return typeof m?.id === 'string' && /^\d{4}(-\d)?$/.test(m.id) && typeof m.name === 'string' && m.name.length <= 120;
};

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

export function loadProfile(): Profile {
  const income = Number(readStored(KEYS.income) ?? -1);
  const state = readStored(KEYS.state);
  const major = parse(readStored(KEYS.major));
  const sat = Number(readStored(KEYS.sat));
  return {
    income: Number.isInteger(income) && income >= 0 && income < INCOME_BRACKETS.length ? income : -1,
    state: isState(state) ? state : '',
    major: isMajor(major) ? major : null,
    sat: isSat(sat) ? sat : null,
  };
}

/** The family income bracket picked for net price, 0-4, or -1 for the average. */
export const savedIncome = () => loadProfile().income;

/**
 * Remember profile fields here and tell the page; `fromAccount` skips sending them back to the
 * account they came from. Empty values ('' state, null major or SAT, -1 income) clear a field.
 */
export function saveProfile(patch: Partial<Profile>, fromAccount = false) {
  if (patch.income !== undefined) writeStored(KEYS.income, patch.income < 0 ? null : String(patch.income));
  if (patch.state !== undefined) writeStored(KEYS.state, patch.state || null);
  if (patch.major !== undefined) writeStored(KEYS.major, patch.major ? JSON.stringify(patch.major) : null);
  if (patch.sat !== undefined) writeStored(KEYS.sat, patch.sat == null ? null : String(patch.sat));
  if (patch.income !== undefined && !fromAccount) track('income_pick', { bracket: patch.income });
  window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { patch, fromAccount } }));
}

export const saveIncome = (income: number) => saveProfile({ income });
