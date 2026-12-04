# AGENTS.md

Working notes for anyone (human or agent) changing this repo. Product context and history are in `PLAN.md`; setup commands are in `README.md`.

## What this is

A static site that ranks every U.S. college program by graduate earnings, built from the Department of Education's College Scorecard. A Python pipeline turns the Scorecard zips into JSON, and an Astro site prebuilds about 55,000 pages from it. It runs live at https://d1o04v0rucpp07.cloudfront.net. The working name is "College Earnings"; to rename, change `site/src/lib/site.ts`.

## Layout

- `pipeline/src/ce_pipeline/`: `ingest` (checksums, unzip), `clean` (DuckDB tables, branch campus collapse), `metrics` (ranks, percentiles, field distributions, school and mix ranks, similar schools), `validate` (build fails on any broken check), `export` (JSON), `labels` (code labels), `cli`.
- `data/build/`: pipeline output, committed. The site reads only these four JSON files. `data/raw/` (gitignored) holds the Scorecard zips listed in `pipeline/releases.toml`.
- `site/src/lib/`: `data.ts` (build-time loading, indexes, URL helpers), `format.ts`, `scale.ts`, `insights.ts`, `rows.ts` (shapes sent to islands), `og.ts` (share images), `tooltip.ts`.
- `site/src/pages/`: file routes. Dynamic routes live in `[bracket]` folders. `pages/data/*.json.ts` are build-time JSON endpoints used by islands.
- `site/src/components/islands/`: Preact components that run in the browser. `charts/` holds server-rendered chart components.
- `infra/site.yaml`: CloudFormation (private S3, CloudFront, URL rewrite function, header policies). `scripts/deploy.sh`: build, sync, invalidate.

## Commands

```sh
cd pipeline && uv run ce-pipeline     # rebuild data/build (about 3s)
cd pipeline && uv run pytest
cd site && npm run dev                # http://localhost:4321
cd site && npm run check && npm test  # astro check + vitest
cd site && npm run build:sample       # representative subset, under a minute
cd site && npm run build              # full build, about 3 minutes
cd site && npm run e2e                # Playwright against the built site (run a build first)
E2E_BASE_URL=https://d1o04v0rucpp07.cloudfront.net npx playwright test   # against live
```

Node 22 (`site/.nvmrc`), Python 3.12 with uv. Astro is pinned to 7.4.1 because later 7.4.x releases require a newer Node than the one installed here.

## Data model

- Year arrays are always `[1, 4, 5, 7]` years after graduating. School `entry` bands are 6, 8 and 10 years after *starting* college and include non-completers. Never mix the two in one chart.
- A field id is the 4-digit CIP for bachelor's (`1107`) or `CIP-credential` for graduate degrees (`2201-7`). `Program.c` is a field id. Credentials: 3 bachelor's, 5 master's, 6 doctoral, 7 professional. Bachelor's URLs have no suffix; graduate slugs end in `-masters`, `-doctorate` or `-professional`.
- Branch campuses share their system's earnings, so programs are collapsed per OPEID6 onto the main campus. A branch school has `system` set and shows the system's programs.
- Percentiles appear only when a field has at least 20 programs (`MIN_PEERS`); otherwise only the rank is shown.
- The 10th and 90th percentiles in the 2026 Institution file look stale (the 90th falls below the 75th at most schools). They are deliberately left out; `validate.py` reports the count.
- Graduate programs have no net price in the Scorecard, so graduate pages show debt and hide the income picker.

## Conventions

- Follow the existing structure: pipeline logic in SQL inside the module that owns it, page data shaping in `lib/`, and islands only where the browser must do work.
- Copy style is plain and specific: sentence case, no em dashes, no all-caps labels, no arrows in buttons. Use "Not reported" for missing values, never `$0`.
- Colors come from the CSS variables in `site/src/styles/global.css`: green for earnings, violet for cost and debt, and yellow highlighter only behind text. The chart pairs were checked for color-blind safety. Keep text contrast at 4.5:1 or better.
- Client data fetches append `?v=${__BUILD_ID__}` so a deploy never serves stale browser caches. Keep that on any new fetch.
- Commit in small scoped batches on a feature branch. Never attribute work to an AI or agent.

## Gotchas

- **Tailwind in dev:** Tailwind's dev watcher misses newly created files under `[bracket]` route folders. `@source '../pages'` in `global.css` covers builds; in dev, touch `global.css` after adding such a file.
- **Astro in agent sessions:** Astro 7 backgrounds `astro dev` and `astro preview` when it detects an agent. Use `npx astro dev stop`, `npx astro dev status` and `npx astro dev logs`. Playwright starts preview with `--ignore-lock` to keep it in the foreground.
- **Restart dev after new data:** the dev server caches `data/build` at startup, so restart it after re-running the pipeline.
- **Share images:** they render on worker threads (`renderAsync`, `build.concurrency: 8`, `UV_THREADPOOL_SIZE=8`). They are most of the full build time.
- **Lighthouse:** the site scores 98 to 100. Islands that load data reserve their height (`min-h-*`) and the rank strip measures its container before drawing. Keep both, or layout shift returns.

## Deploy

- **Stack:** `college-earnings` in us-east-1, AWS account 168217059920 (`personal` profile, which defaults to us-west-1, so pass the region). Bucket `college-earnings-sitebucket-q9fr4voom2yb`, distribution `E4QAKGNZCBFXW`.
- **Deploying:** `STACK=college-earnings SITE_URL=https://d1o04v0rucpp07.cloudfront.net scripts/deploy.sh`. `SITE_URL` sets canonical links, the sitemap and embed code. Uploading about 61,000 files takes about 3 minutes. Confirm the account with the owner before any AWS change.
- **Not done yet:** no custom domain is attached, and the distribution is on pay-as-you-go pricing rather than the CloudFront Free flat-rate plan. Both are the owner's decision.

## Open work

See "Status" and "Next" in `PLAN.md`. The main items are a domain, historical Scorecard releases for trends, and revenue features. The owner has asked to hold off on revenue.
