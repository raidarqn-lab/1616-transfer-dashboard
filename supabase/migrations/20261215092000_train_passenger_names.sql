-- Keep ambiguous directory matches unlinked. A single consistent name from
-- NvSP event mail for the same UID can still label those rides for searching.
begin;
select pg_advisory_xact_lock(1616,2727);
do $patch$
declare
 src text:=pg_get_functiondef('public.nova_train_store(text,jsonb)'::regprocedure);
 marker text:='coalesce(person.label,rr.player_uid)';
begin
 if position('-- passenger-mail-name-v1' in src)>0 then return;end if;
 if position('-- alliance-passenger-manifest-v1' in src)=0
   or (length(src)-length(replace(src,marker,'')))/length(marker)<>1
   or to_regclass('nova_evidence_private.event_mail_rows') is null
 then raise exception 'Review manifest and event history versions';end if;
 execute replace(src,marker,$body$coalesce(person.label,
      -- passenger-mail-name-v1
      (select min(em.player_name) from nova_evidence_private.event_mail_rows em
       where em.player_uid=rr.player_uid having count(distinct em.player_name)=1),
      rr.player_uid)$body$);
end $patch$;
commit;
