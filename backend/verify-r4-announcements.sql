begin;
do $$
declare actor text:='r4-post-test-'||gen_random_uuid()||'@example.invalid'; other_actor text:='r4-other-'||gen_random_uuid()||'@example.invalid';
 req jsonb; result jsonb; post_id uuid:=gen_random_uuid(); before_count bigint;
begin
 if has_table_privilege('anon','nova_evidence_private.r4_announcements','select') or has_table_privilege('authenticated','nova_evidence_private.r4_announcements','select')
 or has_function_privilege('anon','nova_evidence_private.r4_announcements_store(text,jsonb)','execute')
 or has_function_privilege('authenticated','public.nova_hub_store(text,jsonb)','execute') then raise exception 'Direct public access';end if;
 insert into nova_evidence_private.hub_staff(email,role,alliances,status,updated_by,announcements) values(actor,'r4','["NvSP"]','active',actor,false),(other_actor,'r4','["NvSP"]','active',other_actor,false);
 insert into nova_evidence_private.admin_identities(email,display_name,updated_by) values(actor,'Fictional R4 author',actor),(other_actor,'Fictional R4 reader',other_actor);
 req:=jsonb_build_object('staffEmail',actor,'kind','r4-announcements','alliance','NvSP','operation','save','id',post_id,'revision',0,'title','Private fixture','body','R4 PRIVATE FIXTURE','priority','important','pinned',true);
 result:=public.nova_hub_store('hub-content-save',req);
 if result#>>'{post,revision}' is distinct from '1' then raise exception 'Create failed: %',result;end if;
 result:=public.nova_hub_store('hub-content-save',req);
 if result#>>'{post,revision}' is distinct from '1' then raise exception 'Retry duplicated post';end if;
 result:=public.nova_hub_store('hub-content-list',req||jsonb_build_object('staffEmail',other_actor));
 if not exists(select 1 from jsonb_array_elements(result->'posts') p where p->>'id'=post_id::text and p->>'canEdit'='false') then raise exception 'Other leader read boundary';end if;
 if result::text like '%'||actor||'%' then raise exception 'Private actor email exposed';end if;
 result:=public.nova_hub_store('hub-content-save',req||jsonb_build_object('staffEmail',other_actor,'revision',1,'title','Cannot overwrite'));
 if not result ? 'error' then raise exception 'Non-author edit allowed';end if;
 result:=public.nova_hub_store('hub-content-save',req||'{"revision":1,"title":"Edited private fixture"}');
 if result#>>'{post,revision}' is distinct from '2' then raise exception 'Edit failed';end if;
 result:=public.nova_hub_store('hub-content-save',req||'{"revision":1,"title":"Stale edit"}');
 if not result ? 'error' then raise exception 'Stale edit allowed';end if;
 result:=public.nova_hub_store('hub-content-save',req||'{"revision":2,"operation":"archive"}');
 if result#>>'{post,archived}' is distinct from 'true' then raise exception 'Archive failed';end if;
 result:=public.nova_hub_store('hub-content-save',req||'{"revision":3,"operation":"restore"}');
 if result#>>'{post,archived}' is distinct from 'false' then raise exception 'Restore failed';end if;
 result:=public.nova_hub_store('hub-content-save',req||'{"revision":4,"body":" "}');
 if not result ? 'error' then raise exception 'Blank message allowed';end if;
 result:=public.nova_hub_store('hub-content-list',req||'{"alliance":"Other"}');
 if not result ? 'error' then raise exception 'Other alliance requested';end if;
 update nova_evidence_private.hub_staff set alliances='["Other"]' where email=other_actor;
 result:=public.nova_hub_store('hub-content-list',req||jsonb_build_object('staffEmail',other_actor));
 if not result ? 'error' then raise exception 'Other-alliance leader read allowed';end if;
 update nova_evidence_private.hub_staff set status='revoked' where email=actor;
 result:=public.nova_hub_store('hub-content-list',req);
 if not result ? 'error' then raise exception 'Revoked leader read allowed';end if;
 result:=public.nova_hub_store('hub-content-list',req-'staffEmail');
 if not result ? 'error' then raise exception 'Unauthenticated read allowed';end if;
 if not exists(select 1 from nova_evidence_private.hub_audit where subject=post_id::text and action='r4-announcement-save') then raise exception 'Audit missing';end if;
end;
$$;
select 'PASS: private storage, leadership scope, author permissions, idempotent creation, edit, stale revision rejection, archive, restore, blank validation, revoked and unauthenticated rejection; all fixtures rolled back' as verification;
rollback;
