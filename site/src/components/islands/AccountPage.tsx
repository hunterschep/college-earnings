// /account/: the signed-in user's list, saved comparisons, preferences and privacy controls,
// or the sign-in choices when signed out.

import { useEffect, useState } from 'preact/hooks';
import { accountsEnabled, deleteAccount, loadMe, saveCompares, savePrefs, signOut, type CompareSet, type Me } from '../../lib/account';
import { INCOME_BRACKETS } from '../../lib/format';
import { saveIncome } from '../../lib/prefs';
import { loadSaved, onSavedChange, removeSaved, type SavedItem } from '../../lib/saved';
import { ChoicesForm } from './PrivacyChoices';
import { SignInChoices } from './SignIn';
import { Empty, SelectField, SkeletonRows } from './ui';

const KIND = { school: 'College', program: 'Program', major: 'Major' } as const;
const PROVIDER: Record<string, string> = { email: 'email code', google: 'Google', microsoft: 'Microsoft' };

function Panel({ title, text, children }: { title: string; text?: string; children: preact.ComponentChildren }) {
  return (
    <section class="card p-5 sm:p-6">
      <h2 class="text-base font-semibold">{title}</h2>
      {text && <p class="mt-1 text-sm text-ink-2">{text}</p>}
      <div class="mt-4">{children}</div>
    </section>
  );
}

export default function AccountPage({ states }: { states: { code: string; name: string }[] }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [saved, setSaved] = useState<SavedItem[]>([]);
  const [compares, setCompares] = useState<CompareSet[]>([]);
  const [status, setStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const error = typeof location !== 'undefined' && new URLSearchParams(location.search).get('error');

  useEffect(() => {
    void loadMe().then((m) => {
      setMe(m);
      setCompares(m?.compares ?? []);
    });
    const sync = () => setSaved(loadSaved());
    sync();
    return onSavedChange(sync);
  }, []);

  const update = async (fn: () => Promise<void>) => {
    setStatus('Saving');
    try {
      await fn();
      setStatus('Saved');
    } catch (e) {
      setStatus((e as Error).message);
    }
  };

  if (!accountsEnabled) return <Empty title="Accounts aren't available yet">Your list is saved in this browser in the meantime.</Empty>;
  if (me === undefined) return <SkeletonRows rows={6} />;
  if (me === null)
    return (
      <div class="mx-auto max-w-md">
        {error && <p class="mb-4 rounded-lg border border-line bg-surface p-3 text-sm">Sign-in didn't finish. Please try again.</p>}
        <Panel title="Sign in" text="Keep your list, comparisons and family income on every device. No password: we email you a code.">
          <SignInChoices />
        </Panel>
      </div>
    );

  const prefs = me.prefs;
  const setPref = (p: Partial<Me['prefs']>) => {
    setMe({ ...me, prefs: { ...prefs, ...p } });
    if (p.income !== undefined) saveIncome(p.income, true);
    void update(() => savePrefs(p));
  };
  const removeCompare = (i: number) => {
    const next = compares.filter((_, k) => k !== i);
    setCompares(next);
    void update(() => saveCompares(next));
  };

  return (
    <div class="grid gap-5 lg:grid-cols-[1fr_20rem]">
      <div class="space-y-5">
        <Panel title="My list" text="Saved on this account and kept in step on every device you sign in on.">
          {saved.length === 0 ? (
            <p class="text-sm text-ink-2">Nothing saved yet. Use Save on any college, major or program.</p>
          ) : (
            <ul class="divide-y divide-line">
              {saved.map((it) => (
                <li class="flex items-center gap-3 py-2.5">
                  <a href={it.url} class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium">{it.name}</span>
                    <span class="block truncate text-xs text-ink-3">
                      {KIND[it.kind]}
                      {it.sub ? `, ${it.sub}` : ''}
                    </span>
                  </a>
                  <button type="button" class="btn btn-ghost btn-sm" onClick={() => removeSaved(it.key)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Saved comparisons" text="Save a comparison from the compare page to come back to it here.">
          {compares.length === 0 ? (
            <p class="text-sm text-ink-2">No saved comparisons yet.</p>
          ) : (
            <ul class="divide-y divide-line">
              {compares.map((c, i) => (
                <li class="flex items-center gap-3 py-2.5">
                  <a class="min-w-0 flex-1 truncate text-sm font-medium" href={`/compare/?s=${c.ids.join(',')}`}>
                    {c.name}
                  </a>
                  <span class="text-xs text-ink-3 tnum">{c.ids.length} colleges</span>
                  <button type="button" class="btn btn-ghost btn-sm" onClick={() => removeCompare(i)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Preferences">
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="text-sm">
              <span class="mb-1.5 block font-medium">Family income for net price</span>
              <SelectField
                class="w-full"
                label="Family income for net price"
                value={String(prefs.income ?? -1)}
                onChange={(v) => setPref({ income: Number(v) })}
              >
                <option value="-1">Average for all families</option>
                {INCOME_BRACKETS.map((b, i) => (
                  <option value={String(i)}>{b}</option>
                ))}
              </SelectField>
            </label>
            <label class="text-sm">
              <span class="mb-1.5 block font-medium">Home state</span>
              <SelectField class="w-full" label="Home state" value={prefs.state ?? ''} onChange={(state) => setPref({ state })}>
                <option value="">Not set</option>
                {states.map((s) => (
                  <option value={s.code}>{s.name}</option>
                ))}
              </SelectField>
            </label>
          </div>
          <label class="mt-4 flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              class="mt-0.5 size-4 accent-[var(--primary)]"
              checked={prefs.alerts === true}
              onChange={(e) => setPref({ alerts: (e.target as HTMLInputElement).checked })}
            />
            <span>
              <span class="block font-medium">Email me when new data is released</span>
              <span class="block text-ink-2">About twice a year, when the College Scorecard updates.</span>
            </span>
          </label>
          <p class="mt-3 h-4 text-xs text-ink-3" aria-live="polite">
            {status}
          </p>
        </Panel>
      </div>

      <div class="space-y-5">
        <Panel title="Account">
          <p class="truncate text-sm font-medium">{me.email}</p>
          <p class="mt-1 text-xs text-ink-3">
            Signs in with {me.signInWith.map((p) => PROVIDER[p] ?? p).join(', ')}. Member since{' '}
            {new Date(me.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}.
          </p>
          <button type="button" class="btn btn-secondary btn-sm mt-4" onClick={() => void signOut()}>
            Sign out
          </button>
        </Panel>
        <Panel title="Privacy">
          <ChoicesForm />
        </Panel>
        <Panel title="Your data" text="Download everything stored on your account, or delete the account and its data for good.">
          <div class="flex flex-wrap gap-2">
            <a class="btn btn-secondary btn-sm" href="/api/me/export" download>
              Download my data
            </a>
            {confirmDelete ? (
              <>
                <button type="button" class="btn btn-sm bg-[var(--debt-ink)]" onClick={() => void update(deleteAccount)}>
                  Delete for good
                </button>
                <button type="button" class="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button type="button" class="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(true)}>
                Delete account
              </button>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}
