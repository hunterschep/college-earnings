import type { APIRoute } from 'astro';
import { fields, programs, schoolPath, schools } from '../../lib/data';

// Columnar dump of every program for the Explore page.
// fields: [name, slug, family, credential, id]
// rows: [schoolIndex, fieldIndex, e1, e4, e5, e7, pct5, debt, cohort5]
export const GET: APIRoute = () => {
  const schoolIndex = new Map(schools.map((s, i) => [s.id, i]));
  const fieldIndex = new Map(fields.map((f, i) => [f.id, i]));
  const body = {
    schools: schools.map((s) => [s.display, s.state, s.control, schoolPath(s), s.netPrice]),
    fields: fields.map((f) => [f.name, f.slug, f.family, f.cred, f.id]),
    rows: programs.filter((p) => fieldIndex.has(p.c)).map((p) => [schoolIndex.get(p.s), fieldIndex.get(p.c), ...p.e, p.p[2], p.debt, p.n[2]]),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};
