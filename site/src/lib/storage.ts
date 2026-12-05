// Browser storage that never breaks a page. When storage is blocked (some private modes, or site
// data turned off) or full, reads come back empty and writes are skipped: the site works, it just
// doesn't remember. Lists read back are filtered, so stale or edited entries can't reach the page.

export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Blocked or full: the choice isn't remembered.
  }
}

/** A stored JSON value if it passes `keep`, otherwise null. */
export function readValue<T>(key: string, keep: (value: unknown) => value is T): T | null {
  try {
    const raw: unknown = JSON.parse(readStored(key) ?? 'null');
    return keep(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** A stored JSON list, keeping only the entries that pass `keep`. */
export function readList<T>(key: string, keep: (entry: unknown) => entry is T): T[] {
  try {
    const raw: unknown = JSON.parse(readStored(key) ?? '[]');
    return Array.isArray(raw) ? raw.filter(keep) : [];
  } catch {
    return [];
  }
}

/** A link to a page on this site, so stored entries can't point anywhere else. */
export const isSitePath = (url: unknown): url is string => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//');
