-- Reasons are leadership assessments, separate from the underlying observations.
-- An append-only revision also serves as the audit record for every correction.
create table nova_evidence_private.move_reviews (
 move_id text not null,
 revision integer not null check(revision>0),
 player_key text not null,
 before_tag text not null,
 after_tag text,
 observed timestamptz not null,
 kind text not null check(kind in ('left','removed','unknown')),
 reason text not null check(reason in ('friends','performance','conduct','personal','activity','strategy','other','unknown')),
 note text not null check(length(note)<=1000),
 author text not null,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(move_id,revision)
);
alter table nova_evidence_private.move_reviews enable row level security;
revoke all on nova_evidence_private.move_reviews from public,anon,authenticated,service_role;

create function nova_evidence_private.move_review(action text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $review$
declare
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
   or coalesce(args->>'reason','') not in ('friends','performance','conduct','personal','activity','strategy','other','unknown')
   or coalesce(args->>'kind','') not in ('left','removed','unknown')
   or jsonb_typeof(args->'note') is distinct from 'string' or length(args->>'note')>1000
   then return '{"allowed":true,"invalid":true}';end if;
  prior_:=(args->>'revision')::integer;
  select * into item from nova_scout_private.server_moves_1616(lo,hi,player_,event_) m
   where m.move_id=event_ and m.player_key=player_ and m.before_tag=args->>'before'
    and m.after_tag is not distinct from (args->>'after') and m.observed=(args->>'observed')::timestamptz;
  if not found or coalesce((select max(r.revision) from nova_evidence_private.move_reviews r where r.move_id=event_),0)<>prior_
   then return '{"allowed":true,"conflict":true}';end if;
  insert into nova_evidence_private.move_reviews(move_id,revision,player_key,before_tag,after_tag,observed,kind,reason,note,author)
  values(event_,prior_+1,player_,item.before_tag,item.after_tag,item.observed,args->>'kind',args->>'reason',btrim(args->>'note'),actor)
  on conflict do nothing;
  if not found then return '{"allowed":true,"conflict":true}';end if;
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
   'observed',b.observed,'source',b.source,'reason',r.reason,'kind',r.kind,'note',coalesce(r.note,''),
   'revision',coalesce((select max(revision) from nova_evidence_private.move_reviews rev
     where rev.move_id=b.move_id),0),'recordedAt',r.recorded_at)
    order by b.observed desc,b.move_id desc),'[]'::jsonb))
 into output_ from batch b left join lateral (
  select * from nova_evidence_private.move_reviews rr where rr.move_id=b.move_id
   and rr.player_key=b.player_key and rr.before_tag=b.before_tag and rr.after_tag is not distinct from b.after_tag
   and rr.observed=b.observed order by revision desc limit 1
 ) r on true;
 return output_;
exception when invalid_datetime_format or datetime_field_overflow then
 return '{"allowed":true,"invalid":true}';
end $review$;
revoke all on function nova_evidence_private.move_review(text,jsonb) from public,anon,authenticated,service_role;

do $install$
declare
 target regprocedure:='public.nova_matching_store(text,jsonb)'::regprocedure;
 definition text:=pg_get_functiondef(target);
 marker text:='if action=''player-search'' and args->>''operation''=''roster-avr'' then';
begin
 if position(marker in definition)=0 or position('movement-reason' in definition)>0
 then raise exception 'Inspect matching routes before updating';end if;
 execute replace(definition,marker,$route$if (action='player-search' and args->>'operation'='movement-report')
 or (action='save-review' and args->>'operation'='movement-reason') then
  return nova_evidence_private.move_review(action,args);
 end if;
 $route$||marker);
end $install$;
