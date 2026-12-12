-- Pre-migration RPC body, including the original identity checks.
CREATE OR REPLACE FUNCTION public.nova_website_avatar(action text, args jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare player text;actor text;result jsonb;
begin
 actor:=lower(coalesce(args->>'staffEmail',args->>'leaderEmail'));
 if actor is not null then
  if not exists(select 1 from nova_evidence_private.hub_staff where email=actor and status='active' and (role='master' or alliances ? 'NvSP')) then raise exception 'Access denied';end if;
  select player_key into player from nova_evidence_private.admin_identities where email=actor;
 else
  select player_key into player from nova_evidence_private.member_links where account_id=(args->>'accountId')::uuid and active;
 end if;
 if player is null or player='' then raise exception 'Link your account to a player profile first';end if;
 if action='save' then
  if coalesce(args->>'image','') !~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(args->>'image')>180000 then raise exception 'Invalid image';end if;
  insert into nova_evidence_private.website_avatars(player_key,image_data) values(player,args->>'image') on conflict(player_key) do update set image_data=excluded.image_data,updated_at=now();
 elsif action='remove' then
  update nova_evidence_private.website_avatars set image_data=null,updated_at=now() where player_key=player;
 elsif action<>'get' then raise exception 'Invalid action';end if;
 select jsonb_build_object('image',image_data,'updatedAt',updated_at) into result from nova_evidence_private.website_avatars where player_key=player;
 return coalesce(result,'{"image":null}'::jsonb);
end $function$
;
