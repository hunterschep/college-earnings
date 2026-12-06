# College Earnings: Plan

levels.fyi for college outcomes: pick a college, a major or both, and see what graduates earn and how that compares with every other program in the country. Live at https://d1o04v0rucpp07.cloudfront.net.

This file is the product plan: status, strategy, the data and its caveats, and decisions. How the code is organized and how to work in it is in `AGENTS.md`; setup commands are in `README.md`.

## Status (2026-12-05)

**Live**
- Every college, major, program (bachelor's, master's, doctoral and professional), state and ranking has a prebuilt page: about 55,000 pages from the 2026 College Scorecard.
- Tools: command-palette search, rankings with filters, a compare grid for up to four colleges, an explorer for all programs, head-to-head pages for similar colleges, My list saved in the browser, net price at your family income, and an embeddable program chart.
- Design: light glass on paper and sky blue, navy actions, a green-to-red money scale, real college logos for 1,911 colleges, and a mark built from the earnings distribution.
- Growth: share images for every college and major and for the 3,500 largest programs, breadcrumb and ranking structured data, sitemap.
- Platform (live 2026-12-04): a decision workspace. My colleges (`/list/`) tracks each college's application status, deadline, aid offer, loans and notes against net price at the reader's income, out-of-state cost, graduate pay in their intended major, a reach/target/likely fit from their SAT, and the monthly loan payment; each college can show its own major, admitted colleges line up in a side-by-side decision view, deadlines export to a calendar file, similar colleges are suggested, and the board prints and shares as a read-only link priced with the owner's income, state and major. The same profile personalizes every college and program page ("For you") and compare. Optional accounts (an emailed code on the site, or Google and Microsoft once their OAuth clients exist; no passwords) sync all of it across devices, with data export and instant deletion; first-party anonymous analytics into S3 and Athena; a consent manager; ad slots and `ads.txt`, off until ads are turned on.
- Quality: Lighthouse 88 to 100 on key pages (100 for accessibility, best practices and SEO), strict types, unused-code checks, unit and pipeline tests, 70 Playwright tests on desktop and mobile (including no sideways scrolling at phone width), CI on every pull request, a content security policy at the CDN.
- Deploys build from a fixed checkout path, so unchanged pages upload nothing; a change to shared CSS or a widely used island still re-uploads every page that links it.

**Next**
1. Pick a name and domain, then attach it with the stack's `DomainName` and `CertificateArn` parameters.
2. Grow traffic: page polish, search snippets and share images, since traffic is what ads pay for.
3. Before launch: create the Google and Microsoft OAuth clients and pass them to `deploy_app.sh`; send sign-in email through SES on the new domain (Cognito's built-in sender allows 50 a day); have the privacy page and the 13+ age gate reviewed by a lawyer.
4. Ads, once traffic justifies them: pick a network, set `PUBLIC_ADS=1` with the AdSense ids, and add the network's hosts to the content security policy. Slots, consent and `ads.txt` are built.
5. Account features next: email reminders for application deadlines and new data releases (the opt-in is stored; sending needs SES on the domain), and family collaboration on a shared list (comments from a parent or counselor).
6. Pull the historical Scorecard releases for trends and a yearly release report.

## Product

**What it does:** shows what each college and major actually pays, measured against every comparable program in the country.

**Who it's for**
1. High school students and parents choosing colleges: "Is BC worth $40K more than UMass for CS?" "What do nursing grads make here?"
2. College students choosing a major: "How much does my major matter compared with my college?"
3. Prospective grad students: "Which MBA or law programs pay off?"
4. Journalists and counselors who want rankings and charts they can cite and share.

**What makes it better than the Scorecard site**
1. **Peer context on every number:** "Top 4% of 812 Computer Science programs, 5 years out."
2. **The compare grid:** two to four colleges side by side, every shared major colored by earnings.
3. **Does the college matter?** For each major, how widely program medians spread across colleges. Nursing pays about the same everywhere; computer science and finance do not.
4. **Mix-adjusted college rank:** each college's majors ranked against the same major elsewhere, weighted by graduates, which separates "pays well because of its majors" from "pays well within each major."
5. **Cost at your income:** net price for your family income bracket, four-year cost, typical debt, and debt against first-year pay.
6. **Honest time points:** the 1, 4, 5 and 7 year figures are different graduating classes, shown as separate snapshots and never as one career line.

**Not doing:** claiming the college causes the outcome (every ranking links to the limits of the data), admission-probability ("chance me") tools, or putting any ranking behind an account. The board's reach, target and likely labels are a rough guide from the reader's SAT against the college's average and its admission rate, labeled as such, not a prediction.

### What we took from levels.fyi

Search first; one headline number, then a range; a signature grid of entities side by side; leaderboards; dense, quiet tables; related entities on every page; and thousands of data-generated pages for search traffic.

| levels.fyi | College Earnings |
|---|---|
| Company | College (keyed by UNITID, never by name) |
| Title | Field of study (CIP code with credential) |
| Level | Years after graduating (1, 4, 5, 7) and degree level |
| Total comp | Median earnings |
| Percentiles | Program's percentile among its peers, plus the national range for the field |
| Levels grid | Compare grid: colleges as columns, majors as rows |
| Add your salary | Not yet; possibly later (see Decisions) |

## Data

**Sources:** the College Scorecard's Most Recent Cohorts files, pinned with checksums in `pipeline/releases.toml`.
- Field of Study: earnings 1, 4, 5 and 7 years after graduating with cohort counts, debt, Pell and sex splits, and national medians and ranges per field.
- Institution: earnings 6, 8 and 10 years after starting, cost and net price by family income, admissions, size, demographics, completion, location and Carnegie class.

**Coverage:** many programs are privacy-suppressed, and smaller programs are suppressed more often, so the visible data leans toward larger programs. Rankings say "among programs with reported earnings."

**Known problems and how we handle them**

| Problem | Handling |
|---|---|
| Branch campuses get copies of their system's numbers | One program per OPEID6 + field + credential, shown on the main campus; branches link to it. |
| Colleges share names | Every URL and lookup uses UNITID; display names add a city or state when needed. |
| The 10th and 90th percentiles 6 to 10 years after starting look stale (the 90th falls below the 75th at most colleges) | Left out; the pipeline reports the count each release. |
| The 1, 4, 5 and 7 year figures are different cohorts | Labeled by time point, never joined by lines. |
| "After starting" figures include students who did not finish | Kept separate from "after graduating" figures, never in one chart. |
| Residency-heavy fields (medicine) look low early | A field note marks known early-career distortion. |
| Suppressed values, blanks and zeros used as missing | Parsed to null; the site shows "Not reported," never $0. |

**Derived metrics** (computed once, in the pipeline)
- **Rank and peer percentile:** within the same field and credential, among programs with earnings at that time point. Percentiles only when the field has at least 20 programs; otherwise the rank alone.
- **Premium:** program median against the field's national median for the same year.
- **Spread:** how widely program medians vary across colleges within a field.
- **Mix-adjusted percentile:** graduate-weighted average of a college's program percentiles at 5 years, shown when it covers at least half of the college's graduates.
- **Similar colleges:** nearest matches in the same Carnegie group by admission rate, SAT, size and earnings.

**Validation:** the pipeline refuses to write output if any check fails: unique colleges and programs, each program on one unit, 25th ≤ median ≤ 75th, percentiles within 0 to 100, ranks within field size, identical earnings across branch copies, every program mapped to a field, and minimum counts of colleges, programs and fields. Exports are deterministic, so rebuilding unchanged data gives identical files.

## Revenue

Owner's strategy (2026-12-03): a great free site brings traffic, and traffic is the business. No B2B products for counselors or institutions (schools already use Naviance, and districts rarely buy), no paid data or API infrastructure (the Scorecard is free to download), and no spending on new services.

1. **Display ads** once traffic justifies them, in reserved slots that cause no layout shift and never sit inside rankings or tables.
2. **Optional accounts** (built 2026-12-04 at the owner's request): sync across devices now; alerts and a decision board next. The app stack is pay-per-use (Cognito is free to 10,000 monthly users).
3. **Data from users,** only with clear consent and in line with privacy law. Many visitors are high school students, so children's and student privacy rules (COPPA, state laws) need a legal check before anything is collected or sold.

Rules that protect the product: rankings are never for sale, ads are labeled and kept out of the data, and every page stays free.

## Risks

| Risk | Mitigation |
|---|---|
| People read rankings as cause and effect | Peer framing on every ranking and a methodology section on the limits, linked from each. |
| A new release changes or breaks fields | Pipeline validation fails the build; report-only checks track known issues. |
| Suppression hides small programs | Cohort sizes shown, a minimum-cohort filter on rankings, coverage stated on leaderboards. |
| Build and deploy time grow with pages | Sample builds for development; share images only where they pay off; uploads send only changed files. |
| Looking like a levels.fyi copy | Original name, design and signature features: compare grid, spread, mix-adjusted rank, cost at your income. |

## Decisions

**Made**
- Stack: Python, uv and DuckDB for the pipeline; Astro, TypeScript, Preact islands, hand-built SVG charts, MiniSearch and Tailwind for the site.
- Hosting: S3 and CloudFront on the `personal` AWS account for the static site, plus a pay-per-use app stack (API Gateway, Lambda, DynamoDB, Cognito, Athena) behind `/api/*`. Session tokens stay in httpOnly cookies, and the API answers only through CloudFront.
- Built data (`data/build/`) is committed so the site builds without the raw Scorecard files.
- Fit labels stay on the board and "For you" as a rough, labeled guide (2026-12-05); they never rank or filter colleges.
- Payback years were dropped: the high school earnings baseline isn't in the data, so pages show debt against first-year pay and four-year net cost instead of inventing a constant.

**Open**
1. Name and domain: original, not a play on "levels" or ".fyi."
2. Which ad network, and when.
3. Contributed outcomes ("add your salary"): rule out, or keep open until there is traffic.
