// Sign-in through Cognito managed login (email code, Google or Microsoft; no passwords), with
// the authorization code flow and PKCE run here, on the server. Tokens live only in httpOnly
// cookies scoped to /api, so page scripts never see them; a plain "ce_user" cookie tells pages
// someone is signed in.

import { createHash, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import { config } from './config.js';
import { cookie, isSitePath, json, redirect, type Request, type Response } from './http.js';

const ID = '__Secure-ce_id';
const REFRESH = '__Secure-ce_rt';
const PENDING = '__Secure-ce_oauth';
const HINT = 'ce_user';
const HOUR = 3600;
const MONTH = 30 * 24 * HOUR;
const PROVIDERS: Record<string, string> = { google: 'Google', microsoft: 'Microsoft' };

export interface Claims {
  sub: string;
  email: string;
  'cognito:username': string;
  identities?: { providerName: string }[];
}

const b64url = (b: Buffer) => b.toString('base64url');
const redirectUri = () => `${config().site}/api/auth/callback`;

let keys: Map<string, KeyObject> | null = null;

async function signingKey(kid: string): Promise<KeyObject | undefined> {
  if (!keys?.has(kid)) {
    const { region, userPoolId } = config();
    const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/${userPoolId}/.well-known/jwks.json`);
    if (!res.ok) return undefined;
    const { keys: jwks } = (await res.json()) as { keys: (JsonWebKey & { kid: string })[] };
    keys = new Map(jwks.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
  }
  return keys.get(kid);
}

/** The claims of a valid, unexpired ID token from this user pool and app client, or null. */
export async function verifyIdToken(token: string): Promise<Claims | null> {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  try {
    const header = JSON.parse(Buffer.from(h, 'base64url').toString()) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const key = await signingKey(header.kid);
    if (!key || !verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'))) return null;
    const c = JSON.parse(Buffer.from(p, 'base64url').toString()) as Claims & { iss: string; aud: string; token_use: string; exp: number };
    const { region, userPoolId, clientId } = config();
    const valid =
      c.iss === `https://cognito-idp.${region}.amazonaws.com/${userPoolId}` &&
      c.aud === clientId &&
      c.token_use === 'id' &&
      c.exp * 1000 > Date.now() &&
      typeof c.sub === 'string' &&
      typeof c.email === 'string';
    return valid ? c : null;
  } catch {
    return null;
  }
}

interface Tokens {
  id_token: string;
  refresh_token?: string;
}

async function tokenRequest(params: Record<string, string>): Promise<Tokens | null> {
  const res = await fetch(`${config().authDomain}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: config().clientId, ...params }),
  });
  return res.ok ? ((await res.json()) as Tokens) : null;
}

const idCookie = (token: string) => cookie(ID, token, { path: '/api', maxAge: HOUR, httpOnly: true });

function sessionCookies(t: Tokens & { refresh_token: string }): string[] {
  return [
    idCookie(t.id_token),
    cookie(REFRESH, t.refresh_token, { path: '/api', maxAge: MONTH, httpOnly: true }),
    cookie(HINT, '1', { path: '/', maxAge: MONTH, httpOnly: false }),
  ];
}

export function clearSession(): string[] {
  return [
    cookie(ID, '', { path: '/api', maxAge: 0, httpOnly: true }),
    cookie(REFRESH, '', { path: '/api', maxAge: 0, httpOnly: true }),
    cookie(HINT, '', { path: '/', maxAge: 0, httpOnly: false }),
  ];
}

export interface Session {
  claims: Claims;
  /** Cookies to send back: a fresh ID token when the old one had expired. */
  cookies: string[];
}

/** The signed-in user, refreshing an expired ID token with the refresh token. */
export async function session(req: Request): Promise<Session | null> {
  const id = req.cookies[ID];
  const claims = id ? await verifyIdToken(id) : null;
  if (claims) return { claims, cookies: [] };
  const refresh = req.cookies[REFRESH];
  if (!refresh) return null;
  const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: refresh });
  const fresh = t ? await verifyIdToken(t.id_token) : null;
  return t && fresh ? { claims: fresh, cookies: [idCookie(t.id_token)] } : null;
}

export async function authConfig(): Promise<Response> {
  return json(200, { providers: config().providers });
}

/** GET /api/auth/login?provider=google|microsoft|email&next=/path: start sign-in. */
export async function login(req: Request): Promise<Response> {
  const next = isSitePath(req.query.next) ? req.query.next : '/account/';
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: config().clientId,
    redirect_uri: redirectUri(),
    scope: 'openid email profile',
    state,
    code_challenge: b64url(createHash('sha256').update(verifier).digest()),
    code_challenge_method: 'S256',
  });
  const provider = req.query.provider ?? '';
  if (provider === 'email') q.set('identity_provider', 'COGNITO');
  else if (PROVIDERS[provider] && config().providers.includes(provider)) q.set('identity_provider', PROVIDERS[provider]);
  const pending = cookie(PENDING, `${state}.${verifier}.${b64url(Buffer.from(next))}`, { path: '/api/auth', maxAge: 600, httpOnly: true });
  return redirect(`${config().authDomain}/oauth2/authorize?${q}`, [pending]);
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** GET /api/auth/callback: finish sign-in, set the session cookies and return to the page. */
export async function callback(req: Request, onSignIn: (c: Claims) => Promise<void>): Promise<Response> {
  const [state = '', verifier = '', nextB64 = ''] = (req.cookies[PENDING] ?? '').split('.');
  const clear = cookie(PENDING, '', { path: '/api/auth', maxAge: 0, httpOnly: true });
  const failed = redirect(`${config().site}/account/?error=sign-in`, [clear]);
  const decoded = Buffer.from(nextB64, 'base64url').toString();
  const next = isSitePath(decoded) ? decoded : '/account/';
  if (!state || !verifier || !req.query.code || !same(req.query.state ?? '', state)) return failed;
  const t = await tokenRequest({ grant_type: 'authorization_code', code: req.query.code, redirect_uri: redirectUri(), code_verifier: verifier });
  const claims = t ? await verifyIdToken(t.id_token) : null;
  if (!t?.refresh_token || !claims) return failed;
  await onSignIn(claims);
  return redirect(`${config().site}${next}`, [clear, ...sessionCookies({ ...t, refresh_token: t.refresh_token })]);
}

/** Revoke the refresh token so it can't be used again, even if it was copied. */
export async function revoke(req: Request): Promise<void> {
  const token = req.cookies[REFRESH];
  if (!token) return;
  await fetch(`${config().authDomain}/oauth2/revoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token, client_id: config().clientId }),
  }).catch(() => undefined);
}

/** POST /api/auth/logout: end the session here and at managed login. */
export async function logout(req: Request): Promise<Response> {
  await revoke(req);
  const q = new URLSearchParams({ client_id: config().clientId, logout_uri: `${config().site}/` });
  return json(200, { redirect: `${config().authDomain}/logout?${q}` }, clearSession());
}
