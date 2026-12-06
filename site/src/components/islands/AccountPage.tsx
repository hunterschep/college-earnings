// /account/: for a signed-in user, an overview of their college list, sharing, saved comparisons,
// preferences and data controls; signed out, what an account is for beside the sign-in choices.

import { useEffect, useState } from 'preact/hooks';
import { accountsEnabled, deleteAccount, loadMe, saveCompares, savePrefs, shareUrl, signOut, type CompareSet, type Me } from '../../lib/account';
import { markSvg } from '../../lib/brand';
import { money, shortSchool } from '../../lib/format';
import { STATUSES, awaiting, checklistLeft, dueLabel, loadSaved, nextDeadline, onSavedChange, type SavedItem } from '../../lib/saved';
import { ChoicesForm } from './PrivacyChoices';
import ProfileForm from './ProfileForm';
import { SignInChoices } from './SignIn';
import { ChecklistProgress, Empty, SchoolLogo, SkeletonRows } from './ui';

const BENEFITS = [
  ['Priced for you', "Set your family income, home state and major once. Every college shows your price, your major's pay there and a rough fit."],
  [
    'A board for your list',
    'Status, deadline, application checklist, aid offer and notes for each college, next to its cost and what graduates earn.',
  ],
  ['Loans in plain terms', 'The loans in an offer as a monthly payment, and as a share of first-year pay.'],
  ['Decide between offers', 'Your admitted colleges side by side, with the best in each row marked.'],
  ['Deadlines on your calendar', 'One click adds every deadline to Google, Apple or Outlook.'],
  ['Share with family', 'A read-only link priced with your numbers. Notes and SAT score stay private.'],
] as const;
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

export default function AccountPage() {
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
      <div class="backdrop grid items-center gap-8 rounded-2xl p-4 sm:p-8 lg:grid-cols-[1fr_24rem] lg:gap-12 lg:p-12">
        <div class="px-2 sm:px-0">
          <h2 class="text-2xl font-semibold tracking-tight sm:text-3xl">Your college decision, in one place</h2>
          <p class="mt-2 max-w-xl text-sm text-ink-2">
            Everything works without an account and stays in this browser. Sign in to keep it on every device and to share it. Free, with no password.
          </p>
          <ul class="mt-7 grid gap-x-8 gap-y-5 sm:grid-cols-2">
            {BENEFITS.map(([title, text]) => (
              <li class="border-t border-white/80 pt-3">
                <span class="block text-sm font-semibold">{title}</span>
                <span class="mt-1 block text-sm text-ink-2">{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div class="pane p-6">
          {error && <p class="mb-4 rounded-lg bg-white/70 p-3 text-sm">Sign-in didn't finish. Please try again.</p>}
          <h2 class="text-lg font-semibold">Sign in</h2>
          <p class="mb-5 mt-1 text-sm text-ink-2">No password. We email you a code.</p>
          <SignInChoices />
        </div>
      </div>
    );

  const prefs = me.prefs;
  const setPref = (p: Partial<Me['prefs']>) => {
    setMe({ ...me, prefs: { ...prefs, ...p } });
    void update(() => savePrefs(p));
  };
  const removeCompare = (i: number) => {
    const next = compares.filter((_, k) => k !== i);
    setCompares(next);
    void update(() => saveCompares(next));
  };

  const colleges = saved.filter((i) => i.kind !== 'major');
  const next = nextDeadline(colleges);
  const counts = (Object.keys(STATUSES) as (keyof typeof STATUSES)[])
    .map((k) => ({ k, n: colleges.filter((i) => (i.status ?? 'considering') === k).length }))
    .filter((c) => c.n > 0);
  return (
    <div class="space-y-8">
      <div class="backdrop grid items-start gap-4 rounded-2xl p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6 lg:p-8">
        <div class="card overflow-hidden">
          <div class="window-bar">
            <span class="size-4 shrink-0" dangerouslySetInnerHTML={{ __html: markSvg() }} />
            <span class="font-medium text-ink-2">My colleges</span>
            <a class="btn btn-ghost btn-sm ml-auto" href="/list/">
              Open the board
            </a>
          </div>
          {colleges.length === 0 ? (
            <div class="px-6 py-10 text-center">
              <p class="font-medium">No colleges saved yet</p>
              <p class="mt-1 text-sm text-ink-2">
                Save a college or program and it shows up here, with its cost at your income and what graduates earn.
              </p>
            </div>
          ) : (
            <ul class="divide-y divide-line">
              {colleges.slice(0, 6).map((it) => (
                <li class="flex items-center gap-3 px-4 py-3">
                  <SchoolLogo id={it.schoolId ?? 0} name={it.name} logo={it.logo === true} />
                  <a href={it.url} class="min-w-0 flex-1">
                    <span class="block truncate text-sm font-medium">{it.kind === 'school' ? shortSchool(it.name) : it.name}</span>
                    <span class="block truncate text-xs text-ink-3">{it.due && awaiting(it.status) ? dueLabel(it.due) : (it.note ?? it.sub)}</span>
                  </a>
                  {it.offer != null && <span class="hidden text-sm font-semibold tnum sm:block">{money(it.offer)}/yr</span>}
                  <span class="flex flex-col items-end gap-1">
                    <span class="status inline-flex items-center" data-status={it.status ?? 'considering'}>
                      {STATUSES[it.status ?? 'considering']}
                    </span>
                    <ChecklistProgress item={it} />
                  </span>
                </li>
              ))}
              {colleges.length > 6 && (
                <li class="px-4 py-3 text-sm">
                  <a class="link" href="/list/">
                    {colleges.length - 6} more on the board
                  </a>
                </li>
              )}
            </ul>
          )}
        </div>
        <div class="pane p-5">
          <p class="truncate text-sm font-medium">{me.email}</p>
          <p class="mt-1 text-xs text-ink-3">
            Signs in with {me.signInWith.map((p) => PROVIDER[p] ?? p).join(', ')}. Member since{' '}
            {new Date(me.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}.
          </p>
          <div class="mt-4 flex flex-wrap gap-1.5">
            {counts.map((c) => (
              <span class="status inline-flex items-center gap-1" data-status={c.k}>
                {STATUSES[c.k]} <span class="tnum">{c.n}</span>
              </span>
            ))}
          </div>
          {next && (
            <a class="mt-4 block rounded-xl bg-white/60 p-3 text-sm hover:bg-white/80" href="/list/">
              <span class="block text-xs text-ink-3">Next deadline</span>
              <span class="block font-medium leading-snug">{next.kind === 'school' ? shortSchool(next.name) : next.name}</span>
              <span class="block text-xs text-ink-2">{dueLabel(next.due as string)}</span>
              {checklistLeft(next) && <span class="mt-1.5 block text-xs text-ink-2">{checklistLeft(next)}</span>}
            </a>
          )}
          <div class="mt-4 border-t border-white/70 pt-4 text-xs text-ink-2">
            {me.share ? (
              <>
                <p>Your list is shared with a read-only link.</p>
                <a class="link mt-1 inline-block break-all" href={shareUrl(me.share)}>
                  Open the shared view
                </a>
              </>
            ) : (
              <p>Share a read-only link to your list from the board, for family or a counselor.</p>
            )}
          </div>
          <button type="button" class="btn btn-secondary btn-sm mt-4 w-full" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>

      <div class="grid gap-5 lg:grid-cols-2">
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

        <Panel
          title="Your profile"
          text="Used across the site: net price at your income, out-of-state cost, how you compare with each college's students, and what your major pays there."
        >
          <ProfileForm />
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
