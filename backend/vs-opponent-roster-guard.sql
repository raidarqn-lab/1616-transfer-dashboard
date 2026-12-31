do $patch$
declare
 definition text:=pg_get_functiondef('nova_evidence_private.vs_membership_store(text,jsonb)'::regprocedure);
 anchor text:=$a$dest_server:=nullif(item->>'destinationServer','');$a$;
 guard text:=$g$
   -- Older clients can mistake weekly score rows for missing roster members.
   if args->>'operation'='observe' and team<>'NvSP' and dest is null and not exists(
    select from nova_evidence_private.vs_opponents o
    where o.week=w and o.tag=team and o.server=sv
      and o.roster->'members' @> jsonb_build_array(jsonb_build_object('uid',uid_,'rosterMissing',true))
   ) then continue;end if;$g$;
begin
 if strpos(definition,guard)>0 then return;end if;
 if array_length(string_to_array(definition,anchor),1)<>2 then raise exception 'Unexpected membership function';end if;
 execute replace(definition,anchor,anchor||guard);
end $patch$;
