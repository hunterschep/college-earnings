import { generateKeyPairSync, sign } from 'node:crypto';
import {
  CodeMismatchException,
  CognitoIdentityProviderClient,
  ConfirmSignUpCommand,
  InitiateAuthCommand,
  SignUpCommand,
  UsernameExistsException,
} from '@aws-sdk/client-cognito-identity-provider';
import { gunzipSync } from 'node:zlib';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LambdaEvent } from '../src/http.js';

const SITE = 'https://site.example';
const POOL = 'us-east-1_TEST';
const CLIENT = 'client123';
const AUTH = 'https://login.example';
Object.assign(process.env, {
  SITE_URL: SITE,
  ORIGIN_SECRET: 'secret',
  TABLE: 'users',
  BUCKET: 'analytics',
  AWS_REGION: 'us-east-1',
  USER_POOL_ID: POOL,
  CLIENT_ID: CLIENT,
  CLIENT_SECRET: 'client-secret',
  AUTH_DOMAIN: AUTH,
  PROVIDERS: 'google',
});
const { handler } = await import('../src/handler.js');
const { eventBatch, savedItems, prefs, compareSets } = await import('../src/validate.js');

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };
const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
function idToken(claims: Record<string, unknown> = {}) {
  const head = b64({ alg: 'RS256', kid: 'k1' });
  const body = b64({
    sub: 'user-1',
    email: 'a@b.example',
    'cognito:username': 'user-1',
    iss: `https://cognito-idp.us-east-1.amazonaws.com/${POOL}`,
    aud: CLIENT,
    token_use: 'id',
    exp: Math.floor(Date.now() / 1000) + 600,
    ...claims,
  });
  return `${head}.${body}.${sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url')}`;
}

/** fetch stub: the user pool's keys, plus whatever the token endpoint should answer. */
function stubFetch(token?: object) {
  const calls: { url: string; body: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: URLSearchParams }) => {
      calls.push({ url, body: String(init?.body ?? '') });
      if (url.endsWith('jwks.json')) return new Response(JSON.stringify({ keys: [jwk] }));
      if (url.endsWith('/oauth2/token')) return token ? new Response(JSON.stringify(token)) : new Response('{}', { status: 400 });
      return new Response('{}');
    }),
  );
  return calls;
}

function event(method: string, path: string, opts: Partial<LambdaEvent> & { origin?: string; secret?: string } = {}): LambdaEvent {
  return {
    rawPath: path,
    requestContext: { http: { method } },
    headers: { 'x-origin-verify': opts.secret ?? 'secret', origin: opts.origin ?? SITE, ...opts.headers },
    cookies: opts.cookies,
    queryStringParameters: opts.queryStringParameters,
    body: opts.body,
  };
}

const batch = (over: object = {}) =>
  JSON.stringify({ sid: 'abcdef123456', consent: 'unset', ref: 'google.com', events: [{ n: 'page_view', p: '/', t: 1 }], ...over });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('validation', () => {
  it('accepts well-formed input and rejects the rest', () => {
    const item = { key: 'school:1', kind: 'school', name: 'A', sub: 'B', url: '/schools/a-1/' };
    expect(savedItems([item])).toEqual([item]);
    expect(savedItems([{ ...item, url: 'https://evil.example/' }])).toBeNull();
    expect(savedItems([{ ...item, url: '//evil.example/' }])).toBeNull();
    expect(savedItems(Array(51).fill(item))).toBeNull();
    expect(prefs({ income: 2, state: 'MA', alerts: true })).toEqual({ income: 2, state: 'MA', alerts: true });
    expect(prefs({ income: 9 })).toBeNull();
    expect(prefs({ major: { id: '1107', name: 'Computer Science' }, sat: 1450 })).toEqual({
      major: { id: '1107', name: 'Computer Science' },
      sat: 1450,
    });
    expect(prefs({ major: null, sat: null })).toEqual({ major: null, sat: null });
    expect(prefs({ major: { id: 'cs', name: 'x' } })).toBeNull();
    expect(prefs({ sat: 1700 })).toBeNull();
    expect(prefs({ state: 'Massachusetts' })).toBeNull();
    expect(compareSets([{ name: ' Finalists ', ids: [1, 2] }])).toEqual([{ name: 'Finalists', ids: [1, 2] }]);
    expect(compareSets([{ name: 'x', ids: [1, 2, 3, 4, 5] }])).toBeNull();
    expect(eventBatch(batch())?.events[0].n).toBe('page_view');
    expect(eventBatch(batch({ events: [{ n: 'drop_tables', p: '/', t: 1 }] }))).toBeNull();
    expect(eventBatch(batch({ events: [{ n: 'page_view', p: 'https://x.example/', t: 1 }] }))).toBeNull();
    expect(eventBatch('not json')).toBeNull();
  });
});

describe('request guards', () => {
  it('rejects calls that bypass CloudFront or come from other sites', async () => {
    expect((await handler(event('GET', '/api/auth/config', { secret: 'wrong' }))).statusCode).toBe(403);
    expect((await handler(event('POST', '/api/events', { origin: 'https://evil.example', body: batch() }))).statusCode).toBe(403);
    expect((await handler(event('GET', '/api/nope'))).statusCode).toBe(404);
  });
});

describe('analytics events', () => {
  it('forwards valid events without IP or user agent', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    const res = await handler(
      event('POST', '/api/events', { body: batch(), headers: { 'cloudfront-viewer-country': 'US', 'user-agent': 'Mozilla/5.0' } }),
    );
    expect(res.statusCode).toBe(204);
    const input = (send.mock.calls[0][0] as unknown as { input: { Bucket: string; Key: string; Body: Buffer } }).input;
    expect(input.Bucket).toBe('analytics');
    expect(input.Key).toMatch(/^events\/dt=\d{4}-\d{2}-\d{2}\/\d{2}-[0-9a-f-]{36}\.json\.gz$/);
    const row = JSON.parse(gunzipSync(input.Body).toString().trim());
    expect(row).toMatchObject({ event: 'page_view', path: '/', country: 'US', device: 'desktop', sid: 'abcdef123456', ref: 'google.com' });
    expect(Object.keys(row)).not.toContain('ip');
  });
  it('drops events from opt-in countries without consent, and from bots', async () => {
    const send = vi.spyOn(S3Client.prototype, 'send').mockResolvedValue({} as never);
    await handler(event('POST', '/api/events', { body: batch(), headers: { 'cloudfront-viewer-country': 'DE' } }));
    await handler(event('POST', '/api/events', { body: batch(), headers: { 'user-agent': 'Googlebot/2.1' } }));
    expect(send).not.toHaveBeenCalled();
    await handler(event('POST', '/api/events', { body: batch({ consent: 'granted' }), headers: { 'cloudfront-viewer-country': 'DE' } }));
    expect(send).toHaveBeenCalledOnce();
    expect((await handler(event('POST', '/api/events', { body: 'x'.repeat(20000) }))).statusCode).toBe(413);
  });
});

describe('sign-in', () => {
  beforeAll(() => stubFetch());

  it('starts the code flow with PKCE and remembers where to return', async () => {
    const res = await handler(event('GET', '/api/auth/login', { queryStringParameters: { provider: 'google', next: '/compare/' } }));
    expect(res.statusCode).toBe(302);
    const url = new URL(res.headers!.location);
    expect(url.origin + url.pathname).toBe(`${AUTH}/oauth2/authorize`);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('identity_provider')).toBe('Google');
    expect(res.cookies![0]).toMatch(/^__Secure-ce_oauth=.+; Path=\/api\/auth; Max-Age=600; Secure; SameSite=Lax; HttpOnly$/);
  });

  it('never redirects off the site after sign-in, and only starts configured providers', async () => {
    const res = await handler(event('GET', '/api/auth/login', { queryStringParameters: { provider: 'google', next: '//evil.example/' } }));
    const pending = res.cookies![0].split(';')[0].split('=')[1];
    expect(Buffer.from(pending.split('.')[2], 'base64url').toString()).toBe('/account/');
    for (const provider of ['microsoft', 'email', '']) {
      const other = await handler(event('GET', '/api/auth/login', { queryStringParameters: { provider } }));
      expect(other.headers!.location).toBe(`${SITE}/account/?error=sign-in`);
    }
  });

  it('completes sign-in, sets httpOnly session cookies and records the user', async () => {
    const start = await handler(event('GET', '/api/auth/login', { queryStringParameters: { provider: 'google', next: '/compare/' } }));
    const pending = start.cookies![0].split(';')[0];
    const state = new URL(start.headers!.location).searchParams.get('state')!;
    const calls = stubFetch({ id_token: idToken(), refresh_token: 'refresh-1' });
    const put = vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({} as never);
    const res = await handler(event('GET', '/api/auth/callback', { cookies: [pending], queryStringParameters: { code: 'c1', state } }));
    expect(res.headers!.location).toBe(`${SITE}/compare/`);
    expect(res.cookies!.some((c) => c.startsWith('__Secure-ce_id=') && c.includes('HttpOnly') && c.includes('Path=/api'))).toBe(true);
    expect(res.cookies!.some((c) => c.startsWith('__Secure-ce_rt=refresh-1') && c.includes('HttpOnly'))).toBe(true);
    expect(res.cookies!.some((c) => c.startsWith('ce_user=1') && !c.includes('HttpOnly'))).toBe(true);
    expect(calls.find((c) => c.url.endsWith('/oauth2/token'))!.body).toContain('code_verifier=');
    expect(put).toHaveBeenCalledOnce();
  });

  it('refuses a callback whose state does not match', async () => {
    const start = await handler(event('GET', '/api/auth/login', { queryStringParameters: { provider: 'google' } }));
    const res = await handler(
      event('GET', '/api/auth/callback', { cookies: [start.cookies![0].split(';')[0]], queryStringParameters: { code: 'c', state: 'forged' } }),
    );
    expect(res.headers!.location).toBe(`${SITE}/account/?error=sign-in`);
  });
});

describe('email codes', () => {
  const SESSION = 's'.repeat(40);
  const meta = { $metadata: {}, message: 'x' };
  const pendingOf = (res: { body?: string }) => JSON.parse(Buffer.from(JSON.parse(res.body!).pending, 'base64url').toString());
  const post = (path: string, body: object) => handler(event('POST', path, { body: JSON.stringify(body) }));

  it('signs up a new address without a password, only through the site', async () => {
    const send = vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockResolvedValue({ Session: SESSION } as never);
    const res = await post('/api/auth/email', { email: ' New@Example.com ' });
    expect(res.statusCode).toBe(200);
    expect(pendingOf(res)).toEqual({ flow: 'new', email: 'new@example.com', session: SESSION });
    const input = (send.mock.calls[0][0] as SignUpCommand).input;
    expect(input).toMatchObject({ Username: 'new@example.com', ClientMetadata: { source: 'site' } });
    expect(input.SecretHash).toBeTruthy();
    expect(input).not.toHaveProperty('Password');
    expect((await post('/api/auth/email', { email: 'not-an-email' })).statusCode).toBe(400);
  });

  it('emails a sign-in code to an existing address', async () => {
    const send = vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockImplementation((async (cmd: unknown) => {
      if (cmd instanceof SignUpCommand) throw new UsernameExistsException(meta);
      return { ChallengeName: 'EMAIL_OTP', Session: SESSION };
    }) as never);
    const res = await post('/api/auth/email', { email: 'a@b.example' });
    expect(pendingOf(res).flow).toBe('existing');
    expect((send.mock.calls[1][0] as InitiateAuthCommand).input.AuthParameters).toMatchObject({
      USERNAME: 'a@b.example',
      PREFERRED_CHALLENGE: 'EMAIL_OTP',
    });
  });

  it('confirms a new account with one code and starts the session', async () => {
    stubFetch();
    const db = vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({} as never);
    const send = vi
      .spyOn(CognitoIdentityProviderClient.prototype, 'send')
      .mockImplementation((async (cmd: unknown) =>
        cmd instanceof ConfirmSignUpCommand
          ? { Session: SESSION }
          : { AuthenticationResult: { IdToken: idToken(), RefreshToken: 'refresh-2' } }) as never);
    const pending = Buffer.from(JSON.stringify({ flow: 'new', email: 'a@b.example', session: SESSION })).toString('base64url');
    const res = await post('/api/auth/code', { pending, code: '123456' });
    expect(res.statusCode).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
    expect(res.cookies!.some((c) => c.startsWith('__Secure-ce_rt=refresh-2') && c.includes('HttpOnly'))).toBe(true);
    expect(db).toHaveBeenCalledOnce();
  });

  it('rejects wrong codes and malformed state', async () => {
    vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockRejectedValue(new CodeMismatchException(meta));
    const pending = Buffer.from(JSON.stringify({ flow: 'new', email: 'a@b.example', session: SESSION })).toString('base64url');
    const wrong = await post('/api/auth/code', { pending, code: '000000' });
    expect(wrong.statusCode).toBe(400);
    expect(wrong.cookies ?? []).toHaveLength(0);
    expect((await post('/api/auth/code', { pending: 'garbage', code: '123456' })).statusCode).toBe(400);
    expect((await post('/api/auth/code', { pending, code: 'abc' })).statusCode).toBe(400);
  });
});

describe('account', () => {
  const profile = { id: 'user-1', email: 'a@b.example', createdAt: '2026-01-01', saved: [], prefs: { income: 2 }, compares: [] };

  it('answers 401 without a valid session', async () => {
    stubFetch();
    expect((await handler(event('GET', '/api/me'))).statusCode).toBe(401);
    expect((await handler(event('GET', '/api/me', { cookies: [`__Secure-ce_id=${idToken({ aud: 'other' })}`] }))).statusCode).toBe(401);
    expect((await handler(event('GET', '/api/me', { cookies: [`__Secure-ce_id=${idToken({ exp: 1 })}`] }))).statusCode).toBe(401);
  });

  it('returns the profile for a signed-in user', async () => {
    stubFetch();
    vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({ Item: profile } as never);
    const res = await handler(event('GET', '/api/me', { cookies: [`__Secure-ce_id=${idToken()}`] }));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body!)).toMatchObject({ email: 'a@b.example', prefs: { income: 2 }, signInWith: ['email'] });
  });

  it('refreshes an expired session with the refresh token', async () => {
    stubFetch();
    vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockResolvedValue({ AuthenticationResult: { IdToken: idToken() } } as never);
    vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({ Item: profile } as never);
    const res = await handler(event('GET', '/api/me', { cookies: ['__Secure-ce_rt=refresh-1'] }));
    expect(res.statusCode).toBe(200);
    expect(res.cookies!.some((c) => c.startsWith('__Secure-ce_id='))).toBe(true);
  });

  it('validates writes and deletes the account everywhere', async () => {
    stubFetch();
    const db = vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({} as never);
    const cognito = vi.spyOn(CognitoIdentityProviderClient.prototype, 'send').mockResolvedValue({} as never);
    const auth = { cookies: [`__Secure-ce_id=${idToken()}`, '__Secure-ce_rt=r'] };
    expect((await handler(event('PUT', '/api/me/saved', { ...auth, body: JSON.stringify({ items: [{ key: 'bad' }] }) }))).statusCode).toBe(400);
    expect((await handler(event('PATCH', '/api/me/prefs', { ...auth, body: JSON.stringify({ income: 3 }) }))).statusCode).toBe(204);
    const del = await handler(event('DELETE', '/api/me', auth));
    expect(del.statusCode).toBe(204);
    expect(del.cookies!.every((c) => c.includes('Max-Age=0'))).toBe(true);
    expect(db).toHaveBeenCalledTimes(2);
    expect(cognito).toHaveBeenCalledTimes(2); // revoke the refresh token, then delete the user
  });

  it('keeps board notes on the list and rejects unknown statuses', async () => {
    stubFetch();
    const db = vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockResolvedValue({} as never);
    const auth = { cookies: [`__Secure-ce_id=${idToken()}`] };
    const item = {
      key: 'school:1',
      kind: 'school',
      name: 'A',
      sub: 'B',
      url: '/schools/a-1/',
      status: 'admitted',
      offer: 18500,
      due: '2027-01-05',
      note: 'Visit',
      at: 5,
    };
    expect((await handler(event('PUT', '/api/me/saved', { ...auth, body: JSON.stringify({ items: [item] }) }))).statusCode).toBe(204);
    expect(
      (db.mock.calls[0][0] as unknown as { input: { ExpressionAttributeValues: Record<string, unknown> } }).input.ExpressionAttributeValues[':v'],
    ).toEqual([{ ...item }]);
    for (const bad of [
      { status: 'maybe' },
      { offer: -1 },
      { offer: 1.5 },
      { note: 'x'.repeat(501) },
      { due: 'next week' },
      { due: '2027-1-5' },
      { loans: -5 },
      { loans: 200000 },
      { field: 'economics' },
      { done: ['essays', 'bribe'] },
    ]) {
      expect((await handler(event('PUT', '/api/me/saved', { ...auth, body: JSON.stringify({ items: [{ ...item, ...bad }] }) }))).statusCode).toBe(
        400,
      );
    }
  });

  it('shares the list read-only, without notes, and only while the link is on', async () => {
    stubFetch();
    const token = 'abcdefghijklmnopqrstuvwx';
    const saved = [{ key: 'school:1', kind: 'school', name: 'A', sub: 'B', url: '/schools/a-1/', status: 'applied', note: 'private' }];
    const db = vi.spyOn(DynamoDBDocumentClient.prototype, 'send').mockImplementation((async (cmd: { input: { Key?: { id: string } } }) => {
      const id = cmd.input.Key?.id;
      if (id === `share#${token}`) return { Item: { id, owner: 'user-1' } };
      if (id === 'user-1') return { Item: { ...profile, saved, share: token } };
      return {};
    }) as never);
    const res = await handler(event('GET', '/api/share', { queryStringParameters: { t: token } }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body!);
    expect(body.items).toEqual([{ key: 'school:1', kind: 'school', name: 'A', sub: 'B', url: '/schools/a-1/', status: 'applied' }]);
    expect(body).toMatchObject({ income: 2, state: '', major: null });
    expect(body).not.toHaveProperty('sat');
    expect((await handler(event('GET', '/api/share', { queryStringParameters: { t: 'short' } }))).statusCode).toBe(404);
    expect((await handler(event('GET', '/api/share', { queryStringParameters: { t: 'zyxwvutsrqponmlkjihgfedc' } }))).statusCode).toBe(404);
    const made = await handler(event('POST', '/api/me/share', { cookies: [`__Secure-ce_id=${idToken()}`] }));
    expect(JSON.parse(made.body!).share).toBe(token);
    expect(db).toHaveBeenCalled();
  });
});
