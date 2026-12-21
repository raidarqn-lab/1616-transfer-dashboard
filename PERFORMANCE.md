# Loading performance

Fast loading is a top priority for every Alliance Hub change, alongside correctness and usability.

- Keep the selected page's first useful render independent of unrelated tools and tabs.
- Load feature modules when needed. Preserve navigation, edits and clear retry states when a download fails.
- Use the authorized roster's `passportSummary` for table columns and coupon totals. Load full history only for a player detail view. Do not reintroduce one history request per roster row.
- Share short-lived in-memory roster requests. Force refresh and invalidate after membership, rank or identity changes. Never persist private responses or cache permission checks.
- Parallelize independent requests with bounded concurrency. Deduplicate in-flight reads and reject incomplete totals rather than silently displaying missing players as zero.
- Test initial load, returning to a tab, rapid navigation, slow/error responses and mobile layouts before release. Keep the loading regression tests passing.
- New features should document their startup requests and avoid background work for hidden sections.

## Opening the Hub

Headings and controls appear first, with space for the account menu, shield watch and individual reports. On the overview, each card shows its caption, results and actions together. Cards that finish in the same frame appear in reading order. The weekly chart grows from the baseline on its first appearance. Opening another page gives a brief transition, including on return. Filtering and refreshing leave results still. Reduced motion shows the finished state immediately.

In Trains, the week picker stays in place during a read. If a different week cannot open, its schedule remains unavailable across tab changes. Select another week or use Reload to read it again. The entry and recovery browser tests cover the picker, access denials, independent retries and reduced motion.

The async entry module starts a fresh access check while the interface downloads. Both entry points use the same module URL so there is one check per page load. A direct link can prepare public assets in parallel. Private section reads start after authorization. Navigation becomes available while the first section finishes loading.

Account editors load with Admin. Player styles load with Records. Away data loads when the first player control or dated flag needs it. Records, Coupons and Trains hint nested module dependencies only when selected. Keep their URLs aligned with the import map.

Run `node tests/portal-entry-browser.cjs` with Playwright and Chrome to exercise a delayed main script, denied access, slow announcements, direct train links and returning to Admin after Records. The browser fixtures use simulated responses.

## Alliance overview

The overview, avatar read, menu permissions and Discord check share three request slots per document. At most one optional background request can run at a time. Opening a developer tool directly gives its permission check priority. A roster's first page also takes priority because its count determines the remaining pages. Leaving the overview discards queued reports and ignores late results. Occupied slots stay in use until their requests finish. User saves and the live shield watch run independently.

An interrupted access or overview read can retry once while the page is visible, with a randomized 450–900 ms delay outside the queue. Authentication errors, denials, invalid results and writes never get this retry. A card can retain its visible result on a transient failure if the same session and server day are active and the last update was less than ten minutes ago. Retained rows show their timestamp and stay inactive until a successful refresh. No private data goes into persistent storage.

Weekly VS checks the opponent, finals, plan and roster separately. A retry of the finals keeps the other successful results for that week in the open view. Before caching a roster, the reader checks the total, player keys and reported duel week. A denied roster read clears the directory cache.

Run `node --test tests/hub-loading.test.mjs tests/hub-overview.test.mjs` and `node tests/hub-recovery-browser.cjs` with the same Playwright and Chrome settings as the entry checks. On the offline 46-member owner fixture with 85 ms simulated latency, a fresh desktop entry went from eight simultaneous requests to four including shields. Desktop and phone each used 17 requests on a successful load. This measures peak demand per tab. Production response time depends on actual latency, other users and database load.

To roll back, restore the previous static Hub release together with its HTML, import map, styles, modules and dictionaries. These loading changes require no schema or stored layout changes.

## Player Record

Opening Overview or Canyon/Desert Storm starts the full record, the Storm renderer and one player's history in parallel. From other tabs, the renderer and history wait for focus, pointer entry or selection of Canyon/Desert Storm. History is held only for the open record. Overview and the full tab share in-flight reads and reuse successful results for 20 seconds. Refresh discards the prior result. Opening a member from the planner starts the records module and styles during the member lookup. No player histories are requested at hub startup or for roster rows.

The Overview uses the existing profile response and a separate, scoped Canyon/Desert Storm history read. Passport details are fetched only when Passport opens and reused within that open record. The Passport renderer, base catalog, growth chart and planning renderer load on demand. Base artwork is lazy-loaded. Detached Passport/history panels prevent a late response from overwriting a newly selected section. No additional roster-wide requests or persistent private-data caches are introduced.

## Roster refresh and profile edits

Player ID and unmerged-record statistics keep the existing UID index selective. The trimmed name index supports collision reviews, including archived records. The normalized alliance index supports spelling validation on save. The private profile_alliance_options table stores only player keys and the two forms of each active alliance label used by the dropdown. Row and truncate triggers keep it consistent with portal_records. Changing the eligibility or spelling rules requires updating both the initial seed and the trigger.

An open roster dialog reuses a successful public snapshot for 60 seconds. Every preview still checks live player records. The save still checks the preview digest and selection. All Players refreshes the active query after a save. Cancelling the editor restores the open overview without a request. Saving skips a redundant activity payload and keeps the subsequent authoritative profile read for account links, access and directory rank. Name searches share identical in-flight work and limit each search surface to two concurrent lookups.

Use PGLITE_MODULE with tests/profile-alliance-options-postgres.mjs and tests/nvsp-roster-refresh-postgres.mjs for database checks. Run tests/alliance-edit-browser.cjs and tests/nvsp-refresh-browser.cjs with the same Chrome and Playwright settings as the portal entry checks.

## Frontier Desk and All Players

The desk checks the session while the independent scripts and translations load. The main fonts and the 32 icons used by this page come from the portal. Team Access and Reports request their account lists on first use. Opening All Players uses the last loaded desk revision. Each directory read verifies access and revision. The search index lives only on the page and changes with the player, including nested aliases.

One offline Chrome run compared commit `897ffee` with the updated desk on the same 27,601 synthetic players, a 1440 × 930 viewport, 60 ms per script and 350 ms per simulated API response. Times are independent intervals. The API counts include the initial Toolkit check and one display preference save on each build. No player records were written.

| Measurement | Previous | Updated |
| --- | ---: | ---: |
| Navigation usable | 2,901 ms | 877 ms |
| All Players click to rows | 12,933 ms | 2,530 ms |
| First alias search | 252 ms | 200 ms |
| Repeated search | 222 ms | 153 ms |
| Directory page requests | 28 | 7 |
| API requests through repeated search | 34 | 10 |
| Peak concurrent API requests | 2 | 2 |

Actual times depend on connection speed and record sizes. The directory still transfers all authorized contacts for local search, sorting and exports. See [Frontier Desk checks and rollback](deployment/frontier-desk-startup.md).
