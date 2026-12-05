// Client data fetches. Every request carries the build id, so a deploy never serves a
// stale browser cache of the JSON files the build wrote.

import type { ProgramRow } from './rows';

/** Fetch a JSON file from this site, failing with a message fit to show the reader. */
export async function loadJson<T>(path: string, what: string): Promise<T> {
  const r = await fetch(`${path}?v=${__BUILD_ID__}`);
  if (!r.ok) throw new Error(`${what} failed to load (${r.status})`);
  return (await r.json()) as T;
}

/** A college's numbers and programs, from /data/schools/{id}.json. */
export interface SchoolData {
  id: number;
  name: string;
  city: string;
  state: string;
  control: string | null;
  url: string;
  earn: (number | null)[];
  netPrice: number | null;
  netByIncome: (number | null)[];
  debt: number | null;
  admit: number | null;
  sat: number | null;
  tuitionIn: number | null;
  tuitionOut: number | null;
  completion: number | null;
  logo: boolean;
  similar: { id: number; name: string; sub: string; url: string; logo: boolean; earn: number | null }[];
  programs: ProgramRow[];
}

/** One request per key per page view. A failed load is forgotten, so the next call retries. */
export function cached<K, T>(load: (key: K) => Promise<T>): (key: K) => Promise<T> {
  const cache = new Map<K, Promise<T>>();
  return (key) => {
    let p = cache.get(key);
    if (!p) {
      p = load(key);
      cache.set(key, p);
      p.catch(() => cache.delete(key));
    }
    return p;
  };
}

export const loadSchool = cached((id: number) => loadJson<SchoolData>(`/data/schools/${id}.json`, `College ${id}`));
