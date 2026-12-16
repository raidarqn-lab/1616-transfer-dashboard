# Frontier Desk initial load

Apply the concurrent index in `supabase/migrations/20261216023000_frontier_desk_startup.sql` as its own statement outside a transaction, then run the function transaction. Confirm `pg_index.indisvalid` for `transfer_private.frontier_desk_players_v1`. Deploy portal-public using the private build described in applicant-toolkit/README.md, then publish the web assets. The Season 5 deployed bundle in the repository is a historical snapshot. Keep new compiled bundles private.

The dashboard and staff messenger request `live.load` with `deferContacts`. Initial reads include applicants, prospects, transfers, deleted players, group and staff-managed contacts, account links, question links and conversation participants. The database checks access on every page. Legacy loads retain the previous response. Inbox polling and automatic Toolkit checks also use the working set. The player save reads requested keys in full, including source fields.

All Players, prospect search, group linking, duplicate matching and account linking fetch contacts in key order. A revision change restarts the read. The browser adds new records to the comparison baseline only after the last page, keeping existing player objects and unsaved changes. Canceling the dialog discards partial results.

Run `node --test tests/frontier-desk.test.mjs tests/applicant-toolkit.test.mjs` and `node tests/frontier-desk-postgres.mjs` with PGLITE_MODULE set to the installed PGlite entry file. Verify the signed-in overview and Applicants first, then test All Players, a contact search and a refresh. For rollback restore the previous web assets and function in that order. The additive SQL objects can remain in place.
