1616 Transfer Portal — Frontier Desk

Sapphire member access pauses on departure. Returning members can sign in again with the same password when their 1616 player key, game UID and account version still match the recorded departure. Manual suspensions, deleted or merged records and older departures without evidence need review. Old sessions stay signed out. Leadership permissions follow the current roster and existing suspensions.

Logins & passwords keeps member rows and reset actions visible with content filters enabled. Long default invitations keep login details together within the chat limit.
NvSP Preferred language comes from the latest matching game profile (get.user.info.multi.uids[].lang). It is read-only in Player Details and the leadership Passport. Discord approvals and profile edits cannot change it. Site language and time zone remain separate. Unsupported reply templates use English.

Open the hosted index.html or sign-in.html using HTTP(S), then sign in with Google. Local address: http://localhost:8768/1616-transfer-dashboard-real-data/sign-in.html
Frontier Desk reads the active workspace through the portal service. Open All Players to search the complete directory. You can cancel loading and reopen it. Team Access and Reports load their account lists when selected. See deployment/frontier-desk-startup.md for verification and rollback. No player directory or fictional applications are bundled in this distribution.

SERVER 1616
In the Alliance Hub, open Players → Server 1616. Choose a shortcut for one of the six highest alliances in the latest recorded Alliance Power standings. All 1616 Players opens the server directory. Select All alliances below the comparison to see the remaining ranked alliances. All Players still searches across servers.

Alliance pages show the recorded roster, R5 and R4 leadership, and the strongest players. Power changes use the previous capture of the same board. Joined and Departed compare two recorded member lists and cannot establish exact transfer times. The server clock is UTC−2. Where only an alliance tag is available, the directory shows matching records instead of a captured roster. Select a name or row for the verified profile, or a read-only roster snapshot where no match exists. The full captured alliance list scrolls on one page. Sort by THP to compare Total Hero Power from shared player records. A dash means there is no verified value.

ALLIANCE MOVES
On Overview, Recent name changes lists three Scout observations for current Server 1616 players. The preview covers 14 days. Open View report or Players → Name history for all available records. Select a name for the profile. Tags reflect the current record. Custom layouts can add the card in Customize.

Search either name, filter by current alliance or server date (UTC−2), and choose Show more for the next 50. Undated records appear last and are omitted when filtering by date. The last known Server 1616 coordinates have their own observation time. Select them to copy, or open the player for location history. Export visible rows includes only loaded results.

On Overview, open Alliance moves → View report. The three recent changes and the longer list use the last 14 days. Times are server observation times. A missed roster appearance alone does not establish a move. A confirmed departure can have no known destination.

Masters, NvSP alliance admins and NvSP R4s can open Players → Movement report. The departures board clock shows server time. Observed is when a change was recorded. Unreviewed opens with NvSP departures over 90 server days. Select Review to record a reason. A successful save moves that entry to Reviewed, including when the reason is Unknown. All shows both groups. Switch to Reviewed or All for the breakdown and reason filters. Choose a reason bar to filter the moves, then select it again to clear it. On phones, expand Alliance moves to see the bars. Open Filters for destination, departure type, reason, sorting and dates. Use the date fields and Apply for other periods up to 366 days. Filter by origin, destination, departure type or reason. Choose Add another reason to record multiple factors for one move. Unknown stands alone. Each applicable reason counts once in its bar. The departure total and CSV count each move once. In Edit reason, choose Add reason… and enter a short category without personal details. Saving the move adds the category to the shared leadership dropdown. Cancel discards the draft. Choose Alliance merge, Power exchange or Visit when appropriate. Save Unknown to distinguish a reviewed move from an unreviewed one. Totals count moves, so one player can appear more than once. Reset clears filters within the chosen period.

Choose Edit reason for a move. Record whether the player left voluntarily, was removed, or the circumstances are unknown. Choose the reason separately, add an optional private note and save. Player Profile → Alliance moves uses the same entry. Reload before editing if another leader changed the record. The filtered CSV contains departure types and reasons and excludes private notes.

TEAM ACCESS
Sign in as raidarqn@gmail.com, open Settings > Team access, enter the teammate name and Google email, choose Transfer Team Lead or Transfer Support, then Save team access. Share the hosted portal address with them. This authorizes access; it does not send an email. The sole administrator is fixed. Leads can edit players. Supports can view players and send/reply to pings. The server checks each request. Teammates do not require direct spreadsheet access.

DATA
The one-time import contains 11,057 LWServers public-snapshot contacts for servers 1605–1636, imported September 19, 2026. It reflects the available snapshots, not instantaneous game state. Only Applicants and Prospects are eligible for subsequent manual LWServers checks. Proposed changes require approval.
SEASON 5 APPLICATIONS
In Frontier Desk, open Applicants and refresh to see new submissions. The transfer group lists the number of additional players named and the expected total when supplied. For example, 3 / 5 named means two other players have yet to be named. Open the group to see the submitted names. A listed person can still apply separately.

Open a player marked Possible group match to see who listed them, the name they used and what matched. A name alone is a weak lead. Confirm the relationship with the players before changing any records. Player details also shows the optional Discord handle. Keep contact details and other applications private. Record management retains the original submission.

Administrators and transfer leads can open Review & link to compare the suggested contact. Verify the identity before choosing a record. A suggestion leaves both records separate and does not reserve a seat. Transfer Support can review the information but cannot approve a link.

Edits are journaled in PortalChanges, with timestamps and the authenticated user. Original Applications and PortalPlayers source rows are preserved. Do not rename tabs or remove journal rows. The save bar shows Saving, Saved, or NOT SAVED. Retry an interrupted save using Retry save; conflicting edits require refresh. Do not leave while a change is unsaved.

WORKSPACE
Set actual seat capacities in Settings before approving confirmed seats; no invented limits are supplied. Personal preferences, notes, pings, history, aliases, previous names and account links are saved to the sheet. Confidential ping content is withheld from users other than sender, recipient and administrator. Spreadsheet owners still have access to its contents.
Leads and the administrator can move records to Trash. Only the administrator can restore or permanently delete them. Permanent deletion requires confirmation followed by typing the exact name; it removes the record, its pings, links and saved versions, and source application rows not shared by another record. Google Sheets version history and external copies are outside the portal deletion. Individual LWServers resets start in Record management. Leads and admin can fetch an exact-ID snapshot, choose whether to retain messages and notes, and submit a request. Only admin can approve in Data sync > Individual resets, with a second typed-name confirmation. Reset returns the record to Contact and clears application/dashboard details, aliases, previous names, account links, assignments, reminders and old activity. Source rows are removed when not shared by other records; a reset audit entry remains. General contacts remain excluded from routine bulk sync. Prospects search spans the full active directory; adding a prospect requires searching existing players first. Reminders and ping sounds work while the app is open; no email or background push service is configured. Some descriptive interface text still falls back to English.

RAMPAGE BOSS HIT REMINDERS
Under Individual Ranking, Hit reminders checks the server THP top 50 against all saved player rankings for that event day. A player who ranked on any boss can fall below the overall top 100 and still counts as having hit. Choose a boss to check just that boss. History limits the evidence to the selected time. Players missing from every saved ranking may have hit below the cutoff.

HOSTING
This local address works only on this computer. Publish these frontend files to an HTTPS host and add its hostname to Firebase Authentication authorized domains before sharing with the team. The existing Apps Script deployment is the backend; do not replace the separate application website's submission script.

ALLIANCE HUB PLAYER UPDATES
Open a player from NvSP Roster or All Players. Authorized NvSP leaders can see the birthday month and day beside the server in the profile header when available. The date is omitted when missing, withheld or invalid. The profile shows no age or birth year. Birthdays stay off roster lists, member pages and exports.

Open a player's Overview to check when a value was recorded. Use Refresh in Game statistics to see the latest saved readings. Total Individual Power, Kills and Headquarters can show a separate Directory value while the Hub catches up. Check the player UID and server before comparing readings.

The Hub checks up to 80 queued player IDs each minute. A large roster can take several passes. Refreshing Game statistics leaves the queue unchanged. After saving any edits, reopen the player to check the directory value. See deployment/passport-shared-stats.md for how updates reach a submitted Passport.

ALLIANCE HUB FIELD LOOKUP
Open Developer Tools → LW Fields Legend or https://portal.join1616.com/alliance-hub.html#lw-field-legend. Search by field name or meaning and expand a result to check its source. Active R4s, alliance administrators and master administrators can use the legend. The other Developer Tools follow their own access settings.

DATA GOVERNANCE
Open Admin → Data Governance. Master administrators can see which tables and columns exist, where their data comes from and where it is shown. The page reads structure, counts and times only, never player data. Descriptions stay in the private database. Confirming a description or deciding on an improvement saves a review only and changes no other data.

ALLIANCE HUB ADMIN
Open https://portal.join1616.com/alliance-hub.html?#admin for Leadership & Access. Use Directory to review one person or Table to compare logins. For member invitations, open Admin > Logins & passwords. The sidebar shows tools available to your role. The in-app tutorial follows your permissions and language.

See deployment/alliance-hub-admin.md for account status, private reporting, reminders, recruitment and links to the other Admin tools. For invitation and reset behavior, see deployment/member-invitation-options.md.

In Recruitment Waitlist, Find a player filters existing requests. To search server 1616 by current name, alias or previous name, choose Add Request → Find Contact. See deployment/recruitment-waitlist.md for search behavior and database checks.

ALLIANCE HUB REWARDS
Open Rewards > Claim patterns or alliance-hub.html?rewardTab=patterns#rewards with authorized Hub access. Select a period, category and player. Select #2 to compare everyone in the same position, or leave Most frequent selected to see each player's most common position and their longest streak at any position. Choose Multiple criteria for overlapping signals within one reward category. Use History to inspect the matching recipients, senders and rewards. Excel includes the filtered results and the selected player's recorded claims.

Participation counts distinct Scout records with recipients for each reward type. A pending offer and an unverified screen capture do not count. Search and the roster filter preserve the denominator. Automatic uses timed ranks without ties where available in each category and otherwise uses list positions. A sender may be shown first by design. Own shares count for participation and are excluded from position checks by default. The peer median uses other players with enough observations in that category, including those with zero hits in the chosen position.

The adjustable defaults highlight at least 90% participation with 10 claims, or at least 40% in one position or four consecutive records at that position with 10 usable observations. Streaks follow capture order. Missed records, ambiguous capture order and excluded positions break them. These are review prompts only. Coverage, player availability and eligibility are unknown. No score, accusation or penalty is saved.

REWARD TIMING
Claim time shows the game's duration or an interval from paired millisecond timestamps in the same event. An approximately equal sign marks an estimated duration. A dash indicates missing timing. See Claim patterns for median, fastest and timed claims. Sort by median to compare typical times within a single category. Sort by time range to find the smallest gap between a player’s fastest and slowest claims. This sort requires the minimum number of timed claims, initially ten. A gift with only a list position cannot tell you how fast the player claimed.

Select Fireworks > Observer delay, or filter Claim patterns to Fireworks observations. This separate series starts only at the first explicit zero-claim update on the same observer. It ends at receipt of a matching collection notification. Late starts do not have an elapsed time. Each device contributes at most one delay per event and collector. The Hub shows the median of the observed delays and the spread between the largest and smallest. Shared network or server latency remains possible. Receipt order can differ from in-game order. Do not combine these observations with ordinary Fireworks totals.

ALLIANCE ANNOUNCEMENTS
In Home → Alliance announcements, search by author or text, open Pinned, or filter by label. Copy preserves line breaks. This history contains alliance-wide posts. R4/R5 chat stays separate. Select messages to organize a group of posts or change their visibility. Make private keeps a post available to leadership and hides it from the member page. Show to members restores it. Only a master admin can delete posts.

The existing theme switch selects the Frontier tank patrol or Sapphire night flight. The transparent SVGs sit behind the feed and never handle pointer events. Keep the narrative scenes in sync with the Nova member page. Test both themes with the offline fixtures in tests/announcement-history-browser.cjs and rerun the portal language and theme audits after any edits.

WEEKLY VS STRATEGY
In Alliance Duel, select the week and open Daily limits. Choose Save week (15M Monday through Thursday), Win (conserve) (30M Monday through Thursday) or Win (push) (no maximum). Friday and Saturday start uncapped. Switch on a daily maximum to edit it in millions. Switch it off to remove that cap. Review changes before saving. Defaults keep the daily minimum at 7.2M. Saved limits remain specific to the selected week. Win (push) rewards the highest eligible total. Save and Win (conserve) require six recorded scores within the confirmed daily limits. A single missed minimum or exceeded cap disqualifies the player from the award. Save rewards the smallest excess above the minimums. In Win (conserve), compare only those who qualified all six days. The member who saved best in the last recorded Save Week wins. The current week’s total does not rank qualifiers. In either of these two modes, two unprotected days above the maximum in one week delay the regular rotation by one turn. Train rotation delays start with the week of December 21, 2026.

ALLIANCE HUB CLOCKS
Select the server or local clock to compare weekdays, dates and live times in Vietnam, Korea, Central US and Germany. Press Escape or tap outside to close.

Game access and emergency contacts
Open a current NvSP player's Overview and expand Game access & emergency contacts. Check the member's report and record leadership's assessment separately. Choose shared access with unknown names or list known players. Emergency contacts are players who can reach the member privately. Enter game names only. A shared report from either source shows a Shared badge after opening the section. Review History before sharing sensitive information. Reports do not change permissions.

Changes append revisions. History displays up to 50 entries per source and earlier revisions stay in the private database. Members can only read their latest report. Deploy the player_support migration and matching nova-auth before publishing either interface. To roll back, restore both previous interfaces and the previous auth bundle, retaining the private history.

WEEKLY TRAINS
Leadership Rotation members can conduct one Awards Train from Monday through Sunday, including weekend turns. Everyone else can still win one weekday award per week. The 06:00 Rotation Train and VIP seats are separate. If a weekday winner is due on Saturday or Sunday, check the suggested swap with the same day next week. Review conflicts before publishing. Published bookings remain in place. VIP seats and the 06:00 rotation are separate. Only weekday Awards count toward the weekday cooldown.

Next trains uses the same departures as the Member Hub. Each Weekly trains row defaults to 00:00 and 06:00 on the following server day (UTC−2). Next trains shows the actual departure day. VS weeks are unchanged.

Open Trains → Schedule → Edit departure times. Tap the clock above a name, set the server time and select Apply time. Reset to default restores the original clock. Tap names to swap crews between times. Undo reverses one change. Choose different times for the two trains on each day. Recorded attendance and past days are locked.

Publish changes updates the published timetable immediately. In the planner, Apply to draft leaves changes unsaved until Save draft or Publish. If a private draft has different times, review that draft first. The weekly image uses the published schedule. Messages default to the published schedule when available. Choose Private draft to preview a separate saved draft.

Deploy the Passport time projection and member display before enabling the train_departure_times migration and editor. Roll back the editor first. Keep the compatible readers and stored times until overrides have been reviewed.

Player status in the leadership Hub
The NvSP Roster, All Players and Player Profile show status for authorized leaders. A solid green dot means Online for two minutes after a verified roster reading. A hollow amber ring means Likely online for up to 30 seconds after a qualifying activity is recorded for a current NvSP player. A fresh Online reading always takes priority. A newer or same-second roster reading supersedes an estimate. When an estimate expires, the previous verified time returns if available. Last seen uses the recorded sign-off or an older online observation. Hover to see the exact local time and time zone. Status unknown means there is no usable evidence for this player. Server and UID must both match. Open a profile for the latest reading. No background requests are made for status.

Reported chat restrictions
Leadership → Chat Ban Intelligence (#chat-intelligence) opens the same restricted report linked from Recent bans for masters and NvSP R4 or alliance administrators. Start with Active, ordered by the nearest reported deadline. Filter by server number, exact alliance tag, name fragment or exact UID. History includes players whose last reading changed or expired. Expand a row for its latest 30 reported deadlines, or select a name for Player Profile. Times are local. Refresh checks the latest saved readings.
Directory coverage counts matching players with a current reading divided by eligible directory players before the status filter. Only named, unmerged, non-deleted records with a unique valid UID and valid server qualify. A missing or mismatched reading is Unknown. No deadline can mean zero or conflicting values. Clear and revision times describe observations, not the exact moment of release. No reading proves enforcement or a reason.
Overview → Recent bans lists up to 20 players across servers with reported chat restrictions. Only active reports appear. Rows disappear at the reported deadline. Past reports are under Player history. The countdown uses the server timestamp and elapsed time. Select a player to verify the report in Player history. Refresh reloads the reports. For a saved dashboard, use Customize → Recent bans. Storm participation bans remain under On ban.
Authorized NvSP leaders can see reported chat restrictions in the NvSP Roster, All Players and Player Profile. Hover over the countdown or expand it on the profile for the reported end and observation times in your local time zone. The countdown uses a saved deadline for the matching server. It does not verify current enforcement. It disappears at the deadline without a network request. Player history groups recent deadline revisions and records when a cleared state was first seen. Time left is measured at the first observation of each deadline and is omitted for reports first seen after expiry. The original duration is unknown.

All Players performance update
Ordinary searches and pages now check verified game ranks for the displayed players only. Member Rank filters and sorting still compare the full directory.

Player local time
The NvSP Roster, All Players, Server 1616 alliance lists and Player Profile use the player's saved Player Passport time zone. The digital display uses amber digits in Frontier and cyan in Sapphire. It follows daylight saving time and updates each minute. Profile theme and close buttons are above the status and clock. When no time zone is saved, ≈ marks an estimate based on a matching game profile country with a single time zone. The profile country may differ from where the player lives. A dash means the time is unknown or unavailable to this viewer. Player Profile shows the time below the online status when available. Green Online expires two minutes after a verified reading. AVR remains available in Rankings.

Polski
Wybierz Polski w menu języka panelu. Zmiana języka interfejsu nie wpływa na język gry w profilu gracza. Polską wersję zasad Sojuszu można dodać w edytorze zasad. Strona członków wyświetla tylko opublikowaną wersję.

Game statistics in leadership profiles
Open All Players and select a name. The directory and profile use the latest authorized game setting for a matching player ID and server. A question mark means the game selection is unset. Hidden or unavailable settings show no symbol. Names, flags and profile photos never establish gender.
Open a chevron beneath an Overview score to compare its observation date and any earlier or manually maintained value. Expand Combat & growth under Game statistics to compare power readings and battle totals. Bars use the largest displayed power component as their scale. Your saved Passport squads stay separate. Rankings use the latest board for the player’s own server and require a matching player ID. Power and HQ changes compare the preceding board only when both contain the player. Overlord rank shows leaderboard position. Building, research, squad equipment and Overlord power come from supported full profiles only. These figures may overlap. Missing evidence stays blank.
Game language shows the recorded in-game setting and its date. It is independent of the Hub interface language. For players outside NvSP it leaves the contact preference unchanged.
In All Players, Columns lets you show Headquarters and Total Individual Power. Dates identify readings used to fill gaps in Hero power, Kills and Profession level. Saved values take priority, including zero. Numeric filters use saved directory values before the page receives readings.

## VS opponent membership

Weekly VS scores keep participants in the standings. A missing opponent roster does not indicate a departure. An explicit missing mark from a roster refresh or a fresh player ID match can still trigger review. Run tests/vs-membership-postgres.mjs with PGlite to check older clients.

NvSP score excuses
In VS standings or a player's VS tab, select the protection icon. In weekly
Donations, select Excuse beside a recorded total below 35,000. Enter a brief
reason (up to 200 characters) and choose Save excuse. The player's Leadership
notes retain the reason, leader and affected date. Undo records a removal.
A donation excuse documents the decision. Scores, target filters and AVR
stay unchanged. Automatic partial-week handling requires no entry.

Select the Train penalties heading to collapse or reopen the list. The count stays visible. Search, filters and scroll position stay in place for the selected week.

Master access · Open as player
In a current Sapphire player’s profile, choose Passport → Open as player.
Keep the profile open while you use the new tab. Check the name at the top
before saving. Manage eligibility returns to that player’s Penalties section.
Refresh the member tab after a change. Exit ends access. It also ends after
15 minutes or when the profile closes. Opens and edits are recorded under
your own account. An active linked standard account is required. The private
Hold graph, credentials, messages and member submissions remain unavailable.
