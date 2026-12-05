# College Earnings

What every major at every college pays, ranked. Earnings, debt and cost for about 45,600 bachelor's, master's, doctoral and professional programs at 2,442 colleges, from the U.S. Department of Education's College Scorecard. Every program is ranked against the same subject and degree at every other college.

## Layout

```
pipeline/   Python + DuckDB: Scorecard zips -> data/build/*.json (with validation)
data/build/ Pipeline output the site reads (tracked in git)
data/logos/ College website icons, 64px PNGs (tracked in git)
site/       Astro static site: ~55,000 prebuilt pages plus small Preact islands
api/        Node Lambda for /api/*: analytics events, passwordless sign-in, accounts
infra/      CloudFormation: site.yaml (S3 behind CloudFront, security headers), app.yaml (API, analytics, accounts)
scripts/    deploy.sh (build and publish), deploy_app.sh (API and app stack), s3_sync.py (upload only changed files)
PLAN.md     Product plan: status, strategy, data caveats, decisions
AGENTS.md   How the code is organized and how to work in it
```

## Run it locally

Requires Python 3.12 with [uv](https://docs.astral.sh/uv/) and Node 22.23.4 or later (`site/.nvmrc`).

```sh
# site, using the committed data
cd site
npm ci
npm run dev            # http://localhost:4321
```

Rebuild the data from a Scorecard release (zips go in `data/raw/`, listed in `pipeline/releases.toml`):

```sh
cd pipeline
uv run ce-pipeline     # writes data/build/ and prints the validation report
uv run ce-logos        # fetches icons for new colleges into data/logos/
```

## Tests

```sh
cd pipeline && uv run ruff check .. && uv run ruff format --check ..   # all Python
cd pipeline && uv run pytest tests ../scripts
cd site && npm run check && npm run knip && npm run format:check && npm test   # types, unused code, formatting, unit and data-contract tests
PUBLIC_ACCOUNTS=1 PUBLIC_ANALYTICS=1 npm run build:sample && npm run e2e   # in site/: Playwright against the built site
cd api && npm run check && npm test                                      # the API
```

CI runs all of these on every pull request, plus CodeQL and a workflow audit, and `main` only accepts changes that pass.

`npm run build:sample` builds a representative subset in under a minute. `npm run build` builds everything, share images included (about 6 minutes).

## New Scorecard release

1. Download the Most Recent Cohorts Field of Study and Institution zips from https://collegescorecard.ed.gov/data/ into `data/raw/`.
2. Add an entry with their file names, sha256 and release dates to `pipeline/releases.toml`.
3. Run `uv run ce-pipeline`. It refuses to write output if a validation check fails. Then `uv run ce-logos` for any new colleges.
4. Review the change in `data/build/`, run the tests, and commit.

## Deploy

One-time: create the stack (optionally with a custom domain and a us-east-1 ACM certificate).

```sh
aws cloudformation deploy --region us-east-1 --stack-name college-earnings --template-file infra/site.yaml
```

Then build and publish. The script builds a clean checkout of `origin/main` and uploads only files whose content changed:

```sh
STACK=college-earnings SITE_URL=https://your-domain scripts/deploy.sh
```

Sign-in, accounts and analytics live in a second stack. Deploy it, then publish the site again so pages turn them on:

```sh
STACK=college-earnings SITE_URL=https://your-domain scripts/deploy_app.sh
STACK=college-earnings SITE_URL=https://your-domain scripts/deploy.sh
```

The CloudFront Free flat-rate plan covers early traffic; pick it on the distribution in the CloudFront console.
