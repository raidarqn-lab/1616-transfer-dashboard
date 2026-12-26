-- Disposable database only. Run from the repository root.
\i tests/leadership-meeting-history-offline.sql
\i backend/leadership-meeting-times.sql
\i backend/leadership-meeting-times.sql
do $$
declare
 base jsonb:='{"kind":"leadership-meeting","staffEmail":"a@test","alliance":"NvSP"}';
 draft jsonb:='{"date":"2005-02-02","title":"Review","notes":[["Recap","Rehearsal"]],"items":[]}';
 times jsonb:='{"start":"23:40","end":"00:40"}';
 req jsonb:=base||jsonb_build_object('p_request',gen_random_uuid(),'p_create',draft||times);
 bad jsonb;
 r jsonb;
 chosen text;
begin
 for bad in select value from jsonb_array_elements('[
   {"start":"10:00"},{"end":"10:00"},{"start":"10:00","end":"10:00"},
   {"start":"25:00","end":"10:00"},{"start":"01:00","end":"16:60"},
   {"start":"1:00","end":"11:00"},{"start":null,"end":null}
 ]') loop
   assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create}',draft||bad)) ? 'error';
 end loop;
 r:=public.nova_hub_store('hub-content-save',req);
 chosen:=r->>'meeting_id';
 assert chosen is not null and r->'meeting' @> times and r#>'{meetings,0}' @> times;
 assert public.nova_hub_store('hub-content-save',req)=r;
 assert public.nova_hub_store('hub-content-save',jsonb_set(req,'{p_create,end}','"00:41"')) ? 'error';
 assert public.nova_hub_store('hub-content-list',base||'{"staffEmail":"b@test"}')=r;
 r:=public.nova_hub_store('hub-content-save',base||jsonb_build_object('p_request',gen_random_uuid(),'p_create',draft));
 assert not (r->'meeting' ? 'start') and r#>>'{meetings,0,id}'=chosen;
 r:=public.nova_hub_store('hub-content-list',base||'{"p_meeting":"d26"}');
 assert r#>>'{tasks,0,comments,0,body}'='Existing';
end $$;
