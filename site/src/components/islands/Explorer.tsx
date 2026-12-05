// Every program in one filterable table, plus a scatter of earnings against debt or price.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { markSvg } from '../../lib/brand';
import { siblingId } from '../../lib/fit';
import { control, money, number, shortMajor, shortSchool, yearsOut } from '../../lib/format';
import { moneyColor } from '../../lib/colors';
import { linear, niceDomain, niceTicks } from '../../lib/scale';
import { ControlSelect, Empty, Icon, Pager, Percentile, Seg, SelectField, SkeletonRows, SortHeader, StateSelect } from './ui';
import { loadJson } from '../../lib/load';
import { useProfile } from './ProfileForm';

const YEARS = [1, 4, 5, 7];
const PAGE = 50;

type SchoolTuple = [string, string, string | null, string, number | null];
type FieldTuple = [string, string, string, number, string];
type Row = [number, number, number | null, number | null, number | null, number | null, number | null, number | null, number | null];

interface Dump {
  schools: SchoolTuple[];
  fields: FieldTuple[];
  rows: Row[];
}

interface Item {
  school: SchoolTuple;
  field: FieldTuple;
  e: number | null;
  pct: number | null;
  debt: number | null;
  net: number | null;
  url: string;
}

type SortKey = 'e' | 'pct' | 'debt' | 'net';

export default function Explorer({ families }: { families: { id: string; name: string }[] }) {
  const [dump, setDump] = useState<Dump | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState(5);
  const [family, setFamily] = useState('');
  const [cred, setCred] = useState(3);
  const [state, setState] = useState('');
  const [ctl, setCtl] = useState('');
  const [text, setText] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const profile = useProfile();
  const majorIds = profile.major ? [profile.major.id, siblingId(profile.major.id)] : [];
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'e', desc: true });
  const [xAxis, setXAxis] = useState<'debt' | 'net'>('debt');
  const [page, setPage] = useState(0);

  useEffect(() => {
    loadJson<Dump>('/data/programs.json', 'Programs').then(setDump, (e: Error) => setError(e.message));
  }, []);
  useEffect(() => setPage(0), [year, family, state, ctl, text, sort, cred]);

  const yi = YEARS.indexOf(year);
  const states = useMemo(() => (dump ? [...new Set(dump.schools.map((s) => s[1]))].sort() : []), [dump]);
  const items = useMemo<Item[]>(() => {
    if (!dump) return [];
    const q = text.trim().toLowerCase();
    const out: Item[] = [];
    for (const r of dump.rows) {
      const e = r[2 + yi];
      if (e == null) continue;
      const school = dump.schools[r[0]];
      const field = dump.fields[r[1]];
      if (field[3] !== cred) continue;
      if (mineOnly && !majorIds.includes(field[4])) continue;
      if (family && field[2] !== family) continue;
      if (state && school[1] !== state) continue;
      if (ctl && school[2] !== ctl) continue;
      if (q && !school[0].toLowerCase().includes(q) && !field[0].toLowerCase().includes(q)) continue;
      out.push({ school, field, e, pct: yi === 2 ? r[6] : null, debt: r[7], net: school[4], url: `${school[3]}${field[1]}/` });
    }
    const val = (i: Item) => i[sort.key];
    return out.sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      if (va == null) return 1;
      if (vb == null) return -1;
      return sort.desc ? vb - va : va - vb;
    });
  }, [dump, yi, family, state, ctl, text, sort, cred, mineOnly, majorIds.join()]);

  // The five filtered programs that pay the most for each dollar on the horizontal axis.
  const value = useMemo(
    () =>
      items
        .filter((i) => (i[xAxis] ?? 0) >= 5000)
        .sort((a, b) => (b.e ?? 0) / (b[xAxis] as number) - (a.e ?? 0) / (a[xAxis] as number))
        .slice(0, 5),
    [items, xAxis],
  );

  const th = (key: SortKey, label: string, extra = '') => (
    <SortHeader
      label={label}
      active={sort.key === key}
      desc={sort.desc}
      class={extra}
      onSort={() => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }))}
    />
  );

  return (
    <div class="min-h-[120vh] space-y-4">
      <div class="card flex flex-wrap items-center gap-2 p-3">
        <div class="relative w-full sm:w-56">
          <Icon name="search" size={14} class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
          <input
            value={text}
            onInput={(e) => setText((e.target as HTMLInputElement).value)}
            placeholder="Filter by college or major"
            aria-label="Filter by college or major"
            class="field w-full pl-8"
          />
        </div>
        {profile.major && (
          <button type="button" class="btn btn-secondary" aria-pressed={mineOnly} onClick={() => setMineOnly(!mineOnly)}>
            {mineOnly && <Icon name="check" size={14} />}
            Your major
          </button>
        )}
        <Seg label="Years after graduating" value={year} options={YEARS.map((y) => ({ value: y, label: yearsOut(y) }))} onChange={setYear} />
        <SelectField label="Degree level" value={String(cred)} onChange={(v) => setCred(Number(v))}>
          <option value="3">Bachelor's</option>
          <option value="5">Master's</option>
          <option value="7">Professional</option>
          <option value="6">Doctoral</option>
        </SelectField>
        <SelectField label="Field" value={family} onChange={setFamily}>
          <option value="">All fields</option>
          {families.map((f) => (
            <option value={f.id}>{f.name}</option>
          ))}
        </SelectField>
        <StateSelect value={state} states={states} onChange={setState} />
        <ControlSelect value={ctl} onChange={setCtl} />
      </div>

      {error && (
        <div class="card">
          <Empty title="Programs failed to load">{error}. Reload the page to try again.</Empty>
        </div>
      )}
      {!dump && !error && (
        <div class="card">
          <SkeletonRows rows={10} />
        </div>
      )}
      {dump && (
        <>
          <div class="backdrop grid items-stretch gap-4 rounded-2xl p-3 sm:p-6 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6 lg:p-8">
            <div class="card min-w-0 overflow-hidden">
              <div class="window-bar">
                <span class="size-4 shrink-0" dangerouslySetInnerHTML={{ __html: markSvg() }} />
                <span class="truncate font-medium text-ink-2" aria-live="polite">
                  Explore / {number(items.length)} programs
                </span>
              </div>
              <div class="p-4 sm:p-5">
                <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <p class="text-sm text-ink-2">Greener dots earn more for each dollar of {xAxis === 'debt' ? 'debt' : 'yearly price'}.</p>
                  <Seg
                    label="Horizontal axis"
                    value={xAxis}
                    options={[
                      { value: 'debt', label: 'Median debt' },
                      { value: 'net', label: 'Net price' },
                    ]}
                    onChange={setXAxis}
                  />
                </div>
                <Scatter items={items} xKey={xAxis} year={year} />
              </div>
            </div>
            <div class="pane p-5">
              <p class="text-xs text-ink-3">Most pay for each dollar of {xAxis === 'debt' ? 'debt' : 'yearly price'}</p>
              {value.length === 0 ? (
                <p class="mt-3 text-sm text-ink-2">No programs match these filters.</p>
              ) : (
                <ol class="mt-3 space-y-3">
                  {value.map((i, k) => (
                    <li>
                      <a class="group flex items-start gap-3" href={i.url}>
                        <span class="mt-0.5 w-4 text-xs font-semibold text-earn-ink tnum">{k + 1}</span>
                        <span class="min-w-0 flex-1">
                          <span class="block text-sm font-medium leading-snug group-hover:underline">{shortSchool(i.school[0])}</span>
                          <span class="block text-xs leading-snug text-ink-3">{shortMajor(i.field[0])}</span>
                        </span>
                        <span class="text-sm font-semibold tnum">{money(i.e, true)}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              )}
              <p class="mt-5 border-t border-white/70 pt-4 text-[11px] leading-relaxed text-ink-3">
                Ranked by earnings {yearsOut(year)} divided by {xAxis === 'debt' ? 'median debt' : 'yearly net price'}, among programs where that is
                at least $5,000.
              </p>
            </div>
          </div>
          <div class="card overflow-hidden">
            {items.length === 0 ? (
              <Empty title="No programs match these filters">Try a different field or state.</Empty>
            ) : (
              <div class="overflow-x-auto">
                <table class="dt">
                  <thead>
                    <tr>
                      <th scope="col">Program</th>
                      {th('e', 'Median earnings')}
                      {yi === 2 && th('pct', 'Among peers', 'hidden sm:table-cell')}
                      {th('debt', 'Median debt', 'hidden md:table-cell')}
                      {th('net', 'Net price', 'hidden md:table-cell')}
                    </tr>
                  </thead>
                  <tbody>
                    {items.slice(page * PAGE, page * PAGE + PAGE).map((i) => (
                      <tr>
                        <td class="min-w-[16rem]">
                          <a class="row-link block font-medium" href={i.url}>
                            {i.field[0]}
                          </a>
                          <div class="text-xs text-ink-3">
                            {i.school[0]}, {i.school[1]}, {control(i.school[2])}
                          </div>
                        </td>
                        <td data-num class="font-semibold tnum">
                          {money(i.e)}
                        </td>
                        {yi === 2 && (
                          <td data-num class="hidden sm:table-cell">
                            {i.pct != null ? <Percentile value={i.pct} /> : <span class="text-ink-3">-</span>}
                          </td>
                        )}
                        <td data-num class="hidden tnum text-ink-2 md:table-cell">
                          {i.debt != null ? money(i.debt) : '-'}
                        </td>
                        <td data-num class="hidden tnum text-ink-2 md:table-cell">
                          {i.net != null ? money(i.net) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <Pager page={page} size={PAGE} total={items.length} onPage={setPage} noun="programs" />
          </div>
        </>
      )}
    </div>
  );
}

function Scatter({ items, xKey, year }: { items: Item[]; xKey: 'debt' | 'net'; year: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hover, setHover] = useState<{ item: Item; x: number; y: number } | null>(null);
  const height = 360;
  const pad = { l: 56, r: 24, t: 12, b: 34 };

  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const pts = useMemo(() => items.filter((i) => i[xKey] != null), [items, xKey]);
  const geo = useMemo(() => {
    if (!pts.length) return null;
    const xs = pts.map((p) => p[xKey] as number);
    const ys = pts.map((p) => p.e as number);
    const xd = niceDomain(0, Math.max(...xs), 5);
    const yd = niceDomain(Math.min(...ys), Math.max(...ys), 5);
    return {
      x: linear(xd, [pad.l, width - pad.r]),
      y: linear(yd, [height - pad.b, pad.t]),
      xt: niceTicks(xd[0], xd[1], width < 500 ? 3 : 6),
      yt: niceTicks(yd[0], yd[1], 5),
    };
  }, [pts, width, xKey]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !geo) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    // Color by earnings for each dollar of debt (or price), ranked on the money scale: green
    // dots pay a lot for what they cost, red ones little. Drawn in ten bands, worst first.
    const value = (p: Item) => (p.e as number) / Math.max(p[xKey] as number, 1000);
    const byEarnings = [...pts].sort((a, b) => value(a) - value(b));
    const bands = 10;
    ctx.globalAlpha = pts.length > 5000 ? 0.45 : pts.length > 1000 ? 0.6 : 0.8;
    const r = pts.length > 5000 ? 1.7 : 2.6;
    for (let band = 0; band < bands; band++) {
      ctx.fillStyle = moneyColor(band / (bands - 1));
      ctx.beginPath();
      const from = Math.floor((band / bands) * byEarnings.length);
      const to = Math.floor(((band + 1) / bands) * byEarnings.length);
      for (const p of byEarnings.slice(from, to)) {
        const [px, py] = [geo.x(p[xKey] as number), geo.y(p.e as number)];
        ctx.moveTo(px + r, py);
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }, [pts, geo, width]);

  const onMove = (e: PointerEvent) => {
    if (!geo || !canvas.current) return;
    const rect = canvas.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let best: Item | null = null;
    let bd = 100;
    for (const p of pts) {
      const d = (geo.x(p[xKey] as number) - mx) ** 2 + (geo.y(p.e as number) - my) ** 2;
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    setHover(best ? { item: best, x: geo.x(best[xKey] as number), y: geo.y(best.e as number) } : null);
  };

  return (
    <div ref={box} class="relative" style={{ height: `${height}px` }}>
      {geo && (
        <svg class="absolute inset-0" width={width} height={height} aria-hidden="true">
          {geo.yt.map((t) => (
            <g>
              <line x1={pad.l} x2={width - pad.r} y1={geo.y(t)} y2={geo.y(t)} stroke="var(--line)" />
              <text x={pad.l - 8} y={geo.y(t) + 4} text-anchor="end" font-size="11" fill="var(--ink-3)">
                {money(t, true)}
              </text>
            </g>
          ))}
          {geo.xt.map((t) => (
            <text x={geo.x(t)} y={height - 12} text-anchor="middle" font-size="11" fill="var(--ink-3)">
              {money(t, true)}
            </text>
          ))}
          <text x={width - pad.r} y={height - 1} text-anchor="end" font-size="11" fill="var(--ink-2)">
            {xKey === 'debt' ? 'Median debt' : 'Average net price per year'}
          </text>
        </svg>
      )}
      <canvas
        ref={canvas}
        class="absolute inset-0 cursor-crosshair"
        style={{ width: `${width}px`, height: `${height}px` }}
        role="img"
        aria-label={`Scatter of ${pts.length} programs: median earnings ${yearsOut(year, true)} against ${xKey === 'debt' ? 'median debt' : 'net price'}. The table below lists the same programs.`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        onClick={() => hover && (window.location.href = hover.item.url)}
      />
      {hover && (
        <>
          <div
            class="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-surface bg-primary shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_15%,transparent)]"
            style={{ left: `${hover.x}px`, top: `${hover.y}px` }}
          />
          <div class="tip" style={{ position: 'absolute', left: `${Math.min(hover.x + 12, width - 240)}px`, top: `${Math.max(hover.y - 70, 0)}px` }}>
            <div style={{ fontWeight: 650 }}>{hover.item.field[0]}</div>
            <div class="text-ink-2">{hover.item.school[0]}</div>
            <div class="text-ink-2">
              {money(hover.item.e)} earnings, {money(hover.item[xKey])} {xKey === 'debt' ? 'debt' : 'net price'}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
