// Header menu for "My list": everything saved, with shortcuts to the full board (/list/) and compare.

import { useEffect, useRef, useState } from 'preact/hooks';
import { clearSaved, compareIds, loadSaved, onSavedChange, removeSaved, type SavedItem } from '../../lib/saved';
import { ResultIcon } from './Search';
import { Icon } from './ui';

const KIND = { school: 'College', program: 'Program', major: 'Major' } as const;

export default function SavedMenu() {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => setItems(loadSaved());
    sync();
    return onSavedChange(sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const ids = compareIds(items);
  return (
    <div ref={box} class="relative">
      <button
        type="button"
        class="btn btn-ghost btn-icon relative xl:w-auto xl:px-3"
        aria-label={`My list, ${items.length} saved`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="bookmark" size={17} />
        <span class="hidden xl:inline">My colleges</span>
        {items.length > 0 && (
          <span class="absolute left-5 top-0.5 grid xl:left-3.5 min-w-4 h-4 place-items-center rounded-full bg-primary px-1 text-[0.625rem] font-semibold text-primary-ink tnum">
            {items.length}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="My list" class="glass absolute right-0 top-11 z-50 w-[min(360px,calc(100vw-1.5rem))] rounded-xl p-2 reveal">
          <div class="flex items-center justify-between px-2.5 pb-2 pt-1.5">
            <p class="text-sm font-semibold">My list</p>
            {items.length > 0 && (
              <button type="button" class="text-xs text-ink-3 hover:text-ink" onClick={clearSaved}>
                Clear all
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <div class="px-3 pb-5 pt-3 text-center">
              <div class="mx-auto mb-3 grid size-10 place-items-center rounded-xl bg-sunken text-ink">
                <Icon name="bookmark" />
              </div>
              <p class="text-sm font-medium">Nothing saved yet</p>
              <p class="mt-1 text-xs text-ink-2">Save colleges, majors and programs as you browse. Your list stays in this browser.</p>
            </div>
          ) : (
            <>
              <ul class="max-h-80 overflow-y-auto">
                {items.map((it) => (
                  <li class="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-sunken">
                    <ResultIcon r={{ id: `s${it.schoolId ?? 0}`, kind: it.kind === 'major' ? 'major' : 'school', name: it.name, logo: it.logo }} />
                    <a href={it.url} class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-medium">{it.name}</span>
                      <span class="block truncate text-xs text-ink-3">
                        {KIND[it.kind]}
                        {it.sub ? `, ${it.sub}` : ''}
                      </span>
                    </a>
                    <button
                      type="button"
                      class="grid size-7 place-items-center rounded-lg text-ink-3 opacity-0 hover:bg-surface hover:text-ink group-hover:opacity-100 focus:opacity-100"
                      aria-label={`Remove ${it.name}`}
                      onClick={() => removeSaved(it.key)}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </li>
                ))}
              </ul>
              <div class="mt-2 grid grid-cols-2 gap-2">
                <a class="btn" href="/list/">
                  Open my colleges
                </a>
                {ids.length > 1 ? (
                  <a class="btn btn-secondary" href={`/compare/?s=${ids.join(',')}`}>
                    <Icon name="compare" size={15} />
                    Compare {ids.length}
                  </a>
                ) : (
                  <span />
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
