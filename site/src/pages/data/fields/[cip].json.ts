import type { APIRoute, GetStaticPaths } from 'astro';
import { field, fields, programsByField } from '../../../lib/data';
import { toRow } from '../../../lib/rows';

export const getStaticPaths = (() => fields.map((f) => ({ params: { cip: f.cip } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const f = field(params.cip as string);
  const rows = (programsByField.get(f.cip) ?? []).map(toRow);
  return new Response(JSON.stringify({ cip: f.cip, name: f.name, years: f.years, rows }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
