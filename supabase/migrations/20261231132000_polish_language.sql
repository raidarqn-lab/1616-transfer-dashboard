-- Accept Polish without requiring existing publications to have a Polish draft.
begin;
set local lock_timeout='3s';
do $lang$
declare
  fn text;
  target regprocedure;
  patch record;
begin
  for patch in select * from (values
    ('nova_evidence_private.alliance_guidelines_store(text,jsonb)', $old$'en','es','pt','fr','ar','vi','ko','de','id','zh-CN','zh-TW'$old$, $new$'en','es','pt','fr','ar','vi','ko','de','id','zh-CN','zh-TW','pl'$new$),
    ('public.record_website_event(jsonb)', $old$'unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW'$old$, $new$'unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW','pl'$new$),
    ('transfer_private.ensure_applicant_confirmation(text,text)', $old$'en','de','pt','fr','es','ko','vi','ar','zh-CN','zh-TW'$old$, $new$'en','de','pt','fr','es','ko','vi','ar','zh-CN','zh-TW','pl'$new$),
    ('public.nova_family_service(text,jsonb)', $old$'en','es','pt','fr','de','ar','vi','id','ko','zh-CN','zh-TW'$old$, $new$'en','es','pt','fr','de','ar','vi','id','ko','zh-CN','zh-TW','pl'$new$),
    ('nova_evidence_private.alliance_guidelines_store(text,jsonb)', $old$if publish and (lang not in$old$, $new$if publish and lang<>'pl' and (lang not in$new$)
  ) as changes(signature, original, replacement) loop
    target := patch.signature::regprocedure;
    fn := pg_get_functiondef(target);
    if strpos(fn,patch.replacement)=0 then
      if strpos(fn,patch.original)=0 then raise exception 'Unexpected language validator in %',target; end if;
      execute replace(fn,patch.original,patch.replacement);
    end if;
  end loop;
  alter table transfer_private.website_events drop constraint website_events_language_check;
  alter table transfer_private.website_events add constraint website_events_language_check
    check(language in ('unknown','en','fr','de','es','pt','ko','vi','ar','zh-CN','zh-TW','pl'));

end $lang$;
commit;
