begin;
-- Keep the existing authenticated route and week-level revision protection.
-- Attendance changes touch only the selected published row and its matching draft.
do $patch$
declare definition text; pair text[];
begin
 definition:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 if position('-- train-quick-completion-v1' in definition)=0 then
  foreach pair slice 1 in array array[
   array[$old$'trainSlots',2,$old$,$new$'trainSlots',2,'quickCompletionSupported',true,'trainToday',today,$new$],
   array[$old$ d:=nova_evidence_private.train_with_vips(args->'draft',rec.draft,w>=(select rotation_start from nova_evidence_private.train_settings where id));$old$,$new$ -- train-quick-completion-v1
 if action='train-save' and (args ? 'attendance' or args ? 'attendanceBatch') then
  declare changes jsonb; change jsonb; published_row jsonb; effective_row jsonb; draft_row jsonb; next_status text; published_doc jsonb:=rec.published; draft_doc jsonb:=rec.draft; draft_index int; seen_days int[]:='{}'; audit_rows jsonb:='[]';
  begin
   if args ? 'attendanceBatch' then
    changes:=args->'attendanceBatch';
    if args ? 'attendance' or jsonb_typeof(changes) is distinct from 'array' then raise exception 'Invalid Rotation attendance batch';end if;
    if jsonb_array_length(changes)<1 or jsonb_array_length(changes)>7 then raise exception 'Choose between one and seven Rotation trains';end if;
   else changes:=jsonb_build_array(args->'attendance');end if;
   for change in select value from jsonb_array_elements(changes) loop
   next_status:=change->>'status';
   if coalesce(change->>'day','') !~ '^[0-6]$' or coalesce(change->>'slot','') !~ '^[12]$'
    or coalesce(next_status,'') not in ('scheduled','completed')
    or coalesce(change->>'previousStatus','') not in ('scheduled','completed')
    or nullif(change->>'playerKey','') is null then raise exception 'Invalid attendance update';end if;
   day_idx:=(change->>'day')::int;sl:=(change->>'slot')::int;
   if args ? 'attendanceBatch' then
    if sl<>2 or next_status<>'completed' or change->>'previousStatus'<>'scheduled' or day_idx=any(seen_days) then raise exception 'Confirm all only completes distinct scheduled Rotation trains';end if;
    seen_days:=array_append(seen_days,day_idx);
   end if;
   if w+day_idx>today then raise exception 'Future trains cannot be marked completed';end if;
   if rec.published is null then raise exception 'Publish this assignment before recording attendance';end if;
   select x.value,(x.ordinality-1)::int into published_row,idx from jsonb_array_elements(rec.published->'rows') with ordinality x(value,ordinality)
    where (x.value->>'day')::int=day_idx and coalesce((x.value->>'slot')::int,1)=sl;
   if published_row is null or nullif(published_row->>'playerKey','') is null
    or published_row->>'playerKey' is distinct from change->>'playerKey' then raise exception 'The published conductor changed. Reload before recording attendance';end if;
   effective_row:=nova_evidence_private.train_effective(rec.published,w,today)->'rows'->idx;
   if effective_row->>'status' is distinct from change->>'previousStatus'
    or next_status=change->>'previousStatus' then raise exception 'Attendance changed. Reload before recording attendance';end if;
   published_doc:=jsonb_set(published_doc,array['rows',idx::text],published_row||jsonb_build_object('status',next_status,'attendanceSource','manual'));
   select x.value,(x.ordinality-1)::int into draft_row,draft_index from jsonb_array_elements(coalesce(rec.draft->'rows','[]')) with ordinality x(value,ordinality)
    where (x.value->>'day')::int=day_idx and coalesce((x.value->>'slot')::int,1)=sl;
   -- Preserve an independently edited draft conductor or attendance status.
   if draft_row->>'playerKey'=published_row->>'playerKey'
    and nova_evidence_private.train_effective(rec.draft,w,today,rec.published)->'rows'->draft_index->>'status'=change->>'previousStatus' then
    draft_doc:=jsonb_set(draft_doc,array['rows',draft_index::text],draft_row||jsonb_build_object('status',next_status,'attendanceSource','manual'));
   end if;
   audit_rows:=audit_rows||jsonb_build_array(jsonb_build_object('day',day_idx,'slot',sl,'playerKey',published_row->>'playerKey','before',published_row,'after',published_doc->'rows'->idx));
   end loop;
   select display_name into author_name from nova_evidence_private.admin_identities where email=actor;author_name:=coalesce(author_name,'Leadership');
   update nova_evidence_private.train_weeks set published=published_doc,draft=draft_doc,revision=revision+1,author=author_name,updated_at=now() where week=w;
   insert into nova_evidence_private.train_audit(week,author,operation,details) values(w,author_name,'train-attendance',jsonb_build_object('changes',audit_rows));
   return public.nova_train_store('train-load',args-'attendance'-'attendanceBatch');
  end;
 end if;
 d:=nova_evidence_private.train_with_vips(args->'draft',rec.draft,w>=(select rotation_start from nova_evidence_private.train_settings where id));$new$]
  ] loop
   if (length(definition)-length(replace(definition,pair[1],'')))/length(pair[1])<>1 then raise exception 'Train handler changed; inspect before applying';end if;
   definition:=replace(definition,pair[1],pair[2]);
  end loop;
  execute definition;
 end if;
 definition:=pg_get_functiondef('nova_evidence_private.train_effective(jsonb,date,date,jsonb)'::regprocedure);
 if position('-- train-manual-attendance-v1' in definition)=0 then
  pair:=array[$old$when x->>'status'='scheduled' and nullif(x->>'playerKey','') is not null$old$,$new$when x->>'status'='scheduled' and nullif(x->>'playerKey','') is not null
 -- train-manual-attendance-v1: an explicit Undo must survive week-end assumptions.
 and coalesce(x->>'attendanceSource','')<>'manual'$new$];
  if (length(definition)-length(replace(definition,pair[1],'')))/length(pair[1])<>1 then raise exception 'Train attendance assumptions changed; inspect before applying';end if;
  execute replace(definition,pair[1],pair[2]);
 end if;
end $patch$;
commit;
