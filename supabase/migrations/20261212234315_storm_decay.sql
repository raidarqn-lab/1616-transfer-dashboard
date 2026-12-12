begin;
-- Storm incidents fade faster than manual reports. Preserve the full record,
-- repeat counter and joint ten-point cap. Never drop a past incident to zero.
create or replace function nova_evidence_private.storm_weight(age integer) returns numeric
language sql immutable strict security invoker set search_path='' as $$
 select case when age<=0 then 1
  when age<7 then 1-0.5*age/7
  when age<14 then 0.5-0.25*(age-7)/7
  when age<30 then 0.25-0.15*(age-14)/16
  when age<90 then 0.10-0.05*(age-30)/60
  when age<180 then 0.05-0.03*(age-90)/90
  else 0.02 end
$$;
revoke all on function nova_evidence_private.storm_weight(integer) from public,anon,authenticated;

do $decay$
declare src text:=pg_get_functiondef('nova_evidence_private.calculate_avr(date,text)'::regprocedure);
begin
 if strpos(src,'storm_weight(')>0 then return;end if;
 if strpos(src,'select k,cost,today-d age')=0 or strpos(src,'case when age<30 then')=0
   or strpos(src,'avr_missed_signups(')=0 then raise exception 'Review incident calculation';end if;
 src:=replace(src,'select k,cost,today-d age','select k,category,cost,today-d age');
 src:=replace(src,'case when age<30 then',$new$case when category in ('storm-5','storm-2','desert-signup','canyon-signup')
      then nova_evidence_private.storm_weight(age)
      when age<30 then$new$);
 execute src;
end $decay$;
commit;
