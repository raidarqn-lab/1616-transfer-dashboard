// Offline data-only follow-up to the workspace migration. Never commit the input or output.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {prepare} from './import-pvp.mjs';
export function supplementalHistory(backup){
 const records=prepare(backup);
 const roster=records[0].payload.pvpRoster;
 const players={};
 for(const [uid,p] of Object.entries(backup.players)){
  players[uid]={};
  for(const key of ['level','leftAt','avatarUrl','rank','fsp','gamePower','heroPower','oneHeroPower','updatedAt','fixed','nickname','nicknames','altUids']){
   if(Object.hasOwn(p,key))players[uid][key]=p[key];
  }
 }
 const audit=(backup.audit||[]).filter(item=>!/(login|password|auth|invite|user|token|email)/i.test(item.action))
  .map(({id,at,user,action,params,eventId,uid})=>({id,at,user:user?.includes('@')?'NvSP':user,action,params,eventId,uid}));
 const settings={lastRosterImport:backup.settings.lastRosterImport,fixedBasis:roster.fixedBasis,
  fixedTopN:roster.fixedTopN,fairness:roster.fairness};
 const events=Object.fromEntries(records.slice(1).map(({payload:{pvpEvent:e}})=>[e.id,e]));
 const data=Buffer.from(JSON.stringify({players,audit,settings,events})).toString('base64');
 return `do $seed$
 declare source jsonb:=convert_from(decode('${data}','base64'),'UTF8')::jsonb;
  doc nova_evidence_private.pvp_workspace;
 begin
  select * into strict doc from nova_evidence_private.pvp_workspace where alliance='NvSP' for update;
  if doc.revision<>1 or doc.audit<>'[]'::jsonb then raise exception 'Workspace already in use';end if;
  if doc.events<>source->'events' or exists(select 1 from jsonb_object_keys(source->'players') as x(uid)
    where not doc.players ? x.uid) then raise exception 'Planner history changed';end if;
  update nova_evidence_private.pvp_workspace set
   players=(select jsonb_object_agg(k,v||coalesce(source->'players'->k,'{}'::jsonb)) from jsonb_each(doc.players) as pairs(k,v)),
   settings=doc.settings||source->'settings',audit=source->'audit',revision=2,updated_at=now() where alliance='NvSP';
  insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
   values('pvp-import@nova.invalid','pvp-workspace-history','NvSP',jsonb_build_object('revision',2,'count',jsonb_array_length(source->'audit')));
 end $seed$;
 select revision,jsonb_array_length(audit) as activity from nova_evidence_private.pvp_workspace where alliance='NvSP';`;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 process.stdout.write(supplementalHistory(JSON.parse(readFileSync(process.argv[2],'utf8'))));
}
