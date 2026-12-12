# Dashboard response-time changes

## Findings

Measured on December 11, 2026 (America/Vancouver), after PR #186:

- Successful POSTs in the preceding 24 hours: nova-bounty median 413 ms / p95 1,434 ms (2,121 requests); nova-auth median 574 ms / p95 2,196 ms (332 requests). These are aggregate edge execution timings, not per-action browser latency.
- Live click-to-content checks were approximately 3.06 s for VS and 3.06 s for the roster, including automation overhead. These are single observations, not a statistical benchmark.
- VS blocked current-week rendering on previous-week history. A 100-member roster required four network requests in two waves.

## Changes

- Opt-in roster batching returns up to 150 members through the same authorized page reader, with the same ordering and summary projection. It removes browser round trips, not the underlying page queries. Other scopes and old clients retain pagination. Mismatched counts, duplicate IDs and incomplete pages fail closed.
- VS renders current scores before historical rank checks. History updates only flag placeholders, preserving the table and independent opponent panels. No rank-review flag appears without complete historical evidence.
- Memory-only directory reads retain the 30-second TTL and share pending requests. Invalidation after edits prevents older requests from repopulating the cache. Explicit search refreshes still force a read.
- R4 announcement revisits reuse their loaded content for 30 seconds; Refresh always requests current data.

## Verification

- Browser fixtures with identical 150 ms current-week and 1,800 ms historical delays: original first score rows at 2,154 ms; revised at 427 ms. Synthetic, not a production speed guarantee.
- SQL tests cover 100/150-member batches, older clients, scope boundaries, unauthorized users, missing and duplicate rows, and unchanged stored data and execution grants.
- Tests cover background-history failure and superseded navigation, shared reads, expiration, explicit refresh, and invalidation during pending requests.
- All eight language catalogs include the historical loading message. Theme and startup-budget checks remain in place.

## Deployment

Merge the reviewed PR before applying `supabase/migrations/20261212001940_hub_roster_batch.sql`. Frontend and backend tolerate either deployment order: new frontend falls back to pagination on the old backend; old frontend never requests batches. Verify the batch against all four legacy pages and confirm public execution remains denied. Then verify live roster, Coupons and VS.
