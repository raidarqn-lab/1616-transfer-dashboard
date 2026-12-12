# Loading performance

Fast loading is a top priority for every Alliance Hub change, alongside correctness and usability.

- Keep the selected page's first useful render independent of unrelated tools and tabs.
- Load feature modules when needed. Preserve navigation, edits and clear retry states when a download fails.
- Use the authorized roster's `passportSummary` for table columns and coupon totals. Load full history only for a player detail view. Do not reintroduce one history request per roster row.
- Share short-lived in-memory roster requests. Force refresh and invalidate after membership, rank or identity changes. Never persist private responses or cache permission checks.
- Parallelize independent requests with bounded concurrency. Deduplicate in-flight reads and reject incomplete totals rather than silently displaying missing players as zero.
- Test initial load, returning to a tab, rapid navigation, slow/error responses and mobile layouts before release. Keep the loading regression tests passing.
- New features should document their startup requests and avoid background work for hidden sections.

## Player Record

Opening Overview or Canyon/Desert Storm starts the full record, the Storm renderer and one player's history in parallel. From other tabs, the renderer and history wait for focus, pointer entry or selection of Canyon/Desert Storm. History is held only for the open record. Overview and the full tab share in-flight reads and reuse successful results for 20 seconds. Refresh discards the prior result. Opening a member from the planner starts the records module and styles during the member lookup. No player histories are requested at hub startup or for roster rows.

The Overview uses the existing profile response and a separate, scoped Canyon/Desert Storm history read. Passport details are fetched only when Passport opens and reused within that open record. The Passport renderer, base catalog, growth chart and planning renderer load on demand. Base artwork is lazy-loaded. Detached Passport/history panels prevent a late response from overwriting a newly selected section. No additional roster-wide requests or persistent private-data caches are introduced.
