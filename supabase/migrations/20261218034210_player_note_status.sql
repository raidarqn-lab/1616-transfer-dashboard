-- Give each manually created note its final status on the original insert,
-- so the revision and audit describe exactly what the leader saved.
-- Automated train records and existing notes are untouched.
do $patch$
declare
 src text:=pg_get_functiondef('nova_evidence_private.bounty_before_overview(text,jsonb)'::regprocedure);
 old_columns text:='insert into nova_evidence_private.player_hr(player_key,category,title,details,event_date,follow_up,author_name,author_email,updated_by)';
 old_values text:=$before$trim(args->>'authorName'),actor,actor) returning * into entry;$before$;
 new_values text:=$after$trim(args->>'authorName'),actor,actor,
  coalesce(nullif(args->>'status',''),
   case when nullif(args->>'followUp','') is null then 'Resolved' else 'Open' end)
 ) returning * into entry;$after$;
begin
 if array_length(string_to_array(src,old_columns),1)<>2 or array_length(string_to_array(src,old_values),1)<>2 then
  raise exception 'Unexpected profile note insert. Review the note writer.';
 end if;
 src:=replace(src,old_columns,replace(old_columns,'updated_by)','updated_by,status)'));
 execute replace(src,old_values,new_values);
end $patch$;
