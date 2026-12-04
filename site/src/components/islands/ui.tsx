// Small Preact building blocks shared by the islands.

import type { ComponentChildren } from 'preact';
import { MARK_BASE, MARK_INITIALS, MARK_LOGO, MARK_SIZES, type MarkSize, initials, logoUrl } from '../../lib/avatar';
import { ICONS, type IconName } from '../../lib/icons';
import { number } from '../../lib/format';

export function Icon({ name, size = 16, class: className = '' }: { name: IconName; size?: number; class?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      class={`shrink-0 ${className}`}
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  );
}

/** A college's website icon, or its initials when there is none. */
export function SchoolLogo({ id, name, logo, size = 'md' }: { id: number; name: string; logo: boolean; size?: MarkSize }) {
  return (
    <span class={`${MARK_BASE} ${MARK_SIZES[size]} ${logo ? MARK_LOGO : MARK_INITIALS}`} aria-hidden="true">
      {logo ? <img src={logoUrl(id)} alt="" width={64} height={64} loading="lazy" decoding="async" class="size-[78%] object-contain" /> : initials(name)}
    </span>
  );
}

export function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SelectField({
  label,
  value,
  onChange,
  children,
  class: className = '',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ComponentChildren;
  class?: string;
}) {
  return (
    <select class={`field ${className}`} aria-label={label} value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)}>
      {children}
    </select>
  );
}

/** Pager for long tables: "1-50 of 2,310" with previous and next. */
export function Pager({ page, size, total, onPage, noun }: { page: number; size: number; total: number; onPage: (p: number) => void; noun: string }) {
  if (total <= size) return null;
  const last = Math.ceil(total / size) - 1;
  const from = page * size + 1;
  const to = Math.min(total, from + size - 1);
  return (
    <div class="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-2">
      <span class="tnum">
        {number(from)}-{number(to)} of {number(total)} {noun}
      </span>
      <div class="flex gap-1.5">
        <button type="button" class="btn btn-secondary btn-sm" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <Icon name="chevronLeft" size={14} />
          Previous
        </button>
        <button type="button" class="btn btn-secondary btn-sm" disabled={page >= last} onClick={() => onPage(page + 1)} aria-label="Next page">
          Next
          <Icon name="chevronRight" size={14} />
        </button>
      </div>
    </div>
  );
}

/** Loading placeholder rows for tables, so the layout holds while data arrives. */
export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div class="divide-y divide-line" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div class="flex items-center gap-4 px-4 h-[3.25rem]">
          <div class="h-3 rounded bg-sunken animate-pulse" style={{ width: `${40 + ((i * 17) % 30)}%` }} />
          <div class="ml-auto h-3 w-20 rounded bg-sunken animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ComponentChildren }) {
  return (
    <div class="px-6 py-14 text-center">
      <div class="mx-auto mb-3 grid size-10 place-items-center rounded-xl bg-sunken text-ink-3">
        <Icon name="search" />
      </div>
      <p class="font-semibold">{title}</p>
      {children && <p class="mt-1 text-sm text-ink-2">{children}</p>}
    </div>
  );
}
