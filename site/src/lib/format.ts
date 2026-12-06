// Formatting shared by pages and islands. No Node APIs here.

type N = number | null | undefined;

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const int = new Intl.NumberFormat('en-US');

const NOT_REPORTED = 'Not reported';

export function money(v: N, compact = false): string {
  if (v == null) return NOT_REPORTED;
  if (!compact) return usd.format(v);
  if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(v) >= 1_000) return `$${Math.round(v / 1_000)}K`;
  return usd.format(v);
}

export function number(v: N): string {
  return v == null ? NOT_REPORTED : int.format(Math.round(v));
}

/** A count with its noun: "1 college", "2,442 colleges". */
export function count(n: number, noun: string): string {
  return `${number(n)} ${n === 1 ? noun : `${noun}s`}`;
}

export function share(v: N, digits = 0): string {
  return v == null ? NOT_REPORTED : `${(v * 100).toFixed(digits)}%`;
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  const suffix = mod100 >= 11 && mod100 <= 13 ? 'th' : (({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export function percentile(p: N): string {
  return p == null ? '' : `${ordinal(p)} percentile`;
}

/** "Top 8%" from a 1-based rank. Never shows "Top 0%". */
export function topShare(rank: number, of: number): string {
  return `Top ${Math.max(1, Math.ceil((rank / of) * 100))}%`;
}

export function rank(r: N, of: N): string {
  return r == null || of == null ? '' : `#${int.format(r)} of ${int.format(of)}`;
}

/** The years after graduating that the Scorecard reports earnings for. */
export const YEARS = [1, 4, 5, 7];

export function yearsOut(y: number, long = false): string {
  const unit = y === 1 ? 'year' : 'years';
  return long ? `${y} ${unit} after graduating` : `${y} ${unit} out`;
}

export function control(c: string | null | undefined): string {
  return c === 'public' ? 'Public' : c === 'private' ? 'Private nonprofit' : c === 'forprofit' ? 'For-profit' : '';
}

/** Ratio as "1.4x". */
export function ratio(v: N): string {
  return v == null ? NOT_REPORTED : `${v.toFixed(1)}x`;
}

/** Signed premium vs a reference, e.g. "+42%" or "-8%". */
export function premium(value: N, reference: N): string {
  if (value == null || reference == null || reference === 0) return '';
  const d = Math.round((value / reference - 1) * 100);
  return `${d > 0 ? '+' : ''}${d}%`;
}

export const INCOME_BRACKETS = ['$0-30K', '$30-48K', '$48-75K', '$75-110K', '$110K+'] as const;

/** Shorter major name for tight spaces: drops ", General" and similar tails. */
const SHORT: Record<string, string> = {
  'Teacher Education and Professional Development, Specific Levels and Methods': 'Teacher Education',
  'Sports, Kinesiology, and Physical Education/Fitness': 'Kinesiology and Physical Education',
  'Business Administration, Management and Operations': 'Business Administration',
  'Electrical, Electronics, and Communications Engineering': 'Electrical Engineering',
  'Aerospace, Aeronautical, and Astronautical/Space Engineering': 'Aerospace Engineering',
  'Pharmacy, Pharmaceutical Sciences, and Administration': 'Pharmacy',
};

export function shortMajor(name: string): string {
  if (SHORT[name]) return SHORT[name];
  return name
    .replace(/,\s*General$/, '')
    .replace(/ and Related (Services|Programs|Sciences|Fields)$/, '')
    .replace(/,\s*Other$/, ' (other)')
    .replace(/^Registered Nursing, .*$/, 'Registered Nursing');
}

const KNOWN_AS: Record<string, string> = {
  'University of California-Los Angeles': 'UCLA',
  'University of Southern California': 'USC',
  'Massachusetts Institute of Technology': 'MIT',
  'California Institute of Technology': 'Caltech',
  'Georgia Institute of Technology-Main Campus': 'Georgia Tech',
  'New York University': 'NYU',
  'Rutgers University-New Brunswick': 'Rutgers',
  'Pennsylvania State University-Main Campus': 'Penn State',
  'Ohio State University-Main Campus': 'Ohio State',
  'Arizona State University Campus Immersion': 'Arizona State',
  'University of Michigan-Ann Arbor': 'Michigan',
  'University of Florida': 'Florida',
  'Carnegie Mellon University': 'Carnegie Mellon',
};

/** The name people use for a college, for tight spaces: "UC Berkeley", "Columbia University". */
export function shortSchool(name: string): string {
  if (KNOWN_AS[name]) return KNOWN_AS[name];
  return name
    .replace(/^University of California-/, 'UC ')
    .replace(/^The University of Texas at /, 'UT ')
    .replace(/ in the City of New York$/, '')
    .replace(/-(Main Campus|Ann Arbor)$| Campus Immersion$/, '');
}

/** A page title: the core with the first descriptor that fits in a search result (60 characters),
 * or the last, shortest one, which keeps titles of related pages distinct. */
export function fitTitle(core: string, ...extras: string[]): string {
  const extra = extras.find((e) => core.length + e.length <= 60) ?? extras.at(-1) ?? '';
  return core + extra;
}

/** Fit text to a search snippet: drop whole trailing sentences while it's too long, and
 * cut a single long sentence at a word boundary. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  // A sentence ends at . ! or ? after a lowercase word or a number and before a capital, so
  // "U.S. colleges", "St. Francis" and "Ana G. Mendez" stay whole.
  const sentences = text.split(/(?<=[a-z\d%)]{2}[.!?])\s+(?=[A-Z$#\d])/);
  while (sentences.length > 1 && sentences.join(' ').length > max) sentences.pop();
  const fit = sentences.join(' ');
  if (fit.length <= max) return fit;
  return `${fit.slice(0, max - 1).replace(/[\s,;:]+\S*$/, '')}…`;
}

/** JSON safe to place inside a <script> element: "<" is escaped, so data containing
 * "</script>" can't close the element early. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}
