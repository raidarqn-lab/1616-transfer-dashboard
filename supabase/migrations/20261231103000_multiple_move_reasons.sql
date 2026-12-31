-- The original reason stays on each immutable review. Additional selections
-- are bound to that exact revision, never to the player or move alone.
create table nova_evidence_private.move_review_extras (
 move_id text not null,
 revision integer not null,
 position_ integer not null check(position_>1),
 reason text not null references nova_evidence_private.move_reasons(code),
 primary key(move_id,revision,position_),
 unique(move_id,revision,reason),
 foreign key(move_id,revision) references nova_evidence_private.move_reviews(move_id,revision)
);
alter table nova_evidence_private.move_review_extras enable row level security;
revoke all on nova_evidence_private.move_review_extras from public,anon,authenticated,service_role;

create or replace function nova_evidence_private.move_review(action text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $review$
declare
 choice text;
 selection_ jsonb;
 codes text[]:='{}';
 options_ jsonb:='{}';
 title_ text;
 actor text:=lower(args->>'staffEmail');
 event_ text:=nullif(args->>'moveId','');
 player_ text:=nullif(args->>'playerKey','');
 lo timestamptz:='-infinity'; hi timestamptz:=statement_timestamp();
 prior_ integer; item record; output_ jsonb;
begin
 if action='save-review' then
  -- Serialize authorization changes and revisions without holding locks during UI work.
  perform 1 from nova_evidence_private.hub_staff h where h.email=actor and h.status='active'
   and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb)) for share;
 else
  perform 1 from nova_evidence_private.hub_staff h where h.email=actor and h.status='active'
   and (h.role='master' or (h.role in ('r4','alliance_admin') and h.alliances @> '["NvSP"]'::jsonb));
 end if;
 if not found then return '{"allowed":false}';end if;
 if action='save-review' and args->>'operation'='movement-reason' then
  if event_ is null or player_ is null or length(event_)>60 or length(player_)>240
   or coalesce(args->>'revision','') !~ '^[0-9]{1,8}$'
   or (args ? 'selections' and jsonb_typeof(args->'selections')<>'array')
   or coalesce(args->>'kind','') not in ('left','removed','unknown')
   or jsonb_typeof(args->'note') is distinct from 'string' or length(args->>'note')>1000
   then return '{"allowed":true,"invalid":true}';end if;
  if jsonb_array_length(args->'selections')>32 then return '{"allowed":true,"invalid":true}';end if;
  prior_:=(args->>'revision')::integer;
  select * into item from nova_scout_private.server_moves_1616(lo,hi,player_,event_) m
   where m.move_id=event_ and m.player_key=player_ and m.before_tag=args->>'before'
    and m.after_tag is not distinct from (args->>'after') and m.observed=(args->>'observed')::timestamptz;
  if not found or coalesce((select max(r.revision) from nova_evidence_private.move_reviews r where r.move_id=event_),0)<>prior_
   then return '{"allowed":true,"conflict":true}';end if;
  -- A stale single-select client must never discard an existing set.
  if not args ? 'selections' and exists(select 1 from nova_evidence_private.move_review_extras
   where move_id=event_ and revision=prior_) then return '{"allowed":true,"conflict":true}';end if;
  for selection_ in select value from jsonb_array_elements(coalesce(args->'selections',jsonb_build_array(args))) loop
   choice:=selection_->>'reason';
   if choice='new' then
    title_:=btrim(regexp_replace(selection_->>'newReason','[[:space:]]+',' ','g'));
    if jsonb_typeof(selection_->'newReason') is distinct from 'string' or length(title_) not between 1 and 60
     or title_ ~ '[[:cntrl:]]' or lower(title_) in ('all','unreviewed','add reason','add reason…')
    then raise invalid_parameter_value;end if;
    insert into nova_evidence_private.move_reasons(title,author) values(title_,actor) on conflict do nothing;
    select code,title into strict choice,title_ from nova_evidence_private.move_reasons where lower(title)=lower(title_);
    options_:=options_||jsonb_build_object(choice,title_);
   elsif not exists(select 1 from nova_evidence_private.move_reasons where code=choice) then
    raise invalid_parameter_value;
   end if;
   if not choice=any(codes) then codes:=array_append(codes,choice);end if;
  end loop;
  if cardinality(codes)=0 or (cardinality(codes)>1 and 'unknown'=any(codes)) then raise invalid_parameter_value;end if;
  choice:=codes[1];
  insert into nova_evidence_private.move_reviews(move_id,revision,player_key,before_tag,after_tag,observed,kind,reason,note,author)
  values(event_,prior_+1,player_,item.before_tag,item.after_tag,item.observed,args->>'kind',choice,btrim(args->>'note'),actor);
  if args ? 'selections' then
   insert into nova_evidence_private.move_review_extras(move_id,revision,position_,reason)
    select event_,prior_+1,i,codes[i] from generate_subscripts(codes,1) i where i>1;
   return jsonb_build_object('allowed',true,'ok',true,'revision',prior_+1,'reasons',codes,'options',options_);
  end if;
  if title_ is not null then
   return jsonb_build_object('allowed',true,'ok',true,'revision',prior_+1,'code',choice,'title',title_);
  end if;
  return jsonb_build_object('allowed',true,'ok',true,'revision',prior_+1);
 end if;
 if action<>'player-search' or args->>'operation' is distinct from 'movement-report' then return '{"allowed":false}';end if;
 if args ? 'playerKey' and player_ is null then return '{"allowed":false}';end if;
 if (args ? 'moveId' and event_ is null) or (args ? 'cursorId')<>(args ? 'cursorAt')
    or (args ? 'cursorId' and (nullif(args->>'cursorId','') is null or nullif(args->>'cursorAt','') is null))
 then return '{"allowed":true,"invalid":true}';end if;
 if player_ is null and event_ is null then
  lo:=coalesce((args->>'since')::timestamptz,hi-interval '90 days');
  hi:=least(hi,coalesce((args->>'until')::timestamptz,hi));
  if hi<lo or hi-lo>interval '367 days' then return '{"allowed":true,"invalid":true}';end if;
 end if;
 with events as materialized (
  select * from nova_scout_private.server_moves_1616(lo,hi,player_,event_) m
  where (player_ is null or m.player_key=player_) and (event_ is null or m.move_id=event_)
   and (args->>'cursorAt' is null or (m.observed,m.move_id)<((args->>'cursorAt')::timestamptz,args->>'cursorId'))
  order by observed desc,move_id desc limit 201
 ), batch as (select * from events order by observed desc,move_id desc limit 200)
 select jsonb_build_object('allowed',true,'more',(select count(*)>200 from events),
  'rows',coalesce(jsonb_agg(jsonb_build_object(
   'moveId',b.move_id,'key',b.player_key,'name',b.player_name,'before',b.before_tag,'after',b.after_tag,
   'reasons',case when r.reason is null then '[]'::jsonb else jsonb_build_array(r.reason) ||
    coalesce((select jsonb_agg(x.reason order by x.position_) from nova_evidence_private.move_review_extras x
              where x.move_id=r.move_id and x.revision=r.revision),'[]'::jsonb) end,
   'observed',b.observed,'source',b.source,'reason',r.reason,'kind',r.kind,'note',coalesce(r.note,''),
   'revision',coalesce((select max(revision) from nova_evidence_private.move_reviews rev
     where rev.move_id=b.move_id),0),'recordedAt',r.recorded_at)
    order by b.observed desc,b.move_id desc),'[]'::jsonb))
 into output_ from batch b left join lateral (
  select * from nova_evidence_private.move_reviews rr where rr.move_id=b.move_id
   and rr.player_key=b.player_key and rr.before_tag=b.before_tag and rr.after_tag is not distinct from b.after_tag
   and rr.observed=b.observed order by revision desc limit 1
 ) r on true;
 return output_ || jsonb_build_object('options',coalesce((select jsonb_object_agg(code,title)
  from nova_evidence_private.move_reasons where author is not null),'{}'::jsonb));
exception when unique_violation then
 return '{"allowed":true,"conflict":true}';
when invalid_parameter_value or invalid_datetime_format or datetime_field_overflow then
 return '{"allowed":true,"invalid":true}';
end $review$;
