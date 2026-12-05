import type { APIRoute } from 'astro';
import { states } from '../../lib/data';

// State codes and names for the profile form's home state picker.
export const GET: APIRoute = () =>
  new Response(JSON.stringify(states.map((s) => [s.code, s.name])), { headers: { 'Content-Type': 'application/json' } });
