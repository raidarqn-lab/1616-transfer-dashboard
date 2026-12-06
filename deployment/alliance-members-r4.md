# Alliance Hub member list, responsibilities and Season 5 colours

The NvSP Roster now opens on Members, with rank filtering, rank/name/hero-power sorting, member totals and profile links. VS and donation views remain available. The list uses saved portal membership on server 1616, excludes deleted/merged/other-alliance records, and explicitly explains that recent in-game membership changes need verification. It does not claim a fresh Toolkit roster import.

The NvSP board is seeded with the 19 reviewed draft responsibilities. Leads and backups remain unassigned. Each row contains a responsibility title, lead, backup, cadence and duties/handoff notes. Shared boards have Draft or Agreed status. No portal access or rank is granted by an assignment.

The directory is fixed to NvSP, with no alliance picker or fallback to another alliance board. The default directory shows Responsibility, Talk to and Backup, with expandable cadence and duties. By person groups the same saved assignments by lead, with backup coverage separate and responsibilities without leads kept visible. Edit assignments opens the existing shared-board editor; Save updates both views and Cancel discards the local edits. The initial seed installs the same 19 proposed responsibilities in production without overwriting an existing board.

The views retain the existing Hub shell and compact type scale: 12px member-table text, 7px × 8px cell padding, approximately 31px rows, inline member counts and compact responsibility fields with expandable notes. The theme does not resize the portal typography.

The Hub-only stylesheet follows https://join1616.com/S5bg/#guide: teal #07565B, gold #E9A62B, ivory #FFF8E8, paper cream #FFF5DF, dark ink #392C23, muted brown #6B5843 and brass #D6AE65. Score success/error colours retain their meaning. Other pages do not load this theme.

## Release

1. Apply `backend/r4-responsibilities.sql` to the existing active Supabase project before releasing the frontend. It adds private tables and an idempotent dispatch branch for the existing authenticated `hub-content-list`/`hub-content-save` routes. No Edge Function deployment or new credentials are needed. Existing hub routes remain in place.
2. Apply `backend/r4-responsibilities-seed-nvsp.sql` to initialise the NvSP draft through the existing authenticated store and audit path. It only runs when no NvSP board exists.
3. Release the frontend files together through the existing GitHub Pages workflow. Versioned module/style URLs are updated in `alliance-hub.html`.
4. Check the signed-in NvSP member list, a member profile, rank filtering, search, the retained VS/donation views, and board save/reload. Check the Hub's navigation, tables and dialogs against the colour guide.

The schema migration does not create member records or officer assignments. The separate seed creates only the reviewed NvSP draft. Writes require active leadership for the selected alliance, compare revisions under a transaction lock and retain before/after audit records. Tables and internal functions have no public, anon or authenticated grants. The existing server supplies the verified staff identity.

## Validation

- `node --test tests/alliance-members.test.mjs tests/player-membership.test.mjs tests/season-contributions.test.mjs`: 10 passed.
- `PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node tests/r4-responsibilities-postgres.mjs`: passes real PostgreSQL checks for empty initial boards, alliance scopes, revoked access, saves, stale revisions, malformed fields, audit history, rerunnable migration and retained unrelated routes.
- `node --test tests/*.test.mjs`: 264 of 267 passed. The three `overview-seat-status.test.mjs` failures also reproduce on the unchanged base, due to its missing `playerAltBadge` test fixture dependency.
- Local browser fixture: rank filtering, empty board, add responsibility and save flow verified with fictional data. This is separate from production verification.
- Directory checks: two grouping tests pass; browser verified the 19-role default, unassigned people view, shared lead and backup assignments across both views, and cancel retaining the saved assignment. Temporary test names were cleared by reloading the preview.

## Rollback

Revert the frontend commit to restore the previous views and colours. Leave the private responsibilities tables and audit history intact; removing the UI does not require deleting saved board data.

The assignment editor uses a numbered spreadsheet-style table with 33px desktop rows, shared column headers and cell focus. Enter and vertical arrows move within a column. Duties open in a notes dialog and are included in the shared save. Browser checks verified 19 populated rows, keyboard movement and saving both a lead and changed notes; preview was then reloaded to remove test changes. All 19 descriptions were confirmed intact.

## Production release — 2026-12-06

Schema migration and initial NvSP draft applied to the existing Supabase project. Verified 19 roles, 19 full descriptions, zero named assignments, and no direct anon read or authenticated update grants. Frontend publication and live UI verification follow through the existing GitHub Pages deployment.
