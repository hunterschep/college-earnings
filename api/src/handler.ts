// Lambda entry point for /api/*, reached only through CloudFront.

import { createShare, deleteMe, deleteShare, exportMe, getMe, getShare, patchPrefs, putCompares, putSaved, recordSignIn } from './account.js';
import { authConfig, callback, clearSession, emailCode, login, logout, session, verifyCode, type Session } from './auth.js';
import { config } from './config.js';
import { collect } from './events.js';
import { fromEvent, json, type LambdaEvent, type Request, type Response } from './http.js';

type Handler = (req: Request) => Promise<Response>;

const signedIn =
  (fn: (req: Request, s: Session) => Promise<Response>): Handler =>
  async (req) => {
    const s = await session(req);
    return s ? fn(req, s) : json(401, { error: 'Not signed in' }, clearSession());
  };

const routes: Record<string, Handler> = {
  'POST /api/events': collect,
  'GET /api/auth/config': authConfig,
  'POST /api/auth/email': emailCode,
  'POST /api/auth/code': (req) => verifyCode(req, recordSignIn),
  'GET /api/auth/login': login,
  'GET /api/auth/callback': (req) => callback(req, recordSignIn),
  'POST /api/auth/logout': logout,
  'GET /api/me': signedIn(getMe),
  'PUT /api/me/saved': signedIn(putSaved),
  'PUT /api/me/compares': signedIn(putCompares),
  'PATCH /api/me/prefs': signedIn(patchPrefs),
  'GET /api/me/export': signedIn(exportMe),
  'DELETE /api/me': signedIn(deleteMe),
  'POST /api/me/share': signedIn(createShare),
  'DELETE /api/me/share': signedIn(deleteShare),
  'GET /api/share': getShare,
};

export async function handler(event: LambdaEvent): Promise<Response> {
  const req = fromEvent(event);
  // Only CloudFront knows the secret, so the API's own public URL can't be called directly.
  if (req.headers['x-origin-verify'] !== config().originSecret) return json(403, { error: 'Forbidden' });
  // Requests that change something must come from the site's own pages (SameSite cookies
  // already stop cross-site requests from carrying the session; this also covers browsers
  // that don't support it).
  if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers.origin !== config().site) return json(403, { error: 'Forbidden' });
  const route = routes[`${req.method} ${req.path}`];
  if (!route) return json(404, { error: 'Not found' });
  try {
    return await route(req);
  } catch (err) {
    console.error(err);
    return json(500, { error: 'Something went wrong' });
  }
}
