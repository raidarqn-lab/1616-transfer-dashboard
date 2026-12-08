-- Add editable invitation usernames without replacing unrelated live function changes.
begin;
do $migration$
declare definition text; old_block text := $old$  uname:=a.username;
  if uname is null then
   base:=left(regexp_replace(lower(p->>'name'),'[^a-z0-9_]','','g'),22);
   if length(base)<3 then base:='nvsp_'||left(md5(player),10);end if;
   uname:=base;
   while exists(select 1 from nova_evidence_private.manual_accounts where username=uname) loop suffix:=suffix+1;uname:=base||'_'||suffix;end loop;
   select account_id into account from nova_evidence_private.member_links where player_key=player and active limit 1;
   account:=coalesce(account,gen_random_uuid());
   insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,updated_by,temporary_password)
    values(account,player,uname,args->>'hash',args->>'salt',actor,true);
  else
   account:=a.account_id;
   update nova_evidence_private.manual_accounts set password_hash=args->>'hash',password_salt=args->>'salt',version=version+1,active=true,temporary_password=true,updated_by=actor,updated_at=stamp where account_id=account;
  end if;$old$; new_block text := $new$  uname:=case when args ? 'username' then lower(trim(args->>'username')) else a.username end;
  if args ? 'username' and (uname is null or uname !~ '^[a-z0-9_]{3,32}$') then return '{"error":"invalid_username"}';end if;
  if uname is null then
   base:=left(regexp_replace(lower(p->>'name'),'[^a-z0-9_]','','g'),22);
   if length(base)<3 then base:='nvsp_'||left(md5(player),10);end if;
   uname:=base;
   while exists(select 1 from nova_evidence_private.manual_accounts where username=uname) loop suffix:=suffix+1;uname:=base||'_'||suffix;end loop;
  end if;
  begin
   if a.account_id is null then
    select account_id into account from nova_evidence_private.member_links where player_key=player and active limit 1;
    account:=coalesce(account,gen_random_uuid());
    insert into nova_evidence_private.manual_accounts(account_id,player_key,username,password_hash,password_salt,updated_by,temporary_password)
     values(account,player,uname,args->>'hash',args->>'salt',actor,true);
   else
    account:=a.account_id;
    update nova_evidence_private.manual_accounts set username=uname,password_hash=args->>'hash',password_salt=args->>'salt',version=version+1,active=true,temporary_password=true,updated_by=actor,updated_at=stamp where account_id=account;
    if uname is distinct from a.username then
     insert into nova_evidence_private.member_username_history(account_id,player_key,previous_username,username,changed_at) values(account,player,a.username,uname,stamp);
    end if;
   end if;
  exception when unique_violation then return '{"error":"username_taken"}';end;$new$;
begin
 definition:=pg_get_functiondef('nova_evidence_private.member_intake_action(text,jsonb)'::regprocedure);
 if position(new_block in definition)>0 then return;end if;
 if position(old_block in definition)=0 then raise exception 'Invitation function changed; inspect before applying this migration';end if;
 execute replace(definition,old_block,new_block);
end $migration$;
commit;
