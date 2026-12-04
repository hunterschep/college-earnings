import fs from 'node:fs';
import path from 'node:path';
import type { APIRoute, GetStaticPaths } from 'astro';
import { LOGO_DIR, logoIds } from '../../lib/data';

export const getStaticPaths = (() => [...logoIds].map((id) => ({ params: { id: String(id) } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) =>
  new Response(fs.readFileSync(path.join(LOGO_DIR, `${params.id}.png`)), { headers: { 'Content-Type': 'image/png' } });
