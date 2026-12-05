// Page behavior that needs no framework: mobile menu, share and copy buttons,
// tabs and the section nav that follows scrolling. Runs once per page load.

import { initAnalytics, track } from './analytics';
import { initTooltips } from './tooltip';

function initMobileMenu() {
  const button = document.getElementById('menu-toggle');
  const menu = document.getElementById('mobile-menu');
  if (!button || !menu) return;
  const set = (open: boolean) => {
    menu.classList.toggle('hidden', !open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  button.addEventListener('click', () => set(button.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && set(false));
}

/** [data-share]: native share sheet where available, otherwise copy the page link. */
function initShare() {
  document.querySelectorAll<HTMLButtonElement>('[data-share]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = window.location.href.split('?')[0];
      track('share');
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: document.title, url }).catch(() => undefined);
        return;
      }
      await navigator.clipboard.writeText(url);
      flash(btn, 'Link copied');
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const target = document.getElementById(btn.dataset.copy ?? '') as HTMLTextAreaElement | null;
      if (!target) return;
      await navigator.clipboard.writeText(target.value);
      flash(btn, 'Copied');
    });
  });
}

function flash(btn: HTMLElement, text: string) {
  const label = btn.querySelector('[data-label]');
  if (!label) return;
  const before = label.textContent;
  label.textContent = text;
  setTimeout(() => (label.textContent = before), 1600);
}

/** [data-tabs] with [role=tab] buttons whose aria-controls name the panels. Closed panels are
 * hidden, or with data-tabs="stack" made inert, so they keep their space in a .tab-stack. */
function initTabs() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((root) => {
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const closed = root.dataset.tabs === 'stack' ? 'inert' : 'hidden';
    const select = (tab: HTMLButtonElement) => {
      tabs.forEach((t) => {
        const on = t === tab;
        if (on && t.getAttribute('aria-selected') !== 'true') track('tour_tab', { tab: t.id });
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls') ?? '')?.toggleAttribute(closed, !on);
      });
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const next = tabs[(i + step + tabs.length) % tabs.length];
        next.focus();
        select(next);
      });
    });
  });
}

/** [data-spy] nav: marks the link for the last section whose top has passed under the header. */
function initSectionNav() {
  const nav = document.querySelector<HTMLElement>('[data-spy]');
  if (!nav) return;
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const targets = links.map((l) => document.getElementById(l.hash.slice(1)));
  let queued = false;
  const update = () => {
    queued = false;
    let current = -1;
    targets.forEach((t, i) => {
      if (t && t.getBoundingClientRect().top <= 160) current = i;
    });
    links.forEach((l, i) => l.toggleAttribute('aria-current', i === current));
  };
  window.addEventListener(
    'scroll',
    () => {
      if (!queued) requestAnimationFrame(update);
      queued = true;
    },
    { passive: true },
  );
  update();
}

/** The home page line that cycles through real programs (components/home/HeroLine.astro). */
function initHeroLine() {
  const line = document.querySelector<HTMLElement>('[data-hero-line]');
  if (!line || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const pairs = JSON.parse(line.dataset.heroLine ?? '[]') as [string, string][];
  const slots = [...line.querySelectorAll<HTMLElement>('[data-slot]')];
  let i = 0;
  let timer = 0;
  const show = () => {
    const pair = pairs[i++ % pairs.length];
    slots.forEach((slot, k) => {
      const word = document.createElement('span');
      word.className = 'rotor-word';
      word.textContent = pair[k];
      slot.replaceChildren(word);
      slot.classList.add('font-medium', 'text-ink');
    });
  };
  const run = () => {
    clearInterval(timer);
    if (!document.hidden) timer = window.setInterval(show, 2400);
  };
  // Show the totals first, then start; pause while the tab is hidden.
  window.setTimeout(() => {
    show();
    run();
    document.addEventListener('visibilitychange', run);
  }, 2600);
}

export function initPage() {
  initAnalytics();
  // A build-time constant, so the ad code is left out of the bundle when ads are off.
  if (import.meta.env.PUBLIC_ADS === '1') void import('./ads').then((m) => m.initAds());
  initTooltips();
  initMobileMenu();
  initShare();
  initTabs();
  initSectionNav();
  initHeroLine();
}
