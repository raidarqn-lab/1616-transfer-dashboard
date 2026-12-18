begin;
set local lock_timeout='2s';

-- Check the timeline shown to the reviewer, including any roster-resolved dates.
-- A leader may supersede conflicting *unverified* sightings. The existing audit
-- records the untouched previous row as well as the new timeline atomically.
create or replace function nova_evidence_private.vs_review_timeline(
 note nova_evidence_private.vs_membership_notes, effective date, replace_sightings boolean)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 timeline jsonb:=note.events;
 kept jsonb:='[]';
 i integer;
begin
 if jsonb_array_length(timeline)<2 then return timeline;end if;
 timeline:=nova_evidence_private.vs_dated_events(note.player_key,note.uid,note.alliance,note.server,note.week,timeline);
 for i in 0..jsonb_array_length(timeline)-2 loop
  if (timeline->i->>'date')::date>effective then
   if timeline->i->>'confirmed'='true' then
    raise exception 'Move date must not precede the confirmed move on %', timeline->i->>'date';
   end if;
   if replace_sightings is not true then
    raise exception 'Review the conflicting observations before confirming this date';
   end if;
  else
   kept:=kept||jsonb_build_array(note.events->i);
  end if;
 end loop;
 return kept||jsonb_build_array(note.events->-1);
end $$;
revoke all on function nova_evidence_private.vs_review_timeline(nova_evidence_private.vs_membership_notes,date,boolean) from public,anon,authenticated;

-- Keep authorization, identity, week, revision, locking and auditing in the
-- existing dispatcher. Timestamp the decision so a stale snapshot can't reopen it.
do $migration$
declare
 src text:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 guard text:=$old$if (jsonb_array_length(events_)>1 and effective<(events_->(jsonb_array_length(events_)-2)->>'date')::date) then raise exception 'Move date must not precede the previous recorded move';end if;$old$;
 stamp text:=$old$'confirmed',true,'source','Leader confirmed'$old$;
begin
 if strpos(src,'vs_review_timeline(')>0 then return;end if;
 if array_length(string_to_array(src,guard),1)<>2 or array_length(string_to_array(src,stamp),1)<>2 then
  raise exception 'Review the VS confirmation function before updating move validation';
 end if;
 src:=replace(src,guard,$new$events_:=nova_evidence_private.vs_review_timeline(old,effective,item->'replaceSightings'='true'::jsonb);$new$);
 execute replace(src,stamp,stamp||$new$,'reviewedAt',now()$new$);
end $migration$;
commit;
