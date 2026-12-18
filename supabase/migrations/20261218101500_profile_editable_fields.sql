-- Extend the existing audited profile transaction. Keep its account checks,
-- optimistic locks, rank safeguards, name history and realtime notifications.
begin;
set local lock_timeout='3s';
do $patch$
declare
 definition text:=pg_get_functiondef('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure);
 pair text[];
begin
 foreach pair slice 1 in array array[
  array[$before$if field not in ('name','translatedName','alliance','server','allianceRank','power','profession','kills','aliases')$before$,
   $after$if field not in ('name','translatedName','alliance','server','allianceRank','power','profession','kills','aliases',
    'preferredLanguage','professionType','gamePower','hqLevel','vipLevel','strongestHeroPower','homeServer')$after$],
  array[$before$elsif field in ('power','profession','kills') then$before$,
   $after$elsif field in ('preferredLanguage','professionType') then
  if value<>'null'::jsonb and (jsonb_typeof(value)<>'string' or
    (field='preferredLanguage' and (value#>>'{}') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW')) or
    (field='professionType' and (value#>>'{}') not in ('Engineer','War Leader'))) then
   raise exception 'Invalid profile option';
  end if;
  if jsonb_typeof(p.payload->'memberIntake')='object' and nova_evidence_private.is_current_nvsp(p.payload) and
    (nova_evidence_private.can_edit_passport(actor,p.payload) is not true or value='null'::jsonb) then
   raise exception 'A submitted Passport requires an authorized editor and a selected value';
  end if;
 elsif field in ('gamePower','hqLevel','vipLevel','strongestHeroPower','homeServer') then
  if value<>'null'::jsonb and (jsonb_typeof(value)<>'number' or value::text !~ '^[0-9]{1,16}$'
    or value::text::numeric < case when field='homeServer' then 1 else 0 end
    or value::text::numeric > case field when 'hqLevel' then 100 when 'homeServer' then 999999 else 1000000000000000 end)
  then raise exception 'Invalid profile number';end if;
 elsif field in ('power','profession','kills') then$after$],
  array[$before$p.payload:=p.payload||patch;$before$,
   $after$p.payload:=p.payload||patch;
 -- Record the source of manual corrections so refresh jobs can distinguish
 -- them from values last supplied by an import.
 for field,value in select * from jsonb_each(patch) loop
  if field in ('preferredLanguage','professionType','gamePower','hqLevel','vipLevel','strongestHeroPower','homeServer') then
   p.payload:=jsonb_set(p.payload,'{fieldSources}',
    (case when jsonb_typeof(p.payload->'fieldSources')='object' then p.payload->'fieldSources' else '{}'::jsonb end)
    ||jsonb_build_object(field,jsonb_build_object('source','player_record','observedAt',now(),'recordedAt',now())));
  end if;
 end loop;
 -- Only touch a current, submitted Passport when explicitly editing one of
 -- its choices. Merge shared stats too, so a combined edit produces one
 -- snapshot even with the existing passport_shared_player_stats trigger.
 if patch ?| array['preferredLanguage','professionType'] and jsonb_typeof(before_data->'memberIntake')='object'
  and nova_evidence_private.is_current_nvsp(before_data) then
  value:=before_data->'memberIntake';
  if patch ? 'preferredLanguage' then value:=value||jsonb_build_object('preferredLanguage',patch->'preferredLanguage');end if;
  if patch ? 'professionType' then
   value:=value||jsonb_build_object('profession',patch->'professionType');
   if patch->>'professionType'='War Leader' then value:=value||'{"winWinUnlocked":false}'::jsonb;end if;
  end if;
  if value is distinct from before_data->'memberIntake' then
   value:=value||nova_evidence_private.shared_passport_stats(p.payload)||jsonb_build_object(
    'revision',coalesce((value->>'revision')::bigint,0)+1,'updatedAt',clock_timestamp(),'updatedByRole','player_record');
   p.payload:=jsonb_set(p.payload,'{memberIntake}',value);
   insert into nova_evidence_private.member_intake_history(player_key,revision,actor,data)
    values(p.key,(value->>'revision')::bigint,'player-record',value);
  end if;
 end if;$after$],
  array[$before$'revision',p.revision,'details',(select jsonb_object_agg(k,p.payload->k)$before$,
   $after$'revision',p.revision,
   'sharedPassport',coalesce(jsonb_typeof(p.payload->'memberIntake')='object' and nova_evidence_private.is_current_nvsp(p.payload),false),
   'canEditPassportFields',nova_evidence_private.can_edit_passport(actor,p.payload) is true,
   'passportWinWin',p.payload#>'{memberIntake,winWinUnlocked}',
   'details',(select jsonb_object_agg(k,case
    when k='preferredLanguage' then coalesce(nullif(p.payload->k,'null'),p.payload#>'{memberIntake,preferredLanguage}')
    when k='professionType' and nova_evidence_private.is_current_nvsp(p.payload) then coalesce(nullif(p.payload#>'{memberIntake,profession}','null'),p.payload->k)
    else p.payload->k end)$after$],
  array[$before$'vipLevel','strongestHeroPower','homeServer']) k$before$,$after$'vipLevel','strongestHeroPower','homeServer','preferredLanguage']) k$after$]
 ] loop
  if array_length(string_to_array(definition,pair[1]),1)<>2 then raise exception 'Unexpected profile save definition';end if;
  definition:=replace(definition,pair[1],pair[2]);
 end loop;
 execute definition;
end $patch$;
commit;
