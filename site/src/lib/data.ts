// Build-time data access. Reads the pipeline output once and indexes it.
// CE_SAMPLE=1 limits which pages get generated (for fast local builds); rankings
// and distributions always use the full data.

import fs from 'node:fs';
import path from 'node:path';
import type { Field, Meta, Program, School } from './types';

export const YEARS = [1, 4, 5, 7] as const;
export type Year = (typeof YEARS)[number];
export const DEFAULT_YEAR: Year = 5;
export const yearIndex = (y: number) => YEARS.indexOf(y as Year);

const DATA_DIR = process.env.CE_DATA_DIR ?? path.resolve(process.cwd(), '../data/build');
const SAMPLE = process.env.CE_SAMPLE === '1';

// Well-known schools plus edge cases (branch campuses, duplicate names) for sample builds.
const SAMPLE_IDS = new Set([
  164924, 166683, 129020, 436818, 167358, 166027, 204796, 166629, 139755, 243744, 170976, 228723, 230038, 131520, 140553, 150136, 217882, 110635,
  190150, 199120, 190415, 152080, 221999, 236948, 126614,
]);

function read<T>(name: string): T {
  const file = path.join(DATA_DIR, `${name}.json`);
  if (!fs.existsSync(file)) {
    throw new Error(`Missing ${file}. Run the pipeline first: cd pipeline && uv run ce-pipeline`);
  }
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    const list = map.get(k);
    if (list) list.push(item);
    else map.set(k, [item]);
  }
  return map;
}

export const meta = read<Meta>('meta');

/** Colleges with a website icon in data/logos (see pipeline/src/ce_pipeline/logos.py). */
export const LOGO_DIR = process.env.CE_LOGO_DIR ?? path.resolve(DATA_DIR, '../logos');
export const logoIds = new Set(
  fs.existsSync(LOGO_DIR)
    ? fs
        .readdirSync(LOGO_DIR)
        .filter((f) => f.endsWith('.png'))
        .map((f) => Number(f.slice(0, -4)))
    : [],
);
export const schools = read<School[]>('schools');
export const fields = read<Field[]>('fields').filter((f) => f.programs > 0);
export const programs = read<Program[]>('programs');

export const schoolById = new Map(schools.map((s) => [s.id, s]));
export const fieldById = new Map(fields.map((f) => [f.id, f]));
export const programsBySchool = groupBy(programs, (p) => p.s);
export const programsByField = groupBy(programs, (p) => p.c);

export function school(id: number): School {
  const s = schoolById.get(id);
  if (!s) throw new Error(`Unknown school ${id}`);
  return s;
}

export function field(id: string): Field {
  const f = fieldById.get(id);
  if (!f) throw new Error(`Unknown field ${id}`);
  return f;
}

/** Programs reported for a school, following a branch campus to the campus that reports for it. */
export function schoolPrograms(s: School): Program[] {
  return programsBySchool.get(s.system ?? s.id) ?? [];
}

export const pageSchools = SAMPLE ? schools.filter((s, i) => SAMPLE_IDS.has(s.id) || i % 40 === 0) : schools;
const pageSchoolIds = new Set(pageSchools.map((s) => s.id));
export const pagePrograms = programs.filter((p) => pageSchoolIds.has(p.s));

export const programPath = (p: Program) => `/schools/${school(p.s).slug}/${field(p.c).slug}/`;

/** Programs big enough to get their own share image (150+ graduates a year, about 3,500);
 * the rest share their college's image. Images for all 45,000 would add half an hour of build. */
export const ogPrograms = pagePrograms.filter((p) => p.e[2] != null && (p.grads ?? 0) >= 150);
const ogProgramKeys = new Set(ogPrograms.map((p) => `${p.s}-${p.c}`));
export const programOgPath = (p: Program) => (ogProgramKeys.has(`${p.s}-${p.c}`) ? `/og/programs/${p.s}-${p.c}.png` : `/og/schools/${p.s}.png`);
export const schoolPath = (s: School) => `/schools/${s.slug}/`;
export const fieldPath = (f: Field) => `/majors/${f.slug}/`;
export const rankingPath = (f: Field) => `/rankings/${f.slug}/`;
export const statePath = (code: string) => `/states/${code.toLowerCase()}/`;

/** Bachelor's field families with their fields, largest first. */
export const families = [
  ...groupBy(
    fields.filter((f) => f.cred === 3),
    (f) => f.family,
  ),
]
  .map(([family, list]) => ({
    family,
    short: list[0].familyShort,
    name: list[0].familyName,
    fields: list.sort((a, b) => b.programs - a.programs),
    programs: list.reduce((sum, f) => sum + f.programs, 0),
  }))
  .sort((a, b) => b.programs - a.programs);

/** Graduate fields grouped by degree, most programs first. */
export const gradDegrees = [5, 7, 6].map((cred) => {
  const list = fields.filter((f) => f.cred === cred).sort((a, b) => b.programs - a.programs);
  return { cred, degree: list[0]?.degree ?? '', fields: list };
});

export const degreeLabel = (f: Field, name = f.name) => (f.cred === 3 ? name : `${name} (${f.degree.toLowerCase()})`);

export const states = [...groupBy(schools, (s) => s.state)]
  .map(([code, list]) => ({ code, name: list[0].stateName, schools: list }))
  .sort((a, b) => a.name.localeCompare(b.name));

/** Programs in a field with earnings at the given year, highest first. */
export function ranked(fieldId: string, year: Year = DEFAULT_YEAR): Program[] {
  const i = yearIndex(year);
  return (programsByField.get(fieldId) ?? []).filter((p) => p.e[i] != null).sort((a, b) => (b.e[i] as number) - (a.e[i] as number));
}

/** Head-to-head pages: each college against its closest matches, one page per pair. */
const pairs = new Map<string, [School, School]>();
{
  const included = new Set(pageSchools.map((s) => s.id));
  for (const s of pageSchools) {
    for (const id of s.similar.slice(0, 3)) {
      if (!included.has(id)) continue;
      const [a, b] = [s, school(id)].sort((x, y) => x.name.localeCompare(y.name));
      pairs.set(`${a.id}-${b.id}`, [a, b]);
    }
  }
}
export const comparePairs = [...pairs.values()];

/** URL of the head-to-head page for two colleges, or null when none is built. */
export function pairPath(a: School, b: School): string | null {
  const [x, y] = [a, b].sort((p, q) => p.name.localeCompare(q.name));
  return pairs.has(`${x.id}-${y.id}`) ? `/compare/${x.slug}-vs-${y.slug}/` : null;
}
