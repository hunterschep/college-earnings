// Small Preact building blocks shared by the islands. They also render statically in
// Astro pages, so lists and tables look the same with or without JavaScript.

import type { ComponentChildren } from 'preact';
import { MARK_BASE, MARK_INITIALS, MARK_LOGO, MARK_SIZES, type MarkSize, initials, logoUrl } from '../../lib/avatar';
import { ICONS, type IconName } from '../../lib/icons';
import { YEARS, control, number, ordinal, shortSchool, yearsOut } from '../../lib/format';
import { TASKS, type SavedItem } from '../../lib/saved';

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
/** How much of a saved college's application checklist is done, beside its status. */
export function ChecklistProgress({ item }: { item: SavedItem }) {
  const n = item.done?.length ?? 0;
  return n ? (
    <span class="text-[11px] text-ink-3 tnum">
      {n} of {Object.keys(TASKS).length} done
    </span>
  ) : null;
}

export function SchoolLogo({ id, name, logo, size = 'md' }: { id: number; name: string; logo: boolean; size?: MarkSize }) {
  return (
    <span class={`${MARK_BASE} ${MARK_SIZES[size]} ${logo ? MARK_LOGO : MARK_INITIALS}`} aria-hidden="true">
      {logo ? (
        <img src={logoUrl(id)} alt="" width={64} height={64} loading="lazy" decoding="async" class="size-[78%] object-contain" />
      ) : (
        initials(name)
      )}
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
  /** `short` replaces the label on phones, where the full set wouldn't fit. */
  options: { value: T; label: string; short?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button type="button" aria-pressed={o.value === value} aria-label={o.short ? o.label : undefined} onClick={() => onChange(o.value)}>
          {o.short ? (
            <>
              <span class="sm:hidden">{o.short}</span>
              <span class="hidden sm:inline">{o.label}</span>
            </>
          ) : (
            o.label
          )}
        </button>
      ))}
    </div>
  );
}

/** The years-after-graduating switch: "5 years out", or "5 years" on phones. */
export function YearSeg({ value, onChange }: { value: number; onChange: (y: number) => void }) {
  return (
    <Seg
      label="Years after graduating"
      value={value}
      options={YEARS.map((y) => ({ value: y, label: yearsOut(y), short: `${y} ${y === 1 ? 'year' : 'years'}` }))}
      onChange={onChange}
    />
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

/** Position in a ranked list; the top three get podium colors. */
export function Rank({ n }: { n: number }) {
  return <span class={n <= 3 ? `rank rank-${n}` : 'rank'}>{n}</span>;
}

/** A percentile with a small bar, as "92nd". */
export function Percentile({ value, title }: { value: number; title?: string }) {
  return (
    <span class="pct" title={title}>
      <i>
        <b style={{ width: `${value}%` }} />
      </i>
      {ordinal(value)}
    </span>
  );
}

/** The college column of ranking tables: logo, linked name, state and control. */
export function CollegeCell({
  id,
  name,
  logo,
  url,
  st,
  ctl,
}: {
  id: number;
  name: string;
  logo: boolean;
  url: string;
  st: string;
  ctl: string | null;
}) {
  return (
    <div class="flex items-center gap-3">
      <SchoolLogo id={id} name={name} logo={logo} />
      <div class="min-w-0">
        <a class="row-link block font-medium leading-snug" href={url} title={name}>
          {shortSchool(name)}
        </a>
        <div class="text-xs text-ink-3">
          {st}
          <span class="hidden sm:inline">, {control(ctl)}</span>
        </div>
      </div>
    </div>
  );
}

/** Column header that sorts its table, with its state announced to assistive tech. */
export function SortHeader({
  label,
  active,
  desc,
  onSort,
  num = true,
  class: className = '',
}: {
  label: string;
  active: boolean;
  desc: boolean;
  onSort: () => void;
  num?: boolean;
  class?: string;
}) {
  return (
    <th scope="col" data-num={num || undefined} class={className} aria-sort={active ? (desc ? 'descending' : 'ascending') : 'none'}>
      <button type="button" class="sort" onClick={onSort}>
        {label}
        {active && <Icon name="chevronDown" size={12} class={desc ? '' : 'rotate-180'} />}
      </button>
    </th>
  );
}

/** Filter by state, listing the states present in the data. */
export function StateSelect({ value, states, onChange }: { value: string; states: string[]; onChange: (v: string) => void }) {
  return (
    <SelectField label="State" value={value} onChange={onChange}>
      <option value="">All states</option>
      {states.map((s) => (
        <option value={s}>{s}</option>
      ))}
    </SelectField>
  );
}

/** Filter by control; values match the rows' ctl field. */
export function ControlSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <SelectField label="Public or private" value={value} onChange={onChange}>
      <option value="">Public and private</option>
      <option value="public">Public</option>
      <option value="private">Private nonprofit</option>
      <option value="forprofit">For-profit</option>
    </SelectField>
  );
}
