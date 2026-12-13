begin;

-- Capture the leader's public label at the time of each action. Authentication
-- identifiers remain private even if the leader later leaves or changes name.
alter table nova_evidence_private.avr_incidents
 add column if not exists recorded_name text,
 add column if not exists reversed_name text;

create or replace function nova_evidence_private.avr_author(actor text) returns text
language sql stable security invoker set search_path='' as $$
 select coalesce((
  select coalesce(nullif(btrim(i.display_name),''),nullif(btrim(p.payload->>'name'),''))
  from nova_evidence_private.admin_identities i
  left join transfer_private.portal_records p on p.kind='players' and p.key=i.player_key
  where i.email=actor and coalesce(i.display_name,'') not like '%@%'
   and coalesce(p.payload->>'name','') not like '%@%'
 ),'Leadership')
$$;
revoke all on function nova_evidence_private.avr_author(text) from public,anon,authenticated;
update nova_evidence_private.avr_incidents
 set recorded_name=coalesce(recorded_name,nova_evidence_private.avr_author(recorded_by)),
     reversed_name=case when reversed_by is not null then coalesce(reversed_name,nova_evidence_private.avr_author(reversed_by)) end
 where recorded_name is null or (reversed_by is not null and reversed_name is null);

-- Keep one set of automatic rules. Extend the existing calculation with an
-- explicit private roster mode, retaining the two-argument API for every caller.
do $migration$
declare
 src text:=pg_get_functiondef('nova_evidence_private.calculate_avr(date,text)'::regprocedure);
begin
 if position('nova_evidence_private.avr_result(' in src)>0 then return; end if;
 if position('calculate_avr(today date' in src)=0 or
    position('automatic as (' in src)=0 or
    array_length(string_to_array(src,'k=history_for'),1)<>4 or
    position('select case when history_for is not null' in src)=0 or
    position('from automatic' in src)=0 then
  raise exception 'Unexpected AVR definition';
 end if;
 src:=regexp_replace(src,'calculate_avr\([^)]*\)','avr_result(today date, history_for text, board boolean)');
 src:=replace(src,'select d,mode||','select k,d,mode||');
 src:=replace(src,'select d,case when metric=','select k,d,case when metric=');
 src:=replace(src,'k=history_for','(k=history_for or board)');
 src:=replace(src,'select case when history_for is not null','select case when board or history_for is not null');
 src:=replace(src,$old$'automatic',true$old$,$new$'automatic',true,'playerKey',case when board then k end$new$);
 src:=replace(src,'from automatic','from automatic where not board or (d between today-27 and today and k in (select key from members))');
 execute src;
end $migration$;
revoke all on function nova_evidence_private.avr_result(date,text,boolean) from public,anon,authenticated;
create or replace function nova_evidence_private.calculate_avr(today date,history_for text default null) returns jsonb
language sql stable security invoker set search_path='' as $$
 select nova_evidence_private.avr_result(today,history_for,false)
$$;

create or replace function nova_evidence_private.avr_ledger(args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 k text:=args->>'playerKey';
 op text:=args->>'operation';
 board boolean:=coalesce(args->>'leadership'='true',false);
 today date:=(now() at time zone 'Etc/GMT+2')::date;
 d date; entries jsonb; players jsonb; changed boolean:=false;
begin
 if not nova_evidence_private.avr_leader(actor) then return '{"allowed":false}'::jsonb; end if;
 if board and op='avr-history' and args->>'accessOnly'='true' then return '{"allowed":true}'::jsonb; end if;
 if not (board and op='avr-history') and not exists(
   select from transfer_private.portal_records where kind='players' and key=k and nova_evidence_private.is_current_nvsp(payload)
 ) then return '{"allowed":false}'::jsonb;end if;
 if not board and op='avr-history' and args->>'includeRanking'='true' then
  return jsonb_build_object('allowed',true,'today',today,'timeline',nova_evidence_private.avr_timeline(k,today));
 end if;
 if op='avr-add' then
  d:=(args->>'day')::date;
  if d is null or d>today then return '{"error":"Invalid date"}'::jsonb;end if;
  insert into nova_evidence_private.avr_incidents(player_key,day,category,recorded_by,recorded_name)
   values(k,d,args->>'category',actor,nova_evidence_private.avr_author(actor)) on conflict do nothing;
  changed:=found;
 elsif op='avr-undo' then
  update nova_evidence_private.avr_incidents set reversed_at=now(),reversed_by=actor,
    reversed_name=nova_evidence_private.avr_author(actor)
   where id=(args->>'id')::uuid and player_key=k and reversed_at is null;
  changed:=found;
 elsif op is distinct from 'avr-history' then return '{"allowed":false}'::jsonb;
 end if;

 if board then
  select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','alliance','NvSP','server','1616')
   order by lower(payload->>'name'),key),'[]') into players
  from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload);
 end if;
 select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',id,'day',day,'category',category,'reversed',reversed_at is not null,
    'playerKey',case when board then player_key end,'recordedBy',recorded_name,'recordedAt',created_at,
    'reversedBy',reversed_name,'reversedAt',reversed_at))
    order by day desc,created_at desc),'[]') into entries
 from nova_evidence_private.avr_incidents i
 where case when board then
   (day>=today-27 or created_at>=((today-27)::timestamp at time zone 'Etc/GMT+2')
    or reversed_at>=((today-27)::timestamp at time zone 'Etc/GMT+2'))
   and exists(select from transfer_private.portal_records p where p.kind='players' and p.key=i.player_key
              and nova_evidence_private.is_current_nvsp(p.payload))
  else player_key=k end;
 if board then
  return jsonb_build_object('allowed',true,'players',players,'today',today,'changed',changed,
   'entries',entries||nova_evidence_private.avr_result(today,null,true));
 end if;
 return jsonb_build_object('allowed',true,'entries',entries||nova_evidence_private.calculate_avr(today,k),'today',today,'changed',changed);
end $$;
revoke all on function nova_evidence_private.avr_ledger(jsonb) from public,anon,authenticated;
commit;
