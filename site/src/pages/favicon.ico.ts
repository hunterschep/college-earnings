import type { APIRoute } from 'astro';
import { markPng } from '../lib/icon-png';

// An ICO file can hold PNG images directly: a 6-byte header, one 16-byte entry per image, then the PNGs.
export const GET: APIRoute = async () => {
  const images = await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await markPng(size) })));
  const header = 6 + 16 * images.length;
  const total = header + images.reduce((n, i) => n + i.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    view.setUint8(e, size);
    view.setUint8(e + 1, size);
    view.setUint16(e + 4, 1, true);
    view.setUint16(e + 6, 32, true);
    view.setUint32(e + 8, png.length, true);
    view.setUint32(e + 12, offset, true);
    out.set(png, offset);
    offset += png.length;
  });
  return new Response(out, { headers: { 'Content-Type': 'image/x-icon' } });
};
