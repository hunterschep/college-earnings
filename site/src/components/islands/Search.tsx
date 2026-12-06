// Command palette: search every college, major and state, or jump to a tool. Opens with
// Cmd/Ctrl+K or "/" from anywhere.

import MiniSearch from 'minisearch';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { majorProgram } from '../../lib/fit';
import { money, shortMajor, shortSchool } from '../../lib/format';
import type { IconName } from '../../lib/icons';
import { Icon, SchoolLogo } from './ui';
import { track } from '../../lib/analytics';
import { loadJson, loadSchool } from '../../lib/load';
import { isSitePath, readList, writeStored } from '../../lib/storage';

export interface SearchDoc {
  id: string;
  kind: 'school' | 'major' | 'state' | 'program';
  name: string;
  sub: string;
  alias: string;
  url: string;
  w: number;
  /** Median earnings 5 years after graduating, when reported. */
  v: number | null;
  /** The college has a website icon at /logos/{id}.png. */
  logo: boolean;
}

type Result = SearchDoc & { id: string };

let indexPromise: Promise<MiniSearch<SearchDoc>> | null = null;

function loadIndex(): Promise<MiniSearch<SearchDoc>> {
  indexPromise ??= loadJson<SearchDoc[]>('/search-index.json', 'Search').then((docs) => {
    const ms = new MiniSearch<SearchDoc>({
      fields: ['name', 'alias', 'sub'],
      storeFields: ['kind', 'name', 'sub', 'url', 'w', 'v', 'logo'],
      searchOptions: {
        prefix: true,
        fuzzy: 0.15,
        combineWith: 'AND',
        boost: { name: 3, alias: 2 },
        boostDocument: (_id, _term, stored) => (stored?.w as number) ?? 1,
      },
    });
    ms.addAll(docs);
    return ms;
  });
  // Forget a failed load so the next search retries instead of failing for the whole visit.
  indexPromise.catch(() => (indexPromise = null));
  return indexPromise;
}

export function useSearch(query: string, kinds?: SearchDoc['kind'][], limit = 8) {
  const [index, setIndex] = useState<MiniSearch<SearchDoc> | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Fetch the index (about 145 KB) on the first keystroke, not on page load, so pages with a
  // search box don't spend bandwidth on it during their first paint.
  const wanted = query.trim().length > 0;
  useEffect(() => {
    if (wanted && !index) loadIndex().then(setIndex, (e: Error) => setError(e.message));
  }, [wanted, index]);
  const results = useMemo(() => {
    if (!index || query.trim().length < 2) return [];
    return index.search(query, kinds ? { filter: (r) => kinds.includes(r.kind) } : undefined).slice(0, limit) as unknown as Result[];
  }, [index, query, kinds, limit]);
  // A query that matches nothing as a whole may be a college and a major ("penn state cs").
  const [combo, setCombo] = useState<Result[]>([]);
  useEffect(() => {
    setCombo([]);
    const pair = !kinds && index && results.length === 0 ? splitQuery(index, query) : null;
    if (!pair) return;
    let live = true;
    const [school, major] = pair;
    loadSchool(Number(school.id.slice(1))).then(
      (data) => {
        const p = live ? majorProgram(data.programs, major.id.slice(1)) : undefined;
        if (!live) return;
        setCombo(
          p
            ? [
                {
                  id: `p${data.id}:${p.c}`,
                  kind: 'program',
                  name: `${shortMajor(p.major)} at ${shortSchool(data.name)}`,
                  sub: `Bachelor's degree, ${school.sub}`,
                  alias: '',
                  url: p.url,
                  w: 0,
                  v: p.e[2],
                  logo: school.logo,
                },
              ]
            : [school, major],
        );
      },
      () => live && setCombo([school, major]),
    );
    return () => {
      live = false;
    };
  }, [index, query, results.length, kinds]);
  return { results: results.length ? results : combo, error };
}

const CONNECTORS = new Set(['at', 'in', 'from', 'for', 'vs']);

/** The best way to read a query as a college plus a bachelor's major, either order. */
function splitQuery(index: MiniSearch<SearchDoc>, query: string): [Result, Result] | null {
  const words = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => !CONNECTORS.has(w));
  let best: { score: number; pair: [Result, Result] } | null = null;
  for (let i = 1; i < words.length; i++) {
    for (const [a, b] of [
      [words.slice(0, i), words.slice(i)],
      [words.slice(i), words.slice(0, i)],
    ]) {
      const school = index.search(a.join(' '), { filter: (r) => r.kind === 'school' })[0];
      const majors = index.search(b.join(' '), { filter: (r) => r.kind === 'major' });
      const major = majors.find((r) => !String(r.id).includes('-')) ?? majors[0];
      if (school && major && (!best || school.score + major.score > best.score))
        best = { score: school.score + major.score, pair: [school as unknown as Result, major as unknown as Result] };
    }
  }
  return best?.pair ?? null;
}

const GROUPS: { kind: SearchDoc['kind']; label: string }[] = [
  { kind: 'program', label: 'Programs' },
  { kind: 'school', label: 'Colleges' },
  { kind: 'major', label: 'Majors' },
  { kind: 'state', label: 'States' },
];

const JUMPS: { label: string; url: string; icon: IconName; hint: string }[] = [
  { label: 'Compare colleges', url: '/compare/', icon: 'compare', hint: 'Up to four, major by major' },
  { label: 'Explore every program', url: '/explore/', icon: 'explore', hint: 'Filter by pay, debt and price' },
  { label: 'Rankings', url: '/rankings/', icon: 'rankings', hint: 'Every major ranked' },
  { label: 'College rankings', url: '/rankings/schools/', icon: 'school', hint: 'Overall and within each major' },
  { label: 'Methodology', url: '/methodology/', icon: 'file', hint: 'How the numbers work' },
];

const RECENT_KEY = 'recent-searches';
const isResult = (r: unknown): r is Result => {
  const x = r as Partial<Result> | null;
  return typeof x?.id === 'string' && typeof x.name === 'string' && typeof x.sub === 'string' && isSitePath(x.url);
};
const loadRecent = (): Result[] => readList(RECENT_KEY, isResult).slice(0, 5);
const remember = (r: Result) => {
  track('select_result', { kind: r.kind });
  const list = [r, ...loadRecent().filter((x) => x.id !== r.id)].slice(0, 5);
  writeStored(RECENT_KEY, JSON.stringify(list));
};

export function ResultIcon({ r }: { r: Pick<SearchDoc, 'id' | 'kind' | 'name'> & { logo?: boolean } }) {
  if (r.kind === 'school' || r.kind === 'program')
    return <SchoolLogo id={Number(r.id.slice(1).split(':')[0])} name={r.name} logo={r.logo ?? false} size="md" />;
  return (
    <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-sunken text-ink" aria-hidden="true">
      <Icon name={r.kind === 'major' ? 'majors' : 'pin'} size={15} />
    </span>
  );
}

export default function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<Result[]>([]);
  const { results, error } = useSearch(query, undefined, 9);
  const searching = query.trim().length >= 2;

  // Flat list in display order, so arrow keys follow the grouped layout.
  // Groups in the order of their best match, so "nursing" leads with the major, not colleges.
  const grouped = GROUPS.map((g) => ({ ...g, items: results.filter((r) => r.kind === g.kind) }))
    .filter((g) => g.items.length)
    .sort((a, b) => results.indexOf(a.items[0]) - results.indexOf(b.items[0]));
  const flat: { url: string; result?: Result }[] = searching
    ? grouped.flatMap((g) => g.items.map((r) => ({ url: r.url, result: r })))
    : [...recent.map((r) => ({ url: r.url, result: r })), ...JUMPS.map((j) => ({ url: j.url }))];

  const open = () => {
    setRecent(loadRecent());
    dialog.current?.showModal();
    input.current?.focus();
    void loadIndex();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select, [contenteditable]');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        open();
      }
    };
    const onOpen = () => open();
    document.addEventListener('keydown', onKey);
    document.addEventListener('open-search', onOpen);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('open-search', onOpen);
    };
  }, []);

  useEffect(() => setActive(0), [query]);

  const go = (i: number) => {
    const item = flat[i];
    if (!item) return;
    if (item.result) remember(item.result);
    window.location.href = item.url;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, flat.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      go(active);
    }
  };

  const row = (i: number, body: preact.ComponentChildren, item: { url: string; result?: Result }) => (
    <li id={`sr-${i}`} role="option" aria-selected={i === active}>
      <a
        href={item.url}
        onClick={() => item.result && remember(item.result)}
        onMouseMove={() => setActive(i)}
        class={`flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${i === active ? 'bg-sunken' : ''}`}
      >
        {body}
        {i === active && <Icon name="enter" size={14} class="ml-1 text-ink-3" />}
      </a>
    </li>
  );

  let i = -1;
  return (
    <>
      <button
        type="button"
        onClick={open}
        class="flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface/80 px-2.5 text-sm text-ink-3 transition-colors hover:border-ink-3 hover:text-ink-2 max-lg:w-9 max-lg:justify-center max-lg:px-0 lg:w-52"
        aria-label="Search colleges, majors and states"
      >
        <Icon name="search" size={15} />
        <span class="hidden flex-1 text-left lg:block">Search</span>
        <kbd class="kbd ml-auto hidden lg:inline-grid">⌘ K</kbd>
      </button>
      <dialog
        ref={dialog}
        class="glass m-0 mx-auto mt-[10vh] w-[min(680px,calc(100vw-1.5rem))] overflow-hidden rounded-xl p-0 text-ink backdrop:bg-[rgb(28_25_23/0.25)] backdrop:backdrop-blur-[2px]"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        onClose={() => setQuery('')}
      >
        <div class="flex items-center gap-3 border-b border-line px-4">
          <Icon name="search" size={18} class="text-ink-3" />
          <input
            ref={input}
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={onKeyDown}
            placeholder="Search a college, a major, or both"
            class="h-14 flex-1 bg-transparent text-[1.05rem] outline-none placeholder:text-ink-3"
            role="combobox"
            aria-expanded={flat.length > 0}
            aria-controls="search-results"
            aria-activedescendant={flat[active] ? `sr-${active}` : undefined}
            aria-label="Search"
            autocomplete="off"
            spellcheck={false}
          />
          <button type="button" class="kbd hover:text-ink" onClick={() => dialog.current?.close()} aria-label="Close search">
            esc
          </button>
        </div>
        <ul id="search-results" role="listbox" aria-label="Search results" class="max-h-[min(60vh,520px)] overflow-y-auto p-2">
          {error && <li class="px-3 py-8 text-center text-sm text-ink-2">{error}. Reload the page to try again.</li>}
          {!error && searching && results.length === 0 && (
            <li class="px-3 py-10 text-center text-sm text-ink-2">No college, major or state matches "{query}".</li>
          )}
          {searching &&
            grouped.map((g) => (
              <>
                <li role="presentation" class="px-2.5 pb-1 pt-2.5 text-xs font-medium text-ink-3">
                  {g.label}
                </li>
                {g.items.map((r) => {
                  i += 1;
                  return row(
                    i,
                    <>
                      <ResultIcon r={r} />
                      <span class="min-w-0 flex-1">
                        <span class="block truncate text-sm font-medium">{r.name}</span>
                        <span class="block truncate text-xs text-ink-3">{r.sub}</span>
                      </span>
                      {r.v != null && (
                        <span class="text-right">
                          <span class="block text-sm font-semibold tnum">{money(r.v, true)}</span>
                          <span class="block text-[0.6875rem] text-ink-3">5 years out</span>
                        </span>
                      )}
                    </>,
                    { url: r.url, result: r },
                  );
                })}
              </>
            ))}
          {!searching && recent.length > 0 && (
            <li role="presentation" class="px-2.5 pb-1 pt-2.5 text-xs font-medium text-ink-3">
              Recent
            </li>
          )}
          {!searching &&
            recent.map((r) => {
              i += 1;
              return row(
                i,
                <>
                  <ResultIcon r={r} />
                  <span class="min-w-0 flex-1 truncate text-sm font-medium">{r.name}</span>
                </>,
                { url: r.url, result: r },
              );
            })}
          {!searching && (
            <li role="presentation" class="px-2.5 pb-1 pt-2.5 text-xs font-medium text-ink-3">
              Jump to
            </li>
          )}
          {!searching &&
            JUMPS.map((j) => {
              i += 1;
              return row(
                i,
                <>
                  <span class="icon-chip" aria-hidden="true">
                    <Icon name={j.icon} size={15} />
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-medium">{j.label}</span>
                    <span class="block text-xs text-ink-3">{j.hint}</span>
                  </span>
                </>,
                { url: j.url },
              );
            })}
        </ul>
        <div class="hidden items-center gap-4 border-t border-line px-4 py-2.5 text-xs text-ink-3 sm:flex">
          <span class="flex items-center gap-1.5">
            <kbd class="kbd">↑</kbd>
            <kbd class="kbd">↓</kbd>
            to move
          </span>
          <span class="flex items-center gap-1.5">
            <kbd class="kbd">↵</kbd>
            to open
          </span>
          <span class="ml-auto">Earnings are medians 5 years after graduating</span>
        </div>
      </dialog>
    </>
  );
}
