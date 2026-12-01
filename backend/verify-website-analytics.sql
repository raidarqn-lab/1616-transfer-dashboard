-- Run after website-analytics.sql. Fixtures and request headers are rolled back.
begin;
do $$
declare owner_ text; baseline jsonb; report jsonb; event_ jsonb; sid uuid:=gen_random_uuid(); vid uuid:=gen_random_uuid(); eid uuid:=gen_random_uuid(); result jsonb; n bigint;
begin
 select admin_email into owner_ from transfer_private.portal_control where singleton;
 if owner_ is null then raise exception 'Portal owner missing';end if;
 if has_table_privilege('anon','transfer_private.website_events','SELECT') or has_table_privilege('anon','transfer_private.website_events','INSERT') or
 has_function_privilege('anon','transfer_private.website_analytics_report(jsonb)','EXECUTE') or has_function_privilege('anon','public.nova_hub_store(text,jsonb)','EXECUTE') then raise exception 'Analytics is publicly readable';end if;
 baseline:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',7));
 if baseline->>'ok' is distinct from 'true' then raise exception 'Owner report failed';end if;
 result:=transfer_private.website_analytics_report('{"staffEmail":"analytics-test@invalid.example","days":7}');
 if result->>'error' is null then raise exception 'Nonowner received a report';end if;
 result:=transfer_private.website_analytics_report(jsonb_build_object('staffEmail',owner_,'days',999));
 if result->>'error' is null then raise exception 'Unbounded report accepted';end if;
 event_:=jsonb_build_object('id',eid,'visitor',vid,'session',sid,'event','page_view','page','home','language','en','source','discord');
 perform set_config('request.headers','{"origin":"https://unrelated.example"}',true);
 if public.record_website_event(event_)->>'ok' is distinct from 'false' then raise exception 'Foreign origin accepted';end if;
 perform set_config('request.headers','{"origin":"https://join1616.com"}',true);
 if public.record_website_event(event_||'{"confirmationCode":"must-not-be-stored"}')->>'ok' is distinct from 'false' then raise exception 'Unexpected private field accepted';end if;
 if public.record_website_event(event_||'{"language":"invalid"}')->>'ok' is distinct from 'false' then raise exception 'Invalid language accepted';end if;
 if public.record_website_event(event_||'{"id":"invalid"}')->>'ok' is distinct from 'false' then raise exception 'Invalid ID accepted';end if;
 result:=public.record_website_event(event_);if result->>'ok' is distinct from 'true' then raise exception 'Valid event rejected';end if;
 perform public.record_website_event(event_);
 select count(*) into n from transfer_private.website_events where id=eid;if n<>1 then raise exception 'Retry counted twice';end if;
 perform public.record_website_event(event_||jsonb_build_object('id',gen_random_uuid(),'event','application_start'));
 perform public.record_website_event(event_||jsonb_build_object('id',gen_random_uuid(),'event','application_submitted'));
 report:=public.nova_hub_store('hub-content-list',jsonb_build_object('kind','website-analytics','staffEmail',owner_,'days',7));
 if (report->'totals'->>'visits')::bigint<>(baseline->'totals'->>'visits')::bigint+1 or
 (report->'totals'->>'visitors')::bigint<>(baseline->'totals'->>'visitors')::bigint+1 or
 (report->'totals'->>'completedVisits')::bigint<>(baseline->'totals'->>'completedVisits')::bigint+1 or
 (report->'totals'->>'applicationsReceived') is distinct from (baseline->'totals'->>'applicationsReceived') then raise exception 'Wrong event aggregation or browser inflated applications';end if;
 if jsonb_array_length(report->'daily')<>7 or report::text like '%'||sid::text||'%' or report::text like '%'||owner_||'%' then raise exception 'Invalid daily report or private identity leak';end if;
 for n in 1..97 loop perform public.record_website_event(event_||jsonb_build_object('id',gen_random_uuid()));end loop;
 if public.record_website_event(event_||jsonb_build_object('id',gen_random_uuid()))->>'ok' is distinct from 'false' then raise exception 'Session cap failed';end if;
end $$;
rollback;
