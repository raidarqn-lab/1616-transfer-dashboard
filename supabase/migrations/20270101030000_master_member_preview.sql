-- An audited staff view. No member credentials, sessions or write-as-member actions.
begin;
set local lock_timeout='3s';

-- Reuse the live eligibility calculation and the same member-only projection.
-- The private route is fixed by the wrapper below, never taken from args.
do $patch$
declare
 target regprocedure:='nova_evidence_private.eligibility_action(text,jsonb,text,text)'::regprocedure;
 src text:=pg_get_functiondef(target);
begin
 if strpos(src,'master-eligibility-read')>0 then return;end if;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid=target)<>'b147e62335b9c2af6d4e7f8b742ac22b'
 then raise exception 'Review current eligibility projection first';end if;
 src:=replace(src,$a$case when member then '{}'::jsonb else$a$,
   $a$case when member or route='master-eligibility-read' then '{}'::jsonb else$a$);
 src:=replace(src,'where not member or e.active;',
   $a$where (not member and route<>'master-eligibility-read') or e.active;$a$);
 execute src;
end $patch$;

create or replace function nova_evidence_private.master_member_preview(route text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail'); k text:=args->>'playerKey';
 writing boolean:=route='save-review'; p jsonb; saved jsonb; output jsonb;
 editable constant text[]:=array['squads','coupons','profession','totalHeroPower','professionLevel','kills','hqLevel','winWinUnlocked'];
 denied constant jsonb:='{"allowed":false}'; invalid constant jsonb:='{"error":"invalid_details"}';
 intake jsonb; preview jsonb; can_edit boolean; lang text;
begin
 if ((route='player-search' and args->>'operation'='eligibility-preview')
   or (writing and args->>'operation'='member-preview-save')) is not true
   or nullif(k,'') is null or jsonb_typeof(args->'playerKey') is distinct from 'string'
   or not exists(select from nova_evidence_private.hub_staff where email=actor and role='master' and status='active' and not access_suspended)
   or nova_evidence_private.eligibility_leader(actor) is not true then return denied;end if;

 -- Match the existing Passport lock order. Never let non-masters queue a write.
 if writing then
  perform from transfer_private.portal_control where singleton for update;
  select payload into p from transfer_private.portal_records where kind='players' and key=k for update;
 else
  select payload into p from transfer_private.portal_records where kind='players' and key=k for share;
 end if;
 perform from nova_evidence_private.hub_staff where email=actor and role='master' and status='active' and not access_suspended for share;
 if not found or nova_evidence_private.is_current_nvsp(p) is not true
   or nova_evidence_private.eligibility_leader(actor) is not true then return denied;end if;
 select g.lang into lang from nova_evidence_private.game_languages g where g.player_key=k and g.uid=p->>'sourceUid';
 intake:=p->'memberIntake';
 can_edit:=jsonb_typeof(intake) is not distinct from 'object'
   and nova_evidence_private.can_edit_passport(actor,p) is true;
 if writing then
  if not can_edit then return '{"error":"passport_missing"}';end if;
  if jsonb_typeof(args->'data') is distinct from 'object' or args->'data'='{}'::jsonb
    or (args->'data')-editable<>'{}'::jsonb then return invalid;end if;
  -- Existing staff writer revalidates the revision, preserves omitted fields,
  -- updates history and records the leader rather than the member as editor.
  saved:=nova_evidence_private.member_intake_action('hub-passport-save',
    jsonb_build_object('staffEmail',actor,'playerKey',k,'revision',args->'revision','data',args->'data'));
  if saved->>'ok' is distinct from 'true' then
   if saved->>'error' in ('record_changed','passport_missing') then return jsonb_build_object('error',saved->>'error');end if;
   if saved->>'error'='access_denied' then return denied;end if;
   return invalid;
  end if;
  intake:=saved->'current';
  output:=jsonb_build_object('allowed',true,'ok',true,'unchanged',coalesce(saved->'unchanged','false'::jsonb));
 else
  output:=nova_evidence_private.eligibility_action('master-eligibility-read',
    jsonb_build_object('staffEmail',actor,'playerKey',k,'operation','eligibility-list'),null,null);
  if output->>'allowed' is distinct from 'true' then return denied;end if;
 end if;
 if jsonb_typeof(intake)='object' then
  select jsonb_object_agg(key,value) into preview from jsonb_each(intake)
   where key=any(editable) or key in ('revision','updatedAt');
  if lang is not null then preview:=preview||jsonb_build_object('preferredLanguage',lang);end if;
  if jsonb_typeof(preview->'squads')='array' then
   preview:=jsonb_set(preview,'{squads}',(select coalesce(jsonb_agg(
    case when jsonb_typeof(s)='object' then jsonb_build_object('type',s->'type','power',s->'power') else 'null'::jsonb end
    order by i),'[]'::jsonb) from jsonb_array_elements(preview->'squads') with ordinality a(s,i)));
  end if;
 end if;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
 values(actor,case when writing then 'member-preview-save' else 'member-preview-open' end,k,
   jsonb_build_object('revision',preview->'revision'));
 return output||jsonb_build_object('playerKey',k,'name',p->>'name','preferredLanguage',lang,'current',preview,'canEdit',can_edit);
end $$;
revoke all on function nova_evidence_private.master_member_preview(text,jsonb) from public,anon,authenticated,service_role;

do $route$
declare target regprocedure:='public.nova_matching_store(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(target);
 marker text:=$a$if (action='player-search' and args->>'operation' in ('eligibility-list','eligibility-queue'))$a$;
begin
 if has_function_privilege('anon',target,'execute') or has_function_privilege('authenticated',target,'execute')
  or not has_function_privilege('service_role',target,'execute')
 then raise exception 'Check matching service grants';end if;
 if strpos(src,'nova_evidence_private.master_member_preview(')>0 then return;end if;
 if cardinality(string_to_array(src,marker))<>2 then raise exception 'Check matching dispatcher';end if;
 execute replace(src,marker,$a$if args->>'operation' in ('eligibility-preview','member-preview-save') then
  return nova_evidence_private.master_member_preview(action,args);
 end if;
 $a$||marker);
end $route$;
commit;
