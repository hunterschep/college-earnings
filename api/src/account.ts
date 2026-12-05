// The signed-in user's account: My list (with application status, aid offers and notes),
// preferences and saved comparisons, kept in one DynamoDB item per user. A user can share a
// read-only link to their list: a separate "share#<token>" item points at their account, and the
// shared view leaves out notes. Users can export everything and delete their account at any time.

import { randomBytes } from 'node:crypto';
import { AdminDeleteUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { clearSession, cognito, revoke, type Claims, type Session } from './auth.js';
import { config } from './config.js';
import { empty, json, type Request, type Response } from './http.js';
import { compareSets, parse, prefs, savedItems, type CompareSet, type Prefs, type SavedItem } from './validate.js';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });

export interface Profile {
  id: string;
  email: string;
  createdAt: string;
  lastSignIn: string;
  saved: SavedItem[];
  prefs: Prefs;
  compares: CompareSet[];
  /** Token of the read-only link to the list, if the user made one. */
  share?: string;
}

/** Create the profile on first sign-in; afterwards just record the visit. */
export async function recordSignIn(c: Claims): Promise<void> {
  const now = new Date().toISOString();
  await db.send(
    new UpdateCommand({
      TableName: config().table,
      Key: { id: c.sub },
      UpdateExpression:
        'SET email = :e, lastSignIn = :now, createdAt = if_not_exists(createdAt, :now), saved = if_not_exists(saved, :list), ' +
        'prefs = if_not_exists(prefs, :map), compares = if_not_exists(compares, :list)',
      ExpressionAttributeValues: { ':e': c.email, ':now': now, ':list': [], ':map': {} },
    }),
  );
}

async function profile(c: Claims): Promise<Profile> {
  const res = await db.send(new GetCommand({ TableName: config().table, Key: { id: c.sub } }));
  const now = new Date().toISOString();
  return { id: c.sub, email: c.email, createdAt: now, lastSignIn: now, saved: [], prefs: {}, compares: [], ...(res.Item as Partial<Profile>) };
}

/** How the user signs in: email, or the federated providers linked to the account. */
const signInWith = (c: Claims) => (c.identities?.length ? c.identities.map((i) => i.providerName.toLowerCase()) : ['email']);

export async function getMe(_req: Request, s: Session): Promise<Response> {
  const p = await profile(s.claims);
  return json(
    200,
    {
      email: p.email,
      signInWith: signInWith(s.claims),
      createdAt: p.createdAt,
      saved: p.saved,
      prefs: p.prefs,
      compares: p.compares,
      share: p.share ?? null,
    },
    s.cookies,
  );
}

async function set(s: Session, field: 'saved' | 'compares', value: unknown): Promise<void> {
  await db.send(
    new UpdateCommand({
      TableName: config().table,
      Key: { id: s.claims.sub },
      UpdateExpression: 'SET #f = :v, updatedAt = :now',
      ExpressionAttributeNames: { '#f': field },
      ExpressionAttributeValues: { ':v': value, ':now': new Date().toISOString() },
    }),
  );
}

export async function putSaved(req: Request, s: Session): Promise<Response> {
  const items = savedItems((parse(req.body) as { items?: unknown } | null)?.items);
  if (!items) return json(400, { error: 'Invalid list' }, s.cookies);
  await set(s, 'saved', items);
  return empty(204, s.cookies);
}

export async function putCompares(req: Request, s: Session): Promise<Response> {
  const sets = compareSets((parse(req.body) as { sets?: unknown } | null)?.sets);
  if (!sets) return json(400, { error: 'Invalid comparisons' }, s.cookies);
  await set(s, 'compares', sets);
  return empty(204, s.cookies);
}

export async function patchPrefs(req: Request, s: Session): Promise<Response> {
  const p = prefs(parse(req.body));
  if (!p) return json(400, { error: 'Invalid preferences' }, s.cookies);
  const keys = Object.keys(p) as (keyof Prefs)[];
  await db.send(
    new UpdateCommand({
      TableName: config().table,
      Key: { id: s.claims.sub },
      UpdateExpression: `SET ${keys.map((k) => `prefs.#${k} = :${k}`).join(', ')}, updatedAt = :now`,
      ExpressionAttributeNames: Object.fromEntries(keys.map((k) => [`#${k}`, k])),
      ExpressionAttributeValues: { ...Object.fromEntries(keys.map((k) => [`:${k}`, p[k]])), ':now': new Date().toISOString() },
    }),
  );
  return empty(204, s.cookies);
}

export async function exportMe(_req: Request, s: Session): Promise<Response> {
  const p = await profile(s.claims);
  return json(200, { exportedAt: new Date().toISOString(), account: { ...p, signInWith: signInWith(s.claims) } }, s.cookies, {
    'content-disposition': 'attachment; filename="college-earnings-account.json"',
  });
}

const shareKey = (token: string) => ({ id: `share#${token}` });

/** POST /api/me/share: make (or return) the read-only link to the list. */
export async function createShare(_req: Request, s: Session): Promise<Response> {
  const p = await profile(s.claims);
  if (p.share) return json(200, { share: p.share }, s.cookies);
  const token = randomBytes(18).toString('base64url');
  await db.send(new PutCommand({ TableName: config().table, Item: { ...shareKey(token), owner: s.claims.sub } }));
  await db.send(
    new UpdateCommand({
      TableName: config().table,
      Key: { id: s.claims.sub },
      UpdateExpression: 'SET #s = :t',
      ExpressionAttributeNames: { '#s': 'share' },
      ExpressionAttributeValues: { ':t': token },
    }),
  );
  return json(200, { share: token }, s.cookies);
}

/** DELETE /api/me/share: turn the link off. */
export async function deleteShare(_req: Request, s: Session): Promise<Response> {
  const p = await profile(s.claims);
  if (p.share) await db.send(new DeleteCommand({ TableName: config().table, Key: shareKey(p.share) }));
  await db.send(
    new UpdateCommand({
      TableName: config().table,
      Key: { id: s.claims.sub },
      UpdateExpression: 'REMOVE #s',
      ExpressionAttributeNames: { '#s': 'share' },
    }),
  );
  return empty(204, s.cookies);
}

/** GET /api/share?t=token: someone's list, read-only, without their notes, SAT score or email. */
export async function getShare(req: Request): Promise<Response> {
  const token = req.query.t ?? '';
  if (!/^[\w-]{24}$/.test(token)) return json(404, { error: 'Not found' });
  const link = await db.send(new GetCommand({ TableName: config().table, Key: shareKey(token) }));
  const owner = link.Item?.owner as string | undefined;
  const res = owner ? await db.send(new GetCommand({ TableName: config().table, Key: { id: owner } })) : null;
  const p = res?.Item as Partial<Profile> | undefined;
  if (!p || p.share !== token) return json(404, { error: 'Not found' });
  const items = (p.saved ?? []).map(({ note: _note, ...item }) => item);
  // The profile fields the numbers depend on, so family see the same costs and pay; not the SAT.
  return json(200, { items, income: p.prefs?.income ?? null, state: p.prefs?.state ?? '', major: p.prefs?.major ?? null });
}

/** Delete the account everywhere: the stored data, the share link, the sign-in identity and the session. */
export async function deleteMe(req: Request, s: Session): Promise<Response> {
  const old = await db.send(new DeleteCommand({ TableName: config().table, Key: { id: s.claims.sub }, ReturnValues: 'ALL_OLD' }));
  const token = old.Attributes?.share as string | undefined;
  if (token) await db.send(new DeleteCommand({ TableName: config().table, Key: shareKey(token) }));
  await cognito.send(new AdminDeleteUserCommand({ UserPoolId: config().userPoolId, Username: s.claims['cognito:username'] }));
  await revoke(req);
  return empty(204, clearSession());
}
