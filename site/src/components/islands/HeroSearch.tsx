// Search box for the home page hero, sharing the index with the command palette.

import { useState } from 'preact/hooks';
import { money } from '../../lib/format';
import { ResultIcon, useSearch } from './Search';
import { Icon } from './ui';

const EXAMPLES = [
  { label: 'Computer Science', q: 'computer science' },
  { label: 'Harvard', q: 'harvard' },
  { label: 'Nursing', q: 'nursing' },
  { label: 'UCLA', q: 'ucla' },
  { label: 'Economics at Michigan', q: 'economics at umich' },
];

export default function HeroSearch() {
  // Start from whatever was typed into the server-rendered box before this hydrated,
  // so early typing on a slow load isn't wiped.
  const [query, setQuery] = useState(() =>
    typeof document === 'undefined' ? '' : ((document.getElementById('hero-search') as HTMLInputElement | null)?.value ?? ''),
  );
  const [active, setActive] = useState(0);
  const { results } = useSearch(query, undefined, 7);
  const open = query.trim().length >= 2;

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, results.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      window.location.href = results[active].url;
    } else if (e.key === 'Escape') {
      setQuery('');
    }
  };

  return (
    <div class="relative">
      <label class="sr-only" for="hero-search">
        Search for a college, major or state
      </label>
      <div class="pane flex h-14 items-center gap-3 rounded-xl bg-white/85 pl-4 pr-2.5 transition-shadow focus-within:shadow-[0_0_0_4px_rgb(28_25_23/0.08),0_30px_60px_-30px_rgb(20_40_75/0.4)]">
        <Icon name="search" size={18} class="text-ink-3" />
        <input
          id="hero-search"
          value={query}
          onInput={(e) => {
            setQuery((e.target as HTMLInputElement).value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search a college, a major, or both"
          autocomplete="off"
          spellcheck={false}
          class="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="hero-results"
        />
        <kbd class="kbd hidden sm:inline-grid">/</kbd>
      </div>
      {open && (
        <ul id="hero-results" role="listbox" class="glass absolute z-30 mt-2 w-full rounded-xl p-2 text-ink reveal">
          {results.length === 0 && <li class="px-3 py-5 text-sm text-ink-2">No college, major or state matches "{query}".</li>}
          {results.map((r, i) => (
            <li role="option" aria-selected={i === active}>
              <a
                href={r.url}
                class={`flex items-center gap-3 rounded-lg px-2.5 py-2 ${i === active ? 'bg-sunken' : ''}`}
                onMouseMove={() => setActive(i)}
              >
                <ResultIcon r={r} />
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-medium">{r.name}</span>
                  <span class="block truncate text-xs text-ink-3">{r.sub}</span>
                </span>
                {r.v != null && <span class="text-sm font-semibold tnum">{money(r.v, true)}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
      <div class="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[0.8125rem]">
        <span class="text-ink-3">Try</span>
        {EXAMPLES.map((ex) => (
          <button
            type="button"
            class="text-ink-2 underline decoration-ink/20 underline-offset-4 transition-colors hover:text-ink hover:decoration-ink/60"
            onClick={() => {
              setQuery(ex.q);
              document.getElementById('hero-search')?.focus();
            }}
          >
            {ex.label}
          </button>
        ))}
      </div>
    </div>
  );
}
