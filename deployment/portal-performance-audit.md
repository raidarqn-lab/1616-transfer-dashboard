# Alliance Hub performance audit — December 11, 2026

Scope: `portal.join1616.com/alliance-hub.html`, every registered hub section, the shared player-profile popup, browser dependencies, and supporting Supabase reads. Baseline: `6e1dacdffd329b81248b61de242aa8d9c2b87bcb` (PR 187). This is a coverage-based engineering audit, not a claim that every device, data combination, write operation, or external application has been exhaustively tested.

## Changes from this audit

| Measure | Baseline | This change |
| --- | ---: | ---: |
| Local styles requested upfront | 31 | 22 |
| Upfront local CSS source bytes | 526,543 | 352,332 (33.1% less) |
| Deferred local styles | 4 | 13 |
| Shared modules with multiple browser identities | 12 | 0 |
| Extra module instances across the complete feature graph | 13 | 0 |
| Duplicate JavaScript source bytes | 89,836 | 0 |

These are uncompressed repository bytes, not measured compressed transfers or a page-load speed guarantee. One remote font stylesheet is additional to the local stylesheet counts. The complete graph includes lazy imports and the 947,702-byte ExcelJS worker dependency; it is not the initial download. The initial local JS graph remains 29 modules and approximately 183 KB, following PR 186's reduction from 97 modules / 840 KB.

The document import map resolves old versioned references to one shared URL per file. This also prevents duplicate module state for absence flags and shared component caches. The existing stylesheet links retain their original cascade positions. The same retryable loader now waits for both the module and required styles before initializing a section. Multi-section style ownership covers contribution details inside the player profile as well as the Contributions section.

A new partial index, `transfer_private.portal_current_nvsp_name`, serves current-member queries using the existing immutable `is_current_nvsp` predicate. A production read-only EXPLAIN before the change returned 100 members after filtering out 11,143 rows: 417.886 ms, 4,453 shared buffer hits. This was a representative membership query, not a timing for the entire API endpoint. Existing Win Win and member-account roster reads use this predicate. No membership logic, grants, auth checks, table rows, or RPC contracts change.

The index migration is bounded by a 5-second lock timeout and 30-second statement timeout. It is applied from merged source. Local PostgreSQL tests establish identical results and an index-backed query plan, including departures, aliases, deletions, merged identities, server moves and rejoining. Future changes to the immutable membership predicate must rebuild the partial index. The index can be removed independently if rollback is needed; UI changes remain compatible with the previous database.

## Live section coverage

Each section below was opened on the authenticated production portal at desktop size and revisited at 390 × 844. All 20 had a document width of 390 pixels at that viewport. Large score tables retain their own scrolling. No console warnings/errors were captured in the live sweep. No broken completed images were detected among the visible section images; this does not prove every remote image or offscreen lazy image is available.

| Section | Observed readiness / boundary |
| --- | --- |
| R4 Announcements | Empty-state dashboard and search loaded |
| All Players | 25 rows, pagination and total count loaded |
| NvSP Roster | 100 members and passport summaries loaded |
| R4 Responsibilities | Saved board, coverage, work areas and search loaded |
| Recruitment Waitlist | Seven waiting requests and filters loaded |
| Alliance Donations | Current weekly member grid loaded |
| Alliance Duel / VS | Current scores and partial-week totals loaded |
| Desert Storm | Weekly DS A/B setup, plan library and team management shell loaded |
| PvP Events (Beta) | Embedded app and separate sign-in screen loaded; authenticated internals not available in this session |
| Trains | Both weekly train categories, conductors and completion controls loaded |
| Season Events | Current 100-member roster and no-events state loaded |
| Season Contributions | Season selection, totals view and import entry loaded |
| End of Season Review | Statistics, voting cards and pagination loaded |
| Events | Filters and no-matching-events state loaded |
| Shop Calendar | Seven-day calendar and empty state loaded |
| Member Announcements | Existing announcement and editor loaded |
| Alliance Guidelines | Alliance/language selectors, draft and published-version controls loaded |
| Admin | Account directory and tool disclosures loaded; no access changes performed |
| Coupons | 100 member rows loaded |
| Win Win Pairings | Active pairings, waiting/details and search controls loaded |

The shared profile was opened from the roster. All 13 tabs were inspected: Overview, Passport, Alliance Duel, Alliance Donations, Desert Storm, Canyon Storm, Legacy Bounties, Trains, Season Events, Season Contributions, Notes & Follow-Ups, Membership Plans and Reports. Deferred Passport, DS, train-history and contribution reads were explicitly allowed to finish. Production writes, uploads, roster refreshes and destructive controls were not exercised for this read/loading audit.

## Source and asset findings

- `nova-bounty-review.js` remains the largest first-party module at 156 KB. It already loads on demand, but roster/VS/admin still share its broad dependency graph. Further splitting is a worthwhile separate refactor with profile/import regression coverage.
- ExcelJS is approximately 948 KB, loaded inside the export worker when required. It is not part of hub startup. Keep that isolation; replacing it needs export-format compatibility testing.
- Profile roster images already use lazy loading, asynchronous decoding, explicit dimensions and a fallback. Do not add whole-roster eager image preloads. Avatar endpoint latency is separately measured below.
- Shared clocks use one timer and skip hidden-document updates. Translation work batches changed DOM roots; dictionaries load by selected language. Existing search debounce, pagination and bounded session read caches are retained.
- The remaining upfront CSS includes broad legacy selectors and cascade overrides. The audit establishes safe deferral for nine more files; it does not establish that every unmatched selector is dead code. Wholesale deletion/minification or a replacement style system is not included.
- Some battle/season/profile features still read the complete shared content list, and VS still uses paginated score reads. Current content has approximately 48 records, so there is no evidence for a broad caching/schema rewrite here. Preserve explicit refresh and mutation invalidation when optimizing further.

## Backend measurements

Successful POST execution times from the preceding 24-hour Supabase log window, aggregated once during this audit. They exclude browser download/render time and group several actions together.

| Endpoint | Requests | Median ms | p95 ms | Max ms |
| --- | ---: | ---: | ---: | ---: |
| nova-bounty | 2,267 | 413 | 1,435 | 3,208 |
| nova-auth | 339 | 572 | 2,187 | 3,667 |
| nova-drive-connect | 239 | 932 | 2,054 | 6,388 |
| nova-avatar | 84 | 280 | 852 | 1,335 |
| portal-public | 2 | 1,468 | 1,554 | 1,563 |

The two-request public sample is too small for conclusions. Cumulative `pg_stat_statements` highlighted `nova_manual_accounts` (~355 ms mean), `nova_matching_store` (~446 ms for its dominant query shape) and `nova_train_store` (~219 ms). These multiplex actions and include historic conditions; they are investigation leads, not endpoint-specific benchmarks. The older Transfer Hub state-page RPC dominates total database time by volume, but belongs to a separate application and is not refactored in this hub change.

Schema/index inspection and table statistics found heavy reads on `portal_records`. Existing primary-key, server, UID and application indexes remain. The targeted current-membership predicate was verified with EXPLAIN ANALYZE before selecting an index. No indexes were added just because a small table used a sequential scan.

Advisor coverage was complete for security, performance and health. Performance info notices include unindexed foreign keys, archive tables without primary keys, unused indexes and fixed Auth connection allocation. They do not establish a live hub bottleneck and are left unchanged. See [Supabase query optimization](https://supabase.com/docs/guides/database/query-optimization) and [foreign-key index guidance](https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys). Existing security notices were unchanged and are outside this performance migration.

## Validation and reproducibility

- `node deployment/portal-performance-audit.mjs --compare=6e1dacdffd329b81248b61de242aa8d9c2b87bcb` reports complete dependency identities, duplicate bytes and initial/deferred CSS.
- `node deployment/portal-startup-audit.mjs` guards the initial static graph separately.
- `node --test tests/hub-loading.test.mjs tests/portal-theme.test.mjs tests/train-schedule.test.mjs tests/train-awards-plan.test.mjs tests/vs-performance.test.mjs tests/win-win-dashboard.test.mjs`: 52 checks passed locally.
- `PGLITE_MODULE=<pglite module path> node tests/hub-current-roster-index-postgres.mjs` verifies actual PostgreSQL index behavior and immutable-predicate membership transitions.
- Language audit passes all eight catalogs, placeholders and reviewed source coverage. No translations changed.
- A local browser fixture with 600 ms delayed API reads verified lazy style attachment, shared module resolution, section switching and no browser console errors. Its DOM-recorded resource list showed no duplicate module URLs after opening records, contributions, review, trains and responsibilities. It excludes private player data and blocks writes.
- Existing tests verify failed style/module retries, rapid-click single initialization, stale-response/cache invalidation, and independent VS-history readiness. PR 187's controlled 150 ms current / 1,800 ms history fixture previously established that history no longer blocks current scores.
- Arabic mobile checks in dark and light themes verified deferred review styles. They also exposed pre-existing header crowding (clocks and account controls can overlap content at narrow widths); the zero-overflow result must not be interpreted as complete mobile visual perfection.

## Remaining limits and follow-up priorities

1. PvP Beta's authenticated dashboard is a separately hosted application and was not audited internally. Its embed/sign-in boundary is verified.
2. Real low-end Android/iOS CPU and network-throttled field measurements, Core Web Vitals percentiles, cold CDN/cache samples and long-session heap profiling are not available from this browser session. The 600 ms fixture is a controlled response-delay check, not a simulated mobile radio or a Lighthouse score.
3. Split the remaining records/profile/import module only with focused regression tests. Keep export workers lazy and avoid preloading every section.
4. The follow-up mobile layout correction removes the fixed 56-pixel header height, gives clocks/controls separate rows, wraps section headings, and keeps collapsed navigation within the mobile viewport. Local checks passed at 320 pixels in all eight languages and across 11 section heading layouts at 390 pixels.
5. If slow requests remain after the index deployment, add bounded action-level timings to identify which `nova-auth` / `nova-bounty` actions dominate the tail before changing more queries. Do not log tokens, identities or payloads.

Release procedure: draft PR, checks, diff review, ready/merge, Pages verification, apply the index migration from merged source, re-run the membership EXPLAIN and live read checks. Production verification results belong with the release record; pre-deployment baseline values above are not presented as post-deployment measurements.

## Release verification and navigation follow-up

PR 188 merged as `8979d7c2e17e07e3a4e1f48bc4884325f24a18de`; all four CI checks and Pages deployment 48908040044 passed. The index migration was applied from that merged source. Production EXPLAIN used `portal_current_nvsp_name`, returned the same 100-member count, and took 6.414 ms versus the 417.886 ms baseline (single observations, not a fleet-wide speed claim). Advisor warning categories and coverage were unchanged. Live deployed reads verified 25 directory rows, 100 roster members, season-review metrics and Win Win loading completion; no console errors were captured.

The sidebar follow-up renders all 20 entries in the initial document. Regenerate it with `node deployment/hub-navigation-build.mjs` whenever the canonical labels, icons or ordering change; the existing loading CI suite checks that it matches the registry. A one-time 180 ms fade/4-pixel slide, staggered by 14 ms per entry, finishes in 446 ms. It does not depend on feature downloads, does not replay on navigation, and is disabled for reduced-motion preferences or keyboard focus within the menu.
