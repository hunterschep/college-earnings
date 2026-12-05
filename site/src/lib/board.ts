// The rows of the My colleges board (/list/): each saved college or program joined with its
// numbers and the reader's profile, plus sorting and picking standouts. The UI is in
// components/islands/Board.tsx and BoardDetail.tsx.

import { fit, majorProgram, outOfStateExtra, type Fit } from './fit';
import { INCOME_BRACKETS, shortMajor, shortSchool } from './format';
import type { SchoolData } from './load';
import type { Profile } from './prefs';
import type { ProgramRow } from './rows';
import { STATUSES, daysUntil, type SavedItem, type Status } from './saved';

export interface Row {
  item: SavedItem;
  school: SchoolData;
  program?: ProgramRow;
  title: string;
  sub: string;
  earn: (number | null)[];
  /** Yearly cost: the user's offer, else net price at their income, plus out-of-state tuition. */
  yearly: number | null;
  costNote: 'Your offer' | 'Out of state' | null;
  fit: Fit | null;
  debt: number | null;
  /** Four years of cost against first-year pay; lower is better. */
  value: number | null;
}

export type Sort = 'status' | 'due' | 'pay' | 'cost' | 'value';

/** A starter list for the empty board: well-known colleges at different stages. */
export const EXAMPLE: SavedItem[] = [
  {
    key: 'school:110662',
    kind: 'school',
    name: 'University of California-Los Angeles',
    sub: 'Los Angeles, CA',
    url: '/schools/university-of-california-los-angeles-110662/',
    schoolId: 110662,
    logo: true,
    status: 'admitted',
  },
  {
    key: 'school:170976',
    kind: 'school',
    name: 'University of Michigan-Ann Arbor',
    sub: 'Ann Arbor, MI',
    url: '/schools/university-of-michigan-ann-arbor-170976/',
    schoolId: 170976,
    logo: true,
    status: 'applied',
  },
  {
    key: 'school:228778',
    kind: 'school',
    name: 'The University of Texas at Austin',
    sub: 'Austin, TX',
    url: '/schools/the-university-of-texas-at-austin-228778/',
    schoolId: 228778,
    logo: true,
    status: 'applying',
  },
  {
    key: 'school:204796',
    kind: 'school',
    name: 'Ohio State University-Main Campus',
    sub: 'Columbus, OH',
    url: '/schools/ohio-state-university-main-campus-204796/',
    schoolId: 204796,
    logo: true,
  },
];
export const ORDER = Object.keys(STATUSES) as Status[];
const statusRank = (s?: Status) => (s ? ORDER.indexOf(s) : -1);

/**
 * One board row. A saved program shows that program; a saved college shows the reader's intended
 * major there when the college reports it, else all majors.
 */
export function buildRow(item: SavedItem, school: SchoolData, profile: Profile): Row {
  const program =
    item.kind === 'program'
      ? school.programs.find((p) => item.key === `program:${p.s}:${p.c}`)
      : item.field
        ? school.programs.find((p) => p.c === item.field)
        : profile.major && majorProgram(school.programs, profile.major.id);
  const earn = program ? program.e : school.earn;
  const net = profile.income >= 0 ? (school.netByIncome[profile.income] ?? school.netPrice) : school.netPrice;
  const extra = outOfStateExtra(profile.state, school);
  const yearly = item.offer ?? (net != null ? net + extra : null);
  return {
    item,
    school,
    program: program || undefined,
    title: shortSchool(school.name),
    sub: program ? shortMajor(program.major) : 'All majors',
    earn,
    yearly,
    costNote: item.offer != null ? 'Your offer' : extra > 0 && net != null ? 'Out of state' : null,
    fit: fit(profile.sat, school.sat, school.admit),
    debt: program?.debt ?? school.debt,
    value: yearly != null && earn[0] ? (yearly * 4) / earn[0] : null,
  };
}

/** What the numbers on the board assume, e.g. "$48-75K income, from MA, Computer Science". */
export function profileLine(p: Profile): string {
  const parts = [
    p.income >= 0 ? `${INCOME_BRACKETS[p.income]} income` : 'Average net price',
    p.state && `from ${p.state}`,
    p.major?.name,
    p.sat && `SAT ${p.sat}`,
  ];
  return parts.filter(Boolean).join(', ');
}

export function sortRows(rows: Row[], sort: Sort): Row[] {
  const last = (v: number | null, dir: 1 | -1) => (v == null ? Infinity : dir * v);
  const by: Record<Sort, (r: Row) => number> = {
    status: (r) => -statusRank(r.item.status),
    due: (r) => (r.item.due ? daysUntil(r.item.due) : Infinity),
    pay: (r) => last(r.earn[2], -1),
    cost: (r) => last(r.yearly, 1),
    value: (r) => last(r.value, 1),
  };
  return [...rows].sort((a, b) => by[sort](a) - by[sort](b) || a.title.localeCompare(b.title));
}

/** The best row by a measure, ignoring missing values. */
export function best(rows: Row[], pick: (r: Row) => number | null, lowest: boolean): Row | undefined {
  return rows
    .filter((r) => pick(r) != null && r.item.status !== 'declined')
    .sort((a, b) => (lowest ? 1 : -1) * ((pick(a) as number) - (pick(b) as number)))[0];
}
