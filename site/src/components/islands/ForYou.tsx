// "For you" on college and program pages: this college through the reader's profile. Their net
// price (with out-of-state tuition), how they compare with its students, what their major pays
// here and where it stands on their board. With no profile yet, an invitation to add one.

import { useEffect, useRef, useState } from 'preact/hooks';
import { accountsEnabled, hasSession } from '../../lib/account';
import { FIT_LABELS, fit, majorProgram, outOfStateExtra } from '../../lib/fit';
import { INCOME_BRACKETS, money, shortMajor } from '../../lib/format';
import { loadSchool, type SchoolData } from '../../lib/load';
import { STATUSES, loadSaved, onSavedChange, type Status } from '../../lib/saved';
import ProfileForm, { useProfile } from './ProfileForm';
import { Icon } from './ui';

interface Props {
  schoolId: number;
  /** On a program page, the program's field id: its pay is the page itself, so it isn't repeated. */
  fieldId?: string;
}

function Fact({ label, value, note, href }: { label: string; value: preact.ComponentChildren; note?: string; href?: string }) {
  const body = (
    <>
      <span class="block text-[11px] text-ink-3">{label}</span>
      <span class="block whitespace-nowrap text-sm font-semibold tnum">{value}</span>
      {note && <span class="block whitespace-nowrap text-[11px] text-ink-3">{note}</span>}
    </>
  );
  return href ? (
    <a class="shrink-0 rounded-lg px-1 hover:bg-white/60" href={href}>
      {body}
    </a>
  ) : (
    <span class="shrink-0 px-1">{body}</span>
  );
}

export default function ForYou({ schoolId, fieldId }: Props) {
  const profile = useProfile();
  const [school, setSchool] = useState<SchoolData | null>(null);
  const [status, setStatus] = useState<Status | undefined>(undefined);
  const [signedIn, setSignedIn] = useState(true);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    void loadSchool(schoolId).then(setSchool, () => undefined);
    setSignedIn(hasSession());
    const sync = () => setStatus(loadSaved().find((i) => i.schoolId === schoolId && i.status)?.status);
    sync();
    return onSavedChange(sync);
  }, [schoolId]);

  const empty = profile.income < 0 && !profile.state && !profile.major && profile.sat == null;
  const net = school && (profile.income >= 0 ? (school.netByIncome[profile.income] ?? school.netPrice) : school.netPrice);
  const extra = school ? outOfStateExtra(profile.state, school) : 0;
  const theirFit = school && fit(profile.sat, school.sat, school.admit);
  const major = school && profile.major && profile.major.id !== fieldId ? majorProgram(school.programs, profile.major.id) : undefined;

  return (
    <div class="pane flex min-h-14 items-center gap-4 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]">
      <span class="flex shrink-0 items-center gap-2 text-sm font-semibold">
        <Icon name="sliders" size={15} class="text-ink-2" />
        For you
      </span>
      {empty ? (
        <span class="min-w-0 flex-1 truncate text-sm text-ink-2">
          Add your income, state, SAT and major to see your price, your fit and your major's pay at every college.
        </span>
      ) : (
        <span class="flex min-w-0 flex-1 items-center gap-5">
          {net != null && (
            <Fact
              label={profile.income >= 0 ? `Your price, ${INCOME_BRACKETS[profile.income]} income` : 'Average net price'}
              value={`${money(net + extra)}/yr`}
              note={extra > 0 ? `Includes ${money(extra, true)} out-of-state tuition` : undefined}
            />
          )}
          {theirFit && school && (
            <Fact
              label="Your fit"
              value={
                <span class="fit" data-fit={theirFit}>
                  {FIT_LABELS[theirFit]}
                </span>
              }
              note={`Average SAT ${school.sat}, admits ${Math.round((school.admit ?? 0) * 100)}%`}
            />
          )}
          {profile.major && profile.major.id !== fieldId && (
            <Fact
              label={`Your major: ${shortMajor(profile.major.name)}`}
              value={major?.e[2] != null ? money(major.e[2]) : 'Not reported here'}
              note={major?.e[2] != null ? 'Median, 5 years out' : undefined}
              href={major?.url}
            />
          )}
          {status && (
            <Fact
              label="On your board"
              value={
                <span class="status inline-flex items-center" data-status={status}>
                  {STATUSES[status]}
                </span>
              }
              href="/list/"
            />
          )}
        </span>
      )}
      <button type="button" class="btn btn-sm shrink-0" onClick={() => dialog.current?.showModal()}>
        {empty ? 'Add your profile' : 'Edit'}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="profile-title"
        class="glass m-auto w-[min(560px,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-[rgb(28_25_23/0.25)]"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <div class="mb-5 flex items-start justify-between gap-4">
          <div>
            <h2 id="profile-title" class="text-lg font-semibold tracking-tight">
              Your profile
            </h2>
            <p class="mt-1 text-sm text-ink-2">
              Every college page and your board use it. Saved in this browser, and on your account if you sign in.
            </p>
          </div>
          <button type="button" class="btn btn-ghost btn-icon -mr-2 -mt-2" aria-label="Close" onClick={() => dialog.current?.close()}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <ProfileForm />
        <p class="mt-4 text-xs text-ink-3">
          Fit compares your SAT with each college's average and admission rate. It's a rough guide, not a prediction.
        </p>
        {accountsEnabled && !signedIn && (
          <p class="mt-2 text-xs text-ink-2">
            <a class="link" href="/account/">
              Sign in
            </a>{' '}
            to keep your profile and list on every device.
          </p>
        )}
        <button type="button" class="btn mt-5 w-full" onClick={() => dialog.current?.close()}>
          Done
        </button>
      </dialog>
    </div>
  );
}
