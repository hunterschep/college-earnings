// Inline search for the home page hero, sharing the index with the header search.

import { useState } from 'preact/hooks';
import { useSearch } from './Search';

const EXAMPLES = [
  { label: 'Nursing', q: 'nursing' },
  { label: 'Boston College', q: 'boston college' },
  { label: 'Mechanical Engineering', q: 'mechanical engineering' },
  { label: 'Texas', q: 'texas' },
];

export default function HeroSearch() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const { results } = useSearch(query);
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
    }
  };

  return (
    <div class="relative max-w-xl">
      <label class="sr-only" for="hero-search">Search for a college, major or state</label>
      <div class="flex items-center gap-3 rounded-2xl border-2 border-brand/80 bg-surface px-4 shadow-[0_10px_30px_-12px_rgb(15_61_46/0.35)] focus-within:border-earn">
        <svg viewBox="0 0 24 24" class="size-5 text-ink-2" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" stroke-linecap="round" />
        </svg>
        <input
          id="hero-search"
          value={query}
          onInput={(e) => {
            setQuery((e.target as HTMLInputElement).value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search a college, major or state"
          autocomplete="off"
          class="h-14 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-3"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="hero-results"
        />
      </div>
      {open && (
        <ul id="hero-results" role="listbox" class="absolute z-30 mt-2 w-full rounded-2xl border border-line bg-surface p-2 shadow-xl">
          {results.length === 0 && <li class="px-3 py-4 text-sm text-ink-2">No college, major or state matches "{query}".</li>}
          {results.map((r, i) => (
            <li role="option" aria-selected={i === active}>
              <a href={r.url} class={`block rounded-xl px-3 py-2 ${i === active ? 'bg-earn-faint' : ''}`} onMouseEnter={() => setActive(i)}>
                <span class="font-semibold">{r.name}</span>
                <span class="ml-2 text-sm text-ink-2">{r.sub}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p class="mt-3 text-sm text-ink-2">
        Try{' '}
        {EXAMPLES.map((ex, i) => (
          <>
            <button type="button" class="link" onClick={() => setQuery(ex.q)}>
              {ex.label}
            </button>
            {i < EXAMPLES.length - 1 ? ', ' : ''}
          </>
        ))}
      </p>
    </div>
  );
}
