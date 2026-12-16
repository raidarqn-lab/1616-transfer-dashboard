begin;
-- Keep the reviewed copy out of the static Pages deployment. Populate it
-- privately by successful Pages build number, never from a raw commit message.
create table nova_evidence_private.portal_release_notes (
 version integer primary key check(version>0),
 title text not null check(btrim(title)<>''),
 summary text not null check(btrim(summary)<>'')
);
alter table nova_evidence_private.portal_release_notes enable row level security;
revoke all on nova_evidence_private.portal_release_notes from public,anon,authenticated;

-- Extend only the existing authenticated development-desk handler. Reuse
-- its current staff/identity grant check even when switching cached pages.
do $migration$
declare
 fn regprocedure:='nova_evidence_private.feedback_store(text,jsonb)'::regprocedure;
 router regprocedure:='public.nova_hub_store(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(fn);
 marker text:='if action=''hub-content-list'' and op=''access'' then';
begin
 if has_function_privilege('anon',router,'execute') or has_function_privilege('authenticated',router,'execute')
   or has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
   or position('select exists(select from nova_evidence_private.feedback_active where staff_email=actor) into permitted;' in src)=0
   or array_length(string_to_array(src,marker),1)<>2
 then raise exception 'Review the Development Desk access check'; end if;
 execute replace(src,marker,$branch$if action='hub-content-list' and op='portal-updates' then
  if permitted is not true then return jsonb_build_object('allowed',false); end if;
  if jsonb_typeof(args->'versions') is distinct from 'array' then return jsonb_build_object('invalid',true); end if;
  if jsonb_array_length(args->'versions') not between 1 and 20 then return jsonb_build_object('invalid',true); end if;
  return jsonb_build_object('allowed',true,'notes',coalesce((
   select jsonb_object_agg(n.version,jsonb_build_array(n.title,n.summary))
   from nova_evidence_private.portal_release_notes n
   where n.version::text in (select jsonb_array_elements_text(args->'versions'))
  ),'{}'::jsonb));
 end if;
 $branch$||marker);
end $migration$;
commit;
