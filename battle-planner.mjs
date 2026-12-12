import {loadCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {serverDate} from './shop-calendar-core.js?v=portal-theme-1';
import {esc} from './storm-core.js?v=portal-i18n-1';
import {modes,teams,seat,presence,setPresence,validBattle,eventPlayers,changeSeat,conflictIds,counted,stats,autoDraft,draft,newBattle,buildings,directory,outcome,day,scoreLines,assignLocation} from './battle-core.mjs?v=1';

const stages={planning:'Planning',results:'Results',done:'Completed'};
const outcomes={win:'Win',loss:'Loss',tie:'Draw'};
const roles={def:'Defense',sup:'Support',jump:'Jump'};
const tabs={lineup:'Set up teams',map:'Map planner',results:'Results',stats:'Statistics'};
const fmt=n=>Number.isFinite(n)?n.toLocaleString():'—';
const today=()=>serverDate().toISOString().slice(0,10);
const button=(action,label,attrs='')=>`<button type="button" data-act="${action}" ${attrs}>${label}</button>`;
const opt=(value,text,current,raw=false)=>`<option value="${esc(value)}" ${current===value?'selected':''} ${raw?'translate="no"':''}>${esc(text)}</option>`;
const choices=(data,v)=>Object.entries(data).map(([k,t])=>opt(k,t,v)).join('');
const stamp=(e,t)=>`<b dir="ltr" translate="no">${t} · ${esc(e.times[t])}</b>`;
const name=p=>`<strong dir="auto" translate="no">${esc(p.name)}</strong>`;
const num=(field,n,id='')=>`<input aria-label="Score" type="number" min="0" step="1" max="999999999999" data-field="${field}" data-id="${esc(id)}" value="${Number.isFinite(n)?n:''}" placeholder="—">`;
const select=(field,id,html,label,disabled=false)=>`<select aria-label="${label}" data-field="${field}" data-id="${esc(id)}" ${disabled?'disabled':''}>${html}</select>`;
const zoomIcon='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 2 3 6v6c0 5 6 9 9 10 3-1 9-5 9-10V6L12 2Z M8 9h8m-8 4h5"/></svg>';
export function setupBattles({call,openArea}){
  const root=document.createElement('section');
  root.className='hub-section battles';root.hidden=true;root.dataset.section='battles';
  document.querySelector('main>footer').before(root);
  root.innerHTML=`
    <div class="bt-row bt-head"><div class="bt-row"><i>${zoomIcon}</i><div><small>NvSP · 1616</small><h2>PvP Planner</h2></div></div>
      <div class="bt-row">${button('beta','PvP Events (Beta)')}${button('refresh','Refresh')}${button('new','+ <span>New event</span>','class="primary"')}</div></div>
    <div id="bt-note" role="status"></div>
    <div id="bt-content"></div>
    <dialog id="bt-dialog"></dialog>
    <span id="bt-discard" hidden>Discard unsaved changes?</span>`;
  const node=id=>root.querySelector('#bt-'+id),content=node('content'),modal=node('dialog');
  const note=(s='',bad=false)=>{node('note').textContent=s;node('note').classList.toggle('bad',bad);};
  let records=[],people=new Map(),config={},e=null,record=null,dirty=false,busy=false,edit=false;
  let tab='lineup',team='A',query='',filter='',ready=false,rows=[],focusLocation='',modeFilter='';
  const entries=()=>records.map(r=>r.payload.pvpEvent);
  const clean=()=>!dirty||confirm(node('discard').textContent);
  const touch=()=>{dirty=true;note('Unsaved changes');};
  const state=on=>{busy=on;content.inert=on;for(const b of root.querySelectorAll('.bt-head button'))b.disabled=on||(!ready&&b.dataset.act==='new');};
  const current=()=>rows.filter(p=>!p.former);
  function calculate(){
    const history=counted(entries()).filter(x=>x.id!==e.id);
    rows=[...people.values()].map(p=>({...p,stats:stats(history,p.id,e.mode,e.date,config.fairness)}));
    rows.sort((a,b)=>Number(b.seated||0)-Number(a.seated||0)||b.stats.priority-a.stats.priority||b.power-a.power||a.name.localeCompare(b.name));
  }
  function open(item,custom){
    record=item;e=structuredClone(custom||item?.payload.pvpEvent||null);dirty=false;
    note();query='';filter='';focusLocation='';edit=e?.status!=='done';team=e?teams(e)[0]:'A';
    tab=edit?'lineup':'results';if(e)calculate();paint();
  }
  async function load(){
    if(busy||!clean())return;
    state(true);note('Loading…');
    try{
      const [all,players]=await Promise.all([call({action:'hub-content-list'}),loadCurrentRoster(call,{force:ready})]);
      const drafts=all.filter(r=>r.alliance==='NvSP'&&r.status==='draft'&&r.kind==='event');
      const next=drafts.filter(r=>r.payload?.pvpEvent);
      if(next.some(r=>!validBattle(r.payload.pvpEvent)))throw Error();
      const lookup=drafts.find(r=>r.payload?.pvpRoster)?.payload.pvpRoster||{};
      const active=directory(players,lookup,next.map(r=>r.payload.pvpEvent));
      next.sort((a,b)=>b.payload.pvpEvent.date.localeCompare(a.payload.pvpEvent.date));
      config=lookup;people=active;records=next;ready=true;
      open(records.find(r=>r.id===record?.id)||records.find(r=>r.payload.pvpEvent.status!=='done')||records[0]);
    }catch{note('Could not load plans and roster. Refresh to retry.',true);}
    finally{state(false);}
  }
  function create(){
    modal.innerHTML=`<form class="bt-form"><h3>New event</h3>
      <label><span>Event</span><select name="mode">${choices(modes,'desert')}</select></label>
      <label><span>Server date</span><input type="date" name="date" required value="${today()}"></label>
      <div class="bt-row">${['A','B'].map(t=>`<label><span>Team</span> ${t} · <span>Server time</span><input type="time" name="${t}"></label>`).join('')}</div>
      <small>Leave a team time blank to skip that team.</small><p role="alert"></p>
      <div class="bt-row">${button('close','Cancel')}<button class="primary">Create event</button></div></form>`;
    modal.querySelector('form').onsubmit=ev=>{
      ev.preventDefault();
      const {mode,date,A,B}=Object.fromEntries(new FormData(ev.currentTarget));
      const next=newBattle(crypto.randomUUID(),mode,date,{A,B});
      if(!validBattle(next)||entries().some(x=>!x.excluded&&x.mode===mode&&x.date===date&&teams(next).some(t=>teams(x).includes(t)))){
        modal.querySelector('p').textContent='Check team times and existing events.';return;
      }
      if(!clean())return;modal.close();open(null,next);touch();
    };
    modal.showModal();
  }
  async function save(){
    if(!edit||busy||!e)return;
    if(content.querySelector('input:invalid')){content.querySelector('input:invalid').reportValidity();return;}
    state(true);note('Saving…');
    try{
      e.out=Object.keys(e.registrations).filter(id=>!seat(e,id));
      e.names=Object.fromEntries(eventPlayers(e).filter(id=>people.has(id)).map(id=>[id,people.get(id).name]));
      const request=draft(e,record);
      if(!record||record.payload.pvpEvent.date!==e.date||teams(e).some(t=>record.payload.pvpEvent.times[t]!==e.times[t])){
        const latest=await call({action:'hub-content-list'});
        if(latest.some(r=>{const x=r.payload?.pvpEvent;return x&&x.id!==e.id&&!x.excluded&&x.mode===e.mode&&x.date===e.date&&teams(e).some(t=>teams(x).includes(t));})){
          note('Check team times and existing events.',true);return;
        }
      }
      const saved=await call(request);
      if(!saved?.id||saved.revision==null)throw Error();
      const next={...request,id:saved.id,revision:saved.revision,payload:structuredClone(request.payload)};
      records=[next,...records.filter(r=>r.id!==next.id)].sort((a,b)=>b.payload.pvpEvent.date.localeCompare(a.payload.pvpEvent.date));
      record=next;dirty=false;edit=e.status!=='done';note('Saved for leadership');paint();
    }catch{note('Save failed. Download a copy before refreshing.',true);}
    finally{state(false);}
  }
  function list(){
    const flagged=conflictIds(entries());
    return `<div class="bt-history"><div class="bt-row"><h3>History</h3><b>${records.length}</b></div>
      ${select('mode','','<option value="">All events</option>'+choices(modes,modeFilter),'Filter')}
      <div class="bt-items">${records.map((r,i)=>{
        const x=r.payload.pvpEvent;
        if(modeFilter&&x.mode!==modeFilter)return '';
        return button('open',`<span>${modes[x.mode]}</span><b dir="ltr">${x.date} · ${teams(x).join(' + ')}</b>
          <small>${x.excluded?'Excluded':flagged.has(x.id)?'Review':stages[x.status]}</small>`,`data-index="${i}" aria-pressed="${r.id===record?.id}"`);
      }).join('')}</div></div>`;
  }
  function paint(){
    if(!e){content.innerHTML=`<div class="bt-panel"><h3>New event</h3><p>Choose a mode and set server times to start a lineup.</p></div>`;return;}
    const last=content.querySelector('.bt-items');
    const scroll=[last?.scrollLeft||0,last?.scrollTop||0];
    const flagged=conflictIds(entries()).has(e.id);
    const signed=Object.keys(e.registrations),assigned=teams(e).flatMap(t=>[...e.teams[t].start,...e.teams[t].sub]);
    const banner=`<div class="bt-banner"><div class="bt-row">
      <div><small dir="ltr">${e.date} · ${teams(e).map(t=>stamp(e,t)).join(' / ')}</small><h3>${modes[e.mode]}</h3></div>
      <div class="bt-row">${edit?select('stage','',choices(stages,e.status),'Event')+button('cancel','Cancel')+button('save','Save event','class="primary"'):button('edit','Edit event')}
        ${button('download','Download')}</div></div>
      <div class="bt-counts">${[['Registered',signed.length],['Assigned',assigned.length],['Attended',(e.attended||[]).length],['No-show',e.noShows.length]].map(([k,n])=>`<div><b>${n}</b><span>${k}</span></div>`).join('')}</div></div>`;
    const timing=edit?`<details class="bt-timing"><summary>Server time</summary><div class="bt-row"><input type="date" required aria-label="Server date" data-field="date" value="${e.date}">${teams(e).map(t=>`<label>${t} <input aria-label="Server time" type="time" data-field="time" data-id="${t}" required value="${esc(e.times[t])}"></label>`).join('')}</div></details>`:'';
    const warning=flagged||e.excluded?`<div class="bt-warn"><b>${e.excluded?'Excluded':'Review'}</b> <span>${e.excluded?'Kept in history only.':'Same team and time. Both entries are excluded from statistics until reviewed.'}</span>
      ${edit?button('exclude',e.excluded?'Include':'Exclude this entry'):''}</div>`:'';
    content.innerHTML=`<div class="bt-grid">${list()}<div class="bt-panel">${banner}${timing}${warning}
      <div class="bt-tabs bt-row">${Object.entries(tabs).map(([k,v])=>button('tab',v,`data-tab="${k}" aria-pressed="${k===tab}"`)).join('')}</div>
      <div class="bt-row bt-tools">${tab==='lineup'||tab==='stats'?'<input id="bt-search" type="search" placeholder="Search players" aria-label="Search players">':''}
      ${tab==='lineup'?select('filter','',choices({'':'All players',registered:'Registered',A:'A',B:'B',waiting:'Waiting'},filter),'Filter'):''}
      ${['map','results'].includes(tab)?teams(e).map(t=>button('team',stamp(e,t),`data-team="${t}" aria-pressed="${t===team}"`)).join(''):''}
      ${edit&&tab==='lineup'?button('fill','Auto-fill'):''}
      ${edit&&['lineup','results'].includes(tab)?button('read','Read screenshots'):''}</div>
      <div id="bt-body"></div></div></div>`;
    content.querySelector('.bt-items').scrollTo(...scroll);
    if(node('search')){node('search').value=query;node('search').oninput=ev=>{query=ev.target.value;body();};}
    body();
  }
  const table=(cols,html)=>`<div class="bt-table"><table><thead><tr>${cols.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${html}</tbody></table></div>`;
  const matches=p=>[p.name,...(p.aliases||[])].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  const identity=p=>`<td>${name(p)}${p.former?'<small>Former members</small>':''}</td>`;
  function lineup(){
    const capacities=teams(e).map(t=>`<b dir="ltr">${t} · ${e.teams[t].start.length}/20 + ${e.teams[t].sub.length}/10</b>`).join(' ');
    const data=rows.filter(p=>{
      const registered=Object.hasOwn(e.registrations,p.id),s=seat(e,p.id);
      return matches(p)&&(!p.former||registered||s)&&(!filter||(filter==='registered'?registered:filter==='waiting'?registered&&!s:s?.team===filter));
    }).map(p=>{
      const id=p.id,spot=seat(e,id),pref=Object.hasOwn(e.registrations,id)?e.registrations[id]||'any':'';
      const signup=select('signup',id,opt('','—',pref)+opt('any','Either',pref)+teams(e).map(t=>opt(t,t,pref)).join(''),'Registered',!edit||p.former);
      const lane=spot?spot.team+'-'+spot.lane:'';
      const choices=opt('','—',lane)+teams(e).map(t=>`<optgroup label="${t}">${opt(t+'-start',t+' · Starter',lane)}${opt(t+'-sub',t+' · Substitute',lane)}</optgroup>`).join('');
      return `<tr>${identity(p)}<td>${signup}</td><td>${select('seat',id,choices,'Assigned',!edit||p.former||!!p.stats.ban&&!spot)}</td>
        <td><b>${p.stats.priority}%</b>${p.seated?'<small>Seated</small>':''}${p.stats.ban?'<small class="bad">Suspended</small>'+esc(p.stats.ban):p.stats.warning?'<small>Warning</small>'+esc(p.stats.warning):''}</td><td>${p.power?fmt(p.power):'—'}</td></tr>`;
    });
    return `<div class="bt-row bt-caption">${capacities}</div><p>Register players first. Auto-fill keeps existing seats and respects suspensions.</p>`+
      table(['Player','Registered','Assigned','Priority','Hero power'],data.join(''));
  }
  function analytics(){
    const all=counted(entries()),history=all.filter(x=>x.mode===e.mode),asOf=day(today(),1);
    const results=history.filter(x=>x.date<asOf).flatMap(x=>teams(x).map(t=>outcome(x.results?.[t]))).filter(Boolean);
    const items=rows.filter(matches).map(p=>{
      const s=stats(all,p.id,e.mode,asOf,config.fairness);
      return `<tr>${identity(p)}${[s.starts,s.subs,s.attended,s.missed,fmt(s.average),s.priority+'%'].map(x=>`<td>${x}</td>`).join('')}</tr>`;
    }).join('');
    return `<div class="bt-row bt-caption"><strong>${modes[e.mode]}</strong>${['win','loss','tie'].map(x=>`<div><b>${results.filter(y=>x===y).length}</b> <span>${outcomes[x]}</span></div>`).join('')}</div>
      <p>Completed events only. Averages use recorded scores only.</p>`+table(['Player','Starter','Substitute','Attended','No-show','Average','Priority'],items);
  }
  function results(){
    const t=team,r=e.results?.[t]||{},side=e.teams[t],result=outcome(r);
    const others=[...(e.attended||[]),...e.noShows,...Object.keys(e.absences||{})].filter(id=>!seat(e,id)&&(e.scores?.[t]?.[id]!=null||teams(e).length===1||e.registrations[id]===t));
    const data=[...new Set([...side.start,...side.sub,...Object.keys(e.scores?.[t]||{}),...others])].map(id=>{
      const p=people.get(id)||{name:e.names?.[id]||id},value=e.scores?.[t]?.[id],state=presence(e,id);
      return `<tr>${identity(p)}<td>${seat(e,id)?.lane==='sub'?'Substitute':seat(e,id)?'Starter':'—'}</td>
        <td>${edit?select('attendance',id,['Unconfirmed','Attended','No-show','Withdrew'].map(v=>opt(v,v,state)).join(''),'Attendance'):state}</td>
        <td>${edit?num('score',value,id):fmt(value)}</td></tr>`;
    }).join('');
    const enemies=(r.enemies||[]).map(o=>esc(o?.name||o?.tag||(typeof o==='string'?o:''))).filter(Boolean).join(' · ');
    return `<div class="bt-score">
      <div><small>NvSP</small>${edit?num('points',r.points):'<strong>'+fmt(r.points)+'</strong>'}</div>
      <div><small>VS</small><b id="bt-outcome">${outcomes[result]||'—'}</b></div>
      <div><small>${enemies?'<span translate="no">'+enemies+'</span>':'Opponent'}</small>${edit?num('enemyPoints',r.enemyPoints):'<strong>'+fmt(r.enemyPoints)+'</strong>'}</div></div>`+
      table(['Player','Role','Attendance','Score'],data);
  }
  function map(){
    const locations=buildings[e.mode],m=e.maps?.[team]||{},side=e.teams[team];
    const ids=[...side.start,...side.sub],getName=id=>people.get(id)?.name||e.names?.[id]||id;
    const tiles=Object.entries(locations).map(([key,label])=>{
      const assigned=ids.filter(id=>m.places?.[id]===key);
      return button('place',`<b>${assigned.length}</b><span>${label}</span><small translate="no">${assigned.slice(0,2).map(id=>esc(getName(id))).join(' · ')}</small>`,`data-loc="${key}" aria-pressed="${key===focusLocation}"`);
    });
    const list=ids.filter(id=>!focusLocation||m.places?.[id]===focusLocation).map(id=>`<tr><td><strong translate="no">${esc(getName(id))}</strong></td>
      <td>${select('location',id,choices({'':'Unassigned',...locations},m.places?.[id]),'Map planner',!edit)}</td>
      <td>${select('role',id,choices({'':'—',...roles},m.roles?.[id]),'Role',!edit)}</td></tr>`).join('');
    return `<div class="bt-map">${tiles.join('')}</div><p>Select a location to filter players. Select it again to show everyone.</p>`+table(['Player','Map planner','Role'],list);
  }
  function body(){
    const host=node('body'),before=host.querySelector('.bt-table');
    const offset=before?.scrollTop||0,left=before?.scrollLeft||0;
    host.innerHTML=({lineup,map,results,stats:analytics})[tab]();
    const after=host.querySelector('.bt-table');if(after){after.scrollTop=offset;after.scrollLeft=left;}
  }

  function read(){
    const scoring=tab==='results';
    const pool=(scoring?rows.filter(p=>seat(e,p.id)?.team===team):current()).map(p=>({...p,key:p.id})).sort((a,b)=>a.name.localeCompare(b.name));
    modal.innerHTML=`<div class="bt-form"><div class="bt-row"><h3>Read screenshots</h3>${button('close','Cancel')}</div>
      <p>${scoring?'Review scores before applying. Attendance stays unchanged.':'Review registrations before applying. Seats stay unchanged.'}</p>
      <input type="file" multiple accept="image/*" aria-label="Read screenshots">
      <textarea aria-label="Player name" placeholder="${scoring?'Player name + score':'Player name'}" rows="4"></textarea>
      ${button('check','Review')}<p role="status"></p><div id="bt-review"></div></div>`;
    const status=modal.querySelector('[role=status]'),files=modal.querySelector('input'),paste=modal.querySelector('textarea'),host=node('review');
    let working=false;
    async function review(){
      if(working)return;
      working=true;host.replaceChildren();status.textContent='Loading…';
      files.disabled=true;paste.disabled=true;
      try{
        const {matchRegistrationName}=await import('./storm-registration-core.js?v=registration-20261014');
        const selected=[...files.files];
        if(selected.length>12)throw Error();
        let data=[];
        if(scoring){
          let text=paste.value;
          if(selected.length){
            const mod=await import('https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.esm.min.js');
            const worker=await (mod.default??mod).createWorker(['eng','vie','kor']);
            try{for(const file of selected){if(!host.isConnected||!modal.open)return;text+='\n'+(await worker.recognize(file)).data.text;}}
            finally{await worker.terminate();}
          }
          data=scoreLines(text);
        }else{
          data=paste.value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean).map(name=>({name}));
          if(selected.length){
            const {readRegistrationMedia}=await import('./storm-registration-media.js?v=registration-20261014');
            const found=await readRegistrationMedia(selected,pool);
            for(const url of found.previews.values())URL.revokeObjectURL(url);
            data.push(...found.rows);
          }
        }
        if(!modal.open||!host.isConnected)return;
        if(!data.length||data.length>200)throw Error();
        status.textContent='';
        const lines=data.map((r,i)=>{
          const match=matchRegistrationName(r.name,pool);
          const picker=select('match',i,opt('','Skip',match)+pool.map(p=>opt(p.id,p.name,match,true)).join(''),'Player');
          const pref=teams(e).includes(r.team)?r.team:e.registrations[match]||'';
          return `<tr><td translate="no">${esc(r.name)}</td><td>${picker}</td><td>${scoring?num('read-score',r.points,i):select('pref',i,opt('','Either',pref)+teams(e).map(t=>opt(t,t,pref)).join(''),'Team')}</td></tr>`;
        });
        host.innerHTML=table(['Player name','Player',scoring?'Score':'Team'],lines.join(''))+button('apply','Apply','class="primary"');
      }catch{status.textContent='No results';}
      finally{paste.disabled=false;files.disabled=false;working=false;}
    }
    paste.oninput=()=>host.replaceChildren();
    files.onchange=review;
    modal.querySelector('[data-act=check]').onclick=review;
    host.onclick=ev=>{
      if(!ev.target.closest('[data-act=apply]'))return;
      const matched=new Map();
      for(const row of host.querySelectorAll('tbody tr')){
        const [target,value]=row.querySelectorAll('select,input');
        if(!target.value)continue;
        if(matched.has(target.value)||!value.validity.valid||(scoring&&!value.value)){
          status.textContent='Check duplicates and scores.';return;
        }
        matched.set(target.value,value.value);
      }
      if(!matched.size){status.textContent='No results';return;}
      for(const [id,value] of matched){
        if(scoring){e.scores??={};(e.scores[team]??={})[id]=Number(value);}
        else e.registrations[id]=value||null;
      }
      modal.close();touch();paint();
    };
    modal.showModal();
  }
  function download(){
    const a=document.createElement('a');
    const copy=structuredClone(e);
    copy.names=Object.fromEntries(eventPlayers(e).map(id=>[id,people.get(id)?.name||id]));
    a.href=URL.createObjectURL(new Blob([JSON.stringify(copy,null,2)],{type:'application/json'}));
    a.download='NvSP-'+e.mode+'-'+e.date+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  root.addEventListener('click',ev=>{
    const b=ev.target.closest('button[data-act]');
    if(!b||busy)return;
    const d=b.dataset;
    switch(d.act){
      case 'beta':openArea('pvp');break;
      case 'new':create();break;
      case 'close':modal.close();break;
      case 'refresh':load();break;
      case 'open':if(clean())open(records[d.index]);break;
      case 'edit':edit=true;paint();break;
      case 'cancel':if(clean())open(record||records[0]);break;
      case 'save':save();break;
      case 'exclude':e.excluded=!e.excluded;touch();paint();break;
      case 'tab':tab=d.tab;query='';filter='';focusLocation='';paint();break;
      case 'team':team=d.team;focusLocation='';paint();break;
      case 'fill':autoDraft(e,rows);touch();paint();break;
      case 'place':focusLocation=focusLocation===d.loc?'':d.loc;body();break;
      case 'download':download();break;
      case 'read':read();break;
    }
  });
  content.addEventListener('input',ev=>{
    const el=ev.target,{field,id}=el.dataset;
    if(!edit||busy||!['score','points','enemyPoints'].includes(field))return;
    touch();
    if(!el.validity.valid){el.reportValidity();return;}
    const n=el.value===''?null:Number(el.value);
    if(field==='score'){
      e.scores??={};const scores=e.scores[team]??={};
      if(n==null)delete scores[id];else scores[id]=n;
    }else{
      e.results??={};const r=e.results[team]??={};
      r[field]=n;delete r.outcome;r.outcome=outcome(r)||null;
      node('outcome').textContent=outcomes[r.outcome]||'—';
    }
  });
  content.addEventListener('change',ev=>{
    const el=ev.target,{field,id}=el.dataset,v=el.value;
    if(busy)return;
    if(edit&&(field==='date'||field==='time')){
      if(!el.validity.valid){el.reportValidity();return;}
      if(field==='date')e.date=v;else e.times[id]=v;
      calculate();touch();paint();content.querySelector('.bt-timing').open=true;return;
    }
    if(el.tagName!=='SELECT')return;
    if(field==='filter'){filter=v;body();return;}
    if(field==='mode'){modeFilter=v;paint();return;}
    if(!edit)return;
    if(field==='stage'){e.status=v;touch();return;}
    if(field==='signup'){
      if(v)e.registrations[id]=v==='any'?null:v;
      else if(!changeSeat(e,id,'')){note('Clear attendance and scores before moving this player.',true);body();return;}
      else delete e.registrations[id];
    }else if(field==='seat'){
      if(seat(e,id)&&v.split('-')[0]!==seat(e,id).team&&(presence(e,id)!=='Unconfirmed'||e.scores?.[seat(e,id).team]?.[id]!=null)){
        note('Clear attendance and scores before moving this player.',true);body();return;
      }
      if((v&&rows.find(p=>p.id===id)?.stats.ban)||!changeSeat(e,id,v)){note('Check team capacity and suspensions.',true);body();return;}
    }else if(field==='attendance')setPresence(e,id,v);
    else if(field==='role'||field==='location'){
      e.maps??={};const m=e.maps[team]??={};
      if(field==='location')assignLocation(m,id,v);
      else{m.roles??={};if(v)m.roles[id]=v;else delete m.roles[id];}
    }else return;
    e.out=Object.keys(e.registrations).filter(uid=>!seat(e,uid));
    touch();
    const scroll=node('body').querySelector('.bt-table')?.scrollTop;
    paint();
    if(scroll)node('body').querySelector('.bt-table').scrollTop=scroll;
  });
  window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue='';}});
  window.addEventListener('nova-roster-imported',()=>{if(!busy&&!dirty)load();});
  load();
}
