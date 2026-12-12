// Offline, one-time import. Never commit an export or the generated SQL.
// node deployment/import-pvp.mjs /path/to/private-export.json [--sql]
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {validBattle,eventPlayers,conflictIds,modes,teams} from '../battle-core.mjs';

export function prepare(input){
  if(input?.version!==1||!input.events||!input.players||!input.settings)throw Error('Expected a version 1 event backup');
  const people=Object.entries(input.players);
  const events=Object.entries(input.events);
  if(!people.length||!events.length)throw Error('Empty backup');
  const members={};
  for(const [id,p] of people){
    if(!/^\d+$/.test(id)||id!==p.uid||!p.name||p.demo)throw Error('Unexpected player');
    members[id]={name:p.name,...(typeof p.fixed==='boolean'?{fixed:p.fixed}:{})};
  }
  const roster={version:1,members,fixedTopN:input.settings.fixedTopN,fixedBasis:input.settings.fixedBasis,fairness:input.settings.fairness};
  const rows=[{title:'NvSP · PvP',payload:{pvpRoster:roster}}];
  for(const [id,e] of events){
    if(id!==e.id||e.demo||!validBattle(e)||e.status!=='done')throw Error('Check event '+id);
    const refs=[...eventPlayers(e),...teams(e).flatMap(t=>[...Object.keys(e.maps?.[t]?.places||{}),...Object.keys(e.scores?.[t]||{})])];
    if(refs.some(uid=>!Object.hasOwn(members,uid)))throw Error('Unknown player in '+id);
    // Keep the original teams, slots, maps and score evidence. No login, invitation or audit records.
    const copy={};
    for(const k of ['id','mode','date','times','teamIds','status','registrations','teams','out','manual','noShows','absences','results','attended','maps','scores','createdAt'])
      if(Object.hasOwn(e,k))copy[k]=e[k];
    rows.push({title:modes[e.mode]+' · '+e.date,payload:{pvpEvent:copy}});
  }
  return rows;
}
export function importSQL(rows){
  const data=Buffer.from(JSON.stringify(rows)).toString('base64');
  return `do $migration$
  declare batch jsonb:=convert_from(decode('${data}','base64'),'UTF8')::jsonb;
    row_data jsonb; person text; contact text; n int; created uuid; inserted int:=0;
  begin
    perform pg_advisory_xact_lock(hashtext('NvSP PvP v1'));
    -- Resolve each exact UID against the live directory. Never create or update contacts.
    for person in select jsonb_object_keys(batch#>'{0,payload,pvpRoster,members}') loop
      select count(*),min(key) into n,contact from transfer_private.portal_records
        where kind='players' and payload->>'sourceUid'=person and coalesce(payload->>'deleted','false')<>'true';
      if n<>1 then raise exception 'Review unmatched or duplicate player IDs before importing';end if;
      batch:=jsonb_set(batch,array['0','payload','pvpRoster','members',person,'key'],to_jsonb(contact));
    end loop;
    for row_data in select value from jsonb_array_elements(batch) loop
      if exists(select 1 from nova_evidence_private.hub_content where kind='event' and alliance='NvSP'
        and ((row_data->'payload' ? 'pvpRoster' and payload ? 'pvpRoster') or
        payload#>>'{pvpEvent,id}'=row_data#>>'{payload,pvpEvent,id}')) then continue;end if;
      insert into nova_evidence_private.hub_content(kind,status,alliance,title,body,payload,updated_by,created_by)
        values('event','draft','NvSP',row_data->>'title','NvSP',row_data->'payload','pvp-import@nova.invalid','pvp-import@nova.invalid')
        returning id into created;
      insert into nova_evidence_private.hub_audit(actor_email,action,subject,detail)
        values('pvp-import@nova.invalid','pvp-history-import',created::text,jsonb_build_object('revision',1,'source','NvSP Draft v1'));
      inserted:=inserted+1;
    end loop;
    if inserted not in (0,jsonb_array_length(batch)) then raise exception 'Partial previous import detected. No changes applied.';end if;
  end $migration$;
  select count(*) filter (where payload ? 'pvpEvent') as events,count(*) filter (where payload ? 'pvpRoster') as directories
    from nova_evidence_private.hub_content where alliance='NvSP' and status='draft' and kind='event';`;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const rows=prepare(JSON.parse(readFileSync(process.argv[2],'utf8')));
  const events=rows.slice(1).map(r=>r.payload.pvpEvent);
  if(process.argv.includes('--sql'))process.stdout.write(importSQL(rows));
  else console.log({players:Object.keys(rows[0].payload.pvpRoster.members).length,events:events.length,review:conflictIds(events).size});
}
