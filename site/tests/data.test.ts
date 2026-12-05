// Contract between the pipeline's JSON (data/build) and the site's types (src/lib/types.ts).
// Every record must have exactly these keys with these runtime types, so a field renamed,
// dropped or added in the pipeline fails here instead of rendering wrong pages.
// Keep in step with types.ts.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

type Kind = 'string' | 'number' | 'boolean' | 'null' | 'array' | 'object';
type Shape = Record<string, Kind[]>;

const DATA = path.resolve(__dirname, '../../data/build');
const read = (name: string): unknown => JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8'));
const kind = (v: unknown): Kind => (v === null ? 'null' : Array.isArray(v) ? 'array' : (typeof v as Kind));

const num = ['number'] as Kind[];
const maybeNum = ['number', 'null'] as Kind[];
const str = ['string'] as Kind[];
const maybeStr = ['string', 'null'] as Kind[];
const arr = ['array'] as Kind[];

const SCHOOL: Shape = {
  id: num,
  slug: str,
  name: str,
  display: str,
  aliases: arr,
  city: str,
  state: str,
  stateName: str,
  url: maybeStr,
  lat: maybeNum,
  lon: maybeNum,
  control: maybeStr,
  carnegie: str,
  peerGroup: str,
  locale: maybeStr,
  hbcu: ['boolean'],
  admit: maybeNum,
  sat: maybeNum,
  size: maybeNum,
  cost: maybeNum,
  tuitionIn: maybeNum,
  tuitionOut: maybeNum,
  netPrice: maybeNum,
  netByIncome: arr,
  debt: maybeNum,
  completion: maybeNum,
  retention: maybeNum,
  pellShare: maybeNum,
  firstGen: maybeNum,
  famIncome: maybeNum,
  women: maybeNum,
  race: ['object'],
  earn: arr,
  entry: arr,
  aboveHs: arr,
  pellE5: arr,
  rank5: maybeNum,
  rank5Of: maybeNum,
  pct5: maybeNum,
  mixPct: maybeNum,
  mixCoverage: maybeNum,
  mixRank: maybeNum,
  mixRankOf: maybeNum,
  programCount: num,
  system: maybeNum,
  similar: arr,
};
const PROGRAM: Shape = {
  s: num,
  c: str,
  e: arr,
  n: arr,
  r: arr,
  p: arr,
  debt: maybeNum,
  grads: maybeNum,
  pell: arr,
  sex: arr,
  inState: maybeNum,
  aboveHs: maybeNum,
  branches: arr,
};
const FIELD: Shape = {
  id: str,
  cip: str,
  cred: num,
  degree: str,
  slug: str,
  name: str,
  family: str,
  familyShort: str,
  familyName: str,
  programs: num,
  grads: maybeNum,
  years: arr,
  spread5: maybeNum,
};
const FIELD_YEAR: Shape = { year: num, n: num, q: ['array', 'null'], nat: ['array', 'null'] };
const META: Shape = {
  release: str,
  fosReleased: str,
  instReleased: str,
  years: arr,
  minPeers: num,
  quantiles: arr,
  counts: ['object'],
  validation: arr,
};

/** Problems with one record against a shape: missing, unexpected or wrongly typed keys. */
function problems(record: Record<string, unknown>, shape: Shape): string[] {
  const out = Object.keys(shape)
    .filter((k) => !(k in record))
    .map((k) => `missing ${k}`);
  for (const [k, v] of Object.entries(record)) {
    if (!(k in shape)) out.push(`unexpected ${k}`);
    else if (!shape[k].includes(kind(v))) out.push(`${k} is ${kind(v)}`);
  }
  return out;
}

/** The distinct problems across many records, with the first id that has each. */
function check(records: Record<string, unknown>[], shape: Shape): string[] {
  const seen = new Map<string, unknown>();
  for (const r of records) for (const p of problems(r, shape)) if (!seen.has(p)) seen.set(p, r.id ?? r.s ?? r.year);
  return [...seen].map(([p, id]) => `${p} (first at ${String(id)})`);
}

const isYearTuple = (v: unknown) => Array.isArray(v) && v.length === 4 && v.every((x) => x === null || typeof x === 'number');

describe('pipeline output matches the site types', () => {
  const schools = read('schools') as Record<string, unknown>[];
  const programs = read('programs') as Record<string, unknown>[];
  const fields = read('fields') as Record<string, unknown>[];

  it('schools', () => {
    expect(check(schools, SCHOOL)).toEqual([]);
    expect(schools.filter((s) => !isYearTuple(s.earn)).length).toBe(0);
  });
  it('programs', () => {
    expect(check(programs, PROGRAM)).toEqual([]);
    expect(programs.filter((p) => !['e', 'n', 'r', 'p'].every((k) => isYearTuple(p[k]))).length).toBe(0);
  });
  it('fields and their years', () => {
    expect(check(fields, FIELD)).toEqual([]);
    expect(
      check(
        fields.flatMap((f) => f.years as Record<string, unknown>[]),
        FIELD_YEAR,
      ),
    ).toEqual([]);
  });
  it('meta', () => {
    expect(problems(read('meta') as Record<string, unknown>, META)).toEqual([]);
  });
  it('every program points at a known school and field', () => {
    const schoolIds = new Set(schools.map((s) => s.id));
    const fieldIds = new Set(fields.map((f) => f.id));
    expect(programs.filter((p) => !schoolIds.has(p.s) || !fieldIds.has(p.c)).length).toBe(0);
  });
  it('college display names, which page titles use, are unique', () => {
    const names = schools.map((s) => s.display);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
