// Share images (1200x630) rendered at build time with Satori and resvg.

import fs from 'node:fs';
import path from 'node:path';
import { renderAsync } from '@resvg/resvg-js';
import satori from 'satori';
import { SITE_NAME } from './site';

const fontDir = (pkg: string) => path.resolve(process.cwd(), 'node_modules/@fontsource', pkg, 'files');
const fonts = [
  { name: 'Inter Tight', weight: 400 as const, data: fs.readFileSync(path.join(fontDir('inter-tight'), 'inter-tight-latin-400-normal.woff')) },
  { name: 'Inter Tight', weight: 700 as const, data: fs.readFileSync(path.join(fontDir('inter-tight'), 'inter-tight-latin-700-normal.woff')) },
  { name: 'Fraunces', weight: 600 as const, data: fs.readFileSync(path.join(fontDir('fraunces'), 'fraunces-latin-600-normal.woff')) },
];

type Node = { type: string; props: { style?: Record<string, unknown>; children?: Node | Node[] | string } };
const h = (type: string, style: Record<string, unknown>, children?: Node | Node[] | string): Node => ({
  type,
  props: { style: { display: 'flex', ...style }, children },
});

export interface Card {
  title: string;
  subtitle: string;
  value?: string;
  valueLabel?: string;
  badge?: string;
}

export async function renderCard(card: Card): Promise<Uint8Array<ArrayBuffer>> {
  const title = card.title.length > 48 ? `${card.title.slice(0, 46)}...` : card.title;
  const tree = h(
    'div',
    { width: 1200, height: 630, boxSizing: 'border-box', background: '#f2f5f1', padding: '60px 72px', flexDirection: 'column', fontFamily: 'Inter Tight', color: '#0f2a20' },
    [
      h('div', { alignItems: 'center', gap: 16 }, [
        h('div', { width: 44, height: 44, borderRadius: 11, background: '#0f3d2e', alignItems: 'center', justifyContent: 'center' }, [
          h('div', { width: 16, height: 16, borderRadius: 8, background: '#ffe066' }),
        ]),
        h('div', { fontFamily: 'Fraunces', fontSize: 30, color: '#0f3d2e' }, SITE_NAME),
      ]),
      h('div', { marginTop: 40, fontFamily: 'Fraunces', fontSize: title.length > 30 ? 56 : 72, lineHeight: 1.05, color: '#0f3d2e' }, title),
      h('div', { marginTop: 14, fontSize: 30, color: '#4b5d54' }, card.subtitle),
      h('div', { flexGrow: 1 }),
      h('div', { alignItems: 'flex-end', justifyContent: 'space-between' }, [
        h('div', { flexDirection: 'column' }, [
          h('div', { fontSize: 92, fontWeight: 700, lineHeight: 1 }, card.value ?? ''),
          h('div', { marginTop: 10, fontSize: 28, color: '#4b5d54' }, card.valueLabel ?? ''),
        ]),
        card.badge
          ? h('div', { background: '#ffe066', borderRadius: 10, padding: '12px 22px', fontSize: 32, fontWeight: 700 }, card.badge)
          : h('div', {}),
      ]),
    ],
  );
  // Satori's element type comes from React; our plain objects have the same shape.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts });
  // renderAsync runs on libuv worker threads, so concurrent page builds render in parallel
  return new Uint8Array((await renderAsync(svg)).asPng());
}
