# College Earnings: Plan

The goal is levels.fyi, but for college outcomes. Pick a school, a major, or both, and see what graduates earn and how that compares with every other program in the country. Rank, compare and explore it, with charts that look great.

This plan covers the product, the data, the architecture and the build order. Phases 0 to 5 are built and live at https://d1o04v0rucpp07.cloudfront.net (see Status below).

## Status (2026-12-03)

**Built**
- Pipeline: ingest with checksums, cleaning, branch campus collapse, peer ranks, field distributions, school and mix-adjusted ranks, similar schools, validation, tests. Builds in about 3 seconds.
- Site: home with search and a live major chart, school, major, program, leaderboard, college ranking, state, compare grid, explore (scatter and table), methodology, 404, share images, sitemap, robots, JSON-LD.
- Lighthouse on the built site: performance 98 to 99 and accessibility, best practices and SEO 100 on the home, program, school, major, ranking, compare and explore pages.
- Graduate degrees: master's, doctoral and professional programs (law, medicine, MBA-type) with their own pages, rankings, degree tabs on school pages and degree filters in compare and explore (Phase 4).
- Growth: head-to-head pages for each college and its closest matches (e.g. Boston College vs Notre Dame), and an embeddable program chart with copyable iframe code; CloudFront lets only /embed/ be framed (Phase 5).
- Personal cost: a family income picker on school and program pages, remembered in the browser and used by the compare grid (Phase 3).
- Redesign (frontend phases 1 to 3): a warm, light glass design system (Geist, stone and paper palette, navy actions, a green-to-red money scale), the CE monogram with favicons and app icons, real college logos from `ce-logos`, a floating glass header with mega menus, a command palette, My list (saved in the browser), a home page with an earnings landscape and a college map, consistent data tables, and audience, pricing, docs, changelog and security pages. Paid plans are shown as in development.
- Quality: type checks, unit tests, 25 Playwright tests on desktop and mobile, CI workflow. The full build makes 54,896 pages plus share images in about 3.5 minutes.
- Infra: CloudFormation stack `college-earnings` (us-east-1, personal account) with S3 + CloudFront, deployed on 2026-12-03. Every page load fetches data with a build id, so deploys never leave stale data in browsers.

**Next**
1. Pick a name and domain, then attach it with the stack's DomainName and CertificateArn parameters.
2. Set `PUBLIC_CONTACT_EMAIL` at build time so pricing and audience pages show "Request early access", and confirm the plan prices on `/pricing/`.
3. Accounts, workspaces and billing (product phases 4 to 6) are on hold until the owner lifts the revenue hold.
4. Pull the historical Scorecard archive for trends and a yearly release report (rest of Phase 5).

**Changed from the plan**
- Charts are hand-built SVG and positioned HTML instead of Observable Plot. They render on the server with no chart library in the browser, and the rank strip is a small Preact island that shares one JSON file per major.
- Payback years were dropped for now. The high school earnings baseline isn't in the data, so pages show debt to first-year earnings and four-year net cost instead of inventing a constant.
- Built data (`data/build/`, about 10 MB) is committed so the site builds without the raw zips.

---

## 1. Where things stood

- The current repo is a 2024 Streamlit prototype: about 300 lines of code plus two CSVs pulled from an older College Scorecard release.
- It works for 1,722 of 1,723 schools, but it mislabels its headline metric, mixes up schools that share a name, and counts branch campuses as separate programs. It has no data pipeline.
- The 2026 Scorecard files (`Most-Recent-Cohorts-Field-of-Study`, released 2026-09-29, and `Most-Recent-Cohorts-Institution`, released 2026-10-22) are much richer than what the prototype uses.
- **Decision:** rebuild from scratch. The prototype's idea carries over, but its code and data files do not.

## 2. What we learned from levels.fyi

Pages reviewed: the homepage, company + title pages, company + title + level pages, title pages and the leaderboard.

What makes levels.fyi work:

1. **Search first.** One box takes a company, title or city. Every page is reachable in two clicks.
2. **One headline number, then a range.** Each page leads with a big median, then the 25th / 75th / 90th percentiles right under it.
3. **The level ladder.** Levels are ordered rungs, and a stacked bar shows pay growing up the ladder.
4. **The levels grid.** Companies sit side by side in columns, with levels lined up across them. This is the signature view.
5. **Range charts.** A dot strip per level shows where individual data points fall.
6. **Leaderboards.** A podium for the top 3, then a ranked table. Filters for title, level and location.
7. **Dense, quiet tables.** Clean rows, money in bold, small labels underneath.
8. **Related entities everywhere.** A "related companies" sidebar keeps people browsing.
9. **Programmatic SEO.** Tens of thousands of pages, each with a plain-English summary and an FAQ, generated from data. This is how they get traffic.
10. **Contribute loop.** "Add your salary" is their data moat. Rankings are locked behind sign-in.

What to skip: ad banners, recruiter upsells, and locking rankings behind an account wall. Open data should stay open.

### How the concepts map

| levels.fyi | College Earnings |
|---|---|
| Company | School (keyed by UNITID, never by name) |
| Title (Software Engineer) | Field of study (4-digit CIP code, e.g. 11.07 Computer Science) |
| Job family (Engineering) | CIP family (2-digit, e.g. 11 Computer and Information Sciences) |
| Level (L3 to L9) | Years after graduating (1, 4, 5, 7) and degree level (bachelor's, master's, professional) |
| Total comp | Median earnings |
| Base / stock / bonus split | Earnings vs debt vs net price |
| 25th / 75th / 90th percentiles | Program's percentile among its peers, plus the national 25th / 75th for the field |
| Salary range chart | Strip chart of every program in a field, with this one highlighted |
| Levels grid | School grid: schools as columns, majors as rows |
| Leaderboard | Top programs for a field at a given year |
| Location filter | State, region, public / private, size, selectivity |
| Add your salary | Later and optional: user-submitted outcomes (see Phase 6) |

## 3. Product vision

**What it does:** shows what each school and major actually pays, measured against every comparable program in the country.

**Who it's for**
1. **High school students and parents** choosing between schools. Their questions are "Is BC worth $40K more than UMass for CS?" and "What do nursing grads make here?"
2. **College students** choosing a major. "How much does my major matter compared with my school?"
3. **Counselors, journalists and policy people** who want rankings and charts they can cite and share.
4. **Prospective grad students.** "Which MBA or law programs pay off?"

**What makes it better than levels.fyi and the Scorecard site**

1. **Peer percentile on everything.** Every number gets context: "Top 4% of 812 Computer Science programs, 5 years out." The Scorecard site shows a raw median with no comparison.
2. **The school grid.** Pick 2 to 4 schools and see every shared major side by side, colored by earnings and filterable by year. This is our levels grid.
3. **"Does the school matter?"** For each major, show how much program medians spread across schools. Nursing pays about the same everywhere, while CS and finance spread widely. Nobody shows this clearly, and it's the most useful single chart for choosing a major.
4. **Major-mix adjusted school rank.** A school can rank high just because most of its students major in engineering. Averaging each school's peer percentiles across its majors, weighted by graduates, separates "pays well because of its majors" from "pays well within each major."
5. **Personal payback.** Pick a family income bracket. The site shows net price at that bracket, the 4-year cost, typical debt, earnings, and an estimated payback period.
6. **Honest trajectories.** The 1, 4, 5 and 7 year numbers come from different graduating classes. We show them as separate snapshots with cohort labels, never as one line following the same people.
7. **Mobility lens.** Pell vs non-Pell earnings at the same program, plus the share of former students earning more than a typical high school graduate.
8. **Grad school layer.** Master's degrees (13,295 programs with data, including 843 MBA-type business programs), law (180 schools) and medicine (151). Medicine numbers 5 years out reflect residency pay and get labeled that way.

**Not doing**
- Claiming the school *causes* the outcome. Selection effects are real. The site says so plainly in one place and links to it from every ranking.
- Building a recommendation engine or "chance me" tool.
- Paid features, accounts or ads in v1.

## 4. The data

### Sources
- **Field of Study file:** 223,587 rows covering every credential level. The 70,944 bachelor's rows cover 2,510 schools and 392 fields.
  - Earnings medians at 1, 4, 5 and 7 years after graduating, with cohort counts.
  - Debt (median and mean, several loan definitions).
  - Earnings split by Pell / non-Pell and sex.
  - National median / 25th / 75th per field at 1, 4, 5 and 7 years (`EARN_*_NAT`).
  - Share of graduates working in-state.
- **Institution file:** 6,272 schools, 3,379 columns.
  - Earnings 1, 4, 5 and 7 years after graduating.
  - Earnings 6 to 11 years after starting, with 25th / 75th percentiles.
  - Cost and net price by family income bracket (`NPT41..45`).
  - Admissions, SAT, size, demographics, completion, retention, Pell share, first-gen share, family income.
  - Location (lat/long), Carnegie class, locale, HBCU and religious affiliation, URL.
- **Data dictionary:** `CollegeScorecardDataDictionary.xlsx` from the Scorecard data page. Phase 0 downloads it and pins definitions for every field we use.
- **Optional later:** the full Scorecard archive (one file per past release), so we can show how a program's earnings changed across releases.

### Coverage reality
- 33,384 of the 70,944 bachelor's programs have at least one earnings number. 18,614 have all four time points. The rest are privacy-suppressed (`PS`).
- After collapsing branch campus copies, that leaves about 30,100 distinct bachelor's programs at 1,854 reporting units.
- 155 of the 307 bachelor's fields that have 5-year data have 20 or more programs. That's enough for a meaningful percentile.
- Smaller programs are suppressed more often, so the visible data leans toward larger programs. Rankings must say "among programs with reported earnings."

### Known problems and how we handle them
| Problem | Handling |
|---|---|
| Branch campuses get copies of the system-wide numbers (903 OPEID6 + field groups) | Collapse to one program per OPEID6 + CIP + credential. Show it on the main campus (`MAIN=1`) and list the branches as "reported for the X system." |
| Duplicate school names (17 in the old data) | Every URL and lookup uses UNITID. Display names get a city/state when ambiguous. |
| The 10th and 90th percentiles (6, 8 and 10 years after starting) look stale. The 90th is below the 75th at 2,869 of 3,903 schools, and the values match the 2024 release. | Leave them out of v1. Use 25th / median / 75th. Recheck each new release automatically (validation rule below). |
| The 1, 4, 5 and 7 year cohorts are different groups of graduates | Label every time point with its cohort. No connecting lines between them. |
| The "after starting" figures include students who never finished | Keep them clearly separate from the "after graduating" figures, with their own labels and never mixed in one chart. |
| Medicine and other residency-heavy fields look low early on | A field-level note config marks fields with known early-career distortion. |
| Suppression (`PS`), missing values, zeros used as missing | Parse to null at ingest. The UI shows "Not reported" and never $0. |
| Inflation and dollar year | Read from the dictionary in Phase 0. Show "in YYYY dollars" on every chart. |

### Derived metrics (defined once, in the pipeline)
- **Peer percentile:** for a program, year and credential, the share of programs in the same CIP4 + credential, with reported earnings that year, whose median is at or below this one. Only computed when the field has at least 20 programs. Below that, show the rank ("#3 of 12").
- **Premium vs field:** program median divided by the national field median for the same year (`EARN_MDN_*_NAT`), minus one.
- **Debt to earnings:** median debt (definition pinned in Phase 0) divided by median earnings 1 year out.
- **Spread score per field:** the 75th percentile of program medians minus the 25th, divided by the median, at a given year. This drives "Does the school matter?"
- **Mix-adjusted school rank:** the graduate-weighted (`IPEDSCOUNT`) average peer percentile across a school's programs, at 5 years. Only shown when it covers at least 50% of the school's graduates.

### Validation rules (pipeline fails if any break)
- UNITIDs are unique in school output. Each OPEID6 + CIP + credential appears once in program output.
- 25th ≤ median ≤ 75th wherever all three exist.
- No earnings value is 0 or negative. No percentiles outside 0 to 100.
- Row counts stay within ±10% of the previous release, or the run needs an explicit override.
- Every field used by the site exists in the dictionary snapshot.
- Report-only (warns but doesn't fail): how many 90th values fall below the 75th, so we know when the stale percentiles get fixed.

## 5. Information architecture

### URLs
Every URL includes the stable ID, so duplicate names can't collide.

| Page | URL | Count |
|---|---|---|
| Home | `/` | 1 |
| School | `/schools/boston-college-164924` | ~2,500 (bachelor's-granting with data) |
| Field (major) | `/majors/computer-science-11-07` | ~390 |
| Program | `/schools/boston-college-164924/computer-science-11-07` | ~30,000 |
| Field leaderboard | `/rankings/computer-science-11-07` (year as a tab, default 5) | ~390 |
| School rankings | `/rankings/schools` | 1 |
| State | `/states/ma` | 51 |
| Compare | `/compare?s=164924,167358,166027` | client-side; pre-render popular pairs for SEO later |
| Explore | `/explore` | 1 |
| Methodology | `/methodology` | 1 |
| Grad degrees (Phase 4) | `/grad/law`, `/grad/medicine`, `/grad/mba` plus program pages | ~1,500 |

### Global elements
- **Search** (⌘K anywhere). Matches schools, majors and states, including aliases (`ALIAS` column) and common abbreviations (BC, UMass, CS).
- **Year switcher:** 1 / 4 / 5 / 7 years after graduating, defaulting to 5. Stored in the URL and kept across pages.
- **Degree switcher** once grad degrees ship.
- **Freshness stamp** in the footer: "Data: College Scorecard, released Sep 29 2026 (fields) / Oct 22 2026 (schools)."

## 6. Page designs

### Home
- Hero: one search box with sample queries ("Computer Science at Boston College", "Nursing", "Ohio State").
- CIP family chips (Engineering, Business, Health, CS, ...) that open field pages, like levels.fyi's industry chips.
- The school grid as a live demo with 3 well-known schools preloaded. Users can swap them.
- The "Does the school matter?" chart teaser: field spread, ranked.
- Top-paying majors podium at the current year.

### Program page (the core page, like "Google L4")
1. **Header:** school name / major / degree, location, public or private.
2. **Headline card:** median at the selected year in large type. Under it, a peer percentile badge ("Top 4% of 812 programs") and the field's national 25th to 75th range drawn as a band with this program marked.
3. **Snapshots by year:** four bars (1, 4, 5, 7) next to the field's national median at each point. Each bar labeled with its cohort and size.
4. **Where it ranks:** a strip chart of every program in the field at the selected year. This program is highlighted, and hovering any dot shows that school.
5. **Cost and debt:** median debt, debt to earnings, net price at the school, payback estimate with an income bracket picker.
6. **Splits:** Pell vs non-Pell and male vs female medians, when reported.
7. **Keep exploring:** other majors at this school (ranked, with mini bars), and the same major at similar schools (same Carnegie class and selectivity band).
8. **Plain-English summary and FAQ**, generated from the data (good for SEO and screen readers).
9. **Data notes:** cohort size, suppression, branch campus note, field caveats, link to methodology.

### School page (like a company page)
1. Header: name, city, type, undergrad size, admit rate, average SAT, link to the school's site.
2. Headline: median 5 years after graduating, peer percentile among all bachelor's schools, and mix-adjusted rank.
3. Earnings 6 / 8 / 10 years after starting as a 25th to 75th band chart, clearly labeled "includes students who didn't graduate."
4. **Majors table:** every major with data, sortable by any year, with peer percentile chips and premium vs field. This is the most-used part of the page, so it gets the most polish.
5. Cost: sticker price, net price by income bracket (bar chart), median debt, completion and retention.
6. Who goes here: Pell share, first-gen share, median family income, demographics, share earning above a high school grad.
7. Similar schools, with a one-click "Compare with these."

### Field (major) page (like a title page)
1. National median plus 25th / 75th for the field at each year, number of programs.
2. Podium for the top 3 programs, then the full ranked table (links to the leaderboard).
3. Distribution histogram of program medians, with the spread score and a plain-language read ("Where you study Computer Science matters a lot: the top quarter of programs out-earn the bottom quarter by 62%").
4. Related fields in the same CIP family.

### Leaderboards
- Podium plus a dense ranked table, levels.fyi style but fully open.
- Filters: year, state / region, public / private, size band, selectivity band, minimum cohort size.
- Columns: rank, school, median, peer percentile, premium vs field, debt, cohort size.
- Every leaderboard has a share card (OG image) and a stable URL with filters in the query string.

### Compare (the school grid)
- 2 to 4 schools as columns. Rows are all majors offered by at least one of them, grouped by CIP family.
- Each cell is a colored tile with the median and a peer percentile chip. Empty cells say "Not reported" in muted text.
- Year switcher, sort by any column, and a toggle for "shared majors only."
- Summary rows at the top: overall median, net price at the chosen income bracket, debt, admit rate, completion.
- Also compare programs: "CS at A vs CS at B vs Finance at A."

### Explore
- A filterable, sortable table of all ~30,000 programs, plus a scatter view (x = net price or debt, y = earnings, color = field family).
- Filters live in the URL, so any view can be shared.

### Methodology
- What every metric means, where it comes from, and its known limits. Written for a parent, with a technical appendix.
- A "What this data can't tell you" section, linked from every ranking.

## 7. Visual direction

- **Feel:** clean, bright and data-dense like levels.fyi, but more distinctive. White cards on a soft neutral background, one strong accent color, and earnings colored on a single sequential scale everywhere, so a color always means the same thing.
- **Type:** a crisp sans for UI, tabular numerals for all money, and big confident headline numbers.
- **Charts:** follow the dataviz skill when building. A consistent palette, direct labels instead of legends where possible, a light and dark theme from day one, and colors that stay readable for color-blind users.
- **Motion:** small and quick (filters animate rows, tiles fade in). Nothing decorative.
- **Mobile:** the school grid becomes swipeable columns, and tables become cards with the key number on the left. Most parents will visit on phones.
- **Brand:** an original name and look. Nothing that imitates levels.fyi's name, logo or styling.
- Use the frontend-design skill when the design system is built in Phase 1.

## 8. Architecture

### Overview
```
College Scorecard zips ──► pipeline (Python, uv, DuckDB) ──► clean Parquet + JSON
                                                              │
                                   site (Astro, static) ◄─────┘
                                       │
                         static hosting + CDN (≈33k pages)
```

### Pipeline (`pipeline/`)
- **Python 3.12 with uv.** DuckDB for the heavy lifting: it reads the 200 MB CSV in seconds, and SQL is the clearest way to express the cleaning.
- Stages, one module each:
  - `ingest.py`: download pinned release URLs, verify sha256, unzip into `data/raw/` (gitignored), skip `__MACOSX`.
  - `clean.py`: select the columns we use, turn `PS`, empty strings and zero-as-missing into nulls, collapse branch campuses, assign slugs.
  - `metrics.py`: everything in section 4's derived metrics.
  - `validate.py`: the rules above, written to a validation report.
  - `export.py`: Parquet (canonical) and the JSON the site reads.
- A `releases.toml` records each Scorecard release (URLs, dates, checksums). A new release means adding an entry and rerunning.
- Tests: pytest on small fixture CSVs covering each cleaning and metric rule, especially branch collapse, suppression and percentiles.

### Site (`site/`)
- **Astro + TypeScript.** Astro is static-first, so all ~33k pages are prebuilt HTML that loads fast and indexes well. Interactive parts (search, grid, explorer, charts) are small islands.
- **Islands in Preact** (small and React-compatible). **Charts are hand-built SVG and HTML**, rendered on the server where possible.
- **Search:** a MiniSearch index built at compile time (≈3k schools + ≈400 fields + aliases, a few hundred KB).
- **Data for client islands:** one compact columnar JSON of all programs for the grid and explorer (estimated 2 to 3 MB raw, well under 1 MB gzipped, loaded only on those pages). DuckDB-WASM is unnecessary at this size.
- **Styling:** Tailwind with design tokens defined once (colors, type, spacing, chart palette).
- **OG images:** generated at build time per school, field and leaderboard (Satori). Shared links look good everywhere.
- **SEO:** sitemap index, canonical URLs, JSON-LD (`CollegeOrUniversity`, `Dataset`), data-generated summaries and FAQs, internal links on every page.
- **Analytics:** privacy-friendly and free (Cloudflare Web Analytics or similar). No cookie banner needed.

### Hosting
- Static files, about 33k pages. Cloudflare Pages has had a per-deploy file cap (20,000 in the past) that this would exceed.
- **Choice:** S3 + CloudFront in the `personal` AWS account. It has no file cap and already exists. Confirm the account before creating anything.
- **No runtime database or server.** DuckDB runs only at build time. Production is static files, and the grid and explorer filter a compact JSON file in the browser. A backend only appears if Phase 6 happens.
- **Cost:** start on CloudFront's Free flat-rate plan ($0/month: 1M requests, 100 GB, with WAF, DNS and S3 credits included, and no overage charges). Move to Pro ($15/month, 10M requests) when traffic outgrows it. Block AI scrapers with the included bot rules, since blocked requests don't count. The only fixed cost is the domain.
- Custom domain once a name is chosen.

### Repo layout
```
college-earnings/
  pipeline/         pyproject.toml, src/ce_pipeline/*.py, tests/
  site/             Astro project (src/pages, src/components, src/lib)
  data/raw/         gitignored downloads
  data/build/       gitignored pipeline output
  PLAN.md  README.md
  .github/workflows/ci.yml
```
The Streamlit app (`Institution_Level.py`, `pages/`, old `data/*.csv`) gets deleted in Phase 0. It stays in git history.

### Local development
- Everything runs locally with no AWS: `pipeline` builds the data, `astro dev` gives hot reload, and `astro build && astro preview` serves the exact production files.
- A sample mode (env var) builds a few hundred representative pages in seconds. Run the full 33k-page build before releases.
- Playwright end-to-end tests run against the preview server, both locally and in CI.
- The only behavior local preview can't reproduce is CloudFront's URL rewrite: a few-line CloudFront Function that maps `/schools/x/` to `/schools/x/index.html`, since a private S3 bucket has no index documents. The same Playwright smoke suite runs against the live site after each deploy to cover it.

### CI / quality
- GitHub Actions: pipeline tests + validation on fixtures, site typecheck + build of a sample (a few hundred pages), Playwright smoke tests on the home, school, program, grid and leaderboard pages.
- Performance budget: program pages under 100 KB of JS and good Lighthouse scores on mobile.
- Accessibility: keyboard-navigable search and grid, chart data available as a table, contrast-checked palette.

## 9. Build phases

Each phase ends with something usable and a clear exit check.

### Phase 0: Foundations
- Restructure the repo, remove the Streamlit app, add the pipeline scaffold and `releases.toml`.
- Download the data dictionary. Pin the definition, dollar year and cohort years for every field we use.
- Build ingest, clean, metrics, validate and export for bachelor's data plus the institution file.
- Write a methodology draft from what Phase 0 confirms.
- **Exit:** one command produces clean programs and schools tables, all validation rules pass, and the report is checked by hand against 10 known schools (BC, MIT, UConn branches, a same-name pair, a suppressed small school).

### Phase 1: Core pages (MVP)
- Design system and tokens, base layout, search.
- School, field, program and field leaderboard pages, plus methodology.
- Sitemap, OG images, JSON-LD.
- Deploy to the chosen host.
- **Exit:** every bachelor's school, field and program with data has a live page. Lighthouse mobile ≥ 90 on sample pages. Search finds any school by name or common alias.

### Phase 2: Compare and explore
- The school grid (compare), program compare, Explore table and scatter.
- "Does the school matter?" chart and field spread scores.
- School rankings page with mix-adjusted rank.
- **Exit:** a parent can pick 3 schools and see the majors grid on a phone, and a shared grid link reproduces the same view.

### Phase 3: Personal payback
- Income bracket picker (stored locally, no account) that feeds net price, payback and debt to earnings throughout the site.
- Pell vs non-Pell and mobility views on school and program pages.
- **Exit:** every program page can answer "what would this cost my family, and how long to pay it off?" with the formula shown.

### Phase 4: Grad degrees
- Master's, first professional (law, medicine, dentistry, pharmacy, vet) and doctoral programs.
- Degree switcher, grad leaderboards (MBA, law, medicine), field notes for residency and clerkship effects.
- **Exit:** a law school or MBA comparison works end to end.

### Phase 5: Growth and polish
- Pre-rendered pages for popular comparisons ("BC vs Northeastern").
- Embeddable chart widgets with attribution for counselors and journalists.
- A yearly "Scorecard release report" with the biggest movers. (Needs the historical archive, which also enables trend lines across releases.)
- Release automation: a scheduled job checks for a new Scorecard release, runs the pipeline and opens a PR with the validation report.

### Phase 6 (optional): Contributed outcomes
- levels.fyi's moat is user data. The equivalent here is graduates reporting their salary by school, major and year.
- This only makes sense once there's real traffic. It needs accounts or verification, moderation, privacy controls and a minimum count before anything shows.
- Decide later based on usage. It never mixes into the government numbers; it would always be a separate, labeled layer.

## 10. Risks

| Risk | Mitigation |
|---|---|
| People read rankings as cause and effect | One clear methodology section linked from every ranking. Use peer framing ("among programs with reported earnings"). |
| Stale or wrong fields in a new release | Validation rules, a hand-check list, and report-only checks for known issues. |
| Suppression hides small programs and skews rankings | Show cohort sizes, offer a minimum cohort filter, and state the coverage on every leaderboard. |
| Scale (33k pages) slows builds | Benchmark an Astro build with all pages early in Phase 1. If it's too slow, render program pages on demand from a CloudFront function instead. |
| Scope creep (grad, history, contributions) delays launch | Phases ship separately. v1 is bachelor's only. |
| Looking like a levels.fyi copy | Original name, design and signature features (grid, spread, mix-adjusted rank, payback). |

## 11. Revenue

Free and open stays the core: the pages are the audience engine. Revenue comes from people who need more than a page, in this order:

1. **Counselor and advisor plan.** Saved comparisons, printable family reports, and branded share links for high school counselors and independent college advisors. Recurring, low support cost.
2. **Data and API licensing.** Clean, validated program-level data and the derived metrics (peer percentiles, mix-adjusted ranks) for edtech products, lenders' research teams and journalists. The pipeline already produces it.
3. **Institutional dashboards.** Colleges' admissions and marketing teams want to see how their programs rank against peers. Sell read-only peer benchmarking, never placement or influence on rankings.
4. **Sponsored placements, clearly labeled,** only after traffic exists and never inside rankings.

Rules that protect the product: rankings are never for sale, no lead-gen forms that sell student data, and every paid feature uses the same public numbers.

## 12. Decisions

**Made**
- **Stack:** Python + uv + DuckDB pipeline, Astro + TypeScript site, Preact islands, hand-built SVG charts, MiniSearch, Tailwind.
- **Hosting:** S3 + CloudFront on the `personal` AWS account. Confirm the account at deploy time before creating anything.
- **Start clean:** delete the Streamlit app and old CSVs in Phase 0. They stay in git history.
- **v1 scope:** bachelor's only. Grad degrees come in Phase 4.
- **Historical archive:** wait until Phase 5. v1 uses the 2026 release only.

**Still open**
1. **Name and domain.** Something original. Not a play on "levels" or ".fyi."
2. **Contributed outcomes (Phase 6):** rule it out, or keep it on the table until there's traffic.
