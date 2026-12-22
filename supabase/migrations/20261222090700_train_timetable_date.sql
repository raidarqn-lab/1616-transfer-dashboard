-- Monday's timetable starts Tuesday at 00:00 server time (02:00 UTC).
do $patch$
declare src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 old_clock constant text:=$a$((now() at time zone 'America/Los_Angeles')+interval '5 hours')::date$a$;
 train_clock constant text:=$a$((now() at time zone 'UTC')-interval '26 hours')::date$a$;
begin
 if strpos(src,train_clock)>0 then return; end if;
 if array_length(string_to_array(src,old_clock),1)<>3 then raise exception 'Review train calendar guards';end if;
 src:=replace(src,old_clock,train_clock);
 -- The VS scoring day is one day ahead of the timetable label.
 execute replace(src,'train_hold_over(least(today,w+6))','train_hold_over(least(today+1,w+6))');
end $patch$;
