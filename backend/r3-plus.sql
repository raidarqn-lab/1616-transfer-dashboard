begin;
-- A Hub designation only. Never writes player rank, membership, or access permissions.
create table if not exists nova_evidence_private.r3_plus (
 player_key text primary key, enabled boolean not null, revision bigint not null,
 updated_at timestamptz not null default clock_timestamp(), updated_by text not null
);
create table if not exists nova_evidence_private.r3_plus_audit (
 id bigint generated always as identity primary key,player_key text not null,actor text not null,
 revision bigint not null,saved_at timestamptz not null default clock_timestamp(),previous jsonb,next jsonb not null
);
alter table nova_evidence_private.r3_plus enable row level security;
alter table nova_evidence_private.r3_plus_audit enable row level security;
revoke all on nova_evidence_private.r3_plus,nova_evidence_private.r3_plus_audit from public,anon,authenticated;

create or replace function nova_evidence_private.r3_plus_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor text:=lower(args->>'staffEmail');k text:=args->>'playerKey';expected bigint;
 player jsonb;current_row nova_evidence_private.r3_plus;saved nova_evidence_private.r3_plus;players jsonb;
begin
 if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and (role='master' or alliances ? 'NvSP')) then raise exception 'Access denied';end if;
 if action='hub-content-list' then
  select coalesce(jsonb_agg(jsonb_build_object('key',p.key,'name',p.payload->>'name','allianceRank',p.payload->>'allianceRank',
   'r3Plus',coalesce(d.enabled,false) and p.payload->>'allianceRank'='R3','revision',coalesce(d.revision,0)) order by lower(p.payload->>'name'),p.key),'[]'::jsonb)
  into players from transfer_private.portal_records p left join nova_evidence_private.r3_plus d on d.player_key=p.key
  where p.kind='players' and p.payload->>'server'='1616'
   and regexp_replace(lower(p.payload->>'alliance'),'[^a-z0-9]','','g') in ('nvsp','novasapphire','nvspnovasapphire')
   and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null;
  return jsonb_build_object('kind','r3-plus','players',players);
 end if;
 if action is distinct from 'hub-content-save' then raise exception 'Unknown designation action';end if;
 if jsonb_typeof(args->'enabled') is distinct from 'boolean' then return jsonb_build_object('error','Choose whether R3+ is enabled.');end if;
 if coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then return jsonb_build_object('error','Reload the roster before changing R3+.');end if;
 if k is null or length(k)>250 then return jsonb_build_object('error','Choose a current NvSP member.');end if;
 expected:=(args->>'revision')::bigint;
 perform pg_advisory_xact_lock(hashtextextended('r3-plus:'||k,0));
 select payload into player from transfer_private.portal_records where kind='players' and key=k for update;
 if player is null or player->>'server' is distinct from '1616'
  or coalesce(regexp_replace(lower(player->>'alliance'),'[^a-z0-9]','','g'),'') not in ('nvsp','novasapphire','nvspnovasapphire')
  or coalesce(player->>'deleted','false')='true' or nullif(player->>'mergedInto','') is not null then
  return jsonb_build_object('error','This player is no longer a current NvSP member. Reload the roster.');end if;
 if (args->>'enabled')::boolean and player->>'allianceRank' is distinct from 'R3' then return jsonb_build_object('error','R3+ can only be added to an R3 member. Their rank has not changed.');end if;
 select * into current_row from nova_evidence_private.r3_plus where player_key=k for update;
 if coalesce(current_row.revision,0)<>expected then return jsonb_build_object('error','Another leader changed this designation. Reload the roster before retrying.');end if;
 insert into nova_evidence_private.r3_plus(player_key,enabled,revision,updated_at,updated_by)
 values(k,(args->>'enabled')::boolean,expected+1,clock_timestamp(),actor)
 on conflict(player_key) do update set enabled=excluded.enabled,revision=excluded.revision,updated_at=excluded.updated_at,updated_by=excluded.updated_by returning * into saved;
 insert into nova_evidence_private.r3_plus_audit(player_key,actor,revision,previous,next)
 values(k,actor,saved.revision,case when current_row.player_key is not null then to_jsonb(current_row) end,to_jsonb(saved));
 return jsonb_build_object('ok',true,'player',jsonb_build_object('key',k,'name',player->>'name','allianceRank',player->>'allianceRank','r3Plus',saved.enabled and player->>'allianceRank'='R3','revision',saved.revision));
end;
$$;
revoke all on function nova_evidence_private.r3_plus_store(text,jsonb) from public,anon,authenticated;
do $$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('r3_plus_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''r3-plus'' then return nova_evidence_private.r3_plus_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub store definition; migration stopped';end if;
  execute patched;
 end if;
end;
$$;
commit;
