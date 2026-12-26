-- Disposable database only. Run with psql at the repository root.
\i tests/leadership-meeting-offline.sql
insert into nova_evidence_private.hub_staff(email,role,alliances,status) values
 ('a@test','r4','["NvSP"]','active'),('b@test','master','[]','active'),('c@test','r3','["NvSP"]','active');
insert into nova_evidence_private.leadership_meeting_content values
 ('d26','{"date":"2001-01-01","title":"Original","notes":[],"items":[]}');
select public.nova_hub_store('hub-content-save','{"kind":"leadership-meeting","staffEmail":"a@test","alliance":"NvSP","p_id":"d26-1","p_comment":"Existing","p_version":0,"p_request":"11111111-1111-1111-1111-111111111111"}')->>'error';
\i backend/leadership-meeting-history.sql
\i backend/leadership-meeting-history.sql
do $$
declare base jsonb:='{"kind":"leadership-meeting","staffEmail":"a@test","alliance":"NvSP"}';
 second_user jsonb:=base||'{"staffEmail":"b@test"}';
 req jsonb:=base||'{"p_request":"11111111-1111-1111-1111-111111111112","p_create":{"date":"2001-01-02","title":"Follow up","notes":[["Agenda","Summary"]],"items":[{"title":"One","owner":"A","due":"Soon"},{"title":"Two","owner":"B","due":""}]}}';
 r jsonb; chosen text; update_req jsonb;
begin
 assert public.nova_hub_store('hub-content-save',req||'{"staffEmail":"c@test"}') ? 'error';
 assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create,date}','"2001-02-30"')) ? 'error';
 assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create,items,0,title}','" "')) ? 'error';
 assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create,notes}','[1]')) ? 'error';
 r:=public.nova_hub_store('hub-content-save',req);
 chosen:=r->>'meeting_id';
 assert chosen is not null;
 assert r=public.nova_hub_store('hub-content-save',req);
 assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create,title}','"Different"')) ? 'error';
 assert r=public.nova_hub_store('hub-content-list',second_user);
 assert r#>>'{meetings,0,total}'='2' and r#>>'{meetings,1,total}'='13';
 assert r#>>'{tasks,1,id}'=r#>>'{meeting,items,1,id}';
 update_req:=base||jsonb_build_object('p_meeting',chosen,'p_id',chosen||'-1','p_version',0,'p_done',true,'p_request',gen_random_uuid());
 assert public.nova_hub_store('hub-content-save',update_req-'p_meeting') ? 'error';
 assert public.nova_hub_store('hub-content-save',update_req||'{"p_id":"d26-1"}') ? 'error';
 r:=public.nova_hub_store('hub-content-save',update_req);
 assert r#>>'{meetings,0,done}'='1';
 assert public.nova_hub_store('hub-content-save',update_req||second_user) ? 'error';
 r:=public.nova_hub_store('hub-content-save',update_req||second_user||'{"p_version":1,"p_done":null,"p_comment":"New"}');
 assert r#>>'{tasks,0,comments,0,body}'='New';
 assert r=public.nova_hub_store('hub-content-list',base||jsonb_build_object('p_meeting',chosen));
 r:=public.nova_hub_store('hub-content-save',base||'{"p_id":"d26-1","p_request":"11111111-1111-1111-1111-111111111113","p_version":1,"p_done":true}');
 assert r#>>'{tasks,0,comments,0,body}'='Existing';
 assert r#>>'{meetings,1,done}'='1';
 assert r=public.nova_hub_store('hub-content-list',second_user||'{"p_meeting":"d26"}');
 assert r::text not like '%@test%';
 r:=public.nova_hub_store('hub-content-save',base||'{"p_request":"11111111-1111-1111-1111-111111111114","p_create":{"title":"Older","date":"1999-01-01","notes":[["","Note"]],"items":[]}}');
 assert r->'tasks'='[]'::jsonb;
 assert r#>>'{meetings,2,total}'='0';
 assert public.nova_hub_store('hub-content-list',base)->>'meeting_id'=chosen;
end $$;
