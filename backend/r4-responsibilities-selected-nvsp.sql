-- NvSP responsibility selection, approved 2026-12-06.
-- Merge into the latest board under its lock; preserve every assignment and existing note.
begin;
do $limit$
declare definition text; patched text;
begin
 definition:=pg_get_functiondef('nova_evidence_private.r4_responsibilities_store(text,jsonb)'::regprocedure);
 if position('jsonb_array_length(args->''items'')>30' in definition)>0 then
  patched:=replace(replace(definition,'jsonb_array_length(args->''items'')>30','jsonb_array_length(args->''items'')>50'),'Use at most 30 responsibilities.','Use at most 50 responsibilities.');
  execute patched;
 elsif position('jsonb_array_length(args->''items'')>50' in definition)=0 then
  raise exception 'Unexpected responsibility limit; no changes applied';
 end if;
end $limit$;
do $merge$
declare
 board nova_evidence_private.r4_responsibilities; actor text; proposal jsonb; item jsonb;
 next_items jsonb; rebuilt jsonb; matches integer; result jsonb;
 selections jsonb:=$selection$[{"title": "Officer team & coverage", "existing": false, "scope": "R5 lead. Keep responsibilities, backups and time-zone coverage clear; support officer development, handovers and succession without overloading the same people.", "cadence": "Ongoing; review coverage monthly"}, {"title": "Diplomacy & alliance relationships", "existing": false, "scope": "Maintain relationships with 1616 and cross-server leaders; coordinate agreements and resolve incidents involving attacks, plunder or disputed territory.", "cadence": "Ongoing; before shared operations"}, {"title": "Member conduct & conflict resolution", "existing": false, "scope": "Handle disagreements and rule concerns privately, apply agreed standards consistently and escalate serious decisions to R5.", "cadence": "As concerns arise"}, {"title": "Reward policy & fairness", "existing": false, "scope": "Maintain clear criteria for discretionary rewards and recognition; review exceptions and disputes with event leads and R5.", "cadence": "Before discretionary awards; review exceptions"}, {"title": "Recruitment — internal (1616)", "existing": true, "scope": "Coordinate recruitment and player movement within 1616, matching alliance needs with player goals and suitable placements.", "cadence": ""}, {"title": "Recruitment — external", "existing": true, "scope": "Build relationships with players and groups on other servers, assess fit and maintain interest ahead of future transfer windows.", "cadence": ""}, {"title": "Transfer Planning Lead", "existing": true, "scope": "Coordinate candidate readiness, capacity, eligibility, approvals and arrival plans with authorised server leadership; keep recruits informed without promising unconfirmed places.", "cadence": ""}, {"title": "New-member onboarding", "existing": false, "scope": "Welcome arrivals, explain NvSP’s expectations and communication channels, connect them with event leads and help them settle into alliance life.", "cadence": "On arrival; follow up during the first week"}, {"title": "Alliance morale & activities", "existing": true, "scope": "Organise profile themes, introductions, optional contests and celebrations that help members feel connected beyond scores and battles.", "cadence": ""}, {"title": "Player development & mentoring", "existing": false, "scope": "Connect members with advice on squads, progression, resource planning and combat fundamentals, tailored to their goals and available time.", "cadence": "Ongoing; when members request support"}, {"title": "Alliance research & donations", "existing": false, "scope": "Coordinate the alliance’s research priorities, recommended donation targets and progress, explaining how the choices support current goals.", "cadence": "Ongoing; review priorities weekly"}, {"title": "Daily Alliance Reminders", "existing": true, "scope": "Turn confirmed plans into concise member briefings with accurate times, deadlines and links; keep urgent changes clear across channels.", "cadence": ""}, {"title": "Guides, graphics & translation", "existing": false, "scope": "Keep evergreen guides, visual explanations and translated messages accurate and easy to find, working with the relevant subject leads.", "cadence": "Ongoing; when guidance changes"}, {"title": "Hub & Discord administration", "existing": false, "scope": "Maintain channels, access, leadership-only information and published contact details; keep decisions and current documents organised and easy to locate.", "cadence": "Ongoing; review access after roster changes"}, {"title": "Canyon Storm & Desert Storm", "existing": true, "scope": "Own sign-ups, teams, substitutes, battle plans and follow-up so participants know their role and each team has a clear caller. Organise participation, team roles and map objectives; coordinate with any partner alliance required by the current event format.", "cadence": ""}, {"title": "VS strategy & tracking", "existing": true, "scope": "Set the agreed push-or-save approach, daily priorities and targets; monitor progress and coordinate spending with wider alliance goals.", "cadence": ""}, {"title": "SvS planning — WarZone coordination", "existing": true, "scope": "Coordinate preparation, Capitol battle participation and communications with other alliances, including clear staging, combat roles and live leadership.", "cadence": ""}, {"title": "Meteorite planning", "existing": true, "scope": "Plan participation, gathering and combat roles, meeting locations and allied coordination using the current event rules.", "cadence": ""}, {"title": "Alliance Trains", "existing": true, "scope": "Coordinate Awards, Rotation and Purchased trains, assignments, backups and records. Apply NvSP’s cooldown only to the Awards train.", "cadence": ""}, {"title": "MG / Alliance Exercise", "existing": true, "scope": "Own timing, difficulty, preparation and rally coordination; review results so the next exercise suits the alliance’s capability and turnout.", "cadence": ""}, {"title": "Zombie Siege", "existing": true, "scope": "Own activation, suitable difficulty, member readiness and reinforcement coordination, then use survival results to improve the next event.", "cadence": ""}, {"title": "Season preparation — mechanics & training", "existing": true, "scope": "Explain the season’s systems and progression priorities through graphics, guides, presentations and live training; keep answers aligned with the current game.", "cadence": ""}, {"title": "Season preparation — war & SvS strategy", "existing": true, "scope": "Develop the season’s combat objectives, readiness priorities and fallback plans with R5 and server partners, then review them as conditions change.", "cadence": ""}, {"title": "Season preparation — map planning", "existing": true, "scope": "Maintain the territory plan, routes, objectives, access dependencies and allied boundaries, including staging and fallback locations.", "cadence": ""}, {"title": "Hive positioning & alliance movement", "existing": false, "scope": "Turn agreed maps into practical base placement and relocation plans, coordinating moves and helping members maintain useful positions.", "cadence": "Before relocations; when the map changes"}, {"title": "End-of-season review & transition", "existing": false, "scope": "Review results and member feedback, coordinate reward and event deadlines with the relevant leads, and carry useful lessons into the next season.", "cadence": "At season end; before the next season"}, {"title": "Alliance performance — data", "existing": true, "scope": "Maintain accurate participation, contribution and progression records, reconciling name changes and missing data before others use them for decisions.", "cadence": ""}, {"title": "Alliance performance — analysis", "existing": true, "scope": "Interpret trends and identify recognition, support or review needs, accounting for opportunity, approved absences and agreed saving plans.", "cadence": ""}, {"title": "Alliance performance — rank changes", "existing": true, "scope": "Coordinate promotions and demotions under agreed criteria and approvals; communicate decisions and keep game ranks and roster records aligned.", "cadence": ""}, {"title": "Alliance performance — cut communications", "existing": true, "scope": "Handle approved departure conversations respectfully, explain next steps and coordinate suitable placements when available.", "cadence": ""}, {"title": "Attendance, absences & participation support", "existing": false, "scope": "Keep availability and approved absences clear, follow up on missed commitments and coordinate support before gaps become disciplinary issues.", "cadence": "Weekly; before and after events"}]$selection$::jsonb;
begin
 select admin_email into actor from transfer_private.portal_control where singleton;
 if actor is null then raise exception 'Portal administrator not configured';end if;
 perform pg_advisory_xact_lock(hashtextextended('r4-responsibilities:NvSP',0));
 select * into board from nova_evidence_private.r4_responsibilities where alliance='NvSP' for update;
 if board.alliance is null then raise exception 'NvSP board missing; refusing to replace it with a seed';end if;
 next_items:=board.items;
 for proposal in select value from jsonb_array_elements(selections) loop
  select count(*) into matches from jsonb_array_elements(next_items) i where lower(trim(i->>'title'))=lower(proposal->>'title');
  if matches>1 or ((proposal->>'existing')::boolean and matches<>1) then
   raise exception 'Expected one existing responsibility for %, found %',proposal->>'title',matches;
  end if;
  if matches=0 then
   next_items:=next_items||jsonb_build_array(jsonb_build_object('title',proposal->>'title','lead','','backup','','cadence',proposal->>'cadence','duties',proposal->>'scope'));
  else
   rebuilt:='[]';
   for item in select value from jsonb_array_elements(next_items) loop
    if lower(trim(item->>'title'))=lower(proposal->>'title') and position(proposal->>'scope' in item->>'duties')=0 then
     item:=jsonb_set(item,'{duties}',to_jsonb((proposal->>'scope')||E'

'||(item->>'duties')));
    end if;
    rebuilt:=rebuilt||jsonb_build_array(item);
   end loop;
   next_items:=rebuilt;
  end if;
 end loop;
 if next_items is distinct from board.items then
  result:=nova_evidence_private.r4_responsibilities_store('hub-content-save',jsonb_build_object('staffEmail',actor,'alliance','NvSP','state',board.state,'revision',board.revision,'items',next_items));
  if coalesce((result->>'ok')::boolean,false) is not true then raise exception 'Responsibility merge failed: %',result;end if;
 end if;
end $merge$;
commit;
select alliance,state,revision,jsonb_array_length(items) responsibilities,
 (select count(*) from jsonb_array_elements(items) i where nullif(trim(i->>'lead'),'') is not null) assigned_leads,
 (select count(*) from jsonb_array_elements(items) i where nullif(trim(i->>'backup'),'') is not null) assigned_backups
from nova_evidence_private.r4_responsibilities where alliance='NvSP';
