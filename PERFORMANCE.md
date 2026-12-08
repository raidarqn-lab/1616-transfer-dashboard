# Loading performance

Fast loading is a top priority for every Alliance Hub change, alongside correctness and usability.

- Keep the selected page's first useful render independent of unrelated tools and tabs.
- Load feature modules when needed. Preserve navigation, edits and clear retry states when a download fails.
- Use the authorized roster's `passportSummary` for table columns and coupon totals. Load full history only for a player detail view. Do not reintroduce one history request per roster row.
- Share short-lived in-memory roster requests. Force refresh and invalidate after membership, rank or identity changes. Never persist private responses or cache permission checks.
- Parallelize independent requests with bounded concurrency. Deduplicate in-flight reads and reject incomplete totals rather than silently displaying missing players as zero.
- Test initial load, returning to a tab, rapid navigation, slow/error responses and mobile layouts before release. Keep the loading regression tests passing.
- New features should document their startup requests and avoid background work for hidden sections.
