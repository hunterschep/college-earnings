// First-party, anonymous analytics: events go in small batches to /api/events (api/src/events.ts).
// No cookies and no lasting id; a random session id lives only as long as the tab. Runs when the
// build turns it on (PUBLIC_ANALYTICS=1) and the visitor hasn't opted out (lib/consent.ts).

import { loadConsent } from './consent';

type Props = Record<string, string | number | boolean>;
interface Queued {
  n: string;
  p: string;
  t: number;
  props?: Props;
}

const enabled = import.meta.env.PUBLIC_ANALYTICS === '1';
const queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let sid = '';

function sessionId(): string {
  if (sid) return sid;
  try {
    sid = sessionStorage.getItem('sid') ?? crypto.randomUUID();
    sessionStorage.setItem('sid', sid);
  } catch {
    sid ||= crypto.randomUUID();
  }
  return sid;
}

/** Host of the site that sent the visitor here, never the full address. */
function referrer(): string {
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : '';
    return host === location.hostname ? '' : host;
  } catch {
    return '';
  }
}

function flush() {
  clearTimeout(timer);
  if (!queue.length) return;
  const consent = loadConsent();
  const body = JSON.stringify({
    sid: sessionId(),
    consent: consent.decided ? (consent.analytics ? 'granted' : 'denied') : 'unset',
    ref: referrer(),
    events: queue.splice(0, 25),
  });
  if (!navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) {
    fetch('/api/events', { method: 'POST', body, keepalive: true, headers: { 'content-type': 'application/json' } }).catch(() => undefined);
  }
}

export function track(name: string, props?: Props) {
  if (!enabled || typeof window === 'undefined' || !loadConsent().analytics) return;
  queue.push({ n: name, p: location.pathname, t: Date.now(), ...(props && { props }) });
  clearTimeout(timer);
  if (queue.length >= 10) flush();
  else timer = setTimeout(flush, 4000);
}

/** Page view, outbound links, and sending what's queued when the page is hidden. */
export function initAnalytics() {
  if (!enabled) return;
  track('page_view');
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  document.addEventListener(
    'click',
    (e) => {
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="http"]');
      if (a && a.hostname !== location.hostname) track('outbound', { host: a.hostname });
    },
    { capture: true },
  );
}
