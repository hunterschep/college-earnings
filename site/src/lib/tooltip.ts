// One shared tooltip for every chart mark with a data-tip attribute.
// data-tip holds lines separated by "|"; the first line is the title.

export function initTooltips(): void {
  const tip = document.createElement('div');
  tip.className = 'tip';
  tip.hidden = true;
  tip.setAttribute('role', 'tooltip');
  document.body.append(tip);

  const show = (el: Element, x: number, y: number) => {
    const lines = (el.getAttribute('data-tip') ?? '').split('|');
    tip.replaceChildren(
      ...lines.map((line, i) => {
        const div = document.createElement('div');
        div.textContent = line;
        if (i === 0) div.style.fontWeight = '650';
        else div.style.color = 'var(--ink-2)';
        return div;
      }),
    );
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    const left = Math.min(window.innerWidth - width - 8, Math.max(8, x - width / 2));
    const top = y - height - 14 < 8 ? y + 18 : y - height - 14;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  };

  document.addEventListener('pointerover', (e) => {
    const el = (e.target as Element).closest?.('[data-tip]');
    if (el) show(el, e.clientX, e.clientY);
  });
  document.addEventListener('pointermove', (e) => {
    const el = (e.target as Element).closest?.('[data-tip]');
    if (el) show(el, e.clientX, e.clientY);
    else tip.hidden = true;
  });
  document.addEventListener('focusin', (e) => {
    const el = (e.target as Element).closest?.('[data-tip]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    show(el, r.left + r.width / 2, r.top);
  });
  document.addEventListener('focusout', () => (tip.hidden = true));
  document.addEventListener('scroll', () => (tip.hidden = true), { passive: true });
}
