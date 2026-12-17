-- Include current Hub photos only in the owner's directory response. The bot,
-- approval popup and contact search do not need to receive photo data.
begin;
do $patch$
declare
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 marker text:=$m$'linkedContacts',nova_evidence_private.family_external_links()$m$;
begin
 if array_length(string_to_array(adm,marker),1)<>2 then raise exception 'Check Discord owner directory response';end if;
 execute replace(adm,marker,marker||$m$,
 'linkedPhotos',(select coalesce(jsonb_object_agg(p.key,p.payload->>'avatarUrl'),'{}'::jsonb)
  from nova_evidence_private.family_accounts linked
  join transfer_private.portal_records p on p.kind='players' and p.key=linked.player_key
  where owner_access and linked.state='approved' and nullif(p.payload->>'avatarUrl','') is not null
  and nova_evidence_private.family_contact(p.key,p.payload,p.revision) is not null)$m$);
end $patch$;
commit;
