// Home page demo: pick a major, then find any college inside it.

import { useEffect, useMemo, useState } from 'preact/hooks';
import { money, rank } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import FieldStrip, { loadField } from './FieldStrip';

interface Props {
  options: { id: string; name: string; url: string; pick: number }[];
}

export default function HeroDemo({ options }: Props) {
  const [fieldId, setFieldId] = useState(options[0].id);
  const [rows, setRows] = useState<ProgramRow[]>([]);
  const [highlight, setHighlight] = useState<number>(options[0].pick);
  const [query, setQuery] = useState('');
  const option = options.find((o) => o.id === fieldId) ?? options[0];

  useEffect(() => {
    loadField(fieldId).then((d) => setRows(d.rows), () => setRows([]));
  }, [fieldId]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return rows.filter((r) => r.e[2] != null && r.name.toLowerCase().includes(q)).slice(0, 5);
  }, [rows, query]);
  const hi = rows.find((r) => r.s === highlight);
  const ranked = rows.filter((r) => r.e[2] != null).length;

  return (
    <div class="panel p-4 sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="seg flex-wrap" role="group" aria-label="Major">
          {options.map((o) => (
            <button
              type="button"
              aria-pressed={o.id === fieldId}
              onClick={() => {
                setFieldId(o.id);
                setHighlight(o.pick);
                setQuery('');
              }}
            >
              {o.name}
            </button>
          ))}
        </div>
        <div class="relative w-full sm:w-64">
          <input
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            placeholder="Find a college in this chart"
            aria-label="Find a college in this chart"
            class="h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm outline-none focus:border-earn"
          />
          {matches.length > 0 && (
            <ul class="absolute right-0 z-20 mt-1 w-72 rounded-xl border border-line bg-surface p-1 shadow-xl">
              {matches.map((m) => (
                <li>
                  <button
                    type="button"
                    class="w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-earn-faint"
                    onClick={() => {
                      setHighlight(m.s);
                      setQuery('');
                    }}
                  >
                    {m.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div class="mt-4">
        <FieldStrip fieldId={fieldId} highlight={highlight} showYears={false} height={210} />
      </div>
      <p class="mt-2 min-h-[2.75rem] text-sm text-ink-2" aria-live="polite">
        {hi ? (
          <>
            <a class="link font-semibold text-ink" href={hi.url}>{hi.name}</a> {option.name} graduates earn {money(hi.e[2])} five years out,{' '}
            {rank(hi.r[2], ranked)}.{' '}
          </>
        ) : null}
        <a class="link" href={option.url}>See every {option.name} program ranked</a>
      </p>
    </div>
  );
}
