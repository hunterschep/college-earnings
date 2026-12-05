// "My list": colleges, majors and programs saved in this browser. No account; the list
// lives in localStorage and every island listening for SAVED_EVENT updates together.

export interface SavedItem {
  key: string; // "school:164924", "program:164924:1107", "major:1107"
  kind: 'school' | 'program' | 'major';
  name: string;
  sub: string;
  url: string;
  schoolId?: number;
  logo?: boolean;
}

import { track } from './analytics';
import { isSitePath, readList, writeStored } from './storage';

const STORAGE_KEY = 'saved-items';
const SAVED_EVENT = 'saved-change';
const MAX_ITEMS = 50;

const isSavedItem = (i: unknown): i is SavedItem => {
  const x = i as Partial<SavedItem> | null;
  return typeof x?.key === 'string' && typeof x.name === 'string' && isSitePath(x.url);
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
  store(exists ? items.filter((i) => i.key !== item.key) : [item, ...items]);
  track(exists ? 'unsave' : 'save', { kind: item.kind });
  return !exists;
}

/** Replace the whole list, as when an account's list is merged in. */
export function replaceSaved(items: SavedItem[]) {
  store(items);
}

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
