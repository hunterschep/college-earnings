import type { APIRoute, GetStaticPaths } from 'astro';
import { schoolPath, schoolPrograms, schools, school } from '../../../lib/data';
import { toRow } from '../../../lib/rows';

export const getStaticPaths = (() => schools.map((s) => ({ params: { id: String(s.id) } }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ params }) => {
  const s = school(Number(params.id));
  const body = {
    id: s.id,
    name: s.display,
    city: s.city,
    state: s.state,
    control: s.control,
    url: schoolPath(s),
    earn: s.earn,
    netPrice: s.netPrice,
    netByIncome: s.netByIncome,
    debt: s.debt,
    admit: s.admit,
    completion: s.completion,
    size: s.size,
    pct5: s.pct5,
    programs: schoolPrograms(s).map(toRow),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};
