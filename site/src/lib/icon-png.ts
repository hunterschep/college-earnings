// PNG renders of the brand mark for favicons, app icons and the web manifest.

import { renderAsync } from '@resvg/resvg-js';
import { markSvg } from './brand';

export async function markPng(size: number, maskable = false): Promise<Uint8Array<ArrayBuffer>> {
  const svg = markSvg({ maskable });
  const png = await renderAsync(svg, { fitTo: { mode: 'width', value: size } });
  return new Uint8Array(png.asPng());
}
