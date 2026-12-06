# AGENTS.md

Working notes for anyone (human or agent) changing this repo. Product status, strategy and data caveats are in `PLAN.md`; setup commands are in `README.md`.

## What this is

A static site that ranks every U.S. college program by graduate earnings, built from the Department of Education's College Scorecard. A Python pipeline turns the Scorecard zips into JSON, and an Astro site prebuilds about 55,000 pages from it. It runs live at https://d1o04v0rucpp07.cloudfront.net. The working name is "College Earnings"; to rename, change `site/src/lib/site.ts`.

## Layout

- `pipeline/src/ce_pipeline/`: `ingest` (checksums, unzip), `clean` (DuckDB tables, branch campus collapse), `metrics` (ranks, percentiles, field distributions, school and mix ranks, similar schools), `validate` (build fails on any broken check), `export` (JSON), `labels` (code labels), `cli`, `logos` (college icons: Google's favicon service, then the college's own touch icon, then a square logo or seal from Wikimedia matched by IPEDS id; generic shared icons are dropped).
- `data/build/`: pipeline output, committed. The site reads only these four JSON files. `data/logos/`: 64px college icons from `ce-logos`, committed and served at `/logos/{id}.png`. `data/raw/` (gitignored) holds the Scorecard zips listed in `pipeline/releases.toml`.
- `site/src/lib/`: `data.ts` (build-time loading, indexes, URL helpers, logo ids), `format.ts`, `scale.ts` (scales, swarm, quantile density), `colors.ts` (the money scale), `insights.ts`, `rows.ts` (shapes sent to islands), `load.ts` (client data fetches), `brand.ts` (the mark), `icons.ts` (Lucide paths), `avatar.ts` (college marks), `saved.ts` (My list, with each college's application status, aid offer and note; the board at `/list/`), `storage.ts` (localStorage that tolerates blocked storage and filters what it reads back), `prefs.ts` (the reader's profile: family income, home state, intended major, SAT), `fit.ts` (reach/target/likely, out-of-state cost, loan payments, matching a major to its near-identical code), `account.ts` (session, sync of list and preferences), `analytics.ts` (anonymous events), `consent.ts` (privacy choices), `ads.ts` (ad loading), `page.ts` (menu, share, tabs, section nav), `og.ts`, `tooltip.ts`.
- `site/src/pages/`: file routes. Dynamic routes live in `[bracket]` folders. `pages/data/*.json.ts` are build-time JSON endpoints used by islands; favicons, app icons, the manifest and logos are endpoints too.
- `site/src/components/`: `ui/` (page header, section, stat, avatar, icon, logo, doc page), `layout/` (header, footer), `charts/` (server-rendered SVG), `islands/` (Preact, with shared primitives in `islands/ui.tsx`).
- `infra/site.yaml`: CloudFormation (private, versioned, HTTPS-only S3 bucket; CloudFront; URL rewrite function; security header policies; the `/api/*` behavior when the app stack exists). `scripts/deploy.sh`: build, sync, invalidate.
- `api/`: one Node 22 Lambda behind `/api/*` (`src/handler.ts` routes): `events.ts` (analytics as gzipped JSON lines in S3), `auth.ts` (email one-time codes through the Cognito API; Google and Microsoft through managed login with PKCE; httpOnly session cookies), `account.ts` (DynamoDB profile: list, comparisons, preferences, export, delete), `validate.ts` (every input). `infra/app.yaml` is its stack: HTTP API, Lambda, an S3 bucket with a Glue table for Athena, Cognito user pool (Essentials; a pre sign-up check and a client secret keep every account passwordless), DynamoDB. `scripts/deploy_app.sh` builds and deploys it.

## Commands

```sh
cd pipeline && uv run ce-pipeline     # rebuild data/build (about 3s)
cd pipeline && uv run ce-logos        # fetch missing college icons into data/logos (about 15s)
cd pipeline && uv run pytest tests ../scripts
cd pipeline && uv run ruff check .. && uv run ruff format --check ..   # all Python: pipeline and scripts/
cd site && npm run dev                # http://localhost:4321
cd site && npm run check && npm run knip && npm run format:check && npm test  # types, unused code, formatting, unit and data-contract tests
cd site && npm run format             # Prettier for .ts, .tsx and .css (.astro files are formatted by hand)
cd site && npm run build:sample       # representative subset, under a minute
cd site && npm run build              # full build, about 6 minutes
cd site && npm run e2e                # Playwright against the built site (build with PUBLIC_ACCOUNTS=1 PUBLIC_ANALYTICS=1 first, as CI does)
cd api && npm run check && npm test && npm run build   # the API: types, tests, bundle
E2E_BASE_URL=https://d1o04v0rucpp07.cloudfront.net npx playwright test   # against live
```

Node 22.23.4 or later (`site/.nvmrc`, `engines` in `package.json`), Python 3.12 with uv.

## Data model

- `site/src/lib/types.ts` describes the JSON that `pipeline/src/ce_pipeline/export.py` writes, and `site/tests/data.test.ts` checks every record against it. Change all three together.
- Year arrays are always `[1, 4, 5, 7]` years after graduating. School `entry` bands are 6, 8 and 10 years after *starting* college and include non-completers. Never mix the two in one chart.
- A field id is the 4-digit CIP for bachelor's (`1107`) or `CIP-credential` for graduate degrees (`2201-7`). `Program.c` is a field id. Credentials: 3 bachelor's, 5 master's, 6 doctoral, 7 professional. Bachelor's URLs have no suffix; graduate slugs end in `-masters`, `-doctorate` or `-professional`.
- Branch campuses share their system's earnings, so programs are collapsed per OPEID6 onto the main campus. A branch school has `system` set and shows the system's programs.
- Percentiles appear only when a field has at least 20 programs (`MIN_PEERS`); otherwise only the rank is shown.
- The 10th and 90th percentiles in the 2026 Institution file look stale (the 90th falls below the 75th at most schools). They are deliberately left out; `validate.py` reports the count.
- Graduate programs have no net price in the Scorecard, so graduate pages show debt and hide the income picker.

## Conventions

- Follow the existing structure: pipeline logic in SQL inside the module that owns it, page data shaping in `lib/`, and islands only where the browser must do work.
- Copy style is plain and specific: sentence case, no em dashes, no arrows in buttons, no slogans. Small uppercase eyebrows (`.eyebrow`) and table headers are the only all-caps text. Use "Not reported" for missing values, never `$0`.
- Design: light only, warm paper with stone neutrals, navy for primary actions and the mark. Money uses the scale in `lib/colors.ts` (brick red for the lowest values through sand to dark green); single-series earnings are green, cost and debt steel blue, and "this one" in charts is ink. Print the value wherever color carries meaning. Keep text contrast at 4.5:1 or better.
- Surfaces: `.card` on the page, `.glass` for overlays (menus, dialogs, tooltips), `.pane` for frosted panels on the warm `.backdrop`. Corners stay at 8 to 16px. Icons only where they do something (search, close, save, menu), never as decoration. College marks always go through `Avatar` or `SchoolLogo`, which fall back to initials.
- Client data fetches go through `lib/load.ts`: `loadJson` adds the build id (so a deploy never serves stale browser caches) and a readable error, and `cached` shares requests while letting failed ones retry. Don't call `fetch` directly in islands.
- Commit in small scoped batches on a feature branch. Never attribute work to an AI or agent.

## Gotchas

- **Tailwind in dev:** Tailwind's dev watcher misses newly created files under `[bracket]` route folders. `@source '../pages'` in `global.css` covers builds; in dev, touch `global.css` after adding such a file.
- **Astro in agent sessions:** Astro 7 backgrounds `astro dev` and `astro preview` when it detects an agent. Use `npx astro dev stop`, `npx astro dev status` and `npx astro dev logs`. Playwright starts preview with `--ignore-lock` to keep it in the foreground.
- **Restart dev after new data:** the dev server caches `data/build` at startup, so restart it after re-running the pipeline.
- **Share images:** one per college and major, plus programs with 150+ graduates a year (`ogPrograms` in `data.ts`); other program pages use their college's. They render on worker threads (`renderAsync`, `build.concurrency: 8`, `UV_THREADPOOL_SIZE=8`). They are most of the full build time.
- **Nested glass:** an element with `backdrop-filter` can't blur through a parent that also has one. Containers whose children float their own glass (the header, the section nav) use `.glass-bg`, which puts the frost on a pseudo-element.
- **getStaticPaths scope:** it runs outside the page's frontmatter, so data it needs must be defined inside it or imported. Dev mode doesn't catch this; the full build does.
- **Lazy logos:** logos load lazily, so full-page screenshots need a scroll first or they show empty tiles.
- **Content security policy:** CloudFront sends a CSP that allows only this origin, with no inline scripts except Astro's four island loaders, allowed by hash. A new third-party script, font, image host or ad network must be added to both policies in `infra/site.yaml`, or browsers will block it. The e2e tests run under that policy and fail on any violation; if an Astro upgrade changes the loaders, the failure prints the new hash: put it in both policies, update the stack, then deploy.
- **Build flags:** `PUBLIC_ACCOUNTS=1` adds sign-in and the account page, `PUBLIC_ANALYTICS=1` sends events, `PUBLIC_ADS=1` with `PUBLIC_ADSENSE_CLIENT` and `PUBLIC_ADSENSE_SLOT` renders ad slots and the consent banner. `deploy.sh` turns on the first two when the app stack exists; ads stay off until set, and turning them on also needs the ad hosts in both CSPs.
- **API behind CloudFront:** the API only answers requests carrying CloudFront's `X-Origin-Verify` header and, for writes, the site's `Origin`. CloudFront's 403 and 404 error pages also replace the API's 403 and 404 bodies. Analytics drops events from bots and, in opt-in countries, without consent.
- **Lighthouse:** the site scored 98 to 100 before the redesign; recheck after visual changes. Islands that load data reserve their height (`min-h-*`) and the rank strip measures its container before drawing. Keep both, or layout shift returns.

## Deploy

- **Stack:** `college-earnings` in us-east-1, AWS account 168217059920 (`personal` profile, which defaults to us-west-1, so pass the region). Bucket `college-earnings-sitebucket-q9fr4voom2yb`, distribution `E4QAKGNZCBFXW`.
- **Deploying:** `STACK=college-earnings SITE_URL=https://d1o04v0rucpp07.cloudfront.net scripts/deploy.sh`. `SITE_URL` sets canonical links, the sitemap and embed code. The script builds a clean checkout of `origin/main` (merge first, or set `ALLOW_UNMERGED=1` to deploy the current HEAD) into `.deploy/`, so local edits, branches and builds in `site/dist` never reach the site, then `scripts/s3_sync.py` uploads only files whose content changed (MD5 against the S3 ETag; builds are reproducible: the build id in `astro.config.mjs` hashes the data and the code that shapes client JSON, and the checkout is always at `.deploy-src`, since Astro hashes component paths into island ids) and deletes removed pages, keeping old hashed `_astro/` files for cached pages, then clears CloudFront's cache for just the changed files (everything when more than 100 changed). It refuses to delete more than 10% of the site at once; `--dry-run` shows what it would do. To roll back a bad deploy, restore the previous object versions (kept 30 days). Keep the machine awake: sleeping mid-upload fails with `RequestTimeTooSkewed`, and rerunning resumes. Confirm the account with the owner before any AWS change.
- **App stack:** `college-earnings-app`, deployed with `STACK=college-earnings SITE_URL=... scripts/deploy_app.sh` (then `deploy.sh`). Google and Microsoft sign-in appear once their OAuth client ids and secrets are passed (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`); register `<auth domain>/oauth2/idpresponse` as their redirect URI. Sign-in emails use Cognito's sender (50 a day) until `EMAIL_SENDER_ARN` names a verified SES identity on the real domain. Query analytics in Athena with the stack's workgroup: `select event, count(*) from college_earnings_analytics.events where dt >= '2026-12-01' group by 1`. The user pool, table and analytics bucket are retained if the stack is deleted.
- **AWS Free plan:** the account is on the Free plan (credits until 2027-01-17), which blocks some services; Firehose is one, so analytics write to S3 directly. Check a new service is available before adding it to a template.
- **Not done yet:** no custom domain is attached, and the distribution is on pay-as-you-go pricing rather than the CloudFront Free flat-rate plan. Both are the owner's decision.

## Open work

See "Status" and "Next" in `PLAN.md`. The main items are a domain, traffic, and ads once traffic justifies them. No B2B products, paid data infrastructure or new paid services.
