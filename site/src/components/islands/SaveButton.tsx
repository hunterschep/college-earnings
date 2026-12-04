// Save a college, major or program to "My list".

import { useEffect, useState } from 'preact/hooks';
import { loadSaved, onSavedChange, type SavedItem, toggleSaved } from '../../lib/saved';
import { Icon } from './ui';

export default function SaveButton({ item }: { item: SavedItem }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const sync = () => setSaved(loadSaved().some((i) => i.key === item.key));
    sync();
    return onSavedChange(sync);
  }, [item.key]);

  return (
    <button
      type="button"
      class={`btn btn-secondary ${saved ? 'text-ink' : ''}`}
      aria-pressed={saved}
      onClick={() => setSaved(toggleSaved(item))}
    >
      <Icon name={saved ? 'bookmarkCheck' : 'bookmark'} size={15} />
      {saved ? 'Saved' : 'Save'}
    </button>
  );
}
