# Nova Family Discord administration

The dedicated Discord app is Nova Family Access. The static preview uses invented accounts and never calls the Hub or Discord. Build it with `node deployment/discord-preview.mjs "/path/to/preview.html"`.

## Nova Family bot group

For every bot we create for Nova Family, add its verified Discord app account to the existing Bots role during installation. In Server Settings → Manage Roles → Bots → Manage Members, confirm the app identity and check its membership after saving. Repeat this check after a reinstall. Keep third-party apps and human members out of this setup step. Never infer a bot's identity from its nickname.

Check the bot's highest role before adding it. Discord applies the highest role across both the app's own role and shared roles. For a bot with Manage Roles, placing Bots above Admin or Leader can expose those roles. Review the order with the owner before expanding access. Keep Bots out of the player role mapping and exclude app accounts from player matching, welcome messages and nickname sync.

The approved order from highest to lowest is Admin, Leader, Bots, R4s. Check this before assigning Bots to Nova Family Access. Keep the app's individual role below Bots. Officer changes require the reviewed permissions and role positions. In approved-only mode, the owner can change reachable roles individually. Do not remove R4s moderation powers to enable sync.

## Pairing and rollout

1. Use a dedicated Discord application for Nova Family (guild 1459979477693239328). Keep the dig and feedback applications separate. Enable the Server Members Intent for the roster API. The bot needs View Channel and Send Messages in the existing welcome text channel, Manage Roles and Manage Nicknames. Keep Administrator off. Put its role above the roles it should manage and below protected staff. Confirm newcomers can see the welcome channel before verification. Existing verification requirements and channel overwrites are unchanged.
2. Apply `backend/discord-admin.sql` once to the Hub database after the reminders release. Follow it with `discord-cleanup.sql`, `discord-approved-sync.sql`, `discord-r4-nicknames.sql`, `discord-owner-roles.sql`, `discord-all-contacts.sql` and `discord-link-sync.sql` from the same directory. The owner migration requires exactly one active master with account management. It pins that identity in the private config. The patch checks the existing private dispatcher and aborts on drift. Confirm the authenticated Hub endpoint supplies staffEmail from the validated portal identity and passes through the report, command, id, revision and value fields. Never grant browser access to the service RPC. Check the project URL in the poll function for staging.
3. In the function secret manager, configure FAMILY_APP_ID, FAMILY_PUBLIC_KEY, FAMILY_WELCOME_CHANNEL_ID, FAMILY_BOT_TOKEN and FAMILY_ROLE_IDS. Keep secrets outside the repository, browser and chat. FAMILY_ROLE_IDS is a JSON object mapping exact role names to Discord role IDs as strings. Pair Member, Nova Sapphire, WaE Alliance, BaDa, R4s, R4 Sapphire, R4 WaE, R4 BaDa and Guest. The worker pins the existing WaE2 role ID in index.ts and checks it has zero server permissions. Optional direct controls support Nova Friends, Transfer Applicant, Tank Squad, Air Squad, Missile Squad, Prospector and Archivist. Check channel access for each mapped role, especially Guest. A missing, duplicated, unexpectedly renamed, managed, overly privileged or unreachable membership or Guest mapping pauses role writes. Leave FAMILY_WRITES unset for the first scan.
4. Deploy `supabase/functions/nova-family/index.ts` with its local imports, including the shared root discord-policy.mjs. Disable gateway JWT checking for this endpoint only. Interactions require the app’s Ed25519 signature. Polls require a short-lived, single-use ticket. Set the Discord interactions URL to the deployed function URL ending in /functions/v1/nova-family. Verify Discord's signed ping. Deploy the Hub HTML and JS, discord-admin.css, discord-admin.mjs, discord-ui.mjs, discord-review.mjs, discord-review-live.mjs and discord-policy.mjs together.
5. Run a single read-only scan with `select nova_evidence_private.poll_family();`. Check the resulting scan time, roles and account protection in Raid Only → Discord. Confirm the existing server accounts received no welcome prompts. Check the owner, a normal leader and a non-leader separately. Verify claimed player IDs against the game. No name or tag grants membership.
6. Once approved for ongoing operation, schedule the worker with `select cron.schedule('nova-family-sync','* * * * *','select nova_evidence_private.poll_family()');`. Test the app and controls in a controlled channel first. Set FAMILY_WRITES to `enabled` only once the server and mappings are reviewed. Use Roles & settings to enable welcome prompts, role sync, optional Guest fallback and nickname sync independently. Turn on welcomes after pairing so historical arrivals do not get prompted. Test with a consenting new arrival before wider activation.

## Approved links only

Nova Family uses the private approved_only flag. It is off in a fresh installation. Before enabling it, verify the single owner, bot identity, server, permission bits, role mappings, and review existing links. Enable the mode in the private configuration with sync and nicknames on, welcome and guest off, and increment the revision. Schedule a single one-minute poll as above. The approved-only mode has its own authorization in the database and does not need general background writes. FAMILY_WRITES set to disabled blocks both manual and automated changes.

An approval or override wakes the bot immediately. A successful write triggers a fresh scan so the Hub can confirm the saved nickname or Guest access. The recurring scan catches missed updates. The welcome prompt is a separate owner setting. It never authorizes a nickname or role change. Only an explicit Quit game rule can grant Guest automatically, including on unlinked records. Disabling role sync pauses scheduled changes including nicknames. Individual approvals and manual actions are audited.

The owner can search every nondeleted, unmerged contact with a name. Suggestions prioritize the four current 1616 rosters. Searching includes other servers, previous names, aliases, contact keys and player IDs. Linking a contact outside these rosters can sync their nickname only. A current roster match is required for automatic membership. An officer needs owner approval for automatic nickname changes, and the Discord owner, staff roles and higher positions remain protected. Only the approved R4 permission set is eligible.

## Quit game

In Raid Only → Discord members, choose Quit game on a member or verification request. The owner can review the exact role changes before saving. Switch to Guest automatically is on for new selections. It removes only Member, the four alliance roles, R4s and their alliance officer roles. It preserves all other roles, linked players, nickname and Dig preferences. The status and rule follow the Discord ID across scans and rejoins.

Turn the switch off to keep the roles currently on Discord and make changes with Manage roles. To change the choice later, open the Quit game filter and select Edit Guest rule. Either choice hides the person from matching and pauses roster rules. Mark active resumes normal matching and any eligible linked-player automation. It does not restore arbitrary past roles.

Apply the quit_game and quit_guest migrations in order, then deploy the updated nova-family worker and Hub. Existing labels default to manual roles. A Guest change is confirmed when a scan observes Guest and none of the membership or officer roles.

## Individual member review

An approved member can have one primary player and multiple alts. The primary supplies the server nickname and photo. Adding an alt requires owner verification. Switching primary retains the previous primary as an alt. Removing a player drops only the Discord roles that no remaining player or explicit override supports. Hub logins and staff permissions stay with their original player IDs.

Membership and alliance roles combine across the four current rosters on 1616. A linked WaE2 player contributes Member and WaE2 at every rank. WaE2 requests go to the owner for approval. R4 and R5 players in NvSP, WaE and BaDa contribute R4s and the officer role for their own alliance. The bot checks the configured role IDs, role positions and reviewed permissions before syncing. An unknown rank preserves existing officer roles for that alliance. Owner-approved links and later promotions from a verified R1–R3 rank can sync officer access. A leader's initial approval of an existing officer still needs owner review.

The Passport filter shows verified Dig identities and matching handles as separate hints. Neither authorizes Discord access. Protected staff can have a profile-only link. Set Guest, Unlink player, departure and rejoin clear the associated Discord alt links. Quit game keeps them.

Open Raid Only → Discord members. Scan Discord reads the current server roster. Search by server nickname, profile name, handle, in-game name, alias or ID. Suggested and No match help work through existing members without a verification form. Compare the server and IDs before approving a link. Approving a new link requests the exact game name as the server nickname. The verified message requires a fresh Discord nickname match. The separate Discord tab on a player record still controls dig alerts.

Approve & link saves the Hub link. With automatic sync paused, Rename in Discord and Apply roles to Discord each require a separate confirmation. Clear nickname restores the Discord display name. Manage roles → Automatic role rules → Reset overrides clears the manual rules after you save. Check the resulting preview before applying roles. Back to results restores the previous filters.

Manage roles works before linking. Add and Remove affect a single Discord role ID. For the five synced roles on current linked members the same controls save a persistent override and wake the worker. Return a rule to Auto to follow the roster again. Privileged roles require a separate permission acknowledgment. The bot cannot assign integration roles, its highest role or anything above it. The dig role is never part of automatic sync. Directly changing the dig role requires a separate owner action and leaves Passport preferences untouched.

Each direct action requires the pinned, active owner with account management. The worker consumes a private, single-use ticket and checks both rosters again before sending a change. It reads the results back from Discord. If that check fails, scan again before retrying because some changes may already have succeeded. No automatic retry is made. Unset FAMILY_WRITES allows owner actions and the separately enabled approved-only policy. The value `enabled` also allows configured background tasks. The value `disabled` stops both.

## Player profile links

Apply the nova_family_profile_alts migration after quit_guest. Add alt saves the Discord relationship and the shared Frontier Desk link together. The owner can use Open profile to move between the main and alternates on the Hub Overview. Make primary updates the group's main. Replace primary moves generated links to the replacement. A conflicting main blocks the edit before either side changes. Review the group in Frontier Desk under Main & alternate accounts.

Remove alt detaches the profile link created by Discord unless another manual link depends on it. Manually created links and ownership history remain. Stopping Discord management or leaving the server keeps the profile relationship. Profile edits never grant Discord roles. The migration fills in existing approved owner links and records changes in the normal portal transaction history.

## NvSP squad and profession roles

After nvsp_discord_squads, deploy the updated nova-family worker and pin the reviewed role IDs in the private family_config.nvsp_role_ids map. Match Tank Squad, Air Squad, Missile Squad, Mixed Squad, Engineer and War Leader exactly. Check family_nvsp_catalog against a fresh scan before changing the map and incrementing the config revision. A missing, duplicate, renamed, unreachable, integration-managed or elevated role suspends this rule. War Leader is a profession and has no staff privileges. Do not put these roles in the membership sync list.

Each approved primary or alt currently on the NvSP roster contributes its highest positive Passport squad power and its exact Engineer or War Leader profession. Aircraft maps to Air Squad. Mixed competes normally. A tie between types or missing data preserves existing roles for that category. No guesses come from class levels, tags, nicknames or stale directory data.

The owner authorized these six roles for protected profiles too. A separate claim verifies the current roster, Discord member revision, live role map, approved-only sync and the exact proposed changes. It cannot rename a member or change other roles. Leaving the last NvSP link removes the category roles, including preexisting assignments. Unrelated members never enter this rule. Stopping Discord management and the manual Quit game setting pause changes. The automatic Guest rule removes tracked category roles as well.

In Raid Only → Discord, open a member to see the roster choices. Manage roles lets the owner pause or resume these two categories together. A confirmed direct edit of a category role pauses them until Follow roster is selected. Departure still removes them. Confirm the result after a fresh scan. Each poll handles up to six members and up to eight category role requests.

## Welcome forms and live reviews

Apply the nova_family_welcome_review migration, deploy the nova-family worker and publish the Hub modules together. On the first scheduled scan and hourly thereafter, the worker checks the Discord application, interactions endpoint and channel permissions. The private welcome_health field holds only the status and timestamp. Check Raid Only → Discord members → Settings for any warning. In approved-only mode, turn on Welcome prompt separately. Sync can stay paused. Guest while waiting remains unavailable.

Enabling the setting starts a new window based on Discord join time. Only unprotected, unmatched human arrivals after that cutoff qualify. Earlier members do not receive a prompt. The worker claims an arrival once, even across concurrent scans. Check Activity for delivery failures. A returning player needs a new review.

The open Hub uses Supabase Realtime to request a fresh authorized queue read. The public broadcast contains only an empty object on a random topic for the owner or the eligible alliance. No identity, form field, approval or portal session is accepted from the socket. The Hub checks again after subscribing, when the tab becomes visible and after an editor or dialog releases focus. It also checks every minute while connected and every ten seconds while disconnected. The overview card does not dismiss a request. Later defers that revision for 15 minutes in the tab. A revised submission is eligible again.

## Review and role rules

Each scheduled run checks a complete, paginated roster. The bot sends a language menu to new arrivals in the configured channel. It only mentions the intended person. Existing members can reuse a menu to request access. Submissions are private and bind to the signed interaction account. A verified, active R4/R5 leader can review requests tagged for their own assigned alliance. Unknown tags, guests and overrides go to the owner. Admin is restricted to the active master with account management. Review does not change the player's rank, server or alliance. A new approval can update the existing Passport language and its history.

The worker processes up to six welcome or sync jobs per pass. It adds or removes individual mapped roles. The Hub's trusted allianceRank drives NvSP, WaE and BaDa leadership. R4 and R5 get R4s plus the corresponding alliance officer role. Missing trusted ranks hold existing officer access for review. Imported directory ranks are display evidence only. Outside approved-only mode, an explicit transfer to another server or a recognized outside alliance tag triggers the Guest fallback. Blank, deleted, unrecognized and missing records require review. Manual exceptions persist across roster changes. Set Guest clears exceptions and removes the nine managed membership roles as applicable. Review other roles separately because independent Discord permissions can still confer access. Choose **Unlink player** to return a member to Unmatched without selecting a replacement. This clears the Discord links and role overrides. Existing Discord roles, the nickname and links between Hub player profiles stay in place. For guests without a linked player, the button reads **Mark unmatched**. Rejoining requires a new review. The bot never changes channel permission overwrites.

The Activity view shows recent decisions and bot attempts. Review failed prompts manually, since an ambiguous send is never repeated automatically. Role and nickname differences are recalculated on subsequent scans. Pause welcome and sync separately to stop new actions. Set FAMILY_WRITES to `disabled` to stop both manual and scheduled Discord changes, and use `select cron.unschedule('nova-family-sync');` to halt scanning. Previously completed changes are not reversed by pausing.

## Tests

- Run `node --test tests/discord-admin.test.mjs tests/hub-loading.test.mjs tests/feedback-discord.test.mjs tests/portal-reminders.test.mjs`.
- Run `node tests/discord-admin-postgres.mjs` with PGLITE_MODULE pointing to the installed PGlite module if needed.
- Run `node tests/discord-admin-browser.cjs` and `node tests/discord-review-live-browser.cjs` with PLAYWRIGHT_MODULE and CHROME_BIN configured. Set DISCORD_PREVIEW to the generated preview file to also test the Arabic onboarding walkthrough. All browser requests to the Hub are intercepted fixtures.

## Kick a member

Apply the nova_family_kick_member migration, deploy the updated nova-family worker and publish the Hub and its language files. In Nova Family → Server Settings → Roles → Nova Family Access → Permissions, enable **Kick Members** for the integration role only. Keep Administrator off and the shared Bots role unchanged. Choose **Scan Discord** in the Hub to refresh permissions. A kick works independently of the ban list.

In **Raid Only → Discord members**, select one member, choose **Kick from Discord**, check the username and ID, then type the exact Discord username to confirm. The pinned owner can do this for reachable, unprotected members, including guests and people marked Quit game. There is no automatic inactivity rule. The worker rechecks the membership, roles and permissions before removal and verifies absence on a fresh scan. If the result is unclear, scan again before deciding whether to retry.

Existing messages and Hub player profiles remain. Departure clears the Discord account's primary and alternate player links. A kicked member can return with an invite and needs a new review. See Activity for the request and outcome.

## Bans and profile photos

Only the Nova Family Access integration role needs Ban Members. Keep Administrator off and the shared Bots role unchanged. The scheduled worker reads the complete Discord ban list by ID, without reasons, and preserves the last confirmed list if Discord is unavailable. A verified unban in Discord clears the marker on the next complete scan. The owner can review Banned, and only the owner can request a ban of a reachable, unprotected member by confirming their username. The worker checks the ID, username, join date, roles and authorization again, preserves messages, then verifies the live list. No automatic bans or name matching are involved.

An active ban marks the associated player profiles and blocks both primary and alt approval. The two names in the member comparison open side panels for the Discord member and Hub player. The Discord panel shows the last scan, separates the display name from the server nickname and links to the full Discord profile by ID. The owner panel and Quit game cards use the Discord server avatar, global avatar or default avatar. Scans clear avatar paths for absent members. Other cards keep the Hub photo rules.
