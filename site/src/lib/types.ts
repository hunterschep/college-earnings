// Shapes of the JSON written by the pipeline (pipeline/src/ce_pipeline/export.py).
// Year arrays always follow YEARS: [1, 4, 5, 7] years after graduating.

export type Maybe<T> = T | null;
export type YearTuple<T> = [T, T, T, T];

export interface EntryBand {
  years: 6 | 8 | 10;
  p25: Maybe<number>;
  p50: Maybe<number>;
  p75: Maybe<number>;
}

export interface School {
  id: number;
  slug: string;
  name: string;
  display: string;
  aliases: string[];
  city: string;
  state: string;
  stateName: string;
  url: Maybe<string>;
  lat: Maybe<number>;
  lon: Maybe<number>;
  control: Maybe<'public' | 'private' | 'forprofit'>;
  carnegie: string;
  peerGroup: string;
  locale: Maybe<string>;
  hbcu: boolean;
  admit: Maybe<number>;
  sat: Maybe<number>;
  size: Maybe<number>;
  cost: Maybe<number>;
  tuitionIn: Maybe<number>;
  tuitionOut: Maybe<number>;
  netPrice: Maybe<number>;
  netByIncome: Maybe<number>[];
  debt: Maybe<number>;
  completion: Maybe<number>;
  retention: Maybe<number>;
  pellShare: Maybe<number>;
  firstGen: Maybe<number>;
  famIncome: Maybe<number>;
  women: Maybe<number>;
  race: Record<'white' | 'black' | 'hispanic' | 'asian' | 'multi' | 'intl', Maybe<number>>;
  earn: YearTuple<Maybe<number>>;
  entry: EntryBand[];
  aboveHs: [Maybe<number>, Maybe<number>];
  pellE5: [Maybe<number>, Maybe<number>];
  rank5: Maybe<number>;
  rank5Of: Maybe<number>;
  pct5: Maybe<number>;
  mixPct: Maybe<number>;
  mixCoverage: Maybe<number>;
  mixRank: Maybe<number>;
  mixRankOf: Maybe<number>;
  programCount: number;
  system: Maybe<number>;
  similar: number[];
}

export interface Program {
  s: number; // school id
  c: string; // field id: the CIP code for bachelor's, CIP-credential for other degrees
  e: YearTuple<Maybe<number>>; // median earnings
  n: YearTuple<Maybe<number>>; // graduates in the earnings cohort
  r: YearTuple<Maybe<number>>; // rank within field (1 = highest)
  p: YearTuple<Maybe<number>>; // peer percentile, null when the field is too small
  debt: Maybe<number>;
  grads: Maybe<number>;
  pell: [Maybe<number>, Maybe<number>]; // Pell, non-Pell median at 5 years
  sex: [Maybe<number>, Maybe<number>]; // male, not male median at 5 years
  inState: Maybe<number>;
  aboveHs: Maybe<number>;
  branches: number[];
}

export interface FieldYear {
  year: number;
  n: number; // programs with reported earnings
  q: Maybe<number[]>; // 0, 5, ..., 100th percentile of program medians
  nat: Maybe<[number, number, number]>; // national 25th, median, 75th for individual graduates
}

export interface Field {
  id: string; // CIP for bachelor's, CIP-credential otherwise (Program.c)
  cip: string;
  cred: number;
  degree: string;
  slug: string;
  name: string;
  family: string;
  familyShort: string;
  familyName: string;
  programs: number;
  grads: Maybe<number>;
  years: FieldYear[];
  spread5: Maybe<number>;
}

export interface Meta {
  release: string;
  fosReleased: string;
  instReleased: string;
  years: number[];
  minPeers: number;
  quantiles: number[]; // percentile levels of FieldYear.q
  counts: { schools: number; programs: number; fields: number };
  validation: string[];
}
