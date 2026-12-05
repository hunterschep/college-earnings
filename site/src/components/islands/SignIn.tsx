// Sign-in choices: Google, Microsoft (when configured) or a one-time code by email. No passwords.
// Used by the header button and the account page.

import { useEffect, useRef, useState } from 'preact/hooks';
import { providers, startSignIn } from '../../lib/account';
import { Icon } from './ui';

// Brand marks as each provider's sign-in guidelines require.
const GOOGLE = (
  <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
    <path fill="#FBBC05" d="M10.6 28.7c-.5-1.4-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.1z" />
    <path
      fill="#34A853"
      d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"
    />
  </svg>
);
const MICROSOFT = (
  <svg viewBox="0 0 21 21" width="16" height="16" aria-hidden="true">
    <path fill="#F25022" d="M0 0h10v10H0z" />
    <path fill="#7FBA00" d="M11 0h10v10H11z" />
    <path fill="#00A4EF" d="M0 11h10v10H0z" />
    <path fill="#FFB900" d="M11 11h10v10H11z" />
  </svg>
);

export function SignInChoices() {
  const [available, setAvailable] = useState<string[]>([]);
  const [adult, setAdult] = useState(false);
  useEffect(() => void providers().then(setAvailable), []);

  const choice = (id: string, label: string, mark: preact.ComponentChildren) => (
    <button type="button" class="btn btn-secondary w-full justify-center gap-2.5" disabled={!adult} onClick={() => startSignIn(id)}>
      {mark}
      {label}
    </button>
  );
  return (
    <div class="space-y-2.5">
      {available.includes('google') && choice('google', 'Continue with Google', GOOGLE)}
      {available.includes('microsoft') && choice('microsoft', 'Continue with Microsoft', MICROSOFT)}
      {choice('email', 'Continue with email', <Icon name="mail" size={16} />)}
      <label class="flex items-start gap-2.5 pt-2 text-sm text-ink-2">
        <input
          type="checkbox"
          class="mt-0.5 size-4 accent-[var(--primary)]"
          checked={adult}
          onChange={(e) => setAdult((e.target as HTMLInputElement).checked)}
        />
        <span>
          I'm 13 or older and agree to the{' '}
          <a class="link" href="/security/">
            privacy policy
          </a>
          .
        </span>
      </label>
    </div>
  );
}

/** Modal dialog with the sign-in choices; open is controlled by the caller. */
export function SignInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (open && d && !d.open) d.showModal();
    if (!open && d?.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sign-in-title"
      class="glass m-auto w-[min(400px,calc(100vw-2rem))] rounded-2xl p-6 backdrop:bg-[rgb(28_25_23/0.25)]"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div class="flex items-start justify-between gap-4">
        <h2 id="sign-in-title" class="text-lg font-semibold tracking-tight">
          Sign in
        </h2>
        <button type="button" class="btn btn-ghost btn-icon -mr-2 -mt-2" aria-label="Close" onClick={onClose}>
          <Icon name="x" size={16} />
        </button>
      </div>
      <p class="mb-5 mt-1 text-sm text-ink-2">Keep your list, comparisons and family income on every device. No password: we email you a code.</p>
      <SignInChoices />
    </dialog>
  );
}
