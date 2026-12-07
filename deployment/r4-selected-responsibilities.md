# Selected NvSP responsibility update

Prepared for Alicia’s selected responsibilities. Approved by Alicia and applied to production on 2026-12-06.

The result contains 31 broad responsibilities in eight categories: the existing 19 remain, with 12 additions. Canyon Storm and Desert Storm stay together. Existing leads, backups, cadences, board status and full notes are preserved; selected explanations are added to the existing notes. New leads and backups are blank.

The editor, Excel tools and database limit increase from 30 to 50 entries. The update retains the existing authorization checks and records the board change in the audit history. Rerunning the migration does not duplicate responsibilities.

## New responsibilities

- **Officer team & coverage** — R5 lead. Keep responsibilities, backups and time-zone coverage clear; support officer development, handovers and succession without overloading the same people.
- **Diplomacy & alliance relationships** — Maintain relationships with 1616 and cross-server leaders; coordinate agreements and resolve incidents involving attacks, plunder or disputed territory.
- **Member conduct & conflict resolution** — Handle disagreements and rule concerns privately, apply agreed standards consistently and escalate serious decisions to R5.
- **Reward policy & fairness** — Maintain clear criteria for discretionary rewards and recognition; review exceptions and disputes with event leads and R5.
- **New-member onboarding** — Welcome arrivals, explain NvSP’s expectations and communication channels, connect them with event leads and help them settle into alliance life.
- **Player development & mentoring** — Connect members with advice on squads, progression, resource planning and combat fundamentals, tailored to their goals and available time.
- **Alliance research & donations** — Coordinate the alliance’s research priorities, recommended donation targets and progress, explaining how the choices support current goals.
- **Guides, graphics & translation** — Keep evergreen guides, visual explanations and translated messages accurate and easy to find, working with the relevant subject leads.
- **Hub & Discord administration** — Maintain channels, access, leadership-only information and published contact details; keep decisions and current documents organised and easy to locate.
- **Hive positioning & alliance movement** — Turn agreed maps into practical base placement and relocation plans, coordinating moves and helping members maintain useful positions.
- **End-of-season review & transition** — Review results and member feedback, coordinate reward and event deadlines with the relevant leads, and carry useful lessons into the next season.
- **Attendance, absences & participation support** — Keep availability and approved absences clear, follow up on missed commitments and coordinate support before gaps become disciplinary issues.

## Existing responsibilities to refine

- **Recruitment — internal (1616)** — Coordinate recruitment and player movement within 1616, matching alliance needs with player goals and suitable placements.
- **Recruitment — external** — Build relationships with players and groups on other servers, assess fit and maintain interest ahead of future transfer windows.
- **Transfer Planning Lead** — Coordinate candidate readiness, capacity, eligibility, approvals and arrival plans with authorised server leadership; keep recruits informed without promising unconfirmed places.
- **Alliance morale & activities** — Organise profile themes, introductions, optional contests and celebrations that help members feel connected beyond scores and battles.
- **Daily Alliance Reminders** — Turn confirmed plans into concise member briefings with accurate times, deadlines and links; keep urgent changes clear across channels.
- **Canyon Storm & Desert Storm** — Own sign-ups, teams, substitutes, battle plans and follow-up so participants know their role and each team has a clear caller. Organise participation, team roles and map objectives; coordinate with any partner alliance required by the current event format.
- **VS strategy & tracking** — Set the agreed push-or-save approach, daily priorities and targets; monitor progress and coordinate spending with wider alliance goals.
- **SvS planning — WarZone coordination** — Coordinate preparation, Capitol battle participation and communications with other alliances, including clear staging, combat roles and live leadership.
- **Meteorite planning** — Plan participation, gathering and combat roles, meeting locations and allied coordination using the current event rules.
- **Alliance Trains** — Coordinate Awards, Rotation and Purchased trains, assignments, backups and records. Apply NvSP’s cooldown only to the Awards train.
- **MG / Alliance Exercise** — Own timing, difficulty, preparation and rally coordination; review results so the next exercise suits the alliance’s capability and turnout.
- **Zombie Siege** — Own activation, suitable difficulty, member readiness and reinforcement coordination, then use survival results to improve the next event.
- **Season preparation — mechanics & training** — Explain the season’s systems and progression priorities through graphics, guides, presentations and live training; keep answers aligned with the current game.
- **Season preparation — war & SvS strategy** — Develop the season’s combat objectives, readiness priorities and fallback plans with R5 and server partners, then review them as conditions change.
- **Season preparation — map planning** — Maintain the territory plan, routes, objectives, access dependencies and allied boundaries, including staging and fallback locations.
- **Alliance performance — data** — Maintain accurate participation, contribution and progression records, reconciling name changes and missing data before others use them for decisions.
- **Alliance performance — analysis** — Interpret trends and identify recognition, support or review needs, accounting for opportunity, approved absences and agreed saving plans.
- **Alliance performance — rank changes** — Coordinate promotions and demotions under agreed criteria and approvals; communicate decisions and keep game ranks and roster records aligned.
- **Alliance performance — cut communications** — Handle approved departure conversations respectfully, explain next steps and coordinate suitable placements when available.

## Validation

- Database integration: 31 entries, all original notes and assignments preserved, new owners blank, stale-revision protection, private access, audit history and rerun safety passed.
- Directory and Excel checks: 11 passed, including a 50-row workbook round trip.
- Production SQL readback: all 10,960 characters match the tested migration. After explicit confirmation, the production merge succeeded: revision 3, 31 responsibilities, zero assigned leads and backups.

## Release steps

1. Apply `backend/r4-responsibilities-selected-nvsp.sql` in the existing Supabase project.
2. Publish the prepared frontend commit through the existing main-branch GitHub Pages workflow.
3. Verify 31 responsibilities, eight groups, 12 new unassigned areas, preserved notes, and the Awards-only train cooldown wording.
