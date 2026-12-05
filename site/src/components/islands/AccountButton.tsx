// Header account control: "Sign in" when signed out, the account's initial when signed in.
// Rendered only when the build has accounts (PUBLIC_ACCOUNTS=1). Also keeps My list and
// preferences in step with the account (lib/account.ts).

import { useEffect, useRef, useState } from 'preact/hooks';
import { hasSession, initAccountSync, loadMe, signOut, type Me } from '../../lib/account';
import { SignInDialog } from './SignIn';

export default function AccountButton() {
  const [me, setMe] = useState<Me | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setSignedIn(hasSession());
    void initAccountSync();
    void loadMe().then((m) => {
      setMe(m);
      setSignedIn(m != null);
    });
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setMenu(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  if (!signedIn) {
    return (
      <>
        <button type="button" class="btn btn-ghost btn-sm" onClick={() => setDialog(true)}>
          Sign in
        </button>
        <SignInDialog open={dialog} onClose={() => setDialog(false)} />
      </>
    );
  }
  return (
    <div ref={box} class="relative">
      <button
        type="button"
        class="grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-ink uppercase"
        aria-label={me ? `Account, ${me.email}` : 'Account'}
        aria-expanded={menu}
        aria-haspopup="menu"
        onClick={() => setMenu((o) => !o)}
      >
        {me?.email[0] ?? ''}
      </button>
      {menu && (
        <div role="menu" class="glass absolute right-0 top-11 z-50 w-64 rounded-xl p-2 reveal">
          {me && <p class="truncate px-2.5 pb-2 pt-1.5 text-xs text-ink-3">{me.email}</p>}
          <a role="menuitem" href="/account/" class="block rounded-lg px-2.5 py-2 text-sm font-medium hover:bg-sunken">
            Account
          </a>
          <button
            role="menuitem"
            type="button"
            class="block w-full rounded-lg px-2.5 py-2 text-left text-sm font-medium hover:bg-sunken"
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
