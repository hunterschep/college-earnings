// Embeddable card: one program's earnings and where it ranks. Reads ?p=<schoolId>:<fieldId>.

import { useEffect, useState } from 'preact/hooks';
import { money, number, topShare } from '../../lib/format';
import type { ProgramRow } from '../../lib/rows';
import FieldStrip, { loadField } from './FieldStrip';

export default function EmbedCard({ siteName }: { siteName: string }) {
  const [state, setState] = useState<{ row: ProgramRow; fieldId: string; n: number; field: string } | { error: string } | null>(null);

  useEffect(() => {
    const [school, fieldId] = (new URLSearchParams(window.location.search).get('p') ?? '').split(':');
    if (!school || !fieldId) {
      setState({ error: 'This embed link is missing a program. Copy the embed code again from the program page.' });
      return;
    }
    loadField(fieldId).then(
      (d) => {
        const row = d.rows.find((r) => r.s === Number(school));
        const n = d.rows.filter((r) => r.e[2] != null).length;
        setState(row ? { row, fieldId, n, field: d.name } : { error: 'This program no longer reports earnings.' });
      },
      () => setState({ error: 'This program could not be found.' }),
    );
  }, []);

  if (!state) return <p class="p-6 text-sm text-ink-2">Loading...</p>;
  if ('error' in state) return <p class="p-6 text-sm text-ink-2">{state.error}</p>;
  const { row, fieldId, n, field } = state;
  return (
    <div class="p-4 sm:p-5">
      <p class="text-sm text-ink-2">
        {field} at {row.name}
      </p>
      <p class="text-4xl font-semibold tracking-tight">{money(row.e[2])}</p>
      <p class="text-sm text-ink-2">
        median earnings 5 years after graduating
        {row.r[2] != null && `, ${topShare(row.r[2], n)} of ${number(n)} programs`}
      </p>
      <div class="mt-3">
        <FieldStrip fieldId={fieldId} highlight={row.s} showYears={false} height={150} />
      </div>
      <a class="text-xs link text-ink-2" href={row.url} target="_blank" rel="noopener">
        Source: {siteName}, from College Scorecard data
      </a>
    </div>
  );
}
