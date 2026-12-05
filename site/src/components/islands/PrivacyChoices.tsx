// Consent manager: a footer link opens the choices; when the build shows ads (PUBLIC_ADS=1) a
// banner also asks once. Choices are stored in this browser (lib/consent.ts).

import { useEffect, useRef, useState } from 'preact/hooks';
import { CONSENT_EVENT, loadConsent, saveConsent, type Consent } from '../../lib/consent';
import { Icon } from './ui';

const adsOn = import.meta.env.PUBLIC_ADS === '1';

function Toggle({ label, text, checked, onChange }: { label: string; text: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label class="flex items-start justify-between gap-4 py-3">
      <span>
        <span class="block text-sm font-medium">{label}</span>
        <span class="block text-xs text-ink-2">{text}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        class="mt-1 size-4 shrink-0 accent-[var(--primary)]"
        checked={checked}
        onChange={(e) => onChange((e.target as HTMLInputElement).checked)}
      />
    </label>
  );
}

export function ChoicesForm({ onDone }: { onDone?: () => void }) {
  const [c, setC] = useState<Consent>({ analytics: true, ads: false, decided: false });
  useEffect(() => setC(loadConsent()), []);
  const save = (next: { analytics: boolean; ads: boolean }) => {
    saveConsent(next);
    setC({ ...next, decided: true });
    onDone?.();
  };
  return (
    <div>
      <div class="divide-y divide-line">
        <Toggle
          label="Anonymous analytics"
          text="Counts page views and feature use, with no cookies and nothing that identifies you."
          checked={c.analytics}
          onChange={(analytics) => setC({ ...c, analytics })}
        />
        <Toggle
          label="Advertising"
          text="Lets ad partners use cookies to show and measure ads."
          checked={c.ads}
          onChange={(ads) => setC({ ...c, ads })}
        />
      </div>
      <div class="mt-4 flex flex-wrap gap-2">
        <button type="button" class="btn btn-sm" onClick={() => save({ analytics: c.analytics, ads: c.ads })}>
          Save choices
        </button>
        <button type="button" class="btn btn-secondary btn-sm" onClick={() => save({ analytics: false, ads: false })}>
          Turn all off
        </button>
      </div>
    </div>
  );
}

export default function PrivacyChoices() {
  const [open, setOpen] = useState(false);
  const [banner, setBanner] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const sync = () => setBanner(adsOn && !loadConsent().decided);
    sync();
    window.addEventListener(CONSENT_EVENT, sync);
    return () => window.removeEventListener(CONSENT_EVENT, sync);
  }, []);
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal();
    if (!open && ref.current?.open) ref.current.close();
  }, [open]);

  return (
    <>
      <button type="button" class="link-quiet" onClick={() => setOpen(true)}>
        Privacy choices
      </button>
      <dialog
        ref={ref}
        aria-labelledby="choices-title"
        class="glass m-auto w-[min(440px,calc(100vw-2rem))] rounded-2xl p-6 text-left text-ink backdrop:bg-[rgb(28_25_23/0.25)]"
        onClose={() => setOpen(false)}
        onClick={(e) => e.target === ref.current && setOpen(false)}
      >
        <div class="flex items-start justify-between gap-4">
          <h2 id="choices-title" class="text-lg font-semibold tracking-tight">
            Privacy choices
          </h2>
          <button type="button" class="btn btn-ghost btn-icon -mr-2 -mt-2" aria-label="Close" onClick={() => setOpen(false)}>
            <Icon name="x" size={16} />
          </button>
        </div>
        <p class="mt-1 text-sm text-ink-2">
          Saved in this browser.{' '}
          <a class="link" href="/security/">
            How we handle data
          </a>
        </p>
        <div class="mt-3">
          <ChoicesForm onDone={() => setOpen(false)} />
        </div>
      </dialog>
      {banner && (
        <div
          role="region"
          aria-label="Privacy choices"
          class="glass fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-xl p-4 text-left text-sm text-ink sm:flex sm:items-center sm:gap-4"
        >
          <p class="flex-1 text-ink-2">We use anonymous analytics and show ads. Ad partners use cookies only if you allow them.</p>
          <div class="mt-3 flex shrink-0 gap-2 sm:mt-0">
            <button type="button" class="btn btn-sm" onClick={() => saveConsent({ analytics: true, ads: true })}>
              Allow ads
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onClick={() => saveConsent({ analytics: true, ads: false })}>
              No ad cookies
            </button>
            <button type="button" class="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>
              Choices
            </button>
          </div>
        </div>
      )}
    </>
  );
}
