-- Wake the same restricted worker immediately on a link or override. An
-- already queued scan sees this transaction's changes when its ticket is taken.
begin;
do $patch$
declare adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 wake text:=$m$if popup then return '{"allowed":true,"ok":true}';end if;$m$;
 status_marker text:=$m$if cmd='contacts' then$m$;
begin
 if array_length(string_to_array(adm,wake),1)<>2 or array_length(string_to_array(adm,status_marker),1)<>2
  then raise exception 'Review family approval response';end if;
 adm:=replace(adm,status_marker,$m$if cmd='link_status' then
  if not owner_access or args->>'report' is distinct from 'discord-admin' then return '{"allowed":false}';end if;
  select * into a from nova_evidence_private.family_accounts where id=args->>'id' and state='approved' and player_key=body->>'player';
  if not found then return '{"outcome":"stale"}';end if;
  select payload->>'name' into k from transfer_private.portal_records where kind='players' and key=a.player_key;
  return jsonb_build_object('outcome',case when k is null then 'stale' when a.nickname=k then 'verified'
   when a.result='sync failed' then 'failed' else 'waiting' end);
 end if;
 $m$||status_marker);
 execute replace(adm,wake,$m$if cmd in ('approve','roles') and cfg.approved_only and cfg.settings->'sync'='true'::jsonb
  and (cfg.ticket is null or cfg.expires<=now()) and (cmd='approve' or a.state='approved') then
  begin
   perform nova_evidence_private.poll_family();
  exception when others then
   -- Retain the approved link even if pg_net is unavailable. The next
   -- scheduled run will reconcile it without requiring another approval.
   insert into nova_evidence_private.family_log(subject,event) values(a.id,'sync pending');
  end;
 end if;
 $m$||wake);
end $patch$;
commit;
