import {counted,seat,presence,teams,modes,eventPlayers,validBattle} from './battle-core.mjs?v=1';
import {absenceFlag} from './member-absence-flags.mjs?v=20261206';
import {assignmentText,esc} from './storm-core.js?v=portal-i18n-1';
import {serverValue} from './shop-calendar-core.js?v=portal-theme-1';
export async function loadStormHistory(root,call,key){
 const wrap=document.createElement('section');wrap.className='player-info-card ds-history-content';wrap.textContent='Loading DS enrollment history…';root.append(wrap);
 try{const all=await call({action:'hub-content-list'}),benches=all.find(x=>x.payload?.dsPenalties&&x.status==='draft')?.payload.dsPenalties.entries.filter(e=>e.key===key)||[],core=all.find(x=>x.payload?.dsCore&&x.status==='draft')?.payload.dsCore.members.find(m=>m.key===key),rows=all.filter(x=>!x.payload?.stormPlan?.deletedAt&&x.payload?.stormPlan?.members.some(m=>m.key===key)).sort((a,b)=>(b.startsAt||'').localeCompare(a.startsAt||''));if(!wrap.isConnected)return;
 let page=0;const render=()=>{wrap.innerHTML=`<h3>Enrollment history</h3>${benches.length?`<details><summary>Private penalty-benching history (${benches.length})</summary>${benches.map(e=>`<article><strong>${esc(e.start)} → ${esc(e.end||'Until lifted')}</strong><p>${esc(e.reason)}</p><small>${esc(e.author||'Leadership')} · ${esc(e.createdAt?.slice(0,10))}</small>${e.liftedOn?`<p>Lifted ${esc(e.liftedOn)}: ${esc(e.liftReason)}</p>`:''}</article>`).join('')}</details>`:''}${core?`<p><strong>🔒 Core · DS Group ${esc(core.team)}</strong></p>${core.note?`<p>${esc(core.note)}</p>`:''}`:'<p>No current Core seat.</p>'}<p>${rows.length} saved enrollments · ${rows.filter(x=>x.payload.stormPlan.members.find(m=>m.key===key).attendance==='attended').length} marked attended</p>${rows.slice(page*5,page*5+5).map(x=>{const p=x.payload.stormPlan,m=p.members.find(m=>m.key===key);return `<article class="ds-enrollment-card"><strong>DS ${esc(p.team)} · ${esc(p.title||x.title)}</strong><p>${esc(serverValue(x.startsAt).replace('T',' '))} server time · ${esc(x.status)} ${absenceFlag(key,serverValue(x.startsAt).slice(0,10))}</p><p>${m.role==='reserve'?'Substitute':'Registered player'}${m.core?' · Core at enrollment':''} · ${esc(m.attendance||'unconfirmed')}</p>${m.role==='reserve'?'<p>Standby · no building assignment</p>':p.assignmentMode==='anchor-support'?`<p>${m.duty==='anchor'?'Anchor':'Support'}: ${esc(assignmentText(p,key,'opening'))}</p>`:`<p>Opening: ${esc(assignmentText(p,key,'opening'))}</p><p>Later: ${esc(assignmentText(p,key,'later'))}</p>`}</article>`}).join('')||'<p>No saved DS enrollments yet.</p>'}${rows.length>5?`<div class="ds-actions"><button data-history-page="-1" ${page===0?'disabled':''}>Previous</button><span>${page+1} / ${Math.ceil(rows.length/5)}</span><button data-history-page="1" ${(page+1)*5>=rows.length?'disabled':''}>Next</button></div>`:''}`;};wrap.addEventListener('click',e=>{const b=e.target.closest('[data-history-page]');if(b){page+=Number(b.dataset.historyPage);render()}});render();

 const lookup=all.find(r=>r.alliance==='NvSP'&&r.status==='draft'&&r.payload?.pvpRoster)?.payload.pvpRoster.members||{};
 let id=Object.keys(lookup).find(uid=>String(lookup[uid].key)===String(key))||'key:'+key;
 let events=all.filter(r=>r.alliance==='NvSP'&&r.status==='draft'&&r.payload?.pvpEvent).map(r=>r.payload.pvpEvent).filter(validBattle);
 try{
  const live=await call({action:'hub-content-list',kind:'nvsp-draft',operation:'profile',playerKey:key});
  if(live.uid&&Array.isArray(live.events)){id=live.uid;events=live.events.filter(validBattle);}
 }catch{/* The original snapshots remain available during the deployment. */}
 const recent=counted(events).filter(e=>eventPlayers(e).includes(id)).sort((a,b)=>b.date.localeCompare(a.date));
 if(recent.length){
  const panel=document.createElement('details');panel.className='player-info-card ds-history-content';
  panel.innerHTML=`<summary><span>PvP Events</span> · ${recent.length}</summary>`+recent.map(e=>{
   const s=seat(e,id),score=teams(e).map(t=>e.scores?.[t]?.[id]).find(Number.isFinite);
   return `<article><strong>${e.date} · ${modes[e.mode]}${s?' · '+s.team:''}</strong><p>${s?s.lane==='start'?'Starter':'Substitute':'Registered'} · ${presence(e,id)} · ${score?.toLocaleString()??'—'}</p></article>`;
  }).join('');
  wrap.before(panel);
 }

 }catch(e){wrap.textContent='DS history unavailable. '+e.message;}
}
