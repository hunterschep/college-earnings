import type { APIRoute, GetStaticPaths } from 'astro';
import { field, fields, programsByField } from '../../../lib/data';
import { toRow } from '../../../lib/rows';

export const getStaticPaths = (() => fields.map((f) => ({ params: { id: f.id } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const f = field(params.id as string);
  const rows = (programsByField.get(f.id) ?? []).map(toRow);
  return new Response(JSON.stringify({ id: f.id, name: f.name, years: f.years, rows }), {
    headers: { 'Content-Type': 'application/json' },
  });
};
