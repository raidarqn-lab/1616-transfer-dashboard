begin;
create table if not exists nova_evidence_private.nvsp_roster_refreshes (
 digest text primary key, actor text not null, imported_at timestamptz not null default now(),
 source_at timestamptz not null, input jsonb not null, selected jsonb not null,
 result jsonb not null, before_data jsonb not null
);
alter table nova_evidence_private.nvsp_roster_refreshes enable row level security;
revoke all on nova_evidence_private.nvsp_roster_refreshes from public,anon,authenticated;

create or replace function nova_evidence_private.nvsp_roster_patch(m jsonb,p jsonb,rename boolean,source_at timestamptz)
returns jsonb language plpgsql set search_path='' as $$
declare patch jsonb:='{}'; f text; v jsonb; target text; observed timestamptz; current_observed timestamptz;
begin
 if source_at < coalesce(nullif(p->>'rosterRefreshedAt','')::timestamptz,'-infinity'::timestamptz) then return patch;end if;
 if rename and m->>'name' is distinct from p->>'name' then patch:=patch||jsonb_build_object('name',m->>'name');end if;
 if nullif(m->>'avatarUrl','') is not null then patch:=patch||jsonb_build_object('avatarUrl',m->>'avatarUrl');end if;
 foreach f in array array['level','power','kills','professionLevel'] loop
  v:=m->f; target:=case f when 'level' then 'hqLevel' when 'power' then 'gamePower' when 'professionLevel' then 'profession' else f end;
  if jsonb_typeof(v)='number' and (v::text)::numeric>0 and (nullif(p->target,'null') is null or (v::text)::numeric>=coalesce(nullif(p->>target,'')::numeric,0)) then patch:=patch||jsonb_build_object(target,v);end if;
 end loop;
 observed:=nullif(m->>'thpSeenAt','')::timestamptz;
 current_observed:=nullif(p#>>'{fieldSources,power,observedAt}','')::timestamptz;
 if jsonb_typeof(m->'heroPower')='number' and (m->>'heroPower')::numeric>0 and observed>=now()-interval '7 days' and observed<=now()+interval '10 minutes'
  and (current_observed is null or observed>=current_observed) and coalesce(m->>'thpIsLegacy','false')='false' and coalesce(m->>'powerSource','')<>'suspected-game-power-fallback' then
  patch:=patch||jsonb_build_object('power',(m->>'heroPower')::numeric/1000000);
 end if;
 return (select coalesce(jsonb_object_agg(e.k,e.v),'{}') from jsonb_each(patch) e(k,v) where p->e.k is distinct from e.v);
end;
$$;
revoke all on function nova_evidence_private.nvsp_roster_patch(jsonb,jsonb,boolean,timestamptz) from public,anon,authenticated;

create or replace function nova_evidence_private.nvsp_roster_refresh_store(action text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');me nova_evidence_private.hub_staff; c transfer_private.portal_control%rowtype;
 d jsonb:=args->'import';m jsonb;p transfer_private.portal_records%rowtype; patch jsonb;changes jsonb:='[]';missing jsonb;
 uids text[]:=array[]::text[];matched text[]:=array[]::text[]; n integer;eligible_count integer;review_records jsonb;f text;v jsonb;k text;state text;reason text;
 at_ timestamptz;rename boolean;digest_ text;revision_ bigint; selected_ jsonb:=args->'selected';s jsonb;old jsonb;q jsonb;
 before_ jsonb:='[]';events_ jsonb:='[]';receipt jsonb;stored nova_evidence_private.nvsp_roster_refreshes%rowtype;
 applying boolean:=args->>'operation'='apply';stamp text:=to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
 select * into me from nova_evidence_private.hub_staff where email=actor and status='active';
 if me.email is null or not(me.role='master' or me.alliances ? 'NvSP') then raise exception 'Access denied';end if;
 if action='hub-content-list' then
  return jsonb_build_object('canImport',me.role='master','lastImport',(select jsonb_build_object('at',imported_at,'sourceAt',source_at,'updated',result->'updated','added',result->'added') from nova_evidence_private.nvsp_roster_refreshes order by imported_at desc limit 1));
 end if;
 if action<>'hub-content-save' or me.role<>'master' then raise exception 'Administrator required';end if;
 if coalesce(args->>'operation','') not in ('preview','apply') then raise exception 'Choose preview or apply';end if;
 if jsonb_typeof(d) is distinct from 'object' or d->>'nvspRoster' is distinct from '1' or d->>'wz' is distinct from '1616' or jsonb_typeof(d->'members') is distinct from 'array' then raise exception 'Paste an NvSP roster export for server 1616';end if;
 if jsonb_array_length(d->'members') not between 1 and 150 or octet_length(d::text)>500000 then raise exception 'Roster exceeds import limits';end if;
 at_:=(d->>'at')::timestamptz;
 if at_ is null or not isfinite(at_) or at_>now()+interval '10 minutes' or at_<now()-interval '30 days' then raise exception 'Use a roster copied within the last 30 days';end if;
 if jsonb_typeof(d->'updateNames') is distinct from 'boolean' then raise exception 'Choose whether to update names';end if;
 rename:=(d->>'updateNames')::boolean;
 if applying then
  select * into strict c from transfer_private.portal_control where singleton for update;
  select * into stored from nova_evidence_private.nvsp_roster_refreshes where digest=args->>'expectedDigest';
  if found then
   if stored.input=d and stored.selected=selected_ then return stored.result;end if;
   raise exception 'This preview has already been applied';
  end if;
 else select * into strict c from transfer_private.portal_control where singleton;end if;
 revision_:=c.revision;digest_:=md5(d::text||revision_::text);
 for m in select value from jsonb_array_elements(d->'members') loop
  if jsonb_typeof(m->'uid') is distinct from 'string' or m->>'uid' !~ '^[0-9]{1,30}$' or m->>'uid'=any(uids) then raise exception 'Unique player IDs are required';end if;
  uids:=array_append(uids,m->>'uid');
  if jsonb_typeof(m->'name') is distinct from 'string' or length(trim(m->>'name')) not between 1 and 160 then raise exception 'Invalid player name';end if;
  for f,v in select * from jsonb_each(m) loop
   if f in ('uid','name') then continue;
   elsif f='avatarUrl' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or length(v#>>'{}')>2048 or v#>>'{}' !~ '^https://lastwar-cdn[.]akamaized[.]net/[^[:space:]]+$') then raise exception 'Invalid player photo URL';end if;
   elsif f='rank' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or v#>>'{}' !~ '^R[1-5]$') then raise exception 'Invalid rank';end if;
   elsif f in ('level','power','kills','professionLevel','heroPower') then
    if v<>'null' and (jsonb_typeof(v)<>'number' or (v::text)::numeric<0 or (v::text)::numeric>1000000000000000) then raise exception 'Invalid player statistic';end if;
    if f='level' and v<>'null' and ((v::text)::numeric>100 or trunc((v::text)::numeric)<>(v::text)::numeric) then raise exception 'Invalid HQ level';end if;
   elsif f='thpSeenAt' then
    if v<>'null' and (jsonb_typeof(v)<>'string' or not isfinite((v#>>'{}')::timestamptz)) then raise exception 'Invalid power observation date';end if;
   elsif f='thpIsLegacy' then
    if jsonb_typeof(v) is distinct from 'boolean' then raise exception 'Invalid power quality flag';end if;
   elsif f='powerSource' then
    if jsonb_typeof(v) is distinct from 'string' or length(v#>>'{}')>100 then raise exception 'Invalid power source';end if;
   else raise exception 'Unsupported roster field: %',f;end if;
  end loop;
  select count(*) into n from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid'
   and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
  p:=null;reason:=null;state:='update';k:=null;
  -- Older transfer records can share an ID with the canonical current member.
  -- Only resolve automatically when exactly one current NvSP record matches,
  -- and its stable record key is the same game UID (or the importer UID key).
  if n>1 then
   select count(*) into eligible_count from transfer_private.portal_records
   where kind='players' and payload->>'sourceUid'=m->>'uid'
    and payload->>'server'='1616' and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
    and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
   if eligible_count=1 then
    select * into p from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid'
     and key in (m->>'uid','lw-'||(m->>'uid')) and payload->>'server'='1616'
     and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
     and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;
    if found then n:=1;end if;
   end if;
  end if;
  if n>1 then state:='blocked';reason:='Player ID is linked to more than one record';
  elsif n=1 then
   if p.key is null then select * into p from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid' and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null;end if;k:=p.key;
   if coalesce(p.payload->>'deleted','false')='true' or nullif(p.payload->>'mergedInto','') is not null then state:='blocked';reason:='Existing record is archived or merged; review its active record';end if;
  else
   k:='lw-'||(m->>'uid');state:='new';
   if exists(select 1 from transfer_private.portal_records where kind='players' and payload->>'sourceUid'=m->>'uid') then state:='blocked';reason:='Existing record is archived or merged; review its active record';
   elsif exists(select 1 from transfer_private.portal_records where kind='players' and (key=k or (coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and lower(trim(payload->>'name'))=lower(trim(m->>'name'))))) then state:='blocked';reason:='A record with this name or ID already exists; link its player ID first';end if;
  end if;
  review_records:='[]';
  if state='blocked' then
   patch:='{}';
   select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name','uid',payload->>'sourceUid',
    'server',payload->>'server','alliance',payload->>'alliance','deleted',coalesce(payload->>'deleted','false')='true','mergedInto',payload->>'mergedInto') order by key),'[]') into review_records
   from transfer_private.portal_records where kind='players' and (payload->>'sourceUid'=m->>'uid' or key='lw-'||(m->>'uid') or lower(trim(payload->>'name'))=lower(trim(m->>'name')));
  else
   patch:=nova_evidence_private.nvsp_roster_patch(m,coalesce(p.payload,'{}'),rename or state='new',at_);
   if state='new' then patch:=patch||jsonb_build_object('name',m->>'name','alliance','NvSP','server','1616','sourceUid',m->>'uid','allianceRank',m->'rank');
   else
    -- The freshly copied NvSP roster is the membership evidence for this exact UID.
    -- Do not let an older export move a member back after a newer roster refresh.
    if at_>=coalesce(nullif(p.payload->>'rosterRefreshedAt','')::timestamptz,'-infinity'::timestamptz) then
     if p.payload->>'alliance' is distinct from 'NvSP' then patch:=patch||jsonb_build_object('alliance','NvSP');end if;
     if p.payload->>'server' is distinct from '1616' then patch:=patch||jsonb_build_object('server','1616');end if;
    end if;
    matched:=array_append(matched,k);if patch='{}' then state:='unchanged';end if;
   end if;
  end if;
  changes:=changes||jsonb_build_array(jsonb_build_object('uid',m->>'uid','key',k,'name',coalesce(p.payload->>'name',m->>'name'),'sourceName',m->>'name','state',state,'reason',reason,'reviewRecords',review_records,'patch',patch,'before',(select coalesce(jsonb_object_agg(e.field,p.payload->e.field),'{}') from jsonb_object_keys(patch) e(field))));
 end loop;
 select coalesce(jsonb_agg(jsonb_build_object('key',key,'name',payload->>'name') order by lower(payload->>'name')),'[]') into missing
 from transfer_private.portal_records where kind='players' and payload->>'server'='1616' and regexp_replace(lower(payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire') and coalesce(payload->>'deleted','false')<>'true' and nullif(payload->>'mergedInto','') is null and not(coalesce(payload->>'sourceUid','')=any(uids));
 if not applying then return jsonb_build_object('digest',digest_,'rows',changes,'missing',missing,'sourceAt',at_);end if;
 if args->>'expectedDigest' is distinct from digest_ then raise exception 'Records changed after preview. Review the import again';end if;
 if jsonb_typeof(selected_) is distinct from 'array' or jsonb_array_length(selected_) not between 1 and 100 then raise exception 'Select 1 to 100 players to update';end if;
 if (select count(distinct e.v) from jsonb_array_elements_text(selected_) e(v))<>jsonb_array_length(selected_) or exists(select 1 from jsonb_array_elements(selected_) e(v) where jsonb_typeof(e.v)<>'string') then raise exception 'Invalid player selection';end if;
 for s in select value from jsonb_array_elements(selected_) loop
  select value into m from jsonb_array_elements(changes) where value->>'uid'=s#>>'{}' and value->>'state' in ('update','new');
  if not found then raise exception 'Selected player is not eligible for this import';end if;
  select payload into old from transfer_private.portal_records where kind='players' and key=m->>'key' for update;
  before_:=before_||jsonb_build_array(jsonb_build_object('key',m->>'key','payload',old));
  if m->>'state'='new' then old:=jsonb_build_object('id',m->>'key','general',true,'createdAt',stamp,'history','[]'::jsonb);end if;
  q:=old||(m->'patch');
  if m->>'state'='update' and m->'patch' ? 'name' then q:=q||jsonb_build_object('previousGameNames',coalesce(old->'previousGameNames','[]')||jsonb_build_array(jsonb_build_object('name',old->>'name','date',stamp,'source','LWServers roster import')));end if;
  if m->'patch' ? 'power' then
   select value into v from jsonb_array_elements(d->'members') where value->>'uid'=m->>'uid';
   q:=q||jsonb_build_object('fieldSources',coalesce(old->'fieldSources','{}')||jsonb_build_object('power',jsonb_build_object('source','LWServers public snapshot','observedAt',v->'thpSeenAt','retrievedAt',stamp,'uid',m->'uid')));
  end if;
  q:=q||jsonb_build_object('rosterRefreshedAt',at_,'updatedAt',stamp,'history',jsonb_build_array(jsonb_build_object('by',nova_evidence_private.admin_name(actor),'actorId',actor,'when',stamp,'source','LWServers roster import','batchId',digest_,'text','Imported reviewed NvSP profile changes. Existing rank, designation, nicknames and assignments preserved.','previousValues',m->'before','updatedValues',m->'patch'))||coalesce(old->'history','[]'));
  events_:=events_||jsonb_build_array(jsonb_build_object('kind','players','key',m->>'key','value',q));
 end loop;
 receipt:=public.transfer_portal_commit(c.admin_email,c.revision,'nvsp-roster-'||digest_,events_);
 if coalesce((receipt->>'retry')::boolean,false) or jsonb_array_length(receipt->'events') is distinct from jsonb_array_length(selected_) then raise exception 'Roster changed during import. Review again';end if;
 receipt:=jsonb_build_object('ok',true,'updated',(select count(*) from jsonb_array_elements(changes) r where r->>'state'='update' and selected_ ? (r->>'uid')),'added',(select count(*) from jsonb_array_elements(changes) r where r->>'state'='new' and selected_ ? (r->>'uid')),'revision',receipt->'revision','sourceAt',at_);
 insert into nova_evidence_private.nvsp_roster_refreshes(digest,actor,source_at,input,selected,result,before_data) values(digest_,actor,at_,d,selected_,receipt,before_);
 return receipt;
end;
$$;
revoke all on function nova_evidence_private.nvsp_roster_refresh_store(text,jsonb) from public,anon,authenticated;
do $$ declare definition text; patched text;begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('nvsp_roster_refresh_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''nvsp-roster-refresh'' then return nova_evidence_private.nvsp_roster_refresh_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected Hub dispatcher';end if;execute patched;
 end if;
end $$;
commit;
