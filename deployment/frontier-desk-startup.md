# Frontier Desk initial load

Apply the concurrent index in `supabase/migrations/20261216023000_frontier_desk_startup.sql` as its own statement outside a transaction, then run the function transaction. Confirm `pg_index.indisvalid` for `transfer_private.frontier_desk_players_v1`. Deploy portal-public using the private build described in applicant-toolkit/README.md, then publish the web assets. The Season 5 deployed bundle in the repository is a historical snapshot. Keep new compiled bundles private.

The dashboard and staff messenger request `live.load` with `deferContacts`. Initial reads include applicants, prospects, transfers, deleted players, group and staff-managed contacts, account links, question links and conversation participants. The database checks access on every page. Legacy loads retain the previous response. Inbox polling and automatic Toolkit checks also use the working set. The player save reads requested keys in full, including source fields.

All Players, prospect search, group linking, duplicate matching and account linking fetch contacts in key order. A revision change restarts the read. The browser adds new records to the comparison baseline only after the last page, keeping existing player objects and unsaved changes. Canceling the dialog discards partial results.

Run `node --test tests/frontier-desk.test.mjs tests/applicant-toolkit.test.mjs` and `node tests/frontier-desk-postgres.mjs` with PGLITE_MODULE set to the installed PGlite entry file. Verify the signed-in overview and Applicants first, then test All Players, a contact search and a refresh. For rollback restore the previous web assets and function in that order. The additive SQL objects can remain in place.

## Directory paging update

Publish the web assets together. Apply `20261221194353_frontier_directory_pages.sql` to the portal project in one transaction. This update keeps the existing Edge Function and changes only its read-only contact query. No player data, permissions or schedules change.

The query reads at most 4,000 player rows in key order and looks ahead using the primary key. A paired cursor identifies the next two starts if both are short numeric keys. Older clients can pass the opaque string back for a single page. Updated clients also accept a plain cursor. They issue at most two page requests at once, check that the first ends at the second start, and discard partial results on a gap, failed check or cancellation. Only an explicit revision retry triggers a fresh desk read. A save still uses the full authoritative record.

Run the following checks before release with local Playwright, Chrome and PGlite. Set `PLAYWRIGHT_MODULE`, `CHROME_BIN` and `PGLITE_MODULE` if the default packages are unavailable.

    node --test tests/frontier-desk.test.mjs tests/applicant-toolkit.test.mjs tests/player-alt.test.mjs tests/inline-destination.test.mjs
    node tests/frontier-desk-postgres.mjs
    node tests/frontier-loading-browser.cjs
    node tests/player-photos-browser.cjs
    node tests/sign-in-browser.cjs

For the old browser baseline, set `FRONTIER_BASE=897ffee` and optionally point `FRONTIER_LUCIDE` at a local copy of the original 1.17.0 UMD script. All browser requests are intercepted. Verify that the database returns the same records and aliases in both clients, the function remains executable only by the service role among API roles, and obsolete replies cannot populate a reopened directory.

To roll back, restore the previous web assets and let active directory reads finish. Reapply the function and grants from `20261216030500_frontier_legacy_contacts.sql`. A browser still on the updated assets can use plain cursors. No data restoration is required.
