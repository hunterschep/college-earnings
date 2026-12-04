import type { APIRoute, GetStaticPaths } from 'astro';
import path from 'node:path';
import { LOGO_DIR, field, fields, logoIds, meta, ogPrograms, pageSchools, school } from '../../lib/data';
import { money, number, shortMajor, topShare } from '../../lib/format';
import { type Card, renderCard } from '../../lib/og';
import { TAGLINE } from '../../lib/site';

export const getStaticPaths = (() => {
  const paths: { params: { slug: string }; props: { card: Card } }[] = [
    {
      params: { slug: 'default' },
      props: {
        card: {
          title: TAGLINE,
          subtitle: `${number(meta.counts.programs)} programs at ${number(meta.counts.schools)} colleges`,
          value: number(meta.counts.programs),
          valueLabel: 'programs ranked against their peers',
        },
      },
    },
  ];
  for (const s of pageSchools) {
    const value = s.earn[2];
    paths.push({
      params: { slug: `schools/${s.id}` },
      props: {
        card: {
          title: s.display,
          subtitle: `${s.city}, ${s.state}`,
          value: value != null ? money(value) : undefined,
          valueLabel: value != null ? 'median earnings 5 years after graduating' : undefined,
          badge: s.rank5 != null && s.rank5Of != null ? `${topShare(s.rank5, s.rank5Of)} of colleges` : undefined,
          logo: logoIds.has(s.id) ? path.join(LOGO_DIR, `${s.id}.png`) : undefined,
        },
      },
    });
  }
  for (const p of ogPrograms) {
    const s = school(p.s);
    const f = field(p.c);
    const [rank, of] = [p.r[2], f.years[2].n];
    paths.push({
      params: { slug: `programs/${p.s}-${p.c}` },
      props: {
        card: {
          title: shortMajor(f.name),
          subtitle: `${f.cred === 3 ? '' : `${f.degree} degree at `}${s.display}`,
          value: money(p.e[2]),
          valueLabel: 'median earnings 5 years after graduating',
          badge: rank != null ? `${topShare(rank, of)} of ${number(of)} programs` : undefined,
          logo: logoIds.has(s.id) ? path.join(LOGO_DIR, `${s.id}.png`) : undefined,
        },
      },
    });
  }
  for (const f of fields) {
    const nat = f.years[2].nat?.[1] ?? null;
    paths.push({
      params: { slug: `majors/${f.id}` },
      props: {
        card: {
          title: f.name,
          subtitle: `${f.cred === 3 ? '' : `${f.degree} degree. `}${number(f.programs)} college programs ranked`,
          value: nat != null ? money(nat) : undefined,
          valueLabel: nat != null ? 'typical graduate, 5 years after graduating' : undefined,
        },
      },
    });
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const png = await renderCard((props as { card: Card }).card);
  return new Response(png, { headers: { 'Content-Type': 'image/png' } });
};
