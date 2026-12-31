-- Extend the reason list without changing previous reviews or staff access.
alter table nova_evidence_private.move_reviews
 drop constraint move_reviews_reason_check,
 add constraint move_reviews_reason_check check (reason in ('friends','performance','conduct','personal','activity','strategy','merge','exchange','visit','other','unknown'));

do $options$
declare
 definition text := pg_get_functiondef('nova_evidence_private.move_review(text,jsonb)'::regprocedure);
 original text := $old$'friends','performance','conduct','personal','activity','strategy','other','unknown'$old$;
begin
 if strpos(definition,original)=0 then raise exception 'Unexpected move review validator'; end if;
 execute replace(definition,original,$new$'friends','performance','conduct','personal','activity','strategy','merge','exchange','visit','other','unknown'$new$);
end $options$;
