import type { APIRoute, GetStaticPaths } from 'astro';
import { logoIds, school, schoolPath, schoolPrograms, schools } from '../../../lib/data';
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
    sat: s.sat,
    tuitionIn: s.tuitionIn,
    tuitionOut: s.tuitionOut,
    completion: s.completion,
    logo: logoIds.has(s.id),
    // Closest matches by type, selectivity, size and earnings, for suggestions on the board.
    similar: s.similar.map((id) => {
      const o = school(id);
      return { id: o.id, name: o.display, sub: `${o.city}, ${o.state}`, url: schoolPath(o), logo: logoIds.has(o.id), earn: o.earn[2] };
    }),
    programs: schoolPrograms(s).map(toRow),
  };
  return new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
};
