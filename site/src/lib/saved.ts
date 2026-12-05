// "My list": colleges, majors and programs saved in this browser, and synced to the account when
// signed in (lib/account.ts). Colleges and programs also carry the user's own decision notes:
// where the application stands, its deadline, the yearly cost from their aid offer, and a note. Every island
// listening for SAVED_EVENT updates together.

/** Where an application stands, in decision order. */
export const STATUSES = {
  considering: 'Considering',
  applying: 'Applying',
  applied: 'Applied',
  admitted: 'Admitted',
  waitlisted: 'Waitlisted',
  committed: 'Committed',
  declined: 'Not going',
} as const;
export type Status = keyof typeof STATUSES;

export interface SavedItem {
  key: string; // "school:164924", "program:164924:1107", "major:1107"
  kind: 'school' | 'program' | 'major';
  name: string;
  sub: string;
  url: string;
  schoolId?: number;
  logo?: boolean;
  status?: Status;
  /** Yearly cost after grants from the user's aid offer, in dollars. */
  offer?: number;
  /** Loans per year in that aid offer, in dollars. */
  loans?: number;
  /** Application deadline, YYYY-MM-DD. */
  due?: string;
  note?: string;
  /** When this entry last changed (ms), so devices keep the newest edit. */
  at?: number;
}

export type SavedNotes = Partial<Pick<SavedItem, 'status' | 'offer' | 'loans' | 'due' | 'note'>>;

import { track } from './analytics';
import { isSitePath, readList, writeStored } from './storage';

const STORAGE_KEY = 'saved-items';
const SAVED_EVENT = 'saved-change';
const MAX_ITEMS = 50;

const isSavedItem = (i: unknown): i is SavedItem => {
  const x = i as Partial<SavedItem> | null;
  return (
    typeof x?.key === 'string' &&
    typeof x.name === 'string' &&
    isSitePath(x.url) &&
    (x.status === undefined || x.status in STATUSES) &&
    (x.offer === undefined || Number.isFinite(x.offer)) &&
    (x.loans === undefined || Number.isFinite(x.loans)) &&
    (x.due === undefined || (typeof x.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.due))) &&
    (x.note === undefined || typeof x.note === 'string')
  );
};

export function loadSaved(): SavedItem[] {
  return readList(STORAGE_KEY, isSavedItem);
}

function store(items: SavedItem[]) {
  writeStored(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
  window.dispatchEvent(new Event(SAVED_EVENT));
}

export function toggleSaved(item: SavedItem): boolean {
  const items = loadSaved();
  const exists = items.some((i) => i.key === item.key);
  store(exists ? items.filter((i) => i.key !== item.key) : [{ ...item, at: Date.now() }, ...items]);
  track(exists ? 'unsave' : 'save', { kind: item.kind });
  return !exists;
}

/** Replace the whole list, as when an account's list is merged in. */
export function replaceSaved(items: SavedItem[]) {
  store(items);
}

/** Change an entry's status, offer, deadline or note; undefined values clear them. */
export function updateSaved(key: string, notes: SavedNotes) {
  store(loadSaved().map((i) => (i.key === key ? clean({ ...i, ...notes, at: Date.now() }) : i)));
}

const clean = (i: SavedItem): SavedItem =>
  Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined && v !== '')) as unknown as SavedItem;

export function removeSaved(key: string) {
  store(loadSaved().filter((i) => i.key !== key));
}

export function clearSaved() {
  store([]);
}

/** College ids to open in the compare grid: saved colleges first, then colleges of saved programs. */
export function compareIds(items: SavedItem[], max = 4): number[] {
  const ids = [...items.filter((i) => i.kind === 'school'), ...items.filter((i) => i.kind === 'program')]
    .map((i) => i.schoolId)
    .filter((id): id is number => id != null);
  return [...new Set(ids)].slice(0, max);
}

/** Subscribe to list changes from this tab and others. Returns the unsubscribe function. */
export function onSavedChange(fn: () => void): () => void {
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && fn();
  window.addEventListener(SAVED_EVENT, fn);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SAVED_EVENT, fn);
    window.removeEventListener('storage', onStorage);
  };
}
