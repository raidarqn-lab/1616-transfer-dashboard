begin;
-- Leadership-only availability notes. This store never changes game ranks,
-- attendance decisions, event records, or no-show penalties.
create table if not exists nova_evidence_private.member_absences (
 id uuid primary key default gen_random_uuid(),
 player_key text not null,
 start_date date not null,
 end_date date not null,
 reason text not null check (reason in ('Vacation','Sick','Personal','Other')),
 notes text not null default '' check (char_length(notes)<=2000),
 recorder_key text not null,
 recorder_name text not null,
 revision bigint not null check (revision>0),
 cancelled boolean not null default false,
 created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp(),
 updated_by text not null,
 check (start_date<=end_date and isfinite(start_date) and isfinite(end_date))
);
create index if not exists member_absences_player_dates
 on nova_evidence_private.member_absences(player_key,start_date,end_date) where not cancelled;
create table if not exists nova_evidence_private.member_absences_audit (
 id bigint generated always as identity primary key,
 absence_id uuid not null,
 player_key text not null,
 actor text not null,
 operation text not null check (operation in ('save','cancel')),
 revision bigint not null,
 saved_at timestamptz not null default clock_timestamp(),
 previous jsonb,
 next jsonb not null
);
alter table nova_evidence_private.member_absences enable row level security;
alter table nova_evidence_private.member_absences_audit enable row level security;
revoke all on nova_evidence_private.member_absences,nova_evidence_private.member_absences_audit from public,anon,authenticated;

create or replace function nova_evidence_private.member_absence_json(row_value nova_evidence_private.member_absences)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',row_value.id,'playerKey',row_value.player_key,
  'start',to_char(row_value.start_date,'YYYY-MM-DD'),'end',to_char(row_value.end_date,'YYYY-MM-DD'),
  'reason',row_value.reason,'notes',row_value.notes,'recorderKey',row_value.recorder_key,
  'recorderName',row_value.recorder_name,'revision',row_value.revision,'cancelled',row_value.cancelled,
  'createdAt',row_value.created_at,'updatedAt',row_value.updated_at);
$$;
revoke all on function nova_evidence_private.member_absence_json(nova_evidence_private.member_absences) from public,anon,authenticated;

create or replace function nova_evidence_private.member_absences_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 actor text:=lower(args->>'staffEmail');
 operation_name text:=coalesce(args->>'operation','save');
 k text:=args->>'playerKey';
 record_id uuid;
 expected bigint;
 from_date date;
 through_date date;
 absence_reason text:=args->>'reason';
 absence_notes text:=coalesce(args->>'notes','');
 recorder_key_value text:=args->>'recorderKey';
 recorder_name_value text;
 player jsonb;
 current_row nova_evidence_private.member_absences;
 saved nova_evidence_private.member_absences;
 records jsonb;
 recorders jsonb;
begin
 -- The selected recorder is a label, never an authorization credential.
 if not exists(select 1 from nova_evidence_private.hub_staff s where s.email=actor and s.status='active'
  and (s.role='master' or s.alliances ? 'NvSP')) then raise exception 'Access denied';end if;

 if action='hub-content-list' then
  -- Keep history even when a member or recorder later leaves NvSP.
  select coalesce(jsonb_agg(nova_evidence_private.member_absence_json(a)
   order by a.start_date desc,a.created_at desc,a.id),'[]'::jsonb)
   into records from nova_evidence_private.member_absences a;
  select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name',
   'rank',p.payload->>'allianceRank','r3Plus',coalesce(d.enabled,false) and p.payload->>'allianceRank'='R3')
   order by lower(p.payload->>'name'),p.key),'[]'::jsonb)
   into recorders from transfer_private.portal_records p
   left join nova_evidence_private.r3_plus d on d.player_key=p.key
   where p.kind='players' and p.payload->>'server'='1616'
    and regexp_replace(lower(p.payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
    and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null
    and nullif(trim(p.payload->>'name'),'') is not null
    and (p.payload->>'allianceRank' in ('R4','R5') or (p.payload->>'allianceRank'='R3' and d.enabled));
  return jsonb_build_object('kind','member-absences','records',records,'recorders',recorders,'canEdit',true);
 end if;
 if action is distinct from 'hub-content-save' then raise exception 'Unknown absence action';end if;
 if operation_name not in ('save','cancel') then return jsonb_build_object('error','Choose a valid absence action.');end if;
 if coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then
  return jsonb_build_object('error','Reload absences before saving this change.');end if;
 expected:=(args->>'revision')::bigint;
 if nullif(args->>'id','') is not null then
  if args->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
   return jsonb_build_object('error','Choose an existing absence.');end if;
  record_id:=(args->>'id')::uuid;
  select * into current_row from nova_evidence_private.member_absences a where a.id=record_id;
  if current_row.id is null then return jsonb_build_object('error','This absence no longer exists. Reload absences.');end if;
  if k is not null and k is distinct from current_row.player_key then
   return jsonb_build_object('error','An absence cannot be moved to a different member.');end if;
  k:=current_row.player_key;
 elsif operation_name='cancel' then return jsonb_build_object('error','Choose an existing absence to cancel.');
 elsif expected<>0 then return jsonb_build_object('error','Reload absences before adding a new absence.');end if;
 if k is null or char_length(k) not between 1 and 250 then
  return jsonb_build_object('error','Choose a current NvSP member.');end if;

 -- Serializes overlapping-date checks, including simultaneous inserts.
 perform pg_advisory_xact_lock(hashtextextended('member-absences:'||k,0));
 if record_id is not null then
  select * into current_row from nova_evidence_private.member_absences a where a.id=record_id for update;
  if current_row.id is null then return jsonb_build_object('error','This absence no longer exists. Reload absences.');end if;
  if current_row.revision<>expected then
   return jsonb_build_object('error','Another leader changed this absence. Reload absences before retrying.');end if;
 end if;

 if operation_name='cancel' then
  -- Historical records can still be cancelled after a member leaves.
  if current_row.cancelled then return jsonb_build_object('ok',true,'record',nova_evidence_private.member_absence_json(current_row));end if;
  update nova_evidence_private.member_absences a set cancelled=true,revision=expected+1,
   updated_at=clock_timestamp(),updated_by=actor where a.id=record_id returning * into saved;
 else
  if current_row.cancelled then return jsonb_build_object('error','This absence was cancelled. Add a new absence instead.');end if;
  select p.payload into player from transfer_private.portal_records p where p.kind='players' and p.key=k for share;
  if player is null or player->>'server' is distinct from '1616'
   or coalesce(regexp_replace(lower(player->>'alliance'),'[^a-z0-9]','','g'),'') not in ('nvsp','novasapphire','nvspnovasapphire')
   or coalesce(player->>'deleted','false')='true' or nullif(player->>'mergedInto','') is not null then
   return jsonb_build_object('error','This player is no longer a current NvSP member. Reload the roster.');end if;
  if coalesce(args->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
   or coalesce(args->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
   return jsonb_build_object('error','Choose a valid start and end date.');end if;
  begin
   from_date:=(args->>'start')::date;through_date:=(args->>'end')::date;
  exception when datetime_field_overflow or invalid_datetime_format then
   return jsonb_build_object('error','Choose a valid start and end date.');
  end;
  if from_date>through_date then return jsonb_build_object('error','The end date must be on or after the start date.');end if;
  if absence_reason is null or absence_reason not in ('Vacation','Sick','Personal','Other') then
   return jsonb_build_object('error','Choose Vacation, Sick, Personal, or Other.');end if;
  if (args ? 'notes' and jsonb_typeof(args->'notes') not in ('string','null')) or char_length(absence_notes)>2000 then
   return jsonb_build_object('error','Notes must be text of no more than 2,000 characters.');end if;
  select p.payload->>'name' into recorder_name_value from transfer_private.portal_records p
   left join nova_evidence_private.r3_plus d on d.player_key=p.key
   where p.kind='players' and p.key=recorder_key_value and p.payload->>'server'='1616'
    and regexp_replace(lower(p.payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
    and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null
    and nullif(trim(p.payload->>'name'),'') is not null
    and (p.payload->>'allianceRank' in ('R4','R5') or (p.payload->>'allianceRank'='R3' and d.enabled))
   for share of p;
  if recorder_name_value is null then
   return jsonb_build_object('error','Choose a current NvSP R4, R5, or R3+ member as recorder.');end if;
  if exists(select 1 from nova_evidence_private.member_absences a where a.player_key=k and not a.cancelled
   and (record_id is null or a.id<>record_id) and a.start_date<=through_date and a.end_date>=from_date) then
   return jsonb_build_object('error','These dates overlap another absence for this member. Edit that absence or choose different dates.');end if;
  if record_id is null then
   insert into nova_evidence_private.member_absences(player_key,start_date,end_date,reason,notes,recorder_key,recorder_name,revision,updated_by)
   values(k,from_date,through_date,absence_reason,absence_notes,recorder_key_value,recorder_name_value,1,actor) returning * into saved;
  else
   update nova_evidence_private.member_absences a set start_date=from_date,end_date=through_date,reason=absence_reason,
    notes=absence_notes,recorder_key=recorder_key_value,recorder_name=recorder_name_value,revision=expected+1,
    updated_at=clock_timestamp(),updated_by=actor where a.id=record_id returning * into saved;
  end if;
 end if;
 insert into nova_evidence_private.member_absences_audit(absence_id,player_key,actor,operation,revision,previous,next)
 values(saved.id,k,actor,operation_name,saved.revision,
  case when current_row.id is not null then to_jsonb(current_row) end,to_jsonb(saved));
 return jsonb_build_object('ok',true,'record',nova_evidence_private.member_absence_json(saved));
end;
$$;
revoke all on function nova_evidence_private.member_absences_store(text,jsonb) from public,anon,authenticated;
do $$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('member_absences_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''member-absences'' then return nova_evidence_private.member_absences_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub store definition; migration stopped';end if;
  execute patched;
 end if;
end;
$$;
commit;
