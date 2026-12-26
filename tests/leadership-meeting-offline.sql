-- Offline, empty fixture DB only. Run from the repository in psql.
\set ON_ERROR_STOP on
create role anon;
create role authenticated;
create role service_role;
create schema nova_evidence_private;
create table nova_evidence_private.hub_staff(email text primary key,role text,alliances jsonb,status text,access_suspended boolean default false);
create function nova_evidence_private.admin_name(text) returns text language sql as $$ select split_part($1,'@',1) $$;
create function public.nova_hub_store(action text,args jsonb) returns jsonb language plpgsql security definer set search_path='' as $$ begin return '{"unchanged":true}'; end $$;
revoke all on function public.nova_hub_store(text,jsonb) from public;
grant execute on function public.nova_hub_store(text,jsonb) to service_role;
\i backend/leadership-meeting.sql
\i backend/leadership-meeting.sql
begin;
insert into nova_evidence_private.hub_staff(email,role,alliances,status,access_suspended) values
 ('a@test','r4','["NvSP"]','active',false), ('b@test','r4','["NvSP"]','active',false),
 ('c@test','r4','["WaE"]','active',false),('d@test','r4','["NvSP"]','revoked',false),('e@test','master','[]','active',true);
insert into nova_evidence_private.leadership_meeting_content values('d26','{"private":true}');
do $$
declare base jsonb:='{"kind":"leadership-meeting","alliance":"NvSP","staffEmail":"a@test"}';
 second_user jsonb:=base||'{"staffEmail":"b@test"}';
 request jsonb:=base||'{"p_id":"d26-1","p_version":0,"p_done":true,"p_request":"a1357362-cbae-4be1-a00f-7a935aa29854"}';
 result jsonb; denied text;
begin
 assert public.nova_hub_store('hub-access',base) ? 'unchanged';
 assert jsonb_array_length(public.nova_hub_store('hub-content-list',base)->'tasks')=13;
 foreach denied in array array['c@test','d@test','e@test','unknown@test'] loop
  assert public.nova_hub_store('hub-content-list',base||jsonb_build_object('staffEmail',denied)) ? 'error';
  assert public.nova_hub_store('hub-content-save',request||jsonb_build_object('staffEmail',denied)) ? 'error';
 end loop;
 assert public.nova_hub_store('hub-content-list',base||'{"alliance":"WaE"}') ? 'error';
 assert public.nova_hub_store('hub-content-save',request||'{"p_id":"d26-14"}') ? 'error';
 result:=public.nova_hub_store('hub-content-save',request);
 assert result#>>'{tasks,0,done}'='true';
 assert result=public.nova_hub_store('hub-content-list',second_user);
 assert result=public.nova_hub_store('hub-content-save',request);
 assert public.nova_hub_store('hub-content-save',request||second_user) ? 'error';
 request:=request||second_user||'{"p_done":null,"p_version":1,"p_comment":" Test comment "}'::jsonb;
 result:=public.nova_hub_store('hub-content-save',request);
 assert result#>>'{tasks,0,comments,0,author}'='b';
 assert result#>>'{tasks,0,comments,0,body}'='Test comment';
 assert result#>>'{tasks,0,done}'='true';
 assert result=public.nova_hub_store('hub-content-save',request);
 assert result=public.nova_hub_store('hub-content-list',base);
 assert result::text not like '%@test%';
 request:=request||base||'{"p_version":2,"p_comment":null,"p_done":false,"p_request":"a1357362-cbae-4be1-a00f-7a935aa29856"}'::jsonb;
 result:=public.nova_hub_store('hub-content-save',request);
 assert result#>>'{tasks,0,done}'='false';
 assert result#>>'{tasks,0,version}'='3';
 assert result#>>'{tasks,1,version}'='0';
 assert result=public.nova_hub_store('hub-content-list',second_user);
end $$;
rollback;
