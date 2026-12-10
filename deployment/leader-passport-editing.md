# R4 Passport editing

From **NvSP Roster → player → Passport → Edit Passport**, authorized NvSP leadership can update a submitted Passport: coupons, squad types/powers, total hero power, profession, Win Win, preferred language, bases, gifts, main/alt accounts and availability. Players without a submitted Passport keep the existing read-only state.

The editor updates the same `memberIntake` record used by the member site, roster, Coupons and Win Win. It sends only changed top-level fields. Existing planning and base data are preserved when omitted. The existing PostgreSQL validator and transaction handle saves, including optimistic revisions, history and portal change events. Leadership edits are labelled in Passport history; private audit records retain the authenticated editor and changed field names. Members can still update their own Passport afterward.

Access follows the existing active Alliance Hub leadership roles: master or `r4` with NvSP assigned, and only current NvSP players on server 1616. Existing roster-generated leadership principals use those same permissions (including designated R3+ members already granted the Hub `r4` role). This change does not create accounts, change grants, or promote players. The Edge Function derives identity from a verified Google token or existing leadership session; client-provided identities are discarded. Internal SQL functions remain inaccessible to `anon` and `authenticated`.

## Review and validation

Keep this change in a draft pull request until reviewed. Do not merge or deploy as part of preparation. The pull request includes the SQL migration and the rebuilt `nova-auth` bundle, as well as the frontend, so reviewers can assess the entire change together.

Run with Node 24 and `@electric-sql/pglite` 0.3.14 installed. `PGLITE_MODULE` can point to its `dist/index.js` when installed outside this checkout.

```sh
node --test tests/passport-editing.test.mjs tests/manual-auth.test.mjs tests/player-record.test.mjs tests/coupon-data.test.mjs tests/hub-loading.test.mjs
node tests/leader-passport-postgres.mjs
node tests/member-bases-postgres.mjs
node tests/member-intake-postgres.mjs
node deployment/manual-accounts/build.mjs
git diff --check
```

`tests/passport-editor-preview.html` is a browser fixture containing fictional data and in-memory saves only. Serve the checkout locally and use it to check coupon-only saves (including zero), precise squad powers, optional squad 4, gifts, account details, weekly availability, cancel and revision conflicts. It contains no production credentials or records.

The full pre-existing suite has four failures on baseline commit `81072852259427d5d84e9e8e3dd30ebf829ce0a6`: three `overview-seat-status.test.mjs` cases refer to missing `playerAltBadge` in their VM fixture, and `seat-confirmations-image.test.mjs` expects an older request-size limit. The same four fail on this branch; the new feature tests pass. The focused pull-request workflow tests this feature and the existing member/auth compatibility paths.

## Release after review and explicit deployment approval

1. Inspect the current hosted definitions of `nova_evidence_private.member_intake_action(text,jsonb)` and `public.nova_manual_accounts(text,jsonb)`, and compare the deployed `nova-auth` source with the repository bundle. Save these definitions/bundle for rollback. Resolve any deployed-only changes before proceeding.
2. Rehearse `backend/leader-passport-editing.sql` in a staging copy with the current deployed schema. It requires the existing member-intake and base-collection migrations. It is transactional, idempotent and fails without applying changes if its expected function anchors differ. It adds no player data or public table grants.
3. Apply the reviewed SQL migration to the active project, then deploy `deployment/manual-accounts/index.bundled.ts` to the existing `nova-auth` Edge Function. Preserve its environment and gateway settings.
4. Merge/publish the reviewed frontend through the repository's existing Pages process. The editor remains hidden until the backend supplies `canEditPassport: true`.
5. Using an approved test account, verify an R4 edit, member-side readback, roster/Coupons refresh, history, stale-save rejection and revoked/wrong-alliance access. Do not use real member records as disposable test data.

For rollback, revert the frontend and restore the saved `nova-auth` bundle and SQL function definitions. Keep the saved member records and history: this change uses the existing storage format and adds only `updatedByRole` metadata. Do not delete member submissions or audit rows.
