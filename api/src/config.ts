// Settings from the Lambda environment, set by infra/app.yaml. Read on first use so tests can
// set the environment before importing.

export interface Config {
  /** Public site origin, e.g. https://example.com (no trailing slash). */
  site: string;
  /** CloudFront sends this header to the API; requests without it didn't come through the site. */
  originSecret: string;
  table: string;
  /** Analytics bucket; events go under events/dt=YYYY-MM-DD/. */
  bucket: string;
  region: string;
  userPoolId: string;
  clientId: string;
  /** The app client's secret: Cognito accepts sign-up and sign-in calls only from holders of it. */
  clientSecret: string;
  /** Managed login origin, e.g. https://prefix.auth.us-east-1.amazoncognito.com */
  authDomain: string;
  /** Federated sign-in providers configured in the user pool: google, microsoft. */
  providers: string[];
}

let cached: Config | null = null;

function need(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function config(): Config {
  cached ??= {
    site: need('SITE_URL').replace(/\/$/, ''),
    originSecret: need('ORIGIN_SECRET'),
    table: need('TABLE'),
    bucket: need('BUCKET'),
    region: process.env.AWS_REGION ?? 'us-east-1',
    userPoolId: need('USER_POOL_ID'),
    clientId: need('CLIENT_ID'),
    clientSecret: need('CLIENT_SECRET'),
    authDomain: need('AUTH_DOMAIN').replace(/\/$/, ''),
    providers: (process.env.PROVIDERS ?? '').split(',').filter(Boolean),
  };
  return cached;
}
