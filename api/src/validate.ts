// Shape checks for everything a browser sends. Each returns the cleaned value or null, so
// nothing unexpected is stored or forwarded.

import { isSitePath } from './http.js';

const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** An entry in My list; mirrors SavedItem in site/src/lib/saved.ts. */
export interface SavedItem {
  key: string;
  kind: 'school' | 'program' | 'major';
  name: string;
  sub: string;
  url: string;
  schoolId?: number;
  logo?: boolean;
  status?: string;
  offer?: number;
  loans?: number;
  due?: string;
  field?: string;
  /** Application checklist steps done, from TASKS. */
  done?: string[];
  note?: string;
  at?: number;
}

export const MAX_SAVED = 50;
const STATUSES = new Set(['considering', 'applying', 'applied', 'admitted', 'waitlisted', 'committed', 'declined']);
const TASKS = new Set(['essays', 'recs', 'scores', 'transcript', 'fafsa', 'css']);

export function savedItems(v: unknown): SavedItem[] | null {
  if (!Array.isArray(v) || v.length > MAX_SAVED) return null;
  const out: SavedItem[] = [];
  for (const i of v) {
    if (!obj(i) || !str(i.key, 60) || !/^(school|program|major):[\w:-]+$/.test(i.key)) return null;
    if (i.kind !== 'school' && i.kind !== 'program' && i.kind !== 'major') return null;
    if (!str(i.name, 200) || !str(i.sub, 200) || !isSitePath(i.url)) return null;
    if (i.schoolId !== undefined && !Number.isInteger(i.schoolId)) return null;
    if (i.logo !== undefined && typeof i.logo !== 'boolean') return null;
    if (i.status !== undefined && !(typeof i.status === 'string' && STATUSES.has(i.status))) return null;
    if (i.offer !== undefined && !(Number.isInteger(i.offer) && (i.offer as number) >= 0 && (i.offer as number) <= 200_000)) return null;
    if (i.loans !== undefined && !(Number.isInteger(i.loans) && (i.loans as number) >= 0 && (i.loans as number) <= 100_000)) return null;
    if (i.due !== undefined && !(typeof i.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(i.due))) return null;
    if (i.field !== undefined && !(typeof i.field === 'string' && /^\d{4}(-\d)?$/.test(i.field))) return null;
    if (i.done !== undefined && !(Array.isArray(i.done) && i.done.length <= TASKS.size && i.done.every((t) => typeof t === 'string' && TASKS.has(t))))
      return null;
    if (i.note !== undefined && !str(i.note, 500)) return null;
    if (i.at !== undefined && !Number.isInteger(i.at)) return null;
    out.push({
      key: i.key,
      kind: i.kind,
      name: i.name,
      sub: i.sub,
      url: i.url,
      schoolId: i.schoolId as number | undefined,
      logo: i.logo as boolean | undefined,
      status: i.status as string | undefined,
      offer: i.offer as number | undefined,
      loans: i.loans as number | undefined,
      due: i.due as string | undefined,
      field: i.field as string | undefined,
      done: i.done ? [...new Set(i.done as string[])] : undefined,
      note: i.note as string | undefined,
      at: i.at as number | undefined,
    });
  }
  return out;
}

export interface Prefs {
  /** Family income bracket for net price, 0-4, or -1 for the average. */
  income?: number;
  /** Home state, as a two-letter code, or '' for none. */
  state?: string;
  /** Intended major: a field id and its name, or null for none. */
  major?: { id: string; name: string } | null;
  /** SAT total, 400-1600, or null for none. */
  sat?: number | null;
  /** Email me when a new Scorecard release is published. */
  alerts?: boolean;
}

export function prefs(v: unknown): Prefs | null {
  if (!obj(v)) return null;
  const out: Prefs = {};
  if ('income' in v) {
    if (!Number.isInteger(v.income) || (v.income as number) < -1 || (v.income as number) > 4) return null;
    out.income = v.income as number;
  }
  if ('state' in v) {
    if (typeof v.state !== 'string' || !/^([A-Z]{2})?$/.test(v.state)) return null;
    out.state = v.state;
  }
  if ('major' in v) {
    const m = v.major;
    if (m !== null && !(obj(m) && typeof m.id === 'string' && /^\d{4}(-\d)?$/.test(m.id) && str(m.name, 120))) return null;
    out.major = m === null ? null : { id: (m as { id: string }).id, name: (m as { name: string }).name };
  }
  if ('sat' in v) {
    if (v.sat !== null && !(Number.isInteger(v.sat) && (v.sat as number) >= 400 && (v.sat as number) <= 1600)) return null;
    out.sat = v.sat as number | null;
  }
  if ('alerts' in v) {
    if (typeof v.alerts !== 'boolean') return null;
    out.alerts = v.alerts;
  }
  return Object.keys(out).length ? out : null;
}

/** A saved comparison: a name and up to four college ids. */
export interface CompareSet {
  name: string;
  ids: number[];
}

export const MAX_COMPARES = 20;

export function compareSets(v: unknown): CompareSet[] | null {
  if (!Array.isArray(v) || v.length > MAX_COMPARES) return null;
  const out: CompareSet[] = [];
  for (const c of v) {
    if (!obj(c) || !str(c.name, 60) || !c.name.trim() || !Array.isArray(c.ids)) return null;
    if (c.ids.length < 1 || c.ids.length > 4 || !c.ids.every((id) => Number.isInteger(id) && id > 0)) return null;
    out.push({ name: c.name.trim(), ids: c.ids as number[] });
  }
  return out;
}

/** JSON from a request body, or null when it isn't valid JSON. */
export function parse(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/** The email for a sign-in code, trimmed and lowercased. */
export function codeRequest(body: string): string | null {
  const v = parse(body);
  if (!obj(v) || !str(v.email, 254)) return null;
  const email = v.email.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

/** Sign-in state the page holds between asking for a code and sending it back. */
export interface Pending {
  flow: 'new' | 'existing';
  email: string;
  session: string;
}

export function codeVerify(body: string): { pending: Pending; code: string } | null {
  const v = parse(body);
  if (!obj(v) || !str(v.code, 12) || !/^\d{6,8}$/.test(v.code.trim()) || !str(v.pending, 8192)) return null;
  const p = parse(Buffer.from(v.pending, 'base64url').toString());
  if (!obj(p) || (p.flow !== 'new' && p.flow !== 'existing') || !str(p.email, 254) || !str(p.session, 4096) || p.session.length < 20) return null;
  return { pending: { flow: p.flow, email: p.email, session: p.session }, code: v.code.trim() };
}

/** Analytics events the site sends; anything else is dropped. */
export const EVENT_NAMES = new Set([
  'page_view',
  'search',
  'select_result',
  'save',
  'unsave',
  'compare',
  'income_pick',
  'tour_tab',
  'share',
  'outbound',
  'embed_view',
  'sign_in_start',
  'sign_in',
  'sign_out',
  'ad_view',
]);

export interface EventBatch {
  /** Random id for one browser tab session; not stored in the browser beyond it. */
  sid: string;
  consent: 'granted' | 'denied' | 'unset';
  /** Host of the referring site, if any. */
  ref: string;
  events: { n: string; p: string; t: number; props: Record<string, string | number | boolean> }[];
}

export function eventBatch(body: string): EventBatch | null {
  const v = parse(body);
  if (!obj(v) || !str(v.sid, 40) || !/^[\w-]{8,40}$/.test(v.sid)) return null;
  if (v.consent !== 'granted' && v.consent !== 'denied' && v.consent !== 'unset') return null;
  const ref = str(v.ref, 100) && /^[\w.-]*$/.test(v.ref) ? v.ref : '';
  if (!Array.isArray(v.events) || v.events.length < 1 || v.events.length > 25) return null;
  const events: EventBatch['events'] = [];
  for (const e of v.events) {
    if (!obj(e) || typeof e.n !== 'string' || !EVENT_NAMES.has(e.n) || !isSitePath(e.p) || !Number.isFinite(e.t)) return null;
    const props: Record<string, string | number | boolean> = {};
    if (e.props !== undefined) {
      if (!obj(e.props) || Object.keys(e.props).length > 10) return null;
      for (const [k, val] of Object.entries(e.props)) {
        if (!/^[a-z_]{1,24}$/.test(k)) return null;
        if (typeof val === 'string' ? val.length > 120 : typeof val !== 'number' && typeof val !== 'boolean') return null;
        props[k] = val as string | number | boolean;
      }
    }
    events.push({ n: e.n, p: e.p, t: e.t as number, props });
  }
  return { sid: v.sid, consent: v.consent, ref, events };
}
