# Recruitment Waitlist

Adds a leadership-only NvSP waitlist to `alliance-hub.html#recruitment` using compact expandable folio cards. Request Order sorts the oldest request date first; Priority Order stores a separate custom order. New and restored requests join the end of the priority list. New requests select an existing server 1616 contact, which supplies the current name, alliance, HQ, total power and profile picture. Contact search includes aliases and previous names. The stable player key is retained as the identity changes. The server number is not shown in the waitlist. Existing manual entries remain available and can be linked to a contact without losing their notes or ordering. Notes retain the authenticated leadership author's display name and creation time. Joined and withdrawn requests remain archived and can be restored.

## Deployment

1. Apply `backend/recruitment-waitlist.sql` in the existing Supabase project. It creates or upgrades private waitlist tables and adds idempotent contact-link columns and adds a guarded route to `public.nova_hub_store(text,jsonb)`. Existing content routing is retained. No Edge Function change is required: the existing authenticated `hub-content-list` and `hub-content-save` actions carry the new `recruitment-waitlist` kind.
2. Deploy `alliance-hub.html`, `alliance-hub.js`, `recruitment-waitlist.mjs`, `recruitment-waitlist-core.mjs`, and `recruitment-waitlist.css` together using the existing portal publication workflow.
3. Verify the authenticated `#recruitment` view loads its existing entries and Add Request finds server 1616 contacts. Confirm the server field is absent. Do not copy fictional QA players into production.

## Data integrity

Every write includes a client mutation UUID. Retrying the same operation cannot duplicate a request or note. Entry revisions prevent stale edits; a separate order revision protects priority rearrangements. Shared storage uses private RLS tables with direct public, anonymous, and authenticated grants revoked. The existing server-authenticated leadership identity controls access. No player ranks, roster records, train history, attendance decisions, or member-site content are changed.

## Checks

`tests/recruitment-waitlist-postgres.mjs` checks authorization, validation, revision conflicts, retries, independent order storage, note attribution, archive/restore, audit, contact eligibility, duplicate prevention, canonical profile updates, migration repeatability, and preservation of unrelated data. It accepts `PGLITE_MODULE` for the installed PGlite module path.

The local UI harness lives outside the release checkout at `../recruitment-contacts-qa/preview.html` and is not a production file.
