-- Separate the 00:00 weekday award from the 00:00 weekend leadership turn.
-- Keep the existing roster gate, weekend pool, 06:00 checks, VIPs and history.
do $train$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 part text[];
begin
 if strpos(src,'Choose different leaders for Saturday and Sunday')>0 then return;end if;
 if strpos(src,'Choose a Leadership Rotation member for weekend Awards trains')=0 then
  raise exception 'Apply Leadership Rotation before splitting weekly limits';
 end if;
 foreach part slice 1 in array array[
  array[$old$   if sl=1 and day_idx<5 and coalesce((leaders->>k)::boolean,p->>'allianceRank'='R4' or nova_evidence_private.has_r3_plus(k,p->>'allianceRank'),false) and (select r4_awards_only_keys ? k from nova_evidence_private.train_settings where id) and not (pd<today and exists(
    select 1 from jsonb_array_elements(coalesce(rec.published->'rows','[]')) old_row where (old_row->>'day')::int=day_idx and coalesce((old_row->>'slot')::int,1)=1 and old_row->>'playerKey'=k
   )) then raise exception 'This member conducts through the Leadership Rotation';end if;$old$,''],
  array[$old$if sl=1 then if k=any(used) then raise exception 'A player can only conduct one Awards train in this schedule';end if;used:=array_append(used,k);end if;$old$,
        $new$if sl=1 then
    if ((case when day_idx>=5 then 'weekend:' else 'weekday:' end)||k)=any(used) then
     if day_idx>=5 then raise exception 'Choose different leaders for Saturday and Sunday';end if;
     raise exception 'A player can only conduct one weekday Awards train in this schedule';
    end if;
    used:=array_append(used,(case when day_idx>=5 then 'weekend:' else 'weekday:' end)||k);
   end if;$new$],
  array[$old$if sl=1 and exists(select 1 from nova_evidence_private.train_combined_history(today) h
    where (h->>'slot')::integer=1 and h->>'playerKey'=k$old$,
        $new$if sl=1 and day_idx<5 and exists(select 1 from nova_evidence_private.train_combined_history(today) h
    where (h->>'slot')::integer=1 and extract(isodow from (h->>'date')::date)<=5 and h->>'playerKey'=k$new$]
 ] loop
  if array_length(string_to_array(src,part[1]),1)<>2 then
   raise exception 'Review train eligibility before applying weekend change: %',part[1];
  end if;
  src:=replace(src,part[1],part[2]);
 end loop;
 execute src;
end $train$;
