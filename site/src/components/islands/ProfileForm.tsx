// The reader's profile: family income, home state, intended major and SAT. Saved in this
// browser and, when signed in, on the account. Used on the board and the account page.

import { useEffect, useState } from 'preact/hooks';
import { INCOME_BRACKETS } from '../../lib/format';
import { cached, loadJson } from '../../lib/load';
import { PREFS_EVENT, isSat, loadProfile, saveProfile, type Profile } from '../../lib/prefs';
import { useSearch, type SearchDoc } from './Search';
import { Icon, SelectField } from './ui';

const MAJORS: SearchDoc['kind'][] = ['major'];
const loadStates = cached(() => loadJson<[string, string][]>('/data/states.json', 'States'));

/** The profile, kept in step with changes made anywhere on the page. */
export function useProfile(): Profile {
  const [profile, setProfile] = useState<Profile>({ income: -1, state: '', major: null, sat: null });
  useEffect(() => {
    const sync = () => setProfile(loadProfile());
    sync();
    window.addEventListener(PREFS_EVENT, sync);
    return () => window.removeEventListener(PREFS_EVENT, sync);
  }, []);
  return profile;
}

function MajorPicker({ profile }: { profile: Profile }) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const { results } = useSearch(query, MAJORS, 6);
  if (profile.major && !open)
    return (
      <span class="flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-sm">
        <span class="min-w-0 flex-1 truncate">{profile.major.name}</span>
        <button type="button" class="text-ink-3 hover:text-ink" aria-label="Change intended major" onClick={() => setOpen(true)}>
          <Icon name="x" size={14} />
        </button>
      </span>
    );
  return (
    <span class="relative block">
      <input
        class="field w-full"
        placeholder="Search a major"
        aria-label="Intended major"
        value={query}
        onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
        onFocus={() => setOpen(true)}
      />
      {results.length > 0 && (
        <ul class="glass absolute inset-x-0 top-10 z-30 rounded-xl p-1">
          {results.map((r) => (
            <li>
              <button
                type="button"
                class="block w-full rounded-lg px-2.5 py-1.5 text-left text-sm hover:bg-sunken"
                onClick={() => {
                  saveProfile({ major: { id: r.id.slice(1), name: r.name } });
                  setQuery('');
                  setOpen(false);
                }}
              >
                <span class="block truncate font-medium">{r.name}</span>
                <span class="block truncate text-xs text-ink-3">{r.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {profile.major && (
        <button type="button" class="mt-1 text-xs text-ink-3 hover:text-ink" onClick={() => (saveProfile({ major: null }), setOpen(false))}>
          Clear major
        </button>
      )}
    </span>
  );
}

export default function ProfileForm() {
  const profile = useProfile();
  const [states, setStates] = useState<[string, string][]>([]);
  useEffect(() => void loadStates(undefined).then(setStates, () => undefined), []);
  const [sat, setSat] = useState('');
  useEffect(() => setSat(profile.sat != null ? String(profile.sat) : ''), [profile.sat]);
  const label = 'mb-1.5 block text-sm font-medium';
  return (
    <div class="grid gap-4 sm:grid-cols-2">
      <label class="block">
        <span class={label}>Family income</span>
        <SelectField class="w-full" label="Family income" value={String(profile.income)} onChange={(v) => saveProfile({ income: Number(v) })}>
          <option value="-1">Not set (average)</option>
          {INCOME_BRACKETS.map((b, i) => (
            <option value={String(i)}>{b}</option>
          ))}
        </SelectField>
      </label>
      <label class="block">
        <span class={label}>Home state</span>
        <SelectField class="w-full" label="Home state" value={profile.state} onChange={(state) => saveProfile({ state })}>
          <option value="">Not set</option>
          {states.map(([code, name]) => (
            <option value={code}>{name}</option>
          ))}
        </SelectField>
      </label>
      <div>
        <span class={label}>Intended major</span>
        <MajorPicker profile={profile} />
      </div>
      <label class="block">
        <span class={label}>SAT score</span>
        <input
          class="field w-full tnum"
          inputMode="numeric"
          placeholder="400 to 1600"
          value={sat}
          onInput={(e) => setSat((e.target as HTMLInputElement).value)}
          onBlur={(e) => {
            const raw = (e.target as HTMLInputElement).value.trim();
            const n = Number(raw);
            if (!raw) saveProfile({ sat: null });
            else if (isSat(n)) saveProfile({ sat: n });
            else setSat(profile.sat != null ? String(profile.sat) : '');
          }}
        />
      </label>
    </div>
  );
}
