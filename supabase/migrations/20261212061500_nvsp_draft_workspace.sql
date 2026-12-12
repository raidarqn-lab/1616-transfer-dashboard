-- Private leadership storage for the NvSP Draft client. Keep the imported drafts as a rollback copy.
create table if not exists nova_evidence_private.pvp_workspace (
 alliance text primary key check (alliance='NvSP'),
 revision bigint not null default 1,
 players jsonb not null default '{}',
 events jsonb not null default '{}',
 settings jsonb not null default '{}',
 audit jsonb not null default '[]',
 updated_at timestamptz not null default now()
);
alter table nova_evidence_private.pvp_workspace enable row level security;
revoke all on nova_evidence_private.pvp_workspace from public,anon,authenticated;

-- Only game fields needed by Draft leave the roster. No account, application or passport data.
create or replace function nova_evidence_private.pvp_roster()
returns jsonb language sql stable security definer set search_path='' as $$
 with members as (
  select m.key uid,m.value entry from nova_evidence_private.hub_content c
  cross join lateral jsonb_each(c.payload#>'{pvpRoster,members}') m
  where c.alliance='NvSP' and c.status='draft' and c.kind='event' and c.payload?'pvpRoster'
 ), contacts as (
  select coalesce(m.uid,p.payload->>'sourceUid') uid,m.entry,p.payload data
  from transfer_private.portal_records p left join members m on m.entry->>'key'=p.key
  where p.kind='players' and coalesce(p.payload->>'deleted','false')<>'true' and
   (m.uid is not null or (p.payload->>'alliance'='NvSP' and p.payload->>'server'='1616' and p.payload->>'sourceUid'~'^[0-9]+$'))
 )
 select coalesce(jsonb_object_agg(uid,jsonb_strip_nulls(jsonb_build_object(
  'uid',uid,'name',coalesce(data->>'name',entry->>'name',uid),'fixed',entry->'fixed',
  'rank',data->>'allianceRank','level',data->'hqLevel','avatarUrl',data->>'avatarUrl',
  'heroPower',coalesce(nullif(data->'heroPowerRaw','null'),to_jsonb(round((data->>'power')::numeric*1000000))),
  'gamePower',data->'gamePower','oneHeroPower',data->'strongestHeroPower',
  'inAlliance',coalesce(data->>'alliance'='NvSP',false),'updatedAt',coalesce(data->>'rosterRefreshedAt',data->>'sourceFetchedAt'),
  'demo',false
 ))), '{}'::jsonb) from contacts
$$;
revoke all on function nova_evidence_private.pvp_roster() from public,anon,authenticated;

insert into nova_evidence_private.pvp_workspace(alliance,players,events,settings)
 select 'NvSP',nova_evidence_private.pvp_roster(),
  coalesce(jsonb_object_agg(payload#>>'{pvpEvent,id}',payload->'pvpEvent') filter(where payload?'pvpEvent'),'{}'),
  coalesce((jsonb_agg((payload->'pvpRoster')-'members'-'version') filter(where payload?'pvpRoster'))->0,'{}')
 from nova_evidence_private.hub_content where kind='event' and status='draft' and alliance='NvSP'
 on conflict(alliance) do nothing;

create or replace function nova_evidence_private.pvp_store(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 staff nova_evidence_private.hub_staff;
 doc nova_evidence_private.pvp_workspace;
 patch jsonb:=args->'patch';
 member_id text;
 rec record;
 activity jsonb;
begin
 select * into staff from nova_evidence_private.hub_staff
  where email=actor and status='active' and (role='master' or alliances ? 'NvSP');
 if not found then raise exception 'Access denied';end if;
 if op='hub-content-list' then
  select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP';
  if args->>'operation'='profile' then
   select payload->>'sourceUid' into member_id from transfer_private.portal_records
    where kind='players' and key=args->>'playerKey' and coalesce(payload->>'deleted','false')<>'true';
   return jsonb_build_object('uid',member_id,'events',coalesce((
    select jsonb_agg(value) from jsonb_each(doc.events)
    where value->>'status'='done' and (value->'registrations' ? member_id or value->'attended' ? member_id
     or value->'noShows' ? member_id or value#>'{scores,A}' ? member_id or value#>'{scores,B}' ? member_id)
   ),'[]'));
  end if;
  if (args->>'revision')=doc.revision::text then return jsonb_build_object('revision',doc.revision);end if;
  return jsonb_build_object('revision',doc.revision,'version',1,'settings',doc.settings,'players',doc.players,
   'events',doc.events,'audit',case when staff.role='master' then doc.audit else (
    select coalesce(jsonb_agg(value),'[]') from jsonb_array_elements(doc.audit) where value->>'action' in ('move','tie-lottery','suggest','auto-out','lane-swap','lane-move')
   ) end);
 end if;
 if op<>'hub-content-save' or not coalesce(staff.events,false) then raise exception 'Access denied';end if;
 if jsonb_typeof(patch) is distinct from 'object' or octet_length(patch::text)>2000000 or
    patch - array['players','events','settings','audit'] <> '{}'::jsonb then raise exception 'Invalid planner change';end if;
 select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP' for update;
 if (args->>'revision') is distinct from doc.revision::text then
  return jsonb_build_object('conflict',true,'revision',doc.revision);
 end if;
 if patch?'settings' then
  if jsonb_typeof(patch->'settings')<>'object' then raise exception 'Invalid settings';end if;
  doc.settings:=patch->'settings';
 end if;
 for rec in select key,value from jsonb_each(patch->'players') loop
  if rec.key in ('__proto__','constructor','prototype') or length(rec.key) not between 1 and 100 then raise exception 'Invalid player';end if;
  if rec.value='null'::jsonb then doc.players:=doc.players-rec.key;
  elsif rec.value->>'uid' is distinct from rec.key or coalesce(rec.value->>'name','')='' then raise exception 'Invalid player';
  else doc.players:=jsonb_set(doc.players,array[rec.key],rec.value);end if;
 end loop;
 for rec in select key,value from jsonb_each(patch->'events') loop
  if rec.key in ('__proto__','constructor','prototype') or length(rec.key) not between 1 and 100 then raise exception 'Invalid event';end if;
  if rec.value='null'::jsonb then doc.events:=doc.events-rec.key;
  elsif rec.value->>'id' is distinct from rec.key or coalesce(rec.value->>'mode','') not in ('desert','canyon')
   or jsonb_typeof(rec.value->'teams') is distinct from 'object'
   or jsonb_typeof(rec.value->'registrations') is distinct from 'object' then raise exception 'Invalid event';
  else doc.events:=jsonb_set(doc.events,array[rec.key],rec.value);end if;
 end loop;
 select coalesce(jsonb_agg(value||jsonb_build_object('user',nova_evidence_private.admin_name(actor),'at',now())),'[]')
  into activity from jsonb_array_elements(patch->'audit') where jsonb_typeof(value)='object';
 select coalesce(jsonb_agg(value order by ord),'[]') into doc.audit from
  jsonb_array_elements(activity||doc.audit) with ordinality as logs(value,ord) where ord<=5000;
 update nova_evidence_private.pvp_workspace set players=doc.players,events=doc.events,settings=doc.settings,
  audit=doc.audit,revision=revision+1,updated_at=now() where alliance='NvSP' returning revision into doc.revision;
 insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
 values(actor,'pvp-save','NvSP',jsonb_build_object('revision',doc.revision,'actions',jsonb_array_length(activity)));
 return jsonb_build_object('revision',doc.revision);
end;$$;
revoke all on function nova_evidence_private.pvp_store(text,jsonb) from public,anon,authenticated;

do $dispatch$
declare source text; updated text;
begin
 source:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nvsp-draft' in source)=0 then
  updated:=regexp_replace(source,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''nvsp-draft'' then return nova_evidence_private.pvp_store(action,args);end if;','i');
  if updated=source then raise exception 'Hub dispatch changed';end if;execute updated;
 end if;
end $dispatch$;
