begin;
do $migration$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 if position('Resolving an unknown destination' in definition)=0 then
  patched:=replace(definition,$before$    events_:=events_||jsonb_build_array(event_);$before$,$after$    -- Resolving an unknown destination enriches the same departure, not a second move.
    if latest is not null and latest->>'destination' is null and dest is not null and lower(dest)<>lower(team) then
     event_:=latest||jsonb_build_object('destination',dest,'destinationServer',dest_server,'source','LWServers / roster check');
     events_:=jsonb_set(events_,array[(jsonb_array_length(events_)-1)::text],event_);
    else
     events_:=events_||jsonb_build_array(event_);
    end if;$after$);
  if patched=definition then raise exception 'Unexpected membership store definition';end if;
  execute patched;
 end if;
end;$migration$;
commit;
