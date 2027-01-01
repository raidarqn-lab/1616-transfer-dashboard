-- The full Passport has already verified and locked the master, roster and
-- linked account. Reuse only the read projection, with no member session.
begin;
set local lock_timeout='3s';
do $patch$
declare
 target regprocedure:='nova_evidence_private.master_passport(text,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(target);
 anchor text:=$a$elsif req in ('member-intake-get','member-eligibility-list') then$a$;
 old_return text:=$a$if req='member-eligibility-list' then return v-array['current','playerKey','preferredLanguage','canEdit'];end if;$a$;
begin
 if strpos(src,'-- verified Passport evidence')>0 then return;end if;
 if cardinality(string_to_array(src,anchor))<>2 or cardinality(string_to_array(src,old_return))<>2
  or strpos(src,'if account is null then return denied;end if;') not between 1 and strpos(src,anchor)
  or strpos(src,'not access_suspended for share') not between 1 and strpos(src,anchor)
  or has_function_privilege('anon',target,'execute') or has_function_privilege('authenticated',target,'execute')
 then raise exception 'Review master Passport permissions and routing';end if;
 execute replace(replace(src,old_return,''),anchor,$a$elsif req='member-eligibility-list' then
  -- verified Passport evidence
  return nova_evidence_private.eligibility_action('member-eligibility-list','{}'::jsonb,k,'member:'||account::text);
 elsif req='member-intake-get' then$a$);
end $patch$;
commit;
