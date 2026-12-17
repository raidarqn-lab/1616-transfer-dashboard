-- A Discord hierarchy restriction can prevent synchronization, but it must
-- not prevent the pinned Hub owner from maintaining a profile and its alts.
begin;
do $patch$
declare
 adm text:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 alt_guard text:=$m$or a.profile_only or (a.protected and not a.nickname_only)$m$;
 edit_guard text:=$m$and body->'saveLanguage' is not distinct from 'false'::jsonb and not a.follow_links$m$;
 stop_guard text:=$m$(a.profile_only and cmd='protect')$m$;
 alt_save text:=$m$result=null,owner_link=true,follow_links=true where id=a.id$m$;
 link_save text:=$m$profile_only=(cmd='approve' and a.protected and not a.nickname_only)$m$;
begin
 if array_length(string_to_array(adm,alt_guard),1)<>2 or array_length(string_to_array(adm,edit_guard),1)<>2
   or array_length(string_to_array(adm,stop_guard),1)<>2 or array_length(string_to_array(adm,alt_save),1)<>2
   or array_length(string_to_array(adm,link_save),1)<>2
   then raise exception 'Review owner profile dispatch';end if;
 -- Keep the owner, report, exact player, membership and version checks.
 adm:=replace(adm,alt_guard,$m$or ((a.profile_only or (a.protected and not a.nickname_only))
   and body->'profileOnly' is distinct from 'true'::jsonb)$m$);
 adm:=replace(adm,edit_guard,$m$and body->'saveLanguage' is not distinct from 'false'::jsonb$m$);
 adm:=replace(adm,stop_guard,$m$(a.state='approved' and cmd='protect')$m$);
 adm:=replace(adm,link_save,$m$profile_only=(cmd='approve' and ((a.protected and not a.nickname_only)
    or (a.profile_only and body->'profileOnly' is not distinct from 'true'::jsonb)))$m$);
 -- Protected profiles do not become role grants when an alt is edited.
 adm:=replace(adm,alt_save,$m$result=null,owner_link=true,follow_links=true,
    profile_only=(a.profile_only or (a.protected and not a.nickname_only)),
    rename=case when a.profile_only or (a.protected and not a.nickname_only) then false else a.rename end where id=a.id$m$);
 execute adm;
end $patch$;
commit;
