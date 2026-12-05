// The signed-in user's account: My list, preferences and saved comparisons, kept in one
// DynamoDB item per user. Users can export everything and delete their account at any time.

import { AdminDeleteUserCommand, CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { clearSession, revoke, type Claims, type Session } from './auth.js';
import { config } from './config.js';
import { empty, json, type Request, type Response } from './http.js';
import { compareSets, prefs, savedItems, type CompareSet, type Prefs, type SavedItem } from './validate.js';

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const cognito = new CognitoIdentityProviderClient({});

export interface Profile {
  id: string;
  email: string;
  createdAt: string;
  lastSignIn: string;
  saved: SavedItem[];
  prefs: Prefs;
  compares: CompareSet[];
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
    { email: p.email, signInWith: signInWith(s.claims), createdAt: p.createdAt, saved: p.saved, prefs: p.prefs, compares: p.compares },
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

const parse = (body: string): unknown => {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
};

export async function putSaved(req: Request, s: Session): Promise<Response> {
  const items = savedItems((parse(req.body) as { items?: unknown } | undefined)?.items);
  if (!items) return json(400, { error: 'Invalid list' }, s.cookies);
  await set(s, 'saved', items);
  return empty(204, s.cookies);
}

export async function putCompares(req: Request, s: Session): Promise<Response> {
  const sets = compareSets((parse(req.body) as { sets?: unknown } | undefined)?.sets);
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

/** Delete the account everywhere: the stored data, the sign-in identity and the session. */
export async function deleteMe(req: Request, s: Session): Promise<Response> {
  await db.send(new DeleteCommand({ TableName: config().table, Key: { id: s.claims.sub } }));
  await cognito.send(new AdminDeleteUserCommand({ UserPoolId: config().userPoolId, Username: s.claims['cognito:username'] }));
  await revoke(req);
  return empty(204, clearSession());
}
