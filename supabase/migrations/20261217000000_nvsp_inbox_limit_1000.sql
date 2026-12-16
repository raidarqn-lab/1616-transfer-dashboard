-- Upload inbox: raise the per-key limit from 300 to 1000 lists in 24 hours (rolling window).
-- A full re-send of the train history alone took 174 lists and blocked storm registrations (16 Dec 2026).
do $limit$
declare
 src text:=pg_get_functiondef('public.data_inbox_upload(text,jsonb)'::regprocedure);
 old_ text:=$m$if recent+jsonb_array_length(items)>300 then raise exception 'Daily upload limit reached';end if;$m$;
 new_ text:=$m$if recent+jsonb_array_length(items)>1000 then raise exception 'Daily upload limit reached';end if;$m$;
begin
 if position(new_ in src)>0 then return;end if;
 if (length(src)-length(replace(src,old_,'')))/length(old_)<>1 then raise exception 'Review data_inbox_upload before patching';end if;
 execute replace(src,old_,new_);
end $limit$;
revoke all on function public.data_inbox_upload(text,jsonb) from public;
grant execute on function public.data_inbox_upload(text,jsonb) to anon,authenticated;
