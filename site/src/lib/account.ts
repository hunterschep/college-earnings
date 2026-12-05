// Accounts (api/src/account.ts). Sign-in leaves an httpOnly session cookie that pages can't read
// and a plain "ce_user" cookie that says someone is signed in, so pages only call the API when
// there is a session. While signed in, My list and preferences follow the account: changes here
// are sent up, and on each visit the account's list is merged into this browser's.

import { track } from './analytics';
import { PREFS_EVENT, loadProfile, saveProfile, type Major, type Profile } from './prefs';
import { loadSaved, onSavedChange, replaceSaved, type SavedItem } from './saved';

export const accountsEnabled = import.meta.env.PUBLIC_ACCOUNTS === '1';

export interface Prefs {
  income?: number;
  state?: string;
  major?: Major | null;
  sat?: number | null;
  alerts?: boolean;
}

export interface CompareSet {
  name: string;
  ids: number[];
}

export interface Me {
  email: string;
  signInWith: string[];
  createdAt: string;
  saved: SavedItem[];
  prefs: Prefs;
  compares: CompareSet[];
  /** Token of the read-only link to My list, or null when sharing is off. */
  share: string | null;
}

export const hasSession = () => accountsEnabled && document.cookie.split('; ').includes('ce_user=1');

let me: Promise<Me | null> | null = null;

/** The signed-in user, fetched once per page; null when signed out or the session ended. */
export function loadMe(): Promise<Me | null> {
  if (!hasSession()) return Promise.resolve(null);
  me ??= fetch('/api/me')
    .then((r) => (r.ok ? (r.json() as Promise<Me>) : null))
    .catch(() => null);
  return me;
}

async function send(method: string, path: string, body?: unknown): Promise<void> {
  const r = await fetch(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`Couldn't save your changes (${r.status})`);
}

export const savePrefs = (p: Prefs) => send('PATCH', '/api/me/prefs', p);
export const saveCompares = (sets: CompareSet[]) => send('PUT', '/api/me/compares', { sets });

let listTimer: ReturnType<typeof setTimeout> | undefined;
/** Send My list to the account shortly after the last change. */
function queueList() {
  clearTimeout(listTimer);
  listTimer = setTimeout(() => send('PUT', '/api/me/saved', { items: loadSaved() }).catch(() => undefined), 600);
}

export async function providers(): Promise<string[]> {
  const r = await fetch('/api/auth/config').catch(() => null);
  return r?.ok ? ((await r.json()) as { providers: string[] }).providers : [];
}

/** Sign in with Google or Microsoft, coming back to this page. */
export function startSignIn(provider: string) {
  track('sign_in_start', { provider });
  location.href = `/api/auth/login?${new URLSearchParams({ provider, next: location.pathname + location.search })}`;
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const data = ((await r?.json().catch(() => null)) ?? {}) as T & { error?: string };
  if (!r?.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong. Try again.'), { data });
  return data;
}

/** Email a one-time code. Returns the state to send back with the code. */
export async function requestCode(email: string): Promise<string> {
  track('sign_in_start', { provider: 'email' });
  return (await post<{ pending: string }>('/api/auth/email', { email })).pending;
}

/**
 * Check the code and start the session. On a wrong code the error carries a fresh state to retry
 * with (data.pending); data.expired means a new code is needed.
 */
export async function verifyCode(pending: string, code: string): Promise<void> {
  await post('/api/auth/code', { pending, code });
  track('sign_in', { provider: 'email' });
}

/** Turn on the read-only link to My list; returns its token. */
export async function createShare(): Promise<string> {
  track('share', { what: 'list' });
  return (await post<{ share: string }>('/api/me/share', {})).share;
}

export const deleteShare = () => send('DELETE', '/api/me/share');

export const shareUrl = (token: string) => `${location.origin}/list/?shared=${token}`;

/** Someone's shared list, or null when the link is wrong or turned off. */
export interface Shared {
  items: SavedItem[];
  income: number | null;
  state: string;
  major: Major | null;
}

export async function loadShared(token: string): Promise<Shared | null> {
  const r = await fetch(`/api/share?${new URLSearchParams({ t: token })}`).catch(() => null);
  return r?.ok ? ((await r.json()) as Shared) : null;
}

export async function signOut() {
  track('sign_out');
  const r = await fetch('/api/auth/logout', { method: 'POST' });
  const { redirect } = r.ok ? ((await r.json()) as { redirect?: string }) : {};
  location.href = redirect ?? '/';
}

export async function deleteAccount() {
  await send('DELETE', '/api/me');
  location.href = '/';
}

/** Everything in either list; where both have an entry, the one edited last wins. */
export function mergeSaved(local: SavedItem[], remote: SavedItem[]): SavedItem[] {
  const theirs = new Map(remote.map((i) => [i.key, i]));
  const merged = local.map((i) => {
    const r = theirs.get(i.key);
    return r && (r.at ?? 0) > (i.at ?? 0) ? r : i;
  });
  const keys = new Set(local.map((i) => i.key));
  return [...merged, ...remote.filter((i) => !keys.has(i.key))];
}

/** On each page: bring the account's list and income into this browser and keep them in step. */
export async function initAccountSync() {
  const user = await loadMe();
  if (!user) return;
  const local = loadSaved();
  const merged = mergeSaved(local, user.saved);
  const same = (a: SavedItem[]) => JSON.stringify(a) === JSON.stringify(merged);
  if (!same(local)) replaceSaved(merged);
  if (!same(user.saved)) queueList();
  // Fill in what this browser doesn't know yet from the account, then send local changes up.
  const mine = loadProfile();
  const p = user.prefs;
  const missing: Partial<Profile> = {
    ...(mine.income < 0 && p.income != null && p.income >= 0 && { income: p.income }),
    ...(!mine.state && p.state && { state: p.state }),
    ...(!mine.major && p.major && { major: p.major }),
    ...(mine.sat == null && p.sat != null && { sat: p.sat }),
  };
  if (Object.keys(missing).length) saveProfile(missing, true);
  onSavedChange(queueList);
  window.addEventListener(PREFS_EVENT, (e) => {
    const { patch, fromAccount } = (e as CustomEvent<{ patch: Partial<Profile>; fromAccount: boolean }>).detail;
    if (!fromAccount) savePrefs(patch).catch(() => undefined);
  });
}
