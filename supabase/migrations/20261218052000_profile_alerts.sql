begin;
set local lock_timeout='2s';

-- Keep references only. Never duplicate a private reason in a public player
-- record or grant a flag reader access to a source they cannot already see.
create table nova_evidence_private.profile_alerts (
 player_key text not null,
 source text not null check(source in ('note','penalty')),
 reference text not null,
 token uuid not null default gen_random_uuid(),
 created_at timestamptz not null default now(),
 created_by text not null,
 primary key(player_key,source,reference)
);
alter table nova_evidence_private.profile_alerts enable row level security;
revoke all on nova_evidence_private.profile_alerts from public,anon,authenticated,service_role;

-- Manual entries have immutable IDs. A calculated incident is identified by
-- its server day and rule, never by its position or the fluctuating score.
create function nova_evidence_private.alert_ref(item jsonb) returns text
language sql immutable security invoker set search_path='' as $$
 select case when item->'automatic'='true'::jsonb then
  'auto:'||(item->>'day')||':'||(item->>'category') else item->>'id' end
$$;

create function nova_evidence_private.alert_rows(items jsonb,player text,kind text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(
  case when r.item->>'reversed'='true' then r.item
       else r.item||jsonb_build_object('flagToken',f.token) end order by r.pos),'[]'::jsonb)
 from jsonb_array_elements(items) with ordinality r(item,pos)
 left join nova_evidence_private.profile_alerts f
  on f.player_key=coalesce(player,r.item->>'playerKey') and f.source=kind
  and f.reference=nova_evidence_private.alert_ref(r.item)
$$;

create function nova_evidence_private.set_alert(k text,kind text,ref text,actor text,previous uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare saved uuid;
begin
 if previous is null then
  insert into nova_evidence_private.profile_alerts(player_key,source,reference,created_by)
   values(k,kind,ref,actor) on conflict do nothing returning token into saved;
 else
  delete from nova_evidence_private.profile_alerts
   where player_key=k and source=kind and reference=ref and token=previous;
 end if;
 if not found then raise exception 'Alert changed. Reopen the profile.';end if;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
 values(actor,'profile-alert',k,jsonb_build_object('source',kind,'reference',ref,'flagged',saved is not null));
 return jsonb_build_object('flagToken',saved);
end $$;

create function nova_evidence_private.profile_alert_write(args jsonb) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); k text:=args->>'playerKey';
 kind text:=args->>'flagSource'; ref text:=args->>'flagRef';
 request jsonb:=jsonb_build_object('staffEmail',actor,'playerKey',k);
 response jsonb; items jsonb;
begin
 if nullif(actor,'') is null or nullif(k,'') is null or nullif(ref,'') is null
    or jsonb_typeof(args->'flagged') is distinct from 'boolean'
    or (args->>'flagged')::boolean is distinct from (args->>'previousToken' is null)
 then raise exception 'Invalid alert';end if;
 if kind='note' and nova_evidence_private.hub_reviewer(actor) then
  response:=nova_evidence_private.bounty_before_management('profile',request||'{"includeActivity":true}'::jsonb);
  if response->>'key' is distinct from k then raise exception 'Access denied';end if;
  items:=response->'hr';
 elsif kind='penalty' and nova_evidence_private.avr_leader(actor) then
  response:=nova_evidence_private.avr_ledger(request||'{"operation":"avr-history"}'::jsonb);
  if response->>'allowed' is distinct from 'true' then raise exception 'Access denied';end if;
  items:=response->'entries';
 else raise exception 'Access denied';
 end if;
 if response ? 'error' or response->>'ok'='false' or not exists(
  select from jsonb_array_elements(items) item
   where nova_evidence_private.alert_ref(item)=ref and item->>'reversed' is distinct from 'true'
 ) then raise exception 'Entry unavailable';end if;
 return nova_evidence_private.set_alert(k,kind,ref,actor,(args->>'previousToken')::uuid);
end $$;
revoke all on function nova_evidence_private.alert_ref(jsonb),
 nova_evidence_private.alert_rows(jsonb,text,text),
 nova_evidence_private.set_alert(text,text,text,text,uuid),
 nova_evidence_private.profile_alert_write(jsonb) from public,anon,authenticated,service_role;

-- Extend existing service-only RPCs without replacing their ACLs, role
-- checks, date windows, or score logic. Fail closed on an unexpected shape.
do $patch$
declare
 profile text:=pg_get_functiondef('public.nova_bounty_store(text,jsonb)'::regprocedure);
 dispatch text:='result:=nova_evidence_private.bounty_before_management(action,args);';
 ledger text:=pg_get_functiondef('nova_evidence_private.avr_ledger(jsonb)'::regprocedure);
 single_rows text:='entries||nova_evidence_private.calculate_avr(today,k)';
 board_rows text:='entries||nova_evidence_private.avr_result(today,null,true)';
 writer text:=pg_get_functiondef('nova_evidence_private.bounty_before_overview(text,jsonb)'::regprocedure);
 insertion text:='into nova_evidence_private.player_hr(player_key,category,title,details,event_date,follow_up,author_name,author_email,updated_by,status)';
 tail text;
begin
 if array_length(string_to_array(profile,dispatch),1)<>2
 or array_length(string_to_array(ledger,single_rows),1)<>2
 or array_length(string_to_array(ledger,board_rows),1)<>2
 or array_length(string_to_array(writer,insertion),1)<>2
 or has_function_privilege('anon','public.nova_bounty_store(text,jsonb)','EXECUTE')
 or has_function_privilege('authenticated','public.nova_bounty_store(text,jsonb)','EXECUTE')
 then raise exception 'Review profile and ledger dispatch before enabling alerts';end if;

 execute replace(profile,dispatch,$route$
 if action='profile' and args->>'profileOperation'='banner-flag' then
  return nova_evidence_private.profile_alert_write(args);
 end if;
 result:=nova_evidence_private.bounty_before_management(action,args);
 if action='profile' and nullif(args->>'profileOperation','') is null
  and jsonb_typeof(result->'hr')='array' and not(result ? 'error') and result->>'ok' is distinct from 'false'
  and nullif(args->>'playerKey','') is not null
  and (result->>'key'=args->>'playerKey' or args->>'hrOperation' in ('create','status'))
  and nova_evidence_private.hub_reviewer(lower(args->>'staffEmail')) then
  result:=result||jsonb_build_object('bannerFlagsEnabled',true,
   'hr',nova_evidence_private.alert_rows(result->'hr',args->>'playerKey','note'));
 end if;
 $route$);
 ledger:=replace(ledger,single_rows,'nova_evidence_private.alert_rows('||single_rows||',k,''penalty'')');
 execute replace(ledger,board_rows,'nova_evidence_private.alert_rows('||board_rows||',null,''penalty'')');

 -- Note and optional flag either both commit or neither does.
 tail:=split_part(writer,insertion,2);
 if strpos(tail,'returning * into entry;')=0 then raise exception 'Review note insert';end if;
 execute split_part(writer,insertion,1)||insertion||regexp_replace(tail,'returning [*] into entry;',$after$
 returning * into entry;
 if args->'flagOnProfile'='true'::jsonb then
  if nova_evidence_private.hub_reviewer(actor) is not true then raise exception 'Access denied';end if;
  perform nova_evidence_private.set_alert(entry.player_key,'note',entry.id::text,actor,null);
 end if;
 $after$);
end $patch$;
commit;
