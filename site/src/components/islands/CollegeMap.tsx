// Every college in the contiguous U.S. as a dot on an Albers projection, sized by
// undergraduates and colored on the money scale by median earnings five years after
// graduating. Drawn on canvas; hover shows the college and a click opens it.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { moneyColor } from '../../lib/colors';
import { money } from '../../lib/format';
import type { SchoolRow } from '../../lib/rows';
import { SchoolLogo } from './ui';

const RAD = Math.PI / 180;
// Albers equal-area conic for the lower 48: parallels 29.5 and 45.5, centered on 96W.
const [P1, P2, LAT0, LON0] = [29.5 * RAD, 45.5 * RAD, 37.5 * RAD, -96 * RAD];
const N = (Math.sin(P1) + Math.sin(P2)) / 2;
const C = Math.cos(P1) ** 2 + 2 * N * Math.sin(P1);
const RHO0 = Math.sqrt(C - 2 * N * Math.sin(LAT0)) / N;
function albers(lon: number, lat: number): [number, number] {
  const rho = Math.sqrt(C - 2 * N * Math.sin(lat * RAD)) / N;
  const theta = N * (lon * RAD - LON0);
  return [rho * Math.sin(theta), RHO0 - rho * Math.cos(theta)];
}
const inLower48 = (s: SchoolRow) => s.lat != null && s.lon != null && s.lon > -125 && s.lon < -66 && s.lat > 24 && s.lat < 50;

interface Dot {
  s: SchoolRow;
  x: number;
  y: number;
  r: number;
  color: string;
}

export default function CollegeMap() {
  const [rows, setRows] = useState<SchoolRow[] | null>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<Dot | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const height = Math.round(width * 0.6); // matches the container's 5:3 aspect ratio

  useEffect(() => {
    fetch(`/data/schools.json?v=${__BUILD_ID__}`)
      .then((r) => (r.ok ? (r.json() as Promise<SchoolRow[]>) : Promise.reject(new Error(String(r.status)))))
      .then(setRows, () => setRows([]));
    if (!box.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const dots = useMemo<Dot[]>(() => {
    if (!rows || width === 0) return [];
    // Sorted by earnings, so higher earners draw on top and the index is the color rank.
    const list = rows.filter((s) => inLower48(s) && s.e[2] != null).sort((a, b) => (a.e[2] as number) - (b.e[2] as number));
    const pts = list.map((s) => albers(s.lon as number, s.lat as number));
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const pad = 12;
    const k = Math.min((width - pad * 2) / (x1 - x0), (height - pad * 2) / (y1 - y0));
    const ox = (width - (x1 - x0) * k) / 2;
    const oy = (height - (y1 - y0) * k) / 2;
    const scale = Math.max(0.7, width / 1100);
    return list
      .map((s, i) => ({
        s,
        x: ox + (pts[i][0] - x0) * k,
        y: height - (oy + (pts[i][1] - y0) * k),
        r: Math.min(7, 1.8 + Math.sqrt(s.size ?? 500) / 30) * scale,
        color: moneyColor(i / Math.max(1, list.length - 1)),
      }));
  }, [rows, width, height]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || dots.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = width * dpr;
    c.height = height * dpr;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);
    for (const d of dots) {
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = 'rgba(255,253,249,0.85)';
      ctx.stroke();
    }
  }, [dots, width, height]);

  const nearest = (e: MouseEvent): Dot | null => {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect) return null;
    const [mx, my] = [e.clientX - rect.left, e.clientY - rect.top];
    let best: Dot | null = null;
    let bestD = 14 ** 2;
    for (const d of dots) {
      const dist = (d.x - mx) ** 2 + (d.y - my) ** 2;
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  };

  return (
    <div ref={box} class="relative aspect-[5/3] w-full">
      {dots.length === 0 && <div class="absolute inset-0 animate-pulse rounded-lg bg-sunken" role="status" aria-label="Loading map" />}
      <canvas
        ref={canvas}
        class="absolute inset-0 cursor-pointer"
        style={{ width: `${width}px`, height: `${height}px` }}
        role="img"
        aria-label={`Map of ${dots.length} colleges in the contiguous U.S., colored by graduates' median earnings five years after graduating`}
        onPointerMove={(e) => setHover(nearest(e))}
        onPointerLeave={() => setHover(null)}
        onClick={(e) => {
          const d = nearest(e);
          if (d) window.location.href = d.s.url;
        }}
      />
      {hover && (
        <>
          <div
            class="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
            style={{ left: `${hover.x}px`, top: `${hover.y}px`, width: `${hover.r * 2 + 6}px`, height: `${hover.r * 2 + 6}px`, boxShadow: '0 0 0 2px var(--primary)' }}
          />
          <div
            class="tip flex items-center gap-2.5"
            style={{ position: 'absolute', left: `${Math.min(hover.x + 14, width - 270)}px`, top: `${Math.max(hover.y - 64, 4)}px` }}
          >
            <SchoolLogo id={hover.s.id} name={hover.s.name} logo={hover.s.logo} size="md" />
            <div>
              <div class="font-semibold">{hover.s.name}</div>
              <div class="text-ink-2">
                {money(hover.s.e[2])} median, {hover.s.st}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
