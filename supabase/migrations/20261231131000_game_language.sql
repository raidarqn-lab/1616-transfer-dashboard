-- Latest observation time advances even on a repeated value so an older
-- different reading can never win. Only a changed projection revises a player.
-- Rollback: stop the Scout caller, restore the prior three write functions,
-- drop the trigger and private functions. Retain evidence and player history.
create table nova_evidence_private.game_languages(
 player_key text primary key, uid text not null, lang text not null,
 observed_at timestamptz not null, evidence jsonb not null
);
alter table nova_evidence_private.game_languages enable row level security;
revoke all on nova_evidence_private.game_languages from public,anon,authenticated,service_role;

-- Protect generic imports as well as interactive edits. No user-supplied
-- payload or session flag can mark a language as a Scout observation.
create function nova_evidence_private.guard_game_language() returns trigger
language plpgsql security definer set search_path='' as $body$
declare
 lang_ text;
 evidence_ jsonb;
 sources_ jsonb;
begin
 if not nova_evidence_private.is_current_nvsp(new.payload) then return new;end if;
 if tg_op='UPDATE' and old.payload#>>'{fieldSources,preferredLanguage,sourceField}'='get.user.info.multi.uids[].lang'
   and old.payload->'preferredLanguage' is not distinct from new.payload->'preferredLanguage'
   and old.payload#>'{memberIntake,preferredLanguage}' is not distinct from new.payload#>'{memberIntake,preferredLanguage}'
   and old.payload#>'{fieldSources,preferredLanguage}' is not distinct from new.payload#>'{fieldSources,preferredLanguage}'
   and old.payload->'sourceUid' is not distinct from new.payload->'sourceUid'
   and nova_evidence_private.is_current_nvsp(old.payload) then return new;end if;
 select lang,evidence into lang_,evidence_ from nova_evidence_private.game_languages
 where player_key=new.key and uid=new.payload->>'sourceUid';
 sources_:=new.payload->'fieldSources';
 if jsonb_typeof(sources_)='object' then sources_:=sources_-'preferredLanguage';end if;
 if evidence_ is not null then
  sources_:=case when jsonb_typeof(sources_)='object' then sources_ else '{}'::jsonb end
    ||jsonb_build_object('preferredLanguage',evidence_);
 end if;
 if sources_ is not null then new.payload:=jsonb_set(new.payload,'{fieldSources}',sources_);end if;
 if lang_ is null then
  new.payload:=(new.payload-'preferredLanguage')#-'{memberIntake,preferredLanguage}';
 else
  new.payload:=jsonb_set(new.payload,'{preferredLanguage}',to_jsonb(lang_));
  if jsonb_typeof(new.payload->'memberIntake')='object' then
   new.payload:=jsonb_set(new.payload,'{memberIntake,preferredLanguage}',to_jsonb(lang_));
  end if;
 end if;
 return new;
end $body$;
revoke all on function nova_evidence_private.guard_game_language() from public,anon,authenticated,service_role;
create trigger sync_game_language before insert or update of payload on transfer_private.portal_records
 for each row when (new.kind='players') execute function nova_evidence_private.guard_game_language();

create function nova_evidence_private.record_game_language(p_server text,p_uid text,p_lang text,p_observed_at timestamptz)
returns text language plpgsql security definer set search_path='' as $body$
declare
 lang_ text:=case lower(replace(p_lang,'_','-')) when 'zh-tw' then 'zh-TW' when 'zh-cn' then 'zh-CN' else lower(p_lang) end;
 player_ text;
 data_ jsonb;
 intake_ jsonb;
 prior_ nova_evidence_private.game_languages;
 evidence_ jsonb;
 rev_ bigint;
 actor_ constant text:='scout:game-language';
begin
 if (p_server='1616' and p_uid ~ '^[1-9][0-9]{5,19}$' and isfinite(p_observed_at)
  and p_observed_at<=clock_timestamp()
  and lang_ in ('en','ko','de','ru','zh-TW','zh-CN','vi','es','ar','id','pt','pl','fr','ja','nl','it','tr')) is not true
 then return 'invalid';end if;
 -- Index portal_player_uid filters unrelated Scout profiles before any lock.
 begin
  select key,payload into strict player_,data_ from transfer_private.portal_records
   where kind='players' and payload->>'server'=p_server and payload->>'sourceUid'=p_uid
    and nova_evidence_private.is_current_nvsp(payload);
 exception when no_data_found or too_many_rows then return 'unmatched';end;
 select * into prior_ from nova_evidence_private.game_languages where player_key=player_ and uid=p_uid;
 if found then
  if p_observed_at<=prior_.observed_at then
   if p_observed_at=prior_.observed_at and prior_.lang=lang_ then return 'unchanged';end if;
   return 'stale';
  end if;
  if prior_.lang=lang_ and data_->>'preferredLanguage'=lang_
    and data_#>'{fieldSources,preferredLanguage}'=prior_.evidence
    and (jsonb_typeof(data_->'memberIntake') is distinct from 'object' or data_#>>'{memberIntake,preferredLanguage}'=lang_) then
   update nova_evidence_private.game_languages set observed_at=p_observed_at
    where player_key=player_ and uid=p_uid and lang=lang_ and observed_at=prior_.observed_at;
   if found then return 'unchanged';end if;
  end if;
 end if;
 -- Changed projections follow portal lock order. Recheck the identity and evidence.
 select revision+1 into strict rev_ from transfer_private.portal_control where singleton for update;
 begin
  select key,payload into strict player_,data_ from transfer_private.portal_records
   where kind='players' and payload->>'server'=p_server and payload->>'sourceUid'=p_uid
    and nova_evidence_private.is_current_nvsp(payload) for update;
 exception when no_data_found or too_many_rows then return 'unmatched';end;
 select * into prior_ from nova_evidence_private.game_languages where player_key=player_ for update;
 if prior_.uid=p_uid and p_observed_at<=prior_.observed_at then
  if p_observed_at=prior_.observed_at and prior_.lang=lang_ then return 'unchanged';end if;
  return 'stale';
 end if;
 intake_:=data_->'memberIntake';
 if prior_.uid=p_uid and prior_.lang=lang_ and data_->>'preferredLanguage'=lang_
   and data_#>'{fieldSources,preferredLanguage}'=prior_.evidence
   and (jsonb_typeof(intake_) is distinct from 'object' or intake_->>'preferredLanguage'=lang_) then
  update nova_evidence_private.game_languages set observed_at=p_observed_at where player_key=player_;
  return 'unchanged';
 end if;
 evidence_:=jsonb_build_object('source','Nova Scout','sourceField','get.user.info.multi.uids[].lang',
   'uid',p_uid,'server',p_server,'value',lang_,'raw',p_lang,'observedAt',p_observed_at);
 insert into nova_evidence_private.game_languages values(player_,p_uid,lang_,p_observed_at,evidence_)
 on conflict(player_key) do update set uid=excluded.uid,lang=excluded.lang,
   observed_at=excluded.observed_at,evidence=excluded.evidence;
 data_:=data_||jsonb_build_object('preferredLanguage',lang_,'fieldSources',
   (case when jsonb_typeof(data_->'fieldSources')='object' then data_->'fieldSources' else '{}'::jsonb end)
    ||jsonb_build_object('preferredLanguage',evidence_));
 if jsonb_typeof(intake_)='object' and intake_->>'preferredLanguage' is distinct from lang_ then
  intake_:=intake_||jsonb_build_object('preferredLanguage',lang_,
   'revision',coalesce((intake_->>'revision')::bigint,0)+1,'updatedAt',clock_timestamp(),'updatedByRole','player_record');
  data_:=jsonb_set(data_,'{memberIntake}',intake_);
  insert into nova_evidence_private.member_intake_history(player_key,revision,actor,data)
    values(player_,(intake_->>'revision')::bigint,actor_,intake_);
 end if;
 update transfer_private.portal_records set payload=data_,revision=rev_
  where kind='players' and key=player_ returning payload into strict data_;
 update transfer_private.portal_control set revision=rev_ where singleton;
 insert into transfer_private.portal_transactions(id,actor,events,revision)
 values('game-language-'||gen_random_uuid(),actor_,jsonb_build_array(jsonb_build_object(
   'kind','players','key',player_,'value',data_||jsonb_build_object('_rev',rev_))),rev_);
 return 'updated';
end $body$;
revoke all on function nova_evidence_private.record_game_language(text,text,text,timestamptz)
 from public,anon,authenticated,service_role;

-- Remove manual inputs before computing history, response and transaction data.
do $patch$
declare
 f regprocedure;
 original text;
 marker text;
 replacement text;
begin
 for f,marker,replacement in select * from (values
 ('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure,
  $m$if d ? 'preferredLanguage' and coalesce(d->>'preferredLanguage','') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW','pl') then return '{"error":"invalid_details"}';end if;$m$,
  $m$if jsonb_typeof(d)='object' then d:=d-'preferredLanguage';end if;$m$),
 ('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure,
  $m$old:=p->'memberIntake';rev:=coalesce((old->>'revision')::bigint,0);$m$,
  $m$old:=p->'memberIntake';rev:=coalesce((old->>'revision')::bigint,0);
 d:=d-'preferredLanguage';
 d:=d||coalesce((select jsonb_build_object('preferredLanguage',g.lang)
   from nova_evidence_private.game_languages g where g.player_key=player and g.uid=p->>'sourceUid'),'{}'::jsonb);
 if not d ? 'preferredLanguage' then p:=(p-'preferredLanguage')#-'{fieldSources,preferredLanguage}';end if;$m$),
 ('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure,
  $m$before_data:=p.payload;$m$,
  $m$before_data:=p.payload;
 if nova_evidence_private.is_current_nvsp(before_data) or nova_evidence_private.is_current_nvsp(before_data||patch) then
  patch:=patch-'preferredLanguage';
 end if;$m$)
 ) as edits(target,anchor,substitute) loop
  original:=pg_get_functiondef(f);
  if cardinality(string_to_array(original,marker))<>2 then raise exception 'Review changed language writer %',f;end if;
  execute replace(original,marker,replacement);
 end loop;
 original:=pg_get_functiondef('nova_evidence_private.family_admin(jsonb)'::regprocedure);
 marker:=$m$intake:=p->'memberIntake';$m$;
 replacement:=$m$values('family-language-'||gen_random_uuid(),'leader:'||who,evt,rev+1);$m$;
 if cardinality(string_to_array(original,marker))<>2 or cardinality(string_to_array(original,replacement))<>2
 then raise exception 'Review changed family approval language path';end if;
 original:=replace(original,marker,'if not nova_evidence_private.is_current_nvsp(p) then '||marker);
 execute replace(original,replacement,replacement||' end if;');
end $patch$;
