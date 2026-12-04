// Share images (1200x630) rendered at build time with Satori and resvg.

import fs from 'node:fs';
import path from 'node:path';
import { renderAsync } from '@resvg/resvg-js';
import satori from 'satori';
import { BRAND, markSvg } from './brand';
import { SITE_NAME } from './site';

const fontFile = (weight: number) => path.resolve(process.cwd(), 'node_modules/@fontsource/geist/files', `geist-latin-${weight}-normal.woff`);
const fonts = ([400, 500, 600] as const).map((weight) => ({ name: 'Geist', weight, data: fs.readFileSync(fontFile(weight)) }));
const mark = `data:image/svg+xml;base64,${Buffer.from(markSvg()).toString('base64')}`;

type Node = {
  type: string;
  props: { style?: Record<string, unknown>; children?: Node | Node[] | string; src?: string; width?: number; height?: number };
};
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
  /** Path to a college logo PNG, shown beside the title. */
  logo?: string;
}

export async function renderCard(card: Card): Promise<Uint8Array<ArrayBuffer>> {
  const title = card.title.length > 52 ? `${card.title.slice(0, 50)}...` : card.title;
  const tree = h(
    'div',
    {
      width: 1200,
      height: 630,
      boxSizing: 'border-box',
      padding: '64px 72px',
      flexDirection: 'column',
      fontFamily: 'Geist',
      color: '#231f1c',
      backgroundColor: '#dde7f1',
      backgroundImage:
        'radial-gradient(circle at 12% 15%, #b9d3ee 0%, transparent 45%), radial-gradient(circle at 90% 10%, #a6c2e4 0%, transparent 40%), radial-gradient(circle at 80% 100%, #7a9cc6 0%, transparent 45%)',
    },
    [
      h('div', { alignItems: 'center', gap: 16 }, [
        { type: 'img', props: { src: mark, width: 48, height: 48 } },
        h('div', { fontSize: 30, fontWeight: 600, letterSpacing: -0.6 }, SITE_NAME),
      ]),
      h('div', { marginTop: 48, alignItems: 'center', gap: 28 }, [
        ...(card.logo
          ? [
              h(
                'div',
                {
                  width: 96,
                  height: 96,
                  flexShrink: 0,
                  borderRadius: 20,
                  backgroundColor: '#ffffff',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
                [{ type: 'img', props: { src: `data:image/png;base64,${fs.readFileSync(card.logo).toString('base64')}`, width: 72, height: 72 } }],
              ),
            ]
          : []),
        h('div', { fontSize: title.length > 30 ? 60 : 76, fontWeight: 600, lineHeight: 1.04, letterSpacing: -2.4 }, title),
      ]),
      h('div', { marginTop: 16, fontSize: 30, color: '#57534e' }, card.subtitle),
      h('div', { flexGrow: 1 }),
      h(
        'div',
        {
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          padding: '28px 32px',
          borderRadius: 20,
          backgroundColor: 'rgba(255,255,255,0.6)',
          border: '1px solid rgba(255,255,255,0.8)',
        },
        [
          h('div', { flexDirection: 'column' }, [
            h('div', { fontSize: 80, fontWeight: 600, lineHeight: 1, letterSpacing: -2.4, color: BRAND.navy }, card.value ?? ''),
            h('div', { marginTop: 10, fontSize: 26, color: '#57534e' }, card.valueLabel ?? ''),
          ]),
          card.badge
            ? h(
                'div',
                { backgroundColor: BRAND.navy, color: BRAND.paper, borderRadius: 12, padding: '12px 22px', fontSize: 30, fontWeight: 500 },
                card.badge,
              )
            : h('div', {}),
        ],
      ),
    ],
  );
  // Satori's element type comes from React; our plain objects have the same shape.
  const svg = await satori(tree as unknown as Parameters<typeof satori>[0], { width: 1200, height: 630, fonts });
  // renderAsync runs on libuv worker threads, so concurrent page builds render in parallel
  return new Uint8Array((await renderAsync(svg)).asPng());
}
