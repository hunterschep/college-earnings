// Compact rows sent to client islands (field leaderboards, rank strips, compare grid).

import { field, fieldPath, logoIds, programPath, school } from './data';
import type { Program } from './types';

export interface ProgramRow {
  s: number;
  c: string;
  cred: number;
  name: string;
  major: string;
  st: string;
  ctl: string | null;
  e: (number | null)[];
  n: (number | null)[];
  r: (number | null)[];
  p: (number | null)[];
  debt: number | null;
  size: number | null;
  admit: number | null;
  url: string;
  majorUrl: string;
  logo: boolean;
}

export function toRow(p: Program): ProgramRow {
  const s = school(p.s);
  const f = field(p.c);
  return {
    s: p.s,
    c: p.c,
    cred: f.cred,
    name: s.display,
    major: f.name,
    st: s.state,
    ctl: s.control,
    e: p.e,
    n: p.n,
    r: p.r,
    p: p.p,
    debt: p.debt,
    size: s.size,
    admit: s.admit,
    url: programPath(p),
    majorUrl: fieldPath(f),
    logo: logoIds.has(p.s),
  };
}

export interface SchoolRow {
  id: number;
  name: string;
  url: string;
  st: string;
  ctl: string | null;
  group: string;
  size: number | null;
  admit: number | null;
  net: number | null;
  e: (number | null)[];
  pct5: number | null;
  mix: number | null;
  logo: boolean;
  lat: number | null;
  lon: number | null;
}
