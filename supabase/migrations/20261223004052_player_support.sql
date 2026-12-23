begin;
create table if not exists nova_evidence_private.player_support (
 player_key text not null,
 source text not null check(source in ('leader','member')),
 revision bigint not null check(revision>0),
 actor text not null,
 access_mode text not null check(access_mode in ('unknown','solo','shared','named')),
 players text not null check(length(players)<=300),
 contacts text not null check(length(contacts)<=300),
 created_at timestamptz not null default clock_timestamp(),
 primary key(player_key,source,revision),
 check ((access_mode='named')=(players<>''))
);
alter table nova_evidence_private.player_support enable row level security;
revoke all on nova_evidence_private.player_support from public,anon,authenticated,service_role;

create or replace function nova_evidence_private.player_support_action(action text,args jsonb,k text,who text)
returns jsonb language plpgsql set search_path='' as $$
declare
 staff boolean:=action in ('hub-support-get','hub-support-save');
 origin text:=case when staff then 'leader' else 'member' end;
 mode text:=args->>'access';
 names text:=btrim(args->>'players');
 people text:=btrim(args->>'contacts');
 current_rev bigint;
 result jsonb;
begin
 if staff then
  k:=args->>'playerKey';
  who:=lower(args->>'staffEmail');
  if not exists(select from nova_evidence_private.hub_staff s where s.email=who and s.status='active'
    and (s.role='master' or s.alliances ? 'NvSP')) then return '{"error":"access_denied"}';end if;
 elsif action not in ('member-support-get','member-support-save') or who is null then
  return '{"error":"access_denied"}';
 end if;
 if not exists(select from transfer_private.portal_records p where p.kind='players' and p.key=k
   and nova_evidence_private.is_current_nvsp(p.payload)) then return '{"error":"not_member"}';end if;
 if action in ('member-support-save','hub-support-save') then
  if mode is null or mode not in ('unknown','solo','shared','named')
    or jsonb_typeof(args->'players') is distinct from 'string'
    or jsonb_typeof(args->'contacts') is distinct from 'string'
    or length(names)>300 or length(people)>300
    or (mode='named')<>(names<>'') or (names<>'' and names !~ '[^,[:space:]]')
    or (people<>'' and people !~ '[^,[:space:]]')
    or (mode='unknown' and people='')
    or (names||people) ~ '[[:cntrl:]@]|https?://|[0-9]{8}' then
   return '{"error":"support_invalid"}';
  end if;
  select coalesce(max(revision),0) into current_rev from nova_evidence_private.player_support
    where player_key=k and source=origin;
  if args->'revision' is distinct from to_jsonb(current_rev) then return '{"error":"support_conflict"}';end if;
  insert into nova_evidence_private.player_support(player_key,source,revision,actor,access_mode,players,contacts)
    values(k,origin,current_rev+1,who,mode,names,people) on conflict do nothing;
  if not found then return '{"error":"support_conflict"}';end if;
 end if;
 with recent as (
  select src.source,r.revision,r.created_at,jsonb_build_object('source',src.source,'revision',r.revision,
    'access',r.access_mode,'players',r.players,'contacts',r.contacts,'updatedAt',r.created_at) entry
  from (values('member'),('leader')) src(source)
  cross join lateral (select * from nova_evidence_private.player_support h
    where h.player_key=k and h.source=src.source order by h.revision desc limit case when staff then 50 else 1 end) r
  where staff or src.source='member'
 )
 select jsonb_build_object('record',(select entry from recent where source=origin order by revision desc limit 1))
  || case when staff then jsonb_build_object('member',(select entry from recent where source='member' order by revision desc limit 1),
   'history',coalesce((select jsonb_agg(entry order by created_at desc,revision desc) from recent),'[]')) else '{}'::jsonb end into result;
 return result;
end $$;
revoke all on function nova_evidence_private.player_support_action(text,jsonb,text,text) from public,anon,authenticated,service_role;

-- Reuse the authenticated member resolution immediately before self-service absences.
do $$
declare
 intake text:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 router text:=pg_get_functiondef('public.nova_manual_accounts(text,jsonb)'::regprocedure);
 marker text:='if action in (''member-absence-list'',''member-absence-save'',''member-absence-cancel'') then return nova_evidence_private.member_self_absences';
begin
 if position('member-support-get' in intake)=0 then
  if position(marker in intake)=0 then raise exception 'Member session dispatch changed';end if;
  execute replace(intake,marker,$patch$if action in ('member-support-get','member-support-save') then
   return nova_evidence_private.player_support_action(action,args,player,coalesce('member:'||a.account_id::text,'leader:'||(identity->>'leaderEmail')));
  end if;
  $patch$||marker);
 end if;
 if position('hub-support-get' in router)=0 then
  if position('''member-absence-list''' in router)=0 then raise exception 'Account dispatch changed';end if;
  router:=replace(router,'''member-absence-list''','''member-support-get'',''member-support-save'',''member-absence-list''');
  execute regexp_replace(router,'\mbegin\M',$patch$begin
  if action in ('hub-support-get','hub-support-save') then
   return nova_evidence_private.player_support_action(action,args,null,null);
  end if;$patch$,'i');
 end if;
end $$;
commit;
