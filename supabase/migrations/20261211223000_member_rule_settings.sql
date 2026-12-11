begin;
-- Deliberately public rule settings only. No roster, queue, VIP or draft data.
create or replace function public.published_member_rule_settings() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('cooldownDays',s.cooldown_days)
 from nova_evidence_private.train_settings s where s.id=true;
$$;
revoke all on function public.published_member_rule_settings() from public;
grant execute on function public.published_member_rule_settings() to anon,authenticated,service_role;
commit;
