// Save a college, major or program to "My list". Saving shows where it went: a short note with a
// link to the board at /list/. Once it has a status on the board, the status shows here too.

import { useEffect, useRef, useState } from 'preact/hooks';
import { STATUSES, loadSaved, onSavedChange, type SavedItem, type Status, toggleSaved } from '../../lib/saved';
import { accountsEnabled, hasSession } from '../../lib/account';
import { Icon } from './ui';

export default function SaveButton({ item }: { item: SavedItem }) {
  const [saved, setSaved] = useState(false);
  const [status, setStatus] = useState<Status | undefined>(undefined);
  const [note, setNote] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const sync = () => {
      const mine = loadSaved().find((i) => i.key === item.key);
      setSaved(mine != null);
      setStatus(mine?.status);
    };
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
    <span class="relative inline-flex items-center gap-2">
      {saved && status && (
        <a class="status inline-flex items-center hover:underline" data-status={status} href="/list/" title="On your board">
          {STATUSES[status]}
        </a>
      )}
      <button type="button" class={`btn btn-secondary ${saved ? 'text-ink' : ''}`} aria-pressed={saved} onClick={toggle}>
        <Icon name={saved ? 'bookmarkCheck' : 'bookmark'} size={15} />
        {saved ? 'Saved' : 'Save'}
      </button>
      <span role="status" class="absolute left-0 top-full z-30 mt-2 sm:left-auto sm:right-0">
        {note && (
          <span class="glass reveal flex w-[19.5rem] max-w-[calc(100vw-2rem)] items-center gap-3 rounded-xl px-3.5 py-3 text-sm">
            <Icon name="check" size={15} class="text-earn-ink" />
            <span class="min-w-0 flex-1">
              Added to My colleges.{' '}
              <a class="link font-medium" href="/list/">
                Open the board
              </a>
              {accountsEnabled && !hasSession() && (
                <span class="mt-1 block text-xs text-ink-2">
                  <a class="link" href="/account/">
                    Sign in
                  </a>{' '}
                  to keep it on every device.
                </span>
              )}
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
