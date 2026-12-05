// Ad loading for the slots AdSlot.astro renders when the build turns ads on (PUBLIC_ADS=1).
// Nothing loads until the visitor allows ad cookies; until then each slot keeps its reserved
// space so the page doesn't shift. Turning ads on also needs the provider's hosts added to the
// content security policy in infra/site.yaml.

import { track } from './analytics';
import { CONSENT_EVENT, loadConsent } from './consent';

const CLIENT = import.meta.env.PUBLIC_ADSENSE_CLIENT ?? '';
let loaded = false;

function load() {
  if (loaded || !CLIENT || !loadConsent().ads) return;
  loaded = true;
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(CLIENT)}`;
  script.crossOrigin = 'anonymous';
  document.head.append(script);
  const queue = ((window as Window & { adsbygoogle?: unknown[] }).adsbygoogle ??= []);
  document.querySelectorAll<HTMLElement>('ins[data-ad-slot]').forEach((slot) => {
    queue.push({});
    track('ad_view', { slot: slot.dataset.place ?? '' });
  });
}

export function initAds() {
  load();
  window.addEventListener(CONSENT_EVENT, load);
}
