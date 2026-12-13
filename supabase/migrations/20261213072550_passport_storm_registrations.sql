-- Registrations are not the final lineup. Publish only game names and slot
-- choices, with no identifiers, attendance, scores, priority or planning notes.
create or replace function nova_evidence_private.passport_storms(today date)
returns jsonb language sql stable security invoker set search_path='' as $$
 with games as (
  select players,e,e->>'mode' mode,e->>'date' d,e->>'status' status,
   case when jsonb_typeof(e->'teamIds')='array' then e->'teamIds' else '["A","B"]'::jsonb end teams
  from nova_evidence_private.pvp_workspace w cross join lateral jsonb_each(w.events) ev(id,e)
  where w.alliance='NvSP' and e->>'mode' in ('canyon','desert')
    and e->>'date' between (today-7)::text and (today+14)::text
    and e->>'status' in ('planning','locked','done')
    and coalesce(e->>'excluded','false')<>'true' and coalesce(e->>'demo','false')<>'true'
 ), slots as (
  select g.*,team,case when e->'times'->>team ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then e->'times'->>team end t
  from games g cross join lateral jsonb_array_elements_text(teams) v(team)
  where team in ('A','B') and ((d>=today::text and status<>'done') or (d<=today::text and status='done'))
 ), upcoming as (
  select mode,coalesce(min(d) filter(where status<>'done'),max(d)) target from slots group by mode
 ), chosen as (
  select s.* from slots s join upcoming u on u.mode=s.mode and u.target=s.d
 ), roster as (
  select distinct s.mode,d,team,t,r.uid,players->r.uid->>'name' as name,
    (r.preference is null and jsonb_array_length(teams)>1) as flexible
  from chosen s cross join lateral jsonb_each_text(case when jsonb_typeof(e->'registrations')='object'
    then e->'registrations' else '{}'::jsonb end) r(uid,preference)
  where (r.preference is null or r.preference=team or jsonb_array_length(teams)=1)
    and nullif(btrim(players->r.uid->>'name'),'') is not null
    and coalesce(players->r.uid->>'demo','false')<>'true'
    and coalesce(e->'absences'->r.uid->>'kind','')<>'withdrew'
 ), grouped as (
  select mode,d,team,t,uid,name,bool_or(flexible) flexible from roster group by mode,d,team,t,uid,name
 ), timeline as (
  select mode,d,team,t,bool_and(status='done') as finished from chosen group by mode,d,team,t
 )
 select coalesce(jsonb_agg(jsonb_build_object('mode',g.mode,'date',g.d,'team',g.team,'time',g.t,'finished',g.finished,
  'signups',coalesce((select jsonb_agg(jsonb_build_object('name',r.name,'flexible',r.flexible) order by lower(r.name),r.uid)
    from grouped r where r.mode=g.mode and r.d=g.d and r.team=g.team and r.t is not distinct from g.t),'[]'::jsonb))
    order by g.mode,g.d,g.team,g.t),'[]'::jsonb) from timeline g
$$;
revoke all on function nova_evidence_private.passport_storms(date) from public,anon,authenticated;

create or replace function nova_evidence_private.passport_weekly(today date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare w date:=today-(extract(isodow from today)::int-1); result jsonb;
begin
 result:=nova_evidence_private.passport_results(w);
 -- The first week of coverage can finish on Saturday without an older archive.
 -- Only fall forward on Sunday when both complete scoreboards are available.
 if today=w+6 and result->'vs'='[]' and result->'donations'='[]' and result->'meteorite'='[]' then
  declare latest jsonb:=nova_evidence_private.passport_results(w+7);
  begin
   if latest->'vs'<>'[]' and latest->'donations'<>'[]' then result:=latest; end if;
  end;
 end if;
 return result||jsonb_build_object('storms',nova_evidence_private.passport_storms(today));
end $$;
revoke all on function nova_evidence_private.passport_weekly(date) from public,anon,authenticated;
