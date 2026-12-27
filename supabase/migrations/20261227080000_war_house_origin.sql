-- Resolve Saturday in server time and check the opponent saved for that week.
-- No extra browser calls or disclosure of weekly rosters.
set local lock_timeout='3s';
create function nova_scout_private.war_house_origin(k text,label text,tag_ text,ms bigint)
returns jsonb language plpgsql stable set search_path='' as $fn$
declare
 origin_ jsonb:=nova_scout_private.war_origin(k,label,tag_);
 day_ date:=((to_timestamp(ms/1000.0) at time zone 'UTC')-interval '2 hours')::date;
begin
 if origin_->>'source'='profile' and extract(isodow from day_)=6 and tag_<>'' and tag_<>'NvSP' then
  if exists(select 1 from nova_evidence_private.vs_opponents v
     where v.week=day_-5 and v.tag=tag_ and v.server::text=origin_->>'server') then
   return origin_||'{"duel":true}'::jsonb;
  end if;
 end if;
 return origin_;
end $fn$;
revoke all on function nova_scout_private.war_house_origin(text,text,text,bigint) from public,anon,authenticated,service_role;
do $migration$
declare
 src text:=pg_get_functiondef('nova_scout_private.read_war_logs(jsonb)'::regprocedure);
 anchor text;
begin
 foreach anchor in array array['w.attacker_key,w.params->>1,w.params->>0','w.defender_key,w.params->>3,w.params->>2'] loop
  if position('nova_scout_private.war_origin('||anchor||')' in src)=0 then raise exception 'Unexpected War reader';end if;
  src:=replace(src,'nova_scout_private.war_origin('||anchor||')','nova_scout_private.war_house_origin('||anchor||',w."time")');
 end loop;
 execute src;
end $migration$;
