# Tosson Environmental Analytics

PFAS and environmental data services, public-sector research opportunities, and the Carolina PFAS Weekly archive.

**Package 2 · Public edition.**

[One-page research brief (PDF)](RESEARCH.pdf) · [Editable research brief](RESEARCH.md) · [Complete file tree](TREE.txt) · [Platform limits](PLATFORM.md)

## Preview the supplied build

From the extracted repository folder, run the following command. The included out directory is a working snapshot.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory out
```

Open http://127.0.0.1:8000. Stop the preview with Ctrl+C. To compare two sites at once, use a different port for the second site. Each origin has its own browser storage.

## Run locally

Use Node 22 or later and Python 3. The pinned lockfile and local fonts allow the production build to use committed data once npm dependencies have been installed.

```sh
npm ci
npm run build
npm run preview
```

Open http://127.0.0.1:8000 in a browser. Each package runs at the root of its own origin. The preview server binds to the local computer. The public directory is regenerated at build time. Edit the source site.js, optional site.css, assets, and data directories.

## Cloudflare Pages

Connect this repository to Pages with production branch main, root directory set to the repository root, build command `npm run build`, output directory `out`, Node version 22 or later, and no server adapter. The preset can be None or Next.js Static HTML Export. Use the provider's normal dependency installation or `npm ci`. The generated pages are plain static files with directory-style URLs. Push reviewed data and code to trigger a new build. The dated [hosting limits and cost assumptions](PLATFORM.md) include Vercel settings and terms.

**Public sources.** Files under data are published as static assets. Keep credentials, personal application notes and private exports outside this repository. Local data changes become the public snapshot after Muse reviews, commits and pushes them.

## Handoff to Muse

**Purpose and audience.** Procurement officers, research collaborators and journalists can review scopes, vendor credentials, funding notices and published issues. The existing [Tosson platform](https://tossonanalytics.com/) maintains the monitoring dashboards, raw data, county pages and regulatory analyses. This package links to those resources, the existing contact channel and the capability statement. Sponsor status and deadlines are public. Each visitor’s optional application stages stay in their own browser.

**Weekly update.** Use Python 3.10+ on Linux or macOS with the standard library and a current IANA timezone database. No keys or accounts are required to update the data. Run from the repository root.

```bash
python3 scripts/refresh.py --review-out /tmp/tosson-grant-review.json
python3 scripts/refresh.py --validate
npm run build
```

1. The script downloads the newsletter’s public RSS feed. It merges on canonical issue URL, retains editions that have left the feed and preserves curated titles and correction links. New rows receive the publisher’s title and date. A reviewer may add a short summary, topic tags and an erratum. The feed reports the send date in UTC. The script converts it to America/New_York for publication. Buttondown’s inaugural dispatch was November 11, while the main website posted its own copy on November 16. [RSS feed](https://buttondown.com/carolinapfasweekly/rss) · [Feed specification](https://docs.buttondown.com/email-to-rss) · [Inaugural web edition](https://tossonanalytics.com/insights/2026-11-16-issue-0-carolina-pfas-weekly)
2. The same run POSTs three public Grants.gov searches, using `PFAS`, `drinking water`, and `environmental monitoring`, with `oppStatuses=posted`. It reads up to 25 hits per term, filters opening/closing dates when present and deduplicates by federal opportunity ID. `--per-term 100` expands each first page. The review file records both catalog totals and rows retrieved. Search is bounded discovery. It can miss relevant listings. [Endpoint documentation](https://www.grants.gov/api/common/search2)
3. In the review file, `sponsorReview` lists each public record’s notice and cross-check links, including SERDP, NC Commerce, FAS, SEJ, Pulitzer and NSF. Open the sponsor’s notice and current amendments; check the applicant type, available round, amount, time zone and whether a contractor must compete. Mark a withdrawal or pause explicitly. Confirm the current NC balance with Commerce if applying and check SEJ’s members-only closing hour. Check for changes to the PI rule before representing an NSF opportunity as actionable for a specific founder.
4. Edit `data/site.json` for human-reviewed changes. Set the affected record’s `verifiedOn` and update `asOf` when reviewing the register. Online availability alone never advances the verification date. The site labels elapsed deadlines automatically and changes aging open/rolling records to “Recheck sponsor” after 30 days. The latter is an editorial review interval. If one upstream service is unavailable, the command exits with an error before publishing a partial combined update. Run `--archive-only` or `--funding-only` for independent work. `--validate` works offline. `--as-of YYYY-MM-DD` applies an explicit date cutoff to current discovery results and feed items. It does not recreate historical search results.
5. Verify the legal name, SAM status, CAGE and NC vendor registration with the owner and issuing registries quarterly and before an award. The [company profile](https://tossonanalytics.com/about) supplies the published identifiers. Neither a SAM listing nor a research grant establishes a contract award or professional licensure. Keep private outreach, application decisions and unpublished materials out of this public repository. Commit reviewed changes and let Muse’s delivery process deploy them.

### Data schema

| File and field | Meaning |
| --- | --- |
| `data/site.json → asOf` | ISO date of the last editorial funding snapshot. |
| `organization`, `services[]` | Public business identity and source links. Each service has a target audience, scope, deliverable and inputs to request. |
| `opportunities[] → id, title, funder, sector, instrument` | Stable slug and display strings. `Business`, `Individual` or `Eligible lead only` in `route` identifies the applicant path. |
| `status, verifiedOn, deadline, deadlineAt, deadlineNote` | Sponsor status (Open, Rolling, Paused, Closed or Withdrawn), editorial check date, calendar cutoff and optional ISO timestamp with offset. A null date records a rolling call. A null time preserves an unknown cutoff hour. |
| `amount, fit, eligibility, nextStep` | Human-readable award type/size, project fit, participation conditions and next action. An award for a lead organization does not represent a consultant’s fee. |
| `source, evidence[]` | Official URL and zero or more supporting `{label,url}` links. Prefer amended notices and signed program instructions over catalog text or news releases. |
| `newsletter, issues[]` | Publisher URLs and editions. Each edition has a stable ID, optional issue number, local send date, short headline, summary, original URL, optional `correctedUrl` and `tags[]`. Section summaries are original, and publication remains with the issuer. |
| `data/routes.json` | Static destination, title and description for `/funding/` and `/archive/`. |
| Browser shortlist | Origin-local storage under `tosson.funding.shortlist.v1`, containing only opportunity IDs and the visitor’s selected stage. Export the current view for a CSV copy. |
| Optional review JSON | Saved outside the repository. Contains collection date, query coverage, deduplicated federal metadata, URLs, and existing records to review. Unreviewed search hits stay out of the public register. |

**Program-specific source notes.** North Carolina’s FY27 Incentive PDF prints “EST” for June 30. The site preserves the printed wording and flags exhaustion of funds. The matching notice listed for a December 14 release falls after this edition’s review date. The NSF summary’s ownership wording is less precise than SBA’s formal majority/control rule. For ordinary individual ownership, use SBA’s more-than-50% test and NSF’s full solicitation for the PI’s employment requirement. [NC program](https://www.commerce.nc.gov/grants-incentives/technology-funds/one-north-carolina-small-business-program) · [SBA eligibility](https://www.sbir.gov/faq/eligibility-requirements) · [NSF solicitation](https://www.nsf.gov/funding/opportunities/small-business-innovation-research-small-business-technology/nsf26-510/solicitation)

**Public archive accuracy.** The publisher’s corrected Issue 3, dated December 3, excludes lithium from its PFAS figures. The dispatch headline predates the correction. Preserve the correction link through RSS updates. Eligibility and award decisions belong to the funding sponsor. Reporting grants require an editorial project, separate from marketing or client deliverables. [Issue 3 correction](https://tossonanalytics.com/insights/2026-11-30-issue-3-carolina-pfas-weekly) · [SEJ](https://www.fejrivers.org/) · [Pulitzer Center](https://pulitzercenter.org/grants-fellowships/opportunities-journalists/us-local-news-reporting-grants)

## Source and generated files

The static page shell lives under pages and components. site.js implements this edition’s controls. The build assembles the content of assets and data into public, and exports all routes to out. TREE.txt lists every supplied file, including the compiled preview. Git ignores generated output and local dependencies. Source edits belong outside out and public.
