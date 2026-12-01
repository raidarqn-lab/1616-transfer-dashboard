# Website analytics rollout

Database migration installed and rollback-only assertions passed in production on 2026-12-01. Client publication follows this migration; use the checks below for future rollouts.

## Deployment order

1. In project `dycbjythqwumyzseskfh`, confirm `transfer_private.applications` has `payload` and `created_at`, `portal_control` has `singleton` and `admin_email`, and `public.nova_hub_store(text,jsonb)` remains restricted to the service role. The existing `nova-bounty` edge handler must verify the portal token and overwrite `staffEmail` before forwarding `hub-content-list`.
2. Execute `backend/website-analytics.sql`. It creates new analytics tables/functions and adds one branch to the existing hub router. It does not alter application or contact records.
3. Execute `backend/verify-website-analytics.sql`. All test fixtures roll back. Resolve any failed assertions before deploying clients.
4. Publish the Join1616 tracker plus its homepage/form integration and publish the Frontier Desk module, stylesheet, and `live.html` navigation change.
5. Check the live owner account: Analytics opens, date ranges and refresh work, and switching tabs preserves the existing applicant filters. A non-owner account must not access the report.
6. Check a normal public page visit and language choice. Do not create test applications in production. Confirm the daily report receives the visit; exact unique human counts are not claimed.

## Server time

Analytics matches Frontier Desk’s server clock: Pacific wall time plus five hours. Server midnight is 19:00 America/Los_Angeles throughout the year. Date ranges, daily grouping, the tracking-start date, and the updated timestamp use this convention. Existing UTC event timestamps remain unchanged. Apply `backend/website-analytics-server-time.sql` to an already installed analytics database.

## Counting and privacy

- Visits use session storage and reset after 30 minutes without a recorded event. Separate browser tabs can count separately.
- Estimated visitors use a random first-party browser identifier expiring after 30 days. Storage restrictions, privacy signals, blockers, multiple devices, and automated traffic affect accuracy.
- The tracker respects Do Not Track and Global Privacy Control. It sends only fixed event/language/source categories and random IDs, never form answers, names, codes, or full URLs.
- Saved Season 5 applications are counted from the private application table, separately from browser-reported completions. Earlier unrecorded traffic cannot be reconstructed.
- Public collection has no read access, rejects extra keys and invalid categories, and caps accepted events per session and per day. The Origin check is an additional filter, not proof that an event is human or authentic.
- Reports require the existing owner identity and return aggregates only. No additional paid analytics provider is introduced.

## Validation performed

- Browser harness: 12 passing checks covering privacy signals, blocked storage, expiry, session renewal, deduplication, allowlisted payloads, lookup-code exclusion, chart escaping, and zero-denominator completion rates.
- Desktop and 390px mobile preview inspected; date changes, empty states, and connection errors exercised with clearly labelled synthetic fixtures.
- Both SQL files parsed as SQL and PL/pgSQL with pglast 7.25. Database assertions also passed in production on 2026-12-01; all synthetic fixtures rolled back. Live client checks follow publication.

Serve the repository locally and open `tests/website-analytics.test.html` for the browser harness or `tests/website-analytics-preview.html` for a synthetic design preview. The preview never calls the live analytics endpoint.

## Revert

Revert the client deployment to stop new tracking and remove the tab. Keep analytics tables intact for review; do not drop collected data as part of a routine rollback. The added router branch is inert while no client calls it.
