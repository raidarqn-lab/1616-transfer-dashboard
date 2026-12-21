# Alliance Hub Admin

Open [Admin](https://portal.join1616.com/alliance-hub.html?#admin) from the sidebar. The Hub checks permissions before opening a tool, including from a bookmark. The question mark in the header opens a tutorial in the selected language.

## Check a leader’s access

1. Open **Leadership & Access** and search by name, username or alliance. **Active** includes people with access to either the Hub or the Transfer Portal. **Review** highlights active alliance leader logins whose recorded rank or alliance needs checking. A warning never changes permissions.
2. Use **Directory** to inspect one person and their linked logins. Use **Table** to compare individual logins. A person with one active login and one revoked login can appear in both filters.
3. Choose the correct sign-in, check its linked player and alliance scope, then review the proposed changes before confirming. Use **Open profile** when a player is linked. Matching names alone do not establish identity.

## Invite a member

Open [Logins & passwords](https://portal.join1616.com/alliance-hub.html?adminTab=members#admin). **Needs Login** covers members without an account. **Temporary password** shows active accounts still using their temporary password. **Disabled** covers existing accounts that can be restored. Submission status is separate. **Awaiting Details** includes members without a recorded Player Details submission. The date beside **Submitted** is the last saved update in your device’s local time.

Switch between **Table** and **Cards**. The counters cover the roster. The Player Details indicator shows how many people in your filtered results have submitted details, across all pages. Choose a player name for their profile or use the action on their row to [create, reset or restore a login](member-invitation-options.md). Owners can use **Find an account** for other account maintenance.

## Download a summary

Select **Export** in either directory to check counts and percentages for the current results. Choose Excel for a sortable worksheet or PDF, PNG or JPG for a chart. The timestamp is in UTC. A person counts once per category, even with multiple matching leadership logins. Categories overlap, so percentages can add up to more than 100%.

These reports contain totals and category labels. Names, search text, login details and messages stay out of the files. A narrow filter can still identify a small group. Share reports only with the intended audience.

## Manage the roster and recruitment

- Use [Ownership Reconciliation](https://portal.join1616.com/alliance-hub.html?adminTab=ownership#admin) to compare the two records for a possible change of owner. The signed changes in HQ, power and kills are calculated from the later record minus the earlier one. A missing value leaves that comparison out. Review the warnings and linked profiles before deciding who owns the account. A change in stats alone cannot establish ownership.
- Use [Tag Manager](https://portal.join1616.com/alliance-hub.html?adminTab=tags#admin) to design tags and manage assignments. Open a tag to search its players or sort them by name, newest assignment or alliance. Open the report beside the assignment controls to see the distribution.
- Open [Recruitment Waitlist](https://portal.join1616.com/alliance-hub.html#recruitment) to compare when someone applied with their current priority. Filter by **Waiting**, **Joined NvSP** or **Withdrawn**. **Archived** combines joined and withdrawn requests. Open a linked player directly from their row or expand the request to manage it. Masked requests keep their profile links hidden.

## Manage reminders

[Portal Reminders](https://portal.join1616.com/alliance-hub.html?adminTab=portal-reminders#admin) controls which private reminders members see on Sapphire Home after refresh. Choose a category, search for an event or filter by **On** or **Off**. Select **Compact** to hide explanations. Each switch saves immediately. Wait for confirmation before leaving.

[In-Game Reminders](https://portal.join1616.com/alliance-hub.html?adminTab=game-reminders#admin) prepares text for manual copying. Pick a template, use `{player}` for the game name, then choose recipients. Use **Selected** to check the recipient list before copying. Check each preview and its 500-character limit before copying. **Save template** shares the wording with other admins. Sending remains manual.

If another admin saved first, use **Reload** in the warning. Unsaved draft text and selections for players still on the roster survive this in-panel reload. Review the draft before saving again. A full page reload discards unsaved drafts.

## Maintenance and verification

The [Admin artwork gallery](https://join1616.com/S5/admin/) offers the landscapes and insignia as SVG sheets and individual PNG downloads for both themes. The left menu uses the standard Hub line icons and spacing.

The Hub loads `admin-profile.css` only for Admin and recruitment. It uses Barlow Condensed for headings and counts, with the existing Hub font for player names, form values and supporting text. Role and alliance labels stay visible while you edit. The identity artwork sits with the selected player or ownership case on wider screens. Keep these styles scoped to Admin so the Player Profile keeps its own controls.

The directories share `admin-directory.mjs` and `admin-directory.css`. They pass counts to `admin-export.mjs` on demand. Keep authorization, version checks and account mutations in the existing services. The Admin interface uses the existing account, roster, waitlist and reminder data contracts. It requires no new database migration.

Run these checks from the repository root. Browser checks use synthetic fixtures with network interception. Follow the [language review process](../PORTAL-LANGUAGES.md) for interface copy changes.

```sh
node --test tests/admin-directory.test.mjs tests/leadership-access.test.mjs tests/portal-reminders.test.mjs tests/recruitment-waitlist.test.mjs
node tests/admin-directory-browser.cjs
node tests/leadership-access-browser.cjs
node tests/master-hub-tools-browser.cjs
node tests/member-invitation-browser.cjs
node tests/tag-manager-browser.cjs
node tests/hub-reports-browser.cjs
node tests/portal-entry-browser.cjs
node deployment/portal-language-audit.mjs
node deployment/portal-theme-audit.mjs
node deployment/portal-startup-audit.mjs
```
