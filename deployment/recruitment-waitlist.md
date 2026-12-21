# Recruitment Waitlist

Adds a leadership-only NvSP waitlist to `alliance-hub.html#recruitment` using compact expandable folio cards. Request Order sorts the oldest request date first; Priority Order stores a separate custom order. New and restored requests join the end of the priority list. New requests can select an existing server 1616 contact or use Manual Entry. Contact selection supplies the current name, alliance, HQ, total power and profile picture. Manual Entry accepts a name or confidential label and optional basic details without looking up, linking, or creating a contact. Both types share leadership-only access, request dates, notes, and priority ordering. Manual labels are visible to leadership by default. Contact search includes aliases and previous names. The stable player key is retained as the identity changes. The server number is not shown in the waitlist. Existing manual entries stay editable without a contact link, and can optionally be linked later without losing notes or ordering. Notes retain the authenticated leadership author's display name and creation time. Joined and withdrawn requests remain archived and can be restored.

## Keep name private

Only the original active owner (the AVR approver) can enable this for a new or existing request. Changes to existing cards save immediately. Revealing a request requires confirmation because it also reveals notes. Other leaders receive a stable random code, date, status and queue position. They can reorder without editing the request. Linked requests for the same contact are concealed together until the last privacy flag is removed. The waitlist contact picker excludes protected contacts for other leaders.

This controls the waitlist and its links. It does not rename a player in independent server records, retroactively erase what someone saw, or detect names typed elsewhere. Use Manual Entry for someone without an existing profile. Never copy a private identity into shared notes on other cards.

## Deployment

1. Only for a fresh installation, apply `backend/recruitment-waitlist.sql` in the existing Supabase project. It creates or upgrades private waitlist tables and adds idempotent contact-link columns and adds a guarded route to `public.nova_hub_store(text,jsonb)`. Existing content routing is retained. No Edge Function change is required: the existing authenticated `hub-content-list` and `hub-content-save` actions carry the new `recruitment-waitlist` kind.
2. After the AVR policy migration, apply `supabase/migrations/20261213024842_private_waitlist.sql`. The new UI exposes the checkbox only when the upgraded server confirms ownership.
3. Apply `supabase/migrations/20261221094900_recruitment_contact_search.sql` after the privacy migration. It replaces only the private contact search function. The existing portal works with either version.
4. Deploy `alliance-hub.html`, `alliance-hub.js`, `recruitment-waitlist.mjs`, `recruitment-waitlist-core.mjs`, and `recruitment-waitlist.css` together using the existing portal publication workflow.
5. Verify the authenticated `#recruitment` view loads its existing entries and Add Request supports both contact search and Manual Entry. Confirm the server field is absent and manual labels do not trigger contact matching. Do not copy fictional QA players into production.

## Search performance

**Find a player** filters the loaded waitlist in the browser. **Add Request → Find Contact** sends one request when submitted. **More Contacts** requests the next page. Searches use the existing server index, exclude protected identities before paging, and rank exact names before prefixes and other matches. Only the displayed contacts need full details. A page returns up to 50 players, with one additional key to detect another page. No background jobs or cached player lists are needed.

The PostgreSQL test compares results with the previous search and counts full profile builds on misses, full pages and short pages. If search eligibility or alias sources change, update the matching rules and the contact projection together.

To roll back, restore only the three-argument `recruitment_waitlist_contacts` definition and its revoke statement from `20261213024842_private_waitlist.sql` in one transaction. Recheck an alias, a protected request and a second page. Leave the privacy dispatcher and saved requests in place.

## Data integrity

Every write includes a client mutation UUID. Retrying the same operation cannot duplicate a request or note. Entry revisions prevent stale edits; a separate order revision protects priority rearrangements. Shared storage uses private RLS tables with direct public, anonymous, and authenticated grants revoked. The existing server-authenticated leadership identity controls access. No player ranks, roster records, train history, attendance decisions, or member-site content are changed.

## Checks

`tests/recruitment-waitlist-postgres.mjs` checks authorization, validation, revision conflicts, retries, independent order storage, note attribution, archive/restore, audit, manual validation and identity isolation, contact eligibility, duplicate prevention, canonical profile updates, migration repeatability, and preservation of unrelated data. It accepts `PGLITE_MODULE` for the installed PGlite module path.

The local UI harness lives outside the release checkout at `../recruitment-manual-qa/preview.html` and is not a production file.
