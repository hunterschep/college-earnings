// Page-level derived facts shared by several pages.

import { DEFAULT_YEAR, field, schoolPrograms, type Year, yearIndex, programsBySchool } from './data';
import type { Field, Program, School } from './types';

/** The year a program page leads with: 5 years out, else the closest year with data. */
export function headlineYear(p: Program): Year {
  for (const y of [DEFAULT_YEAR, 4, 7, 1] as Year[]) if (p.e[yearIndex(y)] != null) return y;
  return DEFAULT_YEAR;
}

/** National median for individual graduates of a field at a year, when reported. */
export function nationalMedian(f: Field, y: Year): number | null {
  return f.years[yearIndex(y)]?.nat?.[1] ?? null;
}

/** Programs reported in this field at the school's most similar schools. */
export function similarPrograms(s: School, fieldId: string): Program[] {
  return s.similar.map((id) => (programsBySchool.get(id) ?? []).find((p) => p.c === fieldId)).filter((p): p is Program => p != null);
}

/** Field-level notes for fields whose early earnings mislead. */
export function fieldNote(f: Field): string | null {
  if (['5112', '5104', '5117', '5101'].includes(f.cip) || f.family === '60' || f.family === '61') {
    return 'Many graduates in this field are still in residency or training in the early years, so early earnings understate long-run pay.';
  }
  return null;
}

/** Best-paying majors at a school for a year, highest first. */
export function topMajors(s: School, y: Year = DEFAULT_YEAR, cred = 3): Program[] {
  const i = yearIndex(y);
  return schoolPrograms(s)
    .filter((p) => p.e[i] != null && field(p.c).cred === cred)
    .sort((a, b) => (b.e[i] as number) - (a.e[i] as number));
}

// Majors that colleges split between two codes, so readers should check both.
const SIBLINGS: Record<string, string> = { '1107': '1101', '1101': '1107', '5201': '5202', '5202': '5201' };
export const siblingField = (f: Field): string | null => (SIBLINGS[f.cip] ? (f.cred === 3 ? SIBLINGS[f.cip] : `${SIBLINGS[f.cip]}-${f.cred}`) : null);

/** Whether the college matters for this major, from how widely program medians spread five years out. */
export function spreadVerdict(f: Field): string | null {
  if (f.spread5 == null) return null;
  if (f.spread5 < 0.15) return 'Where you study this major changes earnings only a little.';
  if (f.spread5 < 0.3) return 'Where you study this major matters, but less than the major itself.';
  return 'Where you study this major matters a lot.';
}

/** How much more top-quarter programs pay than bottom-quarter ones, in percent, five years out. */
export function quarterGap(f: Field): number | null {
  const y = f.years[2];
  return y.q && y.n >= 20 ? Math.round((y.q[15] / y.q[5] - 1) * 100) : null;
}
