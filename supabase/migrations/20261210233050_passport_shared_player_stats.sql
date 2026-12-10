-- Keep current Passport statistics and the shared player record identical.
-- Historical Passport snapshots are immutable; reconciliations append a new snapshot.
begin;

create or replace function nova_evidence_private.shared_passport_stats(p jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object(
  'totalHeroPower',case when jsonb_typeof(p->'power')='number' then round((p->>'power')::numeric*1000000) end,
  'professionLevel',p->'profession','kills',p->'kills','hqLevel',p->'hqLevel')
$$;
revoke all on function nova_evidence_private.shared_passport_stats(jsonb) from public,anon,authenticated;

-- Extend the deployed validator rather than replacing unrelated hosted changes.
do $patch$
declare definition text; pair text[]; before_text text; after_text text;
begin
 definition:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 if position('-- passport-shared-stats-v1' in definition)=0 then
  if position('-- leader-passport-editing-v1' in definition)=0 then raise exception 'Apply leader-passport-editing first';end if;
  foreach pair slice 1 in array array[
   array[$old$declare base_collection jsonb;$old$,$new$declare base_collection jsonb; shared_stats jsonb; stat_pair text[]; stat_value jsonb;
 -- passport-shared-stats-v1
$new$],
   array[$old$'canEditPassport',$old$,$new$'sharedStatsSupported',true,'playerRevision',(select revision from transfer_private.portal_records where kind='players' and key=player),'canEditPassport',$new$],
   array[$old$'prefill',p->'memberIntakePrefill'$old$,$new$'prefill',coalesce(p->'memberIntakePrefill','{}')||nova_evidence_private.shared_passport_stats(p)$new$],
   array[$old$'profession','totalHeroPower','winWinUnlocked','preferredLanguage','planning','baseCollection'$old$,$new$'profession','totalHeroPower','professionLevel','kills','hqLevel','winWinUnlocked','preferredLanguage','planning','baseCollection'$new$],
   array[$old$ d:=args->'data';squads:=d->'squads';$old$,$new$ if action='member-intake-save' then
  select * into strict c from transfer_private.portal_control where singleton for update;
  select payload into p from transfer_private.portal_records where kind='players' and key=player for update;
 end if;
 d:=args->'data';squads:=d->'squads';$new$],
   array[$old$ d:=jsonb_build_object('squads',$old$,$new$ shared_stats:='{}';
 foreach stat_pair slice 1 in array array[array['professionLevel','profession','1000'],array['kills','kills','1000000000000000'],array['hqLevel','hqLevel','100']] loop
  stat_value:=case when d ? stat_pair[1] then d->stat_pair[1] else coalesce(p->stat_pair[2],'null'::jsonb) end;
  if stat_value<>'null'::jsonb then
   if jsonb_typeof(stat_value)<>'number' or stat_value::text !~ '^[0-9]{1,16}$' then return '{"error":"invalid_details"}';end if;
   if (stat_value::text)::numeric>stat_pair[3]::numeric then return '{"error":"invalid_details"}';end if;
  end if;
  shared_stats:=shared_stats||jsonb_build_object(stat_pair[1],stat_value);
 end loop;
 d:=jsonb_build_object('squads',$new$],
   array[$old$d:=d||jsonb_build_object('planning',planning);$old$,$new$d:=d||jsonb_build_object('planning',planning)||shared_stats;$new$],
   array[$old$p:=p||jsonb_build_object('memberIntake',d);$old$,$new$foreach stat_pair slice 1 in array array[array['totalHeroPower','power'],array['professionLevel','profession'],array['kills','kills'],array['hqLevel','hqLevel']] loop
  stat_value:=case when stat_pair[1]='totalHeroPower' then to_jsonb((d->>'totalHeroPower')::numeric/1000000) else d->stat_pair[1] end;
  if p->stat_pair[2] is distinct from stat_value then
   p:=jsonb_set(p,'{fieldSources}',coalesce(p->'fieldSources','{}')||jsonb_build_object(stat_pair[2],jsonb_build_object('source','passport','observedAt',stamp,'recordedAt',stamp)));
  end if;
  p:=p||jsonb_build_object(stat_pair[2],stat_value);
 end loop;
 p:=p||jsonb_build_object('memberIntake',d);$new$]
  ] loop
   before_text:=pair[1];after_text:=pair[2];
   if (length(definition)-length(replace(definition,before_text,'')))/length(before_text)<>1 then raise exception 'Unexpected Passport definition; migration aborted';end if;
   definition:=replace(definition,before_text,after_text);
  end loop;
  execute definition;
 end if;
end $patch$;

-- Other writers (player details, roster imports, etc.) use the shared fields.
-- Reflect those edits into the current Passport, bump its optimistic revision,
-- and append history so a previously opened member form cannot overwrite them.
create or replace function nova_evidence_private.sync_passport_player_stats()
returns trigger language plpgsql set search_path='' as $$
declare stats jsonb; current_passport jsonb; previous_revision bigint:=0;
begin
 if new.kind<>'players' or jsonb_typeof(new.payload->'memberIntake') is distinct from 'object' then return new;end if;
 stats:=nova_evidence_private.shared_passport_stats(new.payload);
 current_passport:=new.payload->'memberIntake';
 if current_passport @> stats then return new;end if;
 if TG_OP='UPDATE' then previous_revision:=coalesce((old.payload#>>'{memberIntake,revision}')::bigint,0);end if;
 current_passport:=current_passport||stats||jsonb_build_object('revision',greatest(previous_revision,coalesce((current_passport->>'revision')::bigint,0))+1,'updatedAt',clock_timestamp(),'updatedByRole','player_record');
 new.payload:=jsonb_set(new.payload,'{memberIntake}',current_passport);
 insert into nova_evidence_private.member_intake_history(player_key,revision,actor,data)
 values(new.key,(current_passport->>'revision')::bigint,'player-record',current_passport);
 return new;
end $$;
revoke all on function nova_evidence_private.sync_passport_player_stats() from public,anon,authenticated;
create or replace trigger passport_shared_player_stats before insert or update of payload on transfer_private.portal_records
for each row execute function nova_evidence_private.sync_passport_player_stats();

-- Existing writers assemble realtime events from their local JSON value. Replace
-- the current revision's event value with the normalized stored row before publish.
create or replace function nova_evidence_private.sync_passport_stat_events()
returns trigger language plpgsql set search_path='' as $$
declare item jsonb; stored jsonb; result jsonb:='[]';
begin
 if jsonb_typeof(new.events) is distinct from 'array' then return new;end if;
 for item in select value from jsonb_array_elements(new.events) loop
  if item->>'kind'='players' and jsonb_typeof(item->'value')='object' then
   select payload into stored from transfer_private.portal_records where kind='players' and key=item->>'key' and revision=new.revision;
   if found and jsonb_typeof(stored->'memberIntake')='object' then item:=jsonb_set(item,'{value}',stored||jsonb_build_object('_rev',new.revision));end if;
  end if;
  result:=result||jsonb_build_array(item);
 end loop;
 new.events:=result;return new;
end $$;
revoke all on function nova_evidence_private.sync_passport_stat_events() from public,anon,authenticated;
create or replace trigger passport_stat_events before insert on transfer_private.portal_transactions
for each row execute function nova_evidence_private.sync_passport_stat_events();

-- Shared-stat updates cannot change Win Win eligibility. Avoid a full roster
-- pairing scan for every reconciled row and later main-record statistic edit.
do $winwin$
declare definition text; anchor text:=E'\nbegin\n';
begin
 definition:=pg_get_functiondef('nova_evidence_private.win_win_on_profile()'::regprocedure);
 if position('-- passport-stat-pairing-guard-v1' in definition)=0 then
  if (length(definition)-length(replace(definition,anchor,'')))/length(anchor)<>1 then raise exception 'Unexpected Win Win trigger definition; migration aborted';end if;
  execute replace(definition,anchor,anchor||$guard$ -- passport-stat-pairing-guard-v1
 if TG_OP='UPDATE' and new.kind='players' and old.kind='players'
  and nova_evidence_private.win_win_eligible(new.payload,'Engineer') is not distinct from nova_evidence_private.win_win_eligible(old.payload,'Engineer')
  and nova_evidence_private.win_win_eligible(new.payload,'War Leader') is not distinct from nova_evidence_private.win_win_eligible(old.payload,'War Leader') then
  return null;
 end if;
$guard$);
 end if;
end $winwin$;

-- Retain only the affected statistics and their metadata for rollback; no alts, contacts or other player data.
create table if not exists nova_evidence_private.passport_stat_reconciliations (
 player_key text primary key,before_stats jsonb not null,after_stats jsonb not null,
 revision bigint not null,created_at timestamptz not null default now()
);
alter table nova_evidence_private.passport_stat_reconciliations enable row level security;
revoke all on nova_evidence_private.passport_stat_reconciliations from public,anon,authenticated;

do $backfill$
declare c transfer_private.portal_control; r record; p jsonb; events jsonb:='[]';
begin
 select * into strict c from transfer_private.portal_control where singleton for update;
 if exists(select 1 from transfer_private.portal_transactions where id='passport-shared-stats-v1') then return;end if;
 for r in select * from transfer_private.portal_records where kind='players' and nova_evidence_private.is_current_nvsp(payload) and jsonb_typeof(payload->'memberIntake')='object' order by key for update loop
  p:=r.payload||jsonb_build_object('power',(r.payload#>>'{memberIntake,totalHeroPower}')::numeric/1000000);
  p:=jsonb_set(p,'{fieldSources}',coalesce(p->'fieldSources','{}')||jsonb_build_object('power',jsonb_build_object('source','passport','observedAt',r.payload#>'{memberIntake,updatedAt}','recordedAt',clock_timestamp())));
  update transfer_private.portal_records set payload=p,revision=c.revision+1 where kind='players' and key=r.key returning payload into p;
  insert into nova_evidence_private.passport_stat_reconciliations(player_key,before_stats,after_stats,revision) values(r.key,jsonb_build_object('player',(select jsonb_object_agg(key,value) from jsonb_each(r.payload) where key in ('power','profession','kills','hqLevel')),'passport',(select jsonb_object_agg(key,value) from jsonb_each(r.payload->'memberIntake') where key in ('totalHeroPower','professionLevel','kills','hqLevel','revision','updatedAt','updatedByRole')),'powerSource',r.payload#>'{fieldSources,power}'),jsonb_build_object('player',(select jsonb_object_agg(key,value) from jsonb_each(p) where key in ('power','profession','kills','hqLevel')),'passport',(select jsonb_object_agg(key,value) from jsonb_each(p->'memberIntake') where key in ('totalHeroPower','professionLevel','kills','hqLevel','revision','updatedAt','updatedByRole')),'powerSource',p#>'{fieldSources,power}'),c.revision+1) on conflict(player_key) do nothing;
  events:=events||jsonb_build_array(jsonb_build_object('kind','players','key',r.key,'value',p||jsonb_build_object('_rev',c.revision+1)));
 end loop;
 update transfer_private.portal_control set revision=c.revision+1 where singleton;
 insert into transfer_private.portal_transactions(id,actor,events,revision) values('passport-shared-stats-v1','migration:passport-shared-stats',events,c.revision+1);
end $backfill$;
commit;
