begin;
alter table nova_evidence_private.member_absences add column if not exists member_reported boolean not null default false;
create or replace function nova_evidence_private.member_absence_json(row_value nova_evidence_private.member_absences)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',row_value.id,'playerKey',row_value.player_key,'start',to_char(row_value.start_date,'YYYY-MM-DD'),'end',to_char(row_value.end_date,'YYYY-MM-DD'),'reason',row_value.reason,'notes',row_value.notes,'recorderKey',row_value.recorder_key,'recorderName',row_value.recorder_name,'revision',row_value.revision,'cancelled',row_value.cancelled,'createdAt',row_value.created_at,'updatedAt',row_value.updated_at,'memberReported',row_value.member_reported)
$$;
-- Called only after member_intake_action resolves the authenticated member.
create or replace function nova_evidence_private.member_self_absences(action text,args jsonb,member_key text,member_name text,actor text) returns jsonb language plpgsql security definer set search_path='' as $$
declare current_row nova_evidence_private.member_absences; saved nova_evidence_private.member_absences; record_id uuid; expected bigint; from_date date; through_date date; result jsonb; note text:=coalesce(args->>'notes','');
begin
 if action='member-absence-list' then
  select coalesce(jsonb_agg((nova_evidence_private.member_absence_json(a)-'notes')||jsonb_build_object('notes',case when a.member_reported then a.notes else '' end,'canEdit',a.member_reported and not a.cancelled
    and a.end_date >= (statement_timestamp() at time zone 'Etc/GMT+2')::date) order by a.start_date desc,a.created_at desc),'[]') into result from nova_evidence_private.member_absences a where a.player_key=member_key;
  return jsonb_build_object('records',result);
 end if;
 if action not in ('member-absence-save','member-absence-cancel') then return '{"error":"invalid_action"}';end if;
 if coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then return '{"error":"record_changed"}';end if;
 expected:=(args->>'revision')::bigint;
 perform pg_advisory_xact_lock(hashtextextended('member-absences:'||member_key,0));
 if nullif(args->>'id','') is not null then
  if args->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return '{"error":"absence_unavailable"}';end if;
  record_id:=(args->>'id')::uuid;
  select * into current_row from nova_evidence_private.member_absences where id=record_id and player_key=member_key for update;
  if current_row.id is null or not current_row.member_reported then return '{"error":"absence_unavailable"}';end if;
  -- The final server day (UTC-2) is inclusive. Check the stored end after locking,
  -- so submitting a new date or keeping an editor open cannot reopen history.
  if current_row.end_date < (clock_timestamp() at time zone 'Etc/GMT+2')::date then return '{"error":"absence_unavailable"}';end if;
  if current_row.revision<>expected or current_row.cancelled then return '{"error":"record_changed"}';end if;
 elsif expected<>0 or action='member-absence-cancel' then return '{"error":"absence_unavailable"}';end if;
 if action='member-absence-cancel' then
  update nova_evidence_private.member_absences set cancelled=true,revision=expected+1,updated_at=clock_timestamp(),updated_by=actor where id=record_id returning * into saved;
 else
  if coalesce(args->>'start','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or coalesce(args->>'end','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then return '{"error":"absence_dates"}';end if;
  begin from_date:=(args->>'start')::date;through_date:=(args->>'end')::date;
  exception when datetime_field_overflow or invalid_datetime_format then return '{"error":"absence_dates"}';end;
  if from_date>through_date then return '{"error":"absence_dates"}';end if;
  if coalesce(args->>'reason','') not in ('Vacation','Sick','Personal','Other') or (args ? 'notes' and jsonb_typeof(args->'notes') not in ('string','null')) or char_length(note)>2000 then return '{"error":"absence_details"}';end if;
  if exists(select 1 from nova_evidence_private.member_absences where player_key=member_key and not cancelled and (record_id is null or id<>record_id) and start_date<=through_date and end_date>=from_date) then return '{"error":"absence_overlap"}';end if;
  if record_id is null then
   insert into nova_evidence_private.member_absences(player_key,start_date,end_date,reason,notes,recorder_key,recorder_name,revision,updated_by,member_reported) values(member_key,from_date,through_date,args->>'reason',note,member_key,member_name,1,actor,true) returning * into saved;
  else
   update nova_evidence_private.member_absences set start_date=from_date,end_date=through_date,reason=args->>'reason',notes=note,revision=expected+1,updated_at=clock_timestamp(),updated_by=actor where id=record_id returning * into saved;
  end if;
 end if;
 insert into nova_evidence_private.member_absences_audit(absence_id,player_key,actor,operation,revision,previous,next) values(saved.id,member_key,actor,case when action='member-absence-cancel' then 'cancel' else 'save' end,saved.revision,case when current_row.id is not null then to_jsonb(current_row) end,to_jsonb(saved));
 return jsonb_build_object('ok',true,'record',nova_evidence_private.member_absence_json(saved));
end $$;
revoke all on function nova_evidence_private.member_self_absences(text,jsonb,text,text,text) from public,anon,authenticated;
commit;
