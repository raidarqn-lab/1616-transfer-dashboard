-- Keep private mail intact. Do not return its VS results through leadership Events.
begin;
do $patch$
declare
 src text:=pg_get_functiondef('nova_evidence_private.read_standings(text,text)'::regprocedure);
 marker text:='if nova_evidence_private.avr_leader(actor) is not true then';
begin
 if strpos(src,$s$if category='vs' or nova_evidence_private.avr_leader(actor)$s$)>0 then return; end if;
 if array_length(string_to_array(src,marker),1)<>2 then raise exception 'Review standings access';end if;
 execute replace(src,marker,$s$if category='vs' or nova_evidence_private.avr_leader(actor) is not true then$s$);
end $patch$;
commit;
