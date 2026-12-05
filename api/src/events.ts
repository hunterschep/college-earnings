// POST /api/events: anonymous analytics. Events carry a per-tab session id, the page path and a
// few properties; the server adds the time, country and device class from CloudFront and never
// stores IP addresses or user agents. Visitors where consent law requires opt-in (EU, EEA, UK,
// Switzerland) are only counted when they have agreed.

import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from './config.js';
import { empty, type Request, type Response } from './http.js';
import { eventBatch } from './validate.js';

const s3 = new S3Client({});

// prettier-ignore
const OPT_IN = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL',
  'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH']);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor/i;
export const MAX_BODY = 16_384;

function device(h: Request['headers']): string {
  if (h['cloudfront-is-tablet-viewer'] === 'true') return 'tablet';
  if (h['cloudfront-is-mobile-viewer'] === 'true') return 'mobile';
  return 'desktop';
}

export async function collect(req: Request): Promise<Response> {
  if (req.body.length > MAX_BODY) return empty(413);
  if (BOT.test(req.headers['user-agent'] ?? '')) return empty(204);
  const batch = eventBatch(req.body);
  if (!batch) return empty(400);
  const country = req.headers['cloudfront-viewer-country'] ?? '';
  if (OPT_IN.has(country) && batch.consent !== 'granted') return empty(204);
  const ts = new Date().toISOString();
  const base = { ts, sid: batch.sid, ref: batch.ref, country, device: device(req.headers) };
  const rows = batch.events.map((e) =>
    JSON.stringify({ ...base, client_ts: Math.round(e.t), event: e.n, path: e.p, props: JSON.stringify(e.props) }),
  );
  // One gzipped JSON-lines file per batch, in the day folder Athena's table projects.
  const Key = `events/dt=${ts.slice(0, 10)}/${ts.slice(11, 13)}-${randomUUID()}.json.gz`;
  await s3.send(new PutObjectCommand({ Bucket: config().bucket, Key, Body: gzipSync(`${rows.join('\n')}\n`), ContentType: 'application/x-ndjson' }));
  return empty(204);
}
