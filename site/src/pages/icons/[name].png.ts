import type { APIRoute, GetStaticPaths } from 'astro';
import { markPng } from '../../lib/icon-png';

const ICONS = {
  'apple-touch-icon': { size: 180, maskable: false },
  'icon-192': { size: 192, maskable: false },
  'icon-512': { size: 512, maskable: false },
  'icon-maskable-512': { size: 512, maskable: true },
};

export const getStaticPaths = (() => Object.keys(ICONS).map((name) => ({ params: { name } }))) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ params }) => {
  const icon = ICONS[params.name as keyof typeof ICONS];
  return new Response(await markPng(icon.size, icon.maskable), { headers: { 'Content-Type': 'image/png' } });
};
