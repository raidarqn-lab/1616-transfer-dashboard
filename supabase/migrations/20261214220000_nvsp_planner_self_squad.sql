-- Planner gets the 1st squad each player entered in Passport (memberIntake.squads[0].power) and when the form was saved.
-- The planner decides which value it shows (own value leads; estimate if > 25 % off and older than 30 days).
-- Patches the live pvp_sync_members() body in place, so nothing else in the function changes.
do $patch$
declare
 def text;
 patched text;
begin
 select pg_get_functiondef('nova_evidence_private.pvp_sync_members()'::regprocedure) into def;
 if position('selfFsp' in def) > 0 then raise notice 'already patched'; return; end if;
 patched := replace(def,
  $a$'gamePower',p->'gamePower',$a$,
  $a$'gamePower',p->'gamePower',
     'selfFsp',case when jsonb_typeof(p->'memberIntake'->'squads'->0->'power')='number'
       and (p->'memberIntake'->'squads'->0->>'power')::numeric>0 then p->'memberIntake'->'squads'->0->'power' end,
     'selfFspAt',p->'memberIntake'->'updatedAt',$a$);
 if patched = def then raise exception 'pvp_sync_members changed, pattern not found'; end if;
 execute patched;
 perform nova_evidence_private.pvp_sync_members();
end $patch$;

select revision, roster_revision,
 (select count(*) from jsonb_each(players) e where e.value ? 'selfFsp' and e.value->'selfFsp' <> 'null') with_self_fsp,
 (select count(*) from jsonb_each(players) e where e.value->'inAlliance' = 'true') in_alliance
from nova_evidence_private.pvp_workspace where alliance = 'NvSP';
