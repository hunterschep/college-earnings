// Save a college, major or program to "My list". Saving shows where it went: a short note with a
// link to the board at /list/.

import { useEffect, useRef, useState } from 'preact/hooks';
import { loadSaved, onSavedChange, type SavedItem, toggleSaved } from '../../lib/saved';
import { Icon } from './ui';

export default function SaveButton({ item }: { item: SavedItem }) {
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const sync = () => setSaved(loadSaved().some((i) => i.key === item.key));
    sync();
    const off = onSavedChange(sync);
    return () => {
      off();
      clearTimeout(timer.current);
    };
  }, [item.key]);

  const toggle = () => {
    const now = toggleSaved(item);
    setSaved(now);
    setNote(now);
    clearTimeout(timer.current);
    if (now) timer.current = setTimeout(() => setNote(false), 5000);
  };

  return (
    <span class="relative inline-flex">
      <button type="button" class={`btn btn-secondary ${saved ? 'text-ink' : ''}`} aria-pressed={saved} onClick={toggle}>
        <Icon name={saved ? 'bookmarkCheck' : 'bookmark'} size={15} />
        {saved ? 'Saved' : 'Save'}
      </button>
      <span role="status" class="absolute right-0 top-full z-30 mt-2">
        {note && (
          <span class="glass reveal flex w-64 items-center gap-3 rounded-xl px-3.5 py-3 text-sm">
            <Icon name="check" size={15} class="text-earn-ink" />
            <span class="min-w-0 flex-1">
              Added to My colleges.{' '}
              <a class="link font-medium" href="/list/">
                Open the board
              </a>
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
