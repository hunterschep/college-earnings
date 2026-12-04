// Every college in the lower 48 as a dot over the UsBasemap, sized by undergraduates
// and colored on the money scale by median earnings five years after graduating.
// Drawn on canvas; hover shows the college and a click opens it.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { moneyColor } from '../../lib/colors';
import { MAP_HEIGHT, MAP_WIDTH, inLower48, project } from '../../lib/geo';
import { money } from '../../lib/format';
import type { SchoolRow } from '../../lib/rows';
import { SchoolLogo } from './ui';
import { loadJson } from '../../lib/load';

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
  const height = Math.round((width * MAP_HEIGHT) / MAP_WIDTH);

  useEffect(() => {
    // The map is decoration behind the home page copy: if it can't load, it stays empty.
    loadJson<SchoolRow[]>('/data/schools.json', 'Colleges').then(setRows, () => setRows([]));
    if (!box.current) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const dots = useMemo<Dot[]>(() => {
    if (!rows || width === 0) return [];
    // Sorted by earnings, so higher earners draw on top and the index is the color rank.
    const list = rows
      .filter((s) => s.lat != null && s.lon != null && inLower48(s.lon, s.lat) && s.e[2] != null)
      .sort((a, b) => (a.e[2] as number) - (b.e[2] as number));
    const k = width / MAP_WIDTH;
    const scale = Math.max(0.7, width / 1100);
    return list.map((s, i) => {
      const [x, y] = project(s.lon as number, s.lat as number);
      return {
        s,
        x: x * k,
        y: y * k,
        r: Math.min(7, 1.8 + Math.sqrt(s.size ?? 500) / 30) * scale,
        color: moneyColor(i / Math.max(1, list.length - 1)),
      };
    });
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
    <div ref={box} class="absolute inset-0">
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
            style={{
              left: `${hover.x}px`,
              top: `${hover.y}px`,
              width: `${hover.r * 2 + 6}px`,
              height: `${hover.r * 2 + 6}px`,
              boxShadow: '0 0 0 2px var(--primary)',
            }}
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
