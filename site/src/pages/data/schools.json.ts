import type { APIRoute } from 'astro';
import { logoIds, schoolPath, schools } from '../../lib/data';
import type { SchoolRow } from '../../lib/rows';


export const GET: APIRoute = () => {
  const rows: SchoolRow[] = schools.map((s) => ({
    id: s.id,
    name: s.display,
    url: schoolPath(s),
    st: s.state,
    ctl: s.control,
    group: s.peerGroup,
    size: s.size,
    admit: s.admit,
    net: s.netPrice,
    e: s.earn,
    pct5: s.pct5,
    mix: s.mixPct,
    logo: logoIds.has(s.id),
    lat: s.lat,
    lon: s.lon,
  }));
  return new Response(JSON.stringify(rows), { headers: { 'Content-Type': 'application/json' } });
};
