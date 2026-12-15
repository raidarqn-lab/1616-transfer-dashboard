# Player directory and game photos

The importer reads published LWServers snapshots through the separately installed LWToolkit client. It maps Toolkit `profilePictureUrl` to the portal's `avatarUrl`. Only HTTPS URLs on `lastwar-cdn.akamaized.net` are accepted; unavailable source photos never erase existing pictures, and uploaded/custom pictures remain untouched.

1. Run `collect-player-directory.mjs TOOLKIT_ROOT PRIVATE_OUTPUT`. The source manifests determine available servers, beginning at 1575. The pinned catalog's endpoint is not treated as an observed server. Exports and per-server evidence hashes remain outside this public repository.
2. Read current `transfer_private.portal_records` and reserved `season4_archive.retired_players` keys through the private database connector. Save those reads outside the repository.
3. Call `planDirectoryRefresh(existingRows, sourceEnvelopes, {minServer: 1575, maxServer, retiredKeys})` from `backend/player-directory-refresh.mjs`. Choose the maximum server explicitly. Save the plan privately and review its counts and identity-review list.
4. Run `run-player-directory-refresh.mjs PLAN PRIVATE_OUTPUT SUPABASE_CLI preview`. Every proposed update executes against the deployed commit routine inside a transaction that rolls back. Every source server in the selected range must be present.
5. Apply a reviewed plan with the same command using `apply EXACT_PLAN_DIGEST`. The runner uses 500-row transactions and retains private results for each chunk. Completed chunks are safe to retry. Changed identities or concurrent edits fail the affected chunk; rebuild the plan before retrying those changes.
6. Verify directory counts, image coverage, source dates, and preservation of member and application data after the import.

Exact player IDs determine matches. Archived IDs, ambiguous identities, and unlinked name collisions are retained for review. A partial snapshot never creates NvSP membership or marks missing players as departed. Source-owned directory fields can refresh only from newer observations; leadership edits and member Passports remain protected. Picture freshness uses the source observation time, not the time the file was downloaded.

Each transaction compares the actual saved profiles with the authorized patches after deployed triggers run. Application counts, the complete saved Passport hash, and NvSP membership must remain unchanged. A mismatch rolls back the whole chunk. Per-field provenance, source URLs/hashes, previous values, and name history support review.

Validation: `node --test tests/player-directory-refresh.test.mjs`; run `tests/player-directory-refresh-postgres.mjs` with the existing `PGLITE_MODULE` installation for transactional checks. The latter covers rollback, protected fields, stale revisions, idempotency, changed chunk boundaries, photo-only updates, and unexpected database-trigger mutations.
