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

/** Application checklist steps for a college, in the order they usually happen. */
export const TASKS = {
  essays: 'Essays',
  recs: 'Recommendation letters',
  scores: 'Test scores sent',
  transcript: 'Transcript sent',
  fafsa: 'FAFSA',
  css: 'CSS Profile',
} as const;
export type Task = keyof typeof TASKS;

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
  /** For a saved college: the major to show there, a field id, instead of the profile's. */
  field?: string;
  /** Application checklist steps done. */
  done?: Task[];
  note?: string;
  /** When this entry last changed (ms), so devices keep the newest edit. */
  at?: number;
}

export type SavedNotes = Partial<Pick<SavedItem, 'status' | 'offer' | 'loans' | 'due' | 'field' | 'done' | 'note'>>;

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
    (x.field === undefined || (typeof x.field === 'string' && /^\d{4}(-\d)?$/.test(x.field))) &&
    (x.done === undefined || (Array.isArray(x.done) && x.done.every((t) => typeof t === 'string' && t in TASKS))) &&
    (x.note === undefined || typeof x.note === 'string')
  );
};

/** Whole days from today to a YYYY-MM-DD date, in the reader's time zone. */
export function daysUntil(due: string): number {
  const [y, m, d] = due.split('-').map(Number);
  const today = new Date();
  return Math.round((new Date(y, m - 1, d).getTime() - new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) / 86_400_000);
}

/** "Due Jan 15, in 12 days", "Due today", or "Deadline passed". */
export function dueLabel(due: string): string {
  const days = daysUntil(due);
  if (days < 0) return 'Deadline passed';
  if (days === 0) return 'Due today';
  const date = new Date(`${due}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `Due ${date}, in ${days === 1 ? '1 day' : `${days} days`}`;
}

/** What's left on a started checklist ("Transcript sent, FAFSA"), "All done", or null if it was never used. */
export function checklistLeft(item: SavedItem): string | null {
  if (!item.done?.length) return null;
  const left = (Object.entries(TASKS) as [Task, string][]).filter(([t]) => !item.done?.includes(t)).map(([, label]) => label);
  return left.length ? `Still to do: ${left.join(', ')}` : 'Checklist done';
}

/** Still waiting on the application, so a deadline matters. */
export const awaiting = (s?: Status) => !s || s === 'considering' || s === 'applying';

/** The soonest upcoming deadline among applications still in progress. */
export function nextDeadline(items: SavedItem[]): SavedItem | undefined {
  return items
    .filter((i) => i.due && awaiting(i.status) && daysUntil(i.due) >= 0)
    .sort((a, b) => daysUntil(a.due as string) - daysUntil(b.due as string))[0];
}

/** An iCalendar file with an all-day event for each upcoming deadline still in progress. */
export function deadlinesIcs(items: SavedItem[], site: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  // iCalendar text escapes backslashes, commas and semicolons.
  const text = (s: string) => s.replace(/[\\,;]/g, (c) => `\\${c}`);
  const events = items
    .filter((i) => i.due && awaiting(i.status) && daysUntil(i.due) >= 0)
    .map((i) => {
      const day = (i.due as string).replace(/-/g, '');
      return [
        'BEGIN:VEVENT',
        `UID:${i.key.replace(/[^\w-]/g, '-')}-${day}@${new URL(site).host}`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${day}`,
        `SUMMARY:${text(`Application due: ${i.name}`)}`,
        `URL:${new URL(i.url, site).href}`,
        'END:VEVENT',
      ].join('\r\n');
    });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//College Earnings//My colleges//EN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}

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
