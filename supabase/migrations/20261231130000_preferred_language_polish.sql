-- Only the two existing player preference checks. Interface languages,
-- Family approval, access checks and saved player records stay unchanged.
-- To roll back, restore the prior validators and legend after checking
-- whether active passports still need to accept Polish.
do $migration$
declare
 target regprocedure;
 before_ text;
 old_ text;
 new_ text;
 doc jsonb;
 entries jsonb;
 field_ jsonb;
 path_ constant text:='get.user.info.multi.uids[].lang';
begin
 for target, old_ in select * from (values
  ('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure,
   $v$if d ? 'preferredLanguage' and coalesce(d->>'preferredLanguage','') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW')$v$),
  ('nova_evidence_private.nova_bounty_store_before_hardsave(text,jsonb)'::regprocedure,
   $v$(field='preferredLanguage' and (value#>>'{}') not in ('en','ar','fr','de','es','pt','ko','vi','id','zh-CN','zh-TW')$v$)
 ) as checks(reader,marker) loop
  before_:=pg_get_functiondef(target);
  new_:=left(old_,-1)||$v$,'pl')$v$;
  if cardinality(string_to_array(before_,old_))=2 and strpos(before_,new_)=0 then
   execute replace(before_,old_,new_);
  elsif cardinality(string_to_array(before_,new_))<>2 or strpos(before_,old_)>0 then
   raise exception 'Review changed preferred language validation in %',target;
  end if;
 end loop;

 select payload into strict doc from nova_evidence_private.lw_field_legend where singleton for update;
 entries:=doc->'fields';
 field_:=jsonb_build_object(
  'area','Profile','context','get.user.info.multi.uids[]','field','lang','path',path_,
  'source','Scout reader','meaning','Language selected in the game client',
  'datatype','string','confidence','Observed','route','Leadership Hub',
  'scout','Preferred language','storage','players.preferredLanguage and existing memberIntake.preferredLanguage',
  'reference','Saved Scout player profile observations','occurrences','',
  'keywords','language locale passport preferredLanguage Polish',
  'notes','Language code, no units. Match the current NvSP player by server 1616 and UID. The setting can change. It cannot establish nationality, location or fluency.');
 if exists(select from jsonb_array_elements(entries) f where f->>'path'=path_) then
  if not exists(select from jsonb_array_elements(entries) f where f=field_) then
   raise exception 'Review existing profile language legend entry';
  end if;
  return;
 end if;
 entries:=entries||jsonb_build_array(field_);
 doc:=jsonb_set(doc,'{fields}',entries);
 doc:=jsonb_set(doc,'{meta,contexts}',to_jsonb(jsonb_array_length(entries)));
 doc:=jsonb_set(doc,'{meta,unique}',(select to_jsonb(count(distinct f->>'field')) from jsonb_array_elements(entries) f));
 doc:=jsonb_set(doc,'{meta,routes}',(select jsonb_object_agg(k,n) from
  (select f->>'route' k,count(*) n from jsonb_array_elements(entries) f where f->>'route' is not null group by 1) x));
 doc:=jsonb_set(doc,'{meta,confidence}',(select jsonb_object_agg(k,n) from
  (select f->>'confidence' k,count(*) n from jsonb_array_elements(entries) f where f->>'confidence' is not null group by 1) x));
 update nova_evidence_private.lw_field_legend set payload=doc,updated_at=clock_timestamp() where singleton;
end $migration$;
