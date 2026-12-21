# Member invitation password choices

Open [Logins & passwords](https://portal.join1616.com/alliance-hub.html?adminTab=members#admin) under Admin. Search by player or username. Choose **Create Invitation** for a new login, **Reset / Invite** for an existing one, or **Restore** to reactivate a disabled login. Review the selected player and username before saving. See the [Admin guide](alliance-hub-admin.md) for filters and reporting.

Generated temporary passwords are the default. For new invitations and resets, the server selects three random four-letter words, capitalizes each and appends three digits including any leading zeros. This gives exactly 15 characters without spaces or punctuation. Existing passwords stay valid. Administrators may instead enter and confirm a temporary password, and may edit the username in either mode. Both paths produce an editable invitation using the existing message template. Both mark the password temporary, invalidate prior sessions, and retain account links and permissions. Username changes are recorded in member username history. Duplicate usernames and stale account versions leave existing credentials and sessions intact.

Manual member passwords use 10–128 characters. The shared nova-auth service accepts this range for login, owner resets and member password changes. The separate shared alliance Welcome password service is unchanged.

Deployment order:
1. Apply `backend/member-invitation-options.sql` in the active hub project. It patches only the invitation block and fails if the deployed source differs unexpectedly. It is idempotent.
2. Build `node deployment/manual-accounts/build.mjs` and deploy the bundle to the existing `nova-auth` function, preserving its environment and gateway settings.
3. Publish the matching portal files and the nova-sapphire member login and Player Details → Account Details form with the 10-character minimum and updated translations.

Validation: 18 manual-auth tests; transactional PGlite member-intake integration (including the old-to-new incremental migration, duplicate rollback, revisions, session revocation and username history); synthetic browser checks for generated invitations, manual invitations with changed username, mismatch validation, and clearing passwords on close. Member-site check/build and 24 tests pass.
