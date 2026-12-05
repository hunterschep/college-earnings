// Privacy choices, kept in this browser. Analytics (anonymous, first party) is on unless the
// visitor turns it off or the browser sends Global Privacy Control. Ads always need a yes.
// The API also drops analytics from countries that require opt-in until consent is granted.

import { readValue, writeStored } from './storage';

export interface Consent {
  analytics: boolean;
  ads: boolean;
  /** The visitor has made a choice (rather than the defaults applying). */
  decided: boolean;
}

const KEY = 'privacy-choices';
export const CONSENT_EVENT = 'consent-change';

const isChoice = (v: unknown): v is { analytics: boolean; ads: boolean } =>
  typeof (v as { analytics?: unknown })?.analytics === 'boolean' && typeof (v as { ads?: unknown })?.ads === 'boolean';

const gpc = () => (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export function loadConsent(): Consent {
  const choice = readValue(KEY, isChoice);
  return choice ? { ...choice, decided: true } : { analytics: !gpc(), ads: false, decided: false };
}

export function saveConsent(choice: { analytics: boolean; ads: boolean }) {
  writeStored(KEY, JSON.stringify(choice));
  window.dispatchEvent(new Event(CONSENT_EVENT));
}
