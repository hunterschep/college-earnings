// How a college fits the reader, from their profile (lib/prefs.ts) and the college's numbers.
// Rough guides, labeled as such wherever they show: admission depends on much more than scores.

export type Fit = 'reach' | 'target' | 'likely';

export const FIT_LABELS: Record<Fit, string> = { reach: 'Reach', target: 'Target', likely: 'Likely' };

/**
 * Reach, target or likely, from the reader's SAT against the college's average and its admission
 * rate. Colleges that admit under 15% are a reach for everyone.
 */
export function fit(sat: number | null, collegeSat: number | null, admit: number | null): Fit | null {
  if (sat == null || collegeSat == null || admit == null) return null;
  if (admit < 0.15) return 'reach';
  const gap = sat - collegeSat;
  if (gap <= -60) return 'reach';
  if (gap >= 100 || (gap >= 40 && admit >= 0.5)) return 'likely';
  return 'target';
}

/**
 * Extra yearly cost for a student from another state at a public college: the gap between
 * out-of-state and in-state tuition. Net price figures are mostly in-state students, so this is
 * added on top. Zero when it doesn't apply.
 */
export function outOfStateExtra(
  homeState: string,
  college: { state: string; control: string | null; tuitionIn: number | null; tuitionOut: number | null },
): number {
  if (!homeState || college.control !== 'public' || college.state === homeState) return 0;
  if (college.tuitionIn == null || college.tuitionOut == null) return 0;
  return Math.max(0, college.tuitionOut - college.tuitionIn);
}

// Some colleges report a major under a near-identical code: computer science as 1107 or 1101,
// nursing as 5201 or 5202.
const SIBLINGS: Record<string, string> = { '1107': '1101', '1101': '1107', '5201': '5202', '5202': '5201' };

/** The near-identical field id for a field id ("1107" or "1107-5"), or null. */
export function siblingId(fieldId: string): string | null {
  const [cip, cred] = fieldId.split('-');
  const twin = SIBLINGS[cip];
  return twin ? (cred ? `${twin}-${cred}` : twin) : null;
}

/** A college's program in the reader's intended major, or its near-identical twin, with earnings. */
export function majorProgram<P extends { c: string; e: (number | null)[] }>(programs: P[], majorId: string): P | undefined {
  const reported = (id: string | null) => programs.find((p) => p.c === id && p.e.some((v) => v != null));
  return reported(majorId) ?? reported(siblingId(majorId));
}

/** Federal undergraduate loan rate assumed for payment estimates: about what direct loans charge. */
export const LOAN_RATE = 0.065;

/** Monthly payment on a loan over the standard 10-year federal plan. */
export function monthlyPayment(principal: number, rate = LOAN_RATE, years = 10): number {
  const r = rate / 12;
  const n = years * 12;
  return principal <= 0 ? 0 : (principal * r) / (1 - (1 + r) ** -n);
}
