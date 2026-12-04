// Page behavior that needs no framework: mobile menu, share and copy buttons,
// tabs and the section nav that follows scrolling. Runs once per page load.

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

/** [data-tabs] with [role=tab] buttons whose aria-controls name the panels. */
function initTabs() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((root) => {
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const select = (tab: HTMLButtonElement) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls') ?? '')?.toggleAttribute('hidden', !on);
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

/** [data-spy] nav: marks the link for the section currently in view. */
function initSectionNav() {
  const nav = document.querySelector<HTMLElement>('[data-spy]');
  if (!nav) return;
  const links = [...nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const sections = links.map((l) => document.getElementById(l.hash.slice(1))).filter((s): s is HTMLElement => s != null);
  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (!visible) return;
      links.forEach((l) => l.toggleAttribute('aria-current', l.hash === `#${visible.target.id}`));
    },
    { rootMargin: '-120px 0px -60% 0px' },
  );
  sections.forEach((s) => observer.observe(s));
}

export function initPage() {
  initTooltips();
  initMobileMenu();
  initShare();
  initTabs();
  initSectionNav();
}
