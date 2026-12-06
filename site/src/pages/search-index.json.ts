import type { APIRoute } from 'astro';
import type { SearchDoc } from '../components/islands/Search';
import { degreeLabel, fieldPath, fields, logoIds, pageSchools, schoolPath, statePath, states } from '../lib/data';
import { control, shortMajor, shortSchool } from '../lib/format';

/** The name in a college's web address, which is often what people type: umich, psu, bu. */
const domain = (url: string) => {
  try {
    return new URL(url).hostname.split('.').slice(-2)[0];
  } catch {
    return '';
  }
};

const initials = (name: string) => {
  const words = name.split(/[\s,/-]+/).filter((w) => w.length > 2 && !['and', 'the'].includes(w.toLowerCase()));
  return words.length > 1 ? words.map((w) => w[0]).join('') : '';
};

export const GET: APIRoute = () => {
  const docs: SearchDoc[] = [
    ...pageSchools.map((s) => ({
      id: `s${s.id}`,
      kind: 'school' as const,
      name: s.display,
      sub: [`${s.city}, ${s.state}`, control(s.control)].filter(Boolean).join(', '),
      alias: [...s.aliases, initials(s.name), shortSchool(s.name), s.url ? domain(s.url) : ''].join(' '),
      url: schoolPath(s),
      w: 1 + Math.log10((s.size ?? 100) + 10) / 4,
      v: s.earn[2],
      logo: logoIds.has(s.id),
    })),
    ...fields.map((f) => ({
      id: `f${f.id}`,
      kind: 'major' as const,
      name: degreeLabel(f, shortMajor(f.name)),
      sub: `${f.degree} degree, ${f.programs.toLocaleString('en-US')} programs`,
      // The official title stays searchable when the shown name is shorter.
      alias: [f.name, initials(f.name)].join(' '),
      url: fieldPath(f),
      w: (f.cred === 3 ? 1.2 : 1) + Math.log10(f.programs + 1) / 3,
      v: f.years[2].nat?.[1] ?? null,
      logo: false,
    })),
    ...states.map((s) => ({
      id: `st${s.code}`,
      kind: 'state' as const,
      name: s.name,
      sub: `${s.schools.length} schools`,
      alias: s.code,
      url: statePath(s.code),
      w: 1,
      v: null,
      logo: false,
    })),
  ];
  return new Response(JSON.stringify(docs), { headers: { 'Content-Type': 'application/json' } });
};
