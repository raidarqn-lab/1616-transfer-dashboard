begin;
create table if not exists nova_evidence_private.r4_responsibilities (
 alliance text primary key,
 state text not null check(state in ('draft','agreed')),
 items jsonb not null check(jsonb_typeof(items)='array'),
 revision bigint not null,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by text not null
);
create table if not exists nova_evidence_private.r4_responsibilities_audit (
 id bigint generated always as identity primary key,
 alliance text not null,actor text not null,revision bigint not null,
 saved_at timestamptz not null default clock_timestamp(),previous jsonb,next jsonb not null
);
alter table nova_evidence_private.r4_responsibilities enable row level security;
alter table nova_evidence_private.r4_responsibilities_audit enable row level security;
revoke all on nova_evidence_private.r4_responsibilities,nova_evidence_private.r4_responsibilities_audit from public,anon,authenticated;

create or replace function nova_evidence_private.r4_responsibilities_store(action text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me nova_evidence_private.hub_staff;
 home text:=args->>'alliance'; expected bigint; board_state text:=args->>'state';
 item jsonb; field text; max_length integer; clean_item jsonb; clean_items jsonb:='[]';
 current_row nova_evidence_private.r4_responsibilities; saved nova_evidence_private.r4_responsibilities;
 result jsonb; allowed_alliances text[]:=array['NvSP'];
begin
 select * into me from nova_evidence_private.hub_staff where email=lower(args->>'staffEmail') and status='active';
 if me.email is null then raise exception 'Access denied';end if;
 if action='hub-content-list' then
  select coalesce(jsonb_agg(jsonb_build_object('alliance',h,'state',coalesce(r.state,'draft'),'items',coalesce(r.items,'[]'::jsonb),'revision',coalesce(r.revision,0),'updatedAt',r.updated_at) order by h),'[]'::jsonb)
   into result from unnest(allowed_alliances) h left join nova_evidence_private.r4_responsibilities r on r.alliance=h
   where me.role='master' or me.alliances ? h;
  return jsonb_build_object('kind','r4-responsibilities','boards',result);
 end if;
 if action is distinct from 'hub-content-save' then raise exception 'Unknown responsibility action';end if;
 if home is null or not(home=any(allowed_alliances)) or not(me.role='master' or me.alliances ? home) then raise exception 'Access denied';end if;
 if board_state is null or board_state not in ('draft','agreed') then return jsonb_build_object('error','Choose Draft or Agreed.');end if;
 if jsonb_typeof(args->'items') is distinct from 'array' then return jsonb_build_object('error','Enter a responsibility list.');end if;
 if jsonb_array_length(args->'items')>30 or octet_length((args->'items')::text)>150000 then return jsonb_build_object('error','Use at most 30 responsibilities.');end if;
 for item in select value from jsonb_array_elements(args->'items') loop
  if jsonb_typeof(item) is distinct from 'object' then return jsonb_build_object('error','Invalid responsibility.');end if;
  clean_item:='{}';
  foreach field in array array['title','lead','backup','cadence','duties'] loop
   max_length:=case field when 'duties' then 3000 when 'cadence' then 200 else 120 end;
   if jsonb_typeof(item->field) is distinct from 'string' or length(item->>field)>max_length then return jsonb_build_object('error','A responsibility field is missing or exceeds its character limit.');end if;
   clean_item:=clean_item||jsonb_build_object(field,trim(item->>field));
  end loop;
  if clean_item->>'title'='' then return jsonb_build_object('error','Give every responsibility a title.');end if;
  clean_items:=clean_items||jsonb_build_array(clean_item);
 end loop;
 if coalesce(args->>'revision','') !~ '^[0-9]{1,15}$' then return jsonb_build_object('error','Reload the board before saving.');end if;
 expected:=(args->>'revision')::bigint;
 perform pg_advisory_xact_lock(hashtextextended('r4-responsibilities:'||home,0));
 select * into current_row from nova_evidence_private.r4_responsibilities where alliance=home for update;
 if coalesce(current_row.revision,0)<>expected then return jsonb_build_object('error','Another leader updated this board. Copy your draft, then reload before saving.');end if;
 insert into nova_evidence_private.r4_responsibilities(alliance,state,items,revision,updated_at,updated_by)
 values(home,board_state,clean_items,expected+1,clock_timestamp(),me.email)
 on conflict(alliance) do update set state=excluded.state,items=excluded.items,revision=excluded.revision,updated_at=excluded.updated_at,updated_by=excluded.updated_by
 returning * into saved;
 insert into nova_evidence_private.r4_responsibilities_audit(alliance,actor,revision,previous,next)
 values(home,me.email,saved.revision,case when current_row.alliance is not null then to_jsonb(current_row) end,to_jsonb(saved));
 return jsonb_build_object('ok',true,'board',jsonb_build_object('alliance',home,'state',saved.state,'items',saved.items,'revision',saved.revision,'updatedAt',saved.updated_at));
end;
$$;
revoke all on function nova_evidence_private.r4_responsibilities_store(text,jsonb) from public,anon,authenticated;

do $$
declare definition text;patched text;
begin
 definition:=pg_get_functiondef('public.nova_hub_store(text,jsonb)'::regprocedure);
 if position('r4_responsibilities_store' in definition)=0 then
  patched:=regexp_replace(definition,'\mbegin\M',E'begin\nif action in (''hub-content-list'',''hub-content-save'') and args->>''kind''=''r4-responsibilities'' then return nova_evidence_private.r4_responsibilities_store(action,args);end if;','i');
  if patched=definition then raise exception 'Unexpected hub store definition; migration stopped';end if;
  execute patched;
 end if;
end;
$$;
commit;
