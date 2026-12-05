// Authorized ad sellers (IAB ads.txt). Lists the AdSense account when ads are configured.
import type { APIRoute } from 'astro';

export const GET: APIRoute = () => {
  const client = import.meta.env.PUBLIC_ADSENSE_CLIENT?.replace(/^ca-/, '');
  const body = client ? `google.com, ${client}, DIRECT, f08c47fec0942fa0\n` : '# No ad sellers are authorized yet.\n';
  return new Response(body, { headers: { 'content-type': 'text/plain' } });
};
