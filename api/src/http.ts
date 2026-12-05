// The slice of API Gateway's HTTP API (payload 2.0) request and response the handlers use.

export interface LambdaEvent {
  rawPath: string;
  cookies?: string[];
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined>;
  body?: string;
  isBase64Encoded?: boolean;
  requestContext: { http: { method: string } };
}

export interface Request {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  headers: Record<string, string | undefined>;
  cookies: Record<string, string>;
  body: string;
}

export interface Response {
  statusCode: number;
  headers?: Record<string, string>;
  cookies?: string[];
  body?: string;
}

export function fromEvent(event: LambdaEvent): Request {
  const cookies: Record<string, string> = {};
  for (const c of event.cookies ?? []) {
    const i = c.indexOf('=');
    if (i > 0) cookies[c.slice(0, i).trim()] = c.slice(i + 1).trim();
  }
  return {
    method: event.requestContext.http.method,
    path: event.rawPath,
    query: event.queryStringParameters ?? {},
    headers: event.headers ?? {},
    cookies,
    body: event.body ? (event.isBase64Encoded ? Buffer.from(event.body, 'base64').toString('utf8') : event.body) : '',
  };
}

const NO_STORE = { 'cache-control': 'no-store' };

export const json = (statusCode: number, data: unknown, cookies: string[] = [], headers: Record<string, string> = {}): Response => ({
  statusCode,
  headers: { 'content-type': 'application/json', ...NO_STORE, ...headers },
  cookies,
  body: JSON.stringify(data),
});

export const empty = (statusCode = 204, cookies: string[] = []): Response => ({ statusCode, headers: NO_STORE, cookies });

export const redirect = (location: string, cookies: string[] = []): Response => ({ statusCode: 302, headers: { location, ...NO_STORE }, cookies });

/** A Secure, SameSite=Lax cookie. maxAge 0 clears it. */
export function cookie(name: string, value: string, opts: { path: string; maxAge: number; httpOnly: boolean }): string {
  return `${name}=${value}; Path=${opts.path}; Max-Age=${opts.maxAge}; Secure; SameSite=Lax${opts.httpOnly ? '; HttpOnly' : ''}`;
}

/** A link to a page on the site, so redirects and stored links can't point anywhere else. */
export const isSitePath = (url: unknown): url is string =>
  typeof url === 'string' && url.length <= 300 && /^\/(?![/\\])/.test(url) && !url.startsWith('/api/');
