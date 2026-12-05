// Sign-in with no passwords. Email: the site asks for an address, Cognito emails a one-time code
// and the site sends it back here (new addresses get an account on the way). Google and
// Microsoft: Cognito managed login runs the authorization code flow with PKCE, finished here, on
// the server. Tokens live only in httpOnly cookies scoped to /api, so page scripts never see
// them; a plain "ce_user" cookie tells pages someone is signed in.

import {
  AdminDeleteUserCommand,
  CodeMismatchException,
  CognitoIdentityProviderClient,
  ConfirmSignUpCommand,
  ExpiredCodeException,
  GetTokensFromRefreshTokenCommand,
  InitiateAuthCommand,
  NotAuthorizedException,
  RespondToAuthChallengeCommand,
  RevokeTokenCommand,
  SignUpCommand,
  UsernameExistsException,
  UserNotConfirmedException,
  type AuthenticationResultType,
} from '@aws-sdk/client-cognito-identity-provider';
import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify, type JsonWebKey, type KeyObject } from 'node:crypto';
import { config } from './config.js';
import { cookie, isSitePath, json, redirect, type Request, type Response } from './http.js';
import { codeRequest, codeVerify, type Pending } from './validate.js';

export const cognito = new CognitoIdentityProviderClient({});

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

const idCookie = (token: string) => cookie(ID, token, { path: '/api', maxAge: HOUR, httpOnly: true });

function sessionCookies(idToken: string, refreshToken: string): string[] {
  return [
    idCookie(idToken),
    cookie(REFRESH, refreshToken, { path: '/api', maxAge: MONTH, httpOnly: true }),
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
  const { clientId, clientSecret } = config();
  const res = await cognito
    .send(new GetTokensFromRefreshTokenCommand({ ClientId: clientId, ClientSecret: clientSecret, RefreshToken: refresh }))
    .catch((err: unknown) => {
      if (err instanceof NotAuthorizedException) return null; // revoked or expired
      throw err;
    });
  const token = res?.AuthenticationResult?.IdToken;
  const fresh = token ? await verifyIdToken(token) : null;
  return token && fresh ? { claims: fresh, cookies: [idCookie(token)] } : null;
}

// ---------- Email: one-time codes ----------

/** Cognito's proof that a call comes from this app client, which has a secret. */
const secretHash = (username: string) =>
  createHmac('sha256', config().clientSecret)
    .update(username + config().clientId)
    .digest('base64');

const encode = (p: Pending) => b64url(Buffer.from(JSON.stringify(p)));

async function signUp(email: string): Promise<Pending> {
  const { clientId } = config();
  const res = await cognito.send(
    new SignUpCommand({
      ClientId: clientId,
      SecretHash: secretHash(email),
      Username: email,
      UserAttributes: [{ Name: 'email', Value: email }],
      // The user pool's sign-up check only lets through sign-ups that carry this.
      ClientMetadata: { source: 'site' },
    }),
  );
  return { flow: 'new', email, session: res.Session ?? '' };
}

/**
 * POST /api/auth/email {email}: email a one-time code. The reply is the same whether or not the
 * address has an account, and carries an opaque token the page sends back with the code.
 */
export async function emailCode(req: Request): Promise<Response> {
  const email = codeRequest(req.body);
  if (!email) return json(400, { error: 'Enter a valid email address.' });
  const { clientId, userPoolId } = config();
  let pending: Pending;
  try {
    pending = await signUp(email);
  } catch (err) {
    if (!(err instanceof UsernameExistsException)) throw err;
    try {
      const res = await cognito.send(
        new InitiateAuthCommand({
          AuthFlow: 'USER_AUTH',
          ClientId: clientId,
          AuthParameters: { USERNAME: email, SECRET_HASH: secretHash(email), PREFERRED_CHALLENGE: 'EMAIL_OTP' },
        }),
      );
      pending = { flow: 'existing', email, session: res.Session ?? '' };
    } catch (err2) {
      if (!(err2 instanceof UserNotConfirmedException)) throw err2;
      // An earlier sign-up was never finished, so the account is empty: start it again.
      await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: email }));
      pending = await signUp(email);
    }
  }
  return json(200, { pending: encode(pending) });
}

/** POST /api/auth/code {pending, code}: check the emailed code and start the session. */
export async function verifyCode(req: Request, onSignIn: (c: Claims) => Promise<void>): Promise<Response> {
  const input = codeVerify(req.body);
  if (!input) return json(400, { error: 'Enter the code from the email.' });
  const { email, session, flow } = input.pending;
  const { clientId } = config();
  const hash = secretHash(email);
  let result: AuthenticationResultType | undefined;
  try {
    if (flow === 'new') {
      const confirmed = await cognito.send(
        new ConfirmSignUpCommand({ ClientId: clientId, SecretHash: hash, Username: email, ConfirmationCode: input.code, Session: session }),
      );
      // The confirmed code also counts as the sign-in, so no second email.
      const res = await cognito.send(
        new InitiateAuthCommand({
          AuthFlow: 'USER_AUTH',
          ClientId: clientId,
          Session: confirmed.Session,
          AuthParameters: { USERNAME: email, SECRET_HASH: hash },
        }),
      );
      result = res.AuthenticationResult;
    } else {
      const res = await cognito.send(
        new RespondToAuthChallengeCommand({
          ClientId: clientId,
          ChallengeName: 'EMAIL_OTP',
          Session: session,
          ChallengeResponses: { USERNAME: email, EMAIL_OTP_CODE: input.code, SECRET_HASH: hash },
        }),
      );
      // A wrong code comes back as the same challenge with a new session to retry with.
      if (!res.AuthenticationResult && res.Session) {
        return json(400, {
          error: "That code isn't right. Check the email and try again.",
          pending: encode({ ...input.pending, session: res.Session }),
        });
      }
      result = res.AuthenticationResult;
    }
  } catch (err) {
    if (err instanceof CodeMismatchException) return json(400, { error: "That code isn't right. Check the email and try again." });
    if (err instanceof ExpiredCodeException || err instanceof NotAuthorizedException) {
      return json(400, { error: 'That code has expired. Send a new one.', expired: true });
    }
    throw err;
  }
  const claims = result?.IdToken ? await verifyIdToken(result.IdToken) : null;
  if (!result?.IdToken || !result.RefreshToken || !claims) return json(400, { error: "We couldn't sign you in. Send a new code.", expired: true });
  await onSignIn(claims);
  return json(200, {}, sessionCookies(result.IdToken, result.RefreshToken));
}

// ---------- Google and Microsoft: managed login with PKCE ----------

export async function authConfig(): Promise<Response> {
  return json(200, { providers: config().providers });
}

/** GET /api/auth/login?provider=google|microsoft&next=/path: start sign-in with a provider. */
export async function login(req: Request): Promise<Response> {
  const provider = req.query.provider ?? '';
  if (!PROVIDERS[provider] || !config().providers.includes(provider)) return redirect(`${config().site}/account/?error=sign-in`);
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
    identity_provider: PROVIDERS[provider],
  });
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
  const { authDomain, clientId, clientSecret } = config();
  const res = await fetch(`${authDomain}/oauth2/token`, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code: req.query.code,
      redirect_uri: redirectUri(),
      code_verifier: verifier,
    }),
  });
  const t = res.ok ? ((await res.json()) as { id_token: string; refresh_token?: string }) : null;
  const claims = t ? await verifyIdToken(t.id_token) : null;
  if (!t?.refresh_token || !claims) return failed;
  await onSignIn(claims);
  return redirect(`${config().site}${next}`, [clear, ...sessionCookies(t.id_token, t.refresh_token)]);
}

/** Revoke the refresh token so it can't be used again, even if it was copied. */
export async function revoke(req: Request): Promise<void> {
  const token = req.cookies[REFRESH];
  if (!token) return;
  const { clientId, clientSecret } = config();
  await cognito.send(new RevokeTokenCommand({ Token: token, ClientId: clientId, ClientSecret: clientSecret })).catch((err: unknown) => {
    console.warn('revoke failed', err);
  });
}

/** POST /api/auth/logout: end the session here and at managed login. */
export async function logout(req: Request): Promise<Response> {
  await revoke(req);
  const q = new URLSearchParams({ client_id: config().clientId, logout_uri: `${config().site}/` });
  return json(200, { redirect: `${config().authDomain}/logout?${q}` }, clearSession());
}
