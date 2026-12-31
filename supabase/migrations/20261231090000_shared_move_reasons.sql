create table nova_evidence_private.move_reasons (
 code text primary key default ('custom-'||gen_random_uuid()::text),
 title text not null check(length(title) between 1 and 60),
 author text,
 created_at timestamptz not null default clock_timestamp()
);
create unique index move_reason_title on nova_evidence_private.move_reasons(lower(title));
alter table nova_evidence_private.move_reasons enable row level security;
revoke all on nova_evidence_private.move_reasons from public,anon,authenticated,service_role;
insert into nova_evidence_private.move_reasons(code,title) values
 ('friends','Moved to friends'),('performance','Poor performance'),('conduct','Conduct concerns'),
 ('personal','Personal reasons'),('activity','Inactivity'),('strategy','Strategic transfer'),
 ('merge','Alliance merge'),('exchange','Power exchange'),('visit','Visit'),('other','Other'),('unknown','Unknown');
alter table nova_evidence_private.move_reviews drop constraint move_reviews_reason_check,
 add constraint move_reviews_reason_fk foreign key(reason) references nova_evidence_private.move_reasons(code);

create or replace function nova_evidence_private.move_review(action text,args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $review$
declare
 choice text:=args->>'reason';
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
   or (choice is distinct from 'new' and not exists(select 1 from nova_evidence_private.move_reasons where code=choice))
   or coalesce(args->>'kind','') not in ('left','removed','unknown')
   or jsonb_typeof(args->'note') is distinct from 'string' or length(args->>'note')>1000
   then return '{"allowed":true,"invalid":true}';end if;
  prior_:=(args->>'revision')::integer;
  select * into item from nova_scout_private.server_moves_1616(lo,hi,player_,event_) m
   where m.move_id=event_ and m.player_key=player_ and m.before_tag=args->>'before'
    and m.after_tag is not distinct from (args->>'after') and m.observed=(args->>'observed')::timestamptz;
  if not found or coalesce((select max(r.revision) from nova_evidence_private.move_reviews r where r.move_id=event_),0)<>prior_
   then return '{"allowed":true,"conflict":true}';end if;
  if choice='new' then
   title_:=btrim(regexp_replace(args->>'newReason','[[:space:]]+',' ','g'));
   if jsonb_typeof(args->'newReason') is distinct from 'string' or length(title_) not between 1 and 60
    or title_ ~ '[[:cntrl:]]' or lower(title_) in ('all','unreviewed','add reason','add reason…')
   then return '{"allowed":true,"invalid":true}';end if;
   insert into nova_evidence_private.move_reasons(title,author) values(title_,actor) on conflict do nothing;
   select code,title into strict choice,title_ from nova_evidence_private.move_reasons where lower(title)=lower(title_);
  end if;
  insert into nova_evidence_private.move_reviews(move_id,revision,player_key,before_tag,after_tag,observed,kind,reason,note,author)
  values(event_,prior_+1,player_,item.before_tag,item.after_tag,item.observed,args->>'kind',choice,btrim(args->>'note'),actor);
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
when invalid_datetime_format or datetime_field_overflow then
 return '{"allowed":true,"invalid":true}';
end $review$;
