import MiniSearch from 'minisearch';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';

export interface SearchDoc {
  id: string;
  kind: 'school' | 'major' | 'state';
  name: string;
  sub: string;
  alias: string;
  url: string;
  w: number;
}

const KIND_LABEL = { school: 'School', major: 'Major', state: 'State' } as const;
let indexPromise: Promise<MiniSearch<SearchDoc>> | null = null;

export function loadIndex(): Promise<MiniSearch<SearchDoc>> {
  indexPromise ??= fetch(`/search-index.json?v=${__BUILD_ID__}`)
    .then((r) => {
      if (!r.ok) throw new Error(`Search index failed to load (${r.status})`);
      return r.json() as Promise<SearchDoc[]>;
    })
    .then((docs) => {
      const ms = new MiniSearch<SearchDoc>({
        fields: ['name', 'alias', 'sub'],
        storeFields: ['kind', 'name', 'sub', 'url', 'w'],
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
  return indexPromise;
}

export function useSearch(query: string, kinds?: SearchDoc['kind'][]) {
  const [index, setIndex] = useState<MiniSearch<SearchDoc> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadIndex().then(setIndex, (e: Error) => setError(e.message));
  }, []);
  const results = useMemo(() => {
    if (!index || query.trim().length < 2) return [];
    return index
      .search(query, kinds ? { filter: (r) => kinds.includes(r.kind) } : undefined)
      .slice(0, 8) as unknown as (SearchDoc & { id: string })[];
  }, [index, query, kinds]);
  return { results, ready: index != null, error };
}

export default function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const { results, error } = useSearch(query);

  const open = () => {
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
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => setActive(0), [query]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      window.location.href = results[active].url;
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={open}
        class="flex items-center gap-2 h-9 rounded-lg border border-line bg-surface pl-3 pr-2 text-sm text-ink-3 hover:border-ink-3 sm:w-64"
        aria-label="Search schools and majors"
      >
        <svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" stroke-linecap="round" />
        </svg>
        <span class="hidden sm:inline">Search schools and majors</span>
        <kbd class="hidden sm:inline ml-auto rounded border border-line px-1.5 text-[0.7rem] font-sans">⌘K</kbd>
      </button>
      <dialog
        ref={dialog}
        class="m-0 mx-auto mt-[12vh] w-[min(640px,calc(100vw-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/40"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        onClose={() => setQuery('')}
      >
        <div class="flex items-center gap-3 border-b border-line px-4">
          <svg viewBox="0 0 24 24" class="size-5 text-ink-3" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" stroke-linecap="round" />
          </svg>
          <input
            ref={input}
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            onKeyDown={onKeyDown}
            placeholder="Boston College, nursing, Ohio..."
            class="h-14 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-3"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-results"
            aria-activedescendant={results[active] ? `sr-${results[active].id}` : undefined}
            aria-label="Search"
          />
        </div>
        <ul id="search-results" role="listbox" class="max-h-[60vh] overflow-y-auto p-2">
          {error && <li class="px-3 py-6 text-center text-sm text-ink-2">{error}. Reload the page to try again.</li>}
          {!error && query.trim().length >= 2 && results.length === 0 && (
            <li class="px-3 py-6 text-center text-sm text-ink-2">No school, major or state matches "{query}".</li>
          )}
          {results.map((r, i) => (
            <li key={r.id} id={`sr-${r.id}`} role="option" aria-selected={i === active}>
              <a
                href={r.url}
                class={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === active ? 'bg-earn-faint' : ''}`}
                onMouseEnter={() => setActive(i)}
              >
                <span class="w-14 shrink-0 text-xs font-semibold text-ink-3">{KIND_LABEL[r.kind]}</span>
                <span class="min-w-0">
                  <span class="block truncate font-semibold">{r.name}</span>
                  <span class="block truncate text-sm text-ink-2">{r.sub}</span>
                </span>
              </a>
            </li>
          ))}
          {query.trim().length < 2 && (
            <li class="px-3 py-5 text-sm text-ink-2">Type a school, a major or a state.</li>
          )}
        </ul>
      </dialog>
    </>
  );
}
