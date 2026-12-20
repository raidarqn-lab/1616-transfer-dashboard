import {node as el,literal,action,bar,heading,icon,finder,switcher} from './hub-reports.mjs?v=1';
import {eventHistory} from './report-events.mjs?v=1';
import {rosterPhotoUrl,playerImage} from './roster-photo.mjs?v=2';

// Each glyph is drawn in a 24-unit field. Award IDs stay stable across locales.
export const stars=[
 ['rush','Rush Master','Longest distance in Street Rush last week.','m','M5 22V3m0 1q4-3 8 0t8 0v10q-4 3-8 0t-8 0M9 3v10m4-9v10m4-9v10M5 9q4-3 8 0t8 0'],
 ['duel','Alliance Champion','Highest rank in the weekly Alliance Duel.','#','M5 3h5v8l2 2 2-2V3h5v10l-7 8-7-8ZM5 7H2m17 0h3M9 17l-4 4m10-4 4 4'],
 ['arena','Storm Arena Victor','Best Storm Arena rank this week.','#','M14 2 5 13h6l-1 9 9-12h-6ZM8 4a9 9 0 0 0-4 13m12 3a9 9 0 0 0 4-13'],
 ['desert','Star of Desert Storm','Most points on the Desert Storm battlefield.','Points','M12 2l2 4 4.5.6-3.3 3.2.8 4.5-4-2.2-4 2.2.8-4.5-3.3-3.2L10 6ZM2 19q5-4 10-1t10-2M4 22h16'],
 ['crusher','Soldier Crusher','Most enemy units defeated this week.','Units','M4 13V9a8 7 0 0 1 16 0v4l-6-2v9l-2 2-2-2v-9ZM4 16l3 3m13-3-3 3M12 2v5'],
 ['healer','Divine Healer','Most units healed this week.','Units','M12 21 3 12C-2 4 7 0 12 6c5-6 14-2 9 6ZM12 9v7m-3.5-3.5h7'],
 ['destroyer','Great Destroyer','Most durability damage dealt this week.','Damage','M3 21V5h4v4h3V5h4v4h3V5h4v16ZM14 9l-4 5 4 1-4 6M3 14h4m10 1h4'],
 ['grind','Grind King','Most stamina spent this week.','Stamina','M7 5h10v16H7zM10 2h4M5 10H2m3 4H1m18-4h3m-3 4h4M13 8l-3 5h4l-3 5'],
 ['exercise','Alliance Exercise MVP','Most damage dealt in Alliance Exercise.','Damage','M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 9-9m-5 5V4l3-3v4h4l-3 3z'],
 ['assist','Trial Assist King','Most assists helping allies complete the General’s Trial.','Assists','M2 7l4-3 5 3-4 4 2 2 5-4 7 7-5 5h-5l-9-9ZM11 7l3-2 4 1 4 4-3 4m-6 3 3 3m0-5 2 2'],
 ['sponsor','Alliance Sponsor','Most alliance donation points recorded by the ceremony.','Points','M3 7a9 4 0 1 0 18 0A9 4 0 1 0 3 7ZM3 7v10a9 4 0 0 0 18 0V7M3 12a9 4 0 0 0 18 0M8 11v9m8-9v9'],
 ['fire','Firefighting Leader','Most times helping allies put out fires.','Fires','M11 2c2 5-4 7-4 10L5 9c-6 15 20 18 15 1l-2 3c0-4-3-9-7-11ZM12 13c-7 10 7 10 0 0Z'],
 ['shining','Shining Star','Largest increase in enemy units defeated compared with last week.','Increase','M14 2l2.4 5.6L22 10l-5.6 2.4L14 18l-2.4-5.6L6 10l5.6-2.4ZM2 16l3-3m-1 8 5-5m0 6 2-2'],
 ['mvp','MVP','Most performance points in the Alliance Star Ceremony.','Performance points','M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v4m-5 2h10M10 8l1.5 1.5L15 6']
];
const t=s=>window.NovaHubI18n?.t(s)||s;
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const read=(call,args)=>call({action:'hub-content-list',kind:'nvsp-stars',...args});
function medal(path){
 const node=el('span',null,'as-medal'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');
 const shape=document.createElementNS(svg.namespaceURI,'path');shape.setAttribute('d',path);
 svg.append(shape);node.append(svg);node.setAttribute('aria-hidden','true');return node;
}
export function winners(rows){
 const wins=rows.filter(r=>r.slot===1),counts=new Map();
 for(const r of wins)counts.set(r.key,(counts.get(r.key)||0)+1);
 return [wins.length,counts.size,[...counts.values()].filter(n=>n>1).length];
}
export function playerStats(rows){
 const wins=rows.filter(r=>r.slot===1),counts=new Map();
 for(const r of wins)counts.set(r.award,(counts.get(r.award)||0)+1);
 const max=Math.max(0,...counts.values());
 return [wins.length,counts.get('mvp')||0,stars.filter(([id])=>counts.get(id)===max).map(a=>a[1])];
}
export function matches(category,rows,query,translate=s=>s){
 const q=normalize(query);
 return !q||[category[1],translate(category[1]),...rows.flatMap(r=>[r.name,r.current])].some(s=>s&&normalize(s).includes(q));
}
function eventText(event){
 let title='#'+event.event;
 if(event.week){
  const fmt=new Intl.DateTimeFormat(document.documentElement.lang||'en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
  const start=new Date(event.week+'T00:00Z'),end=new Date(+start+6*86400000);
  title+=' · '+fmt.formatRange(start,end);
 }
 return title;
}
function stats(labels,values){
 const bar=el('div',null,'as-stats');
 labels.forEach((label,i)=>{
  const item=el('div'),v=values[i],value=el('strong');
  if(Array.isArray(v)){
   if(!v.length)value.textContent='—';
   v.forEach((name,j)=>{if(j)value.append(' · ');value.append(el('span',name));});
  }else value.textContent=v;
  item.append(value,el('span',label));bar.append(item);
 });
 return bar;
}
function person(r,unit,openPlayer){
 const line=el('div',null,'as-person'),amount=el('span',null,'as-amount');
 if(openPlayer){
  const button=el('button',null,'as-name');button.type='button';
  if(r.slot===1){
   const pic=literal('span',Array.from(r.name)[0],'as-photo'),url=rosterPhotoUrl(r.avatarUrl);
   pic.setAttribute('aria-hidden','true');
   if(url.startsWith('data:')){const image=playerImage(url);image.onerror=()=>image.remove();pic.append(image);}
   button.append(pic);
  }
  button.append(literal('bdi',r.name));
  button.onclick=()=>openPlayer({key:r.key,name:r.current||r.name});
  line.append(button);
 }else line.append(el('span',r.slot===1?'Winner':'Also featured'));
 amount.append(literal('bdi',(unit==='#'?'#':r.award==='shining'?'+':'')+r.value.toLocaleString(document.documentElement.lang||'en')));
 if(unit!=='#')amount.append(' ',el('small',unit));
 line.append(amount);return line;
}
function card([id,name,description,unit,path],rows,openPlayer){
 const article=el('article',null,'as-card'),head=el('div',null,'as-head'),copy=el('div');
 article.dataset.award=id;
 copy.append(el('h3',name),el('p',description));head.append(medal(path),copy);article.append(head);
 article.append(person(rows[0],unit,openPlayer));
 if(rows.length>1){
  const details=el('details');details.append(el('summary','Also featured'));
  for(const r of rows.slice(1))details.append(person(r,unit,openPlayer));
  article.append(details);
 }
 return article;
}
function error(root,retry){
 const b=el('button','Try Again');b.type='button';b.onclick=retry;
 root.replaceChildren(el('p','Could not load awards.'),b);
}
// Count only ceremony winners. Player keys survive renames and identical
// display names. Keep the newest selected entry as the display identity.
export function winnerTotals(rows){
 const byPlayer=new Map();
 for(const row of rows){
  if(row.slot!==1)continue;
  if(!byPlayer.has(row.key))byPlayer.set(row.key,{player:row,wins:[],mvp:0});
  const total=byPlayer.get(row.key);
  total.wins.push(row);
  if(row.award==='mvp')total.mvp++;
 }
 return [...byPlayer.values()].sort((a,b)=>b.wins.length-a.wins.length||b.mvp-a.mvp||a.player.name.localeCompare(b.player.name));
}
const categories=[stars.at(-1),...stars.slice(0,-1)];
const awardFor=id=>stars.find(star=>star[0]===id);
function winnerTable(rows,query,openPlayer){
 const leaders=winnerTotals(rows),max=leaders[0]?.wins.length;
 const table=el('table',null,'report-table as-leaders'),head=table.createTHead().insertRow(),body=table.createTBody();
 for(const title of ['Player','Awards','MVP wins','Stars awarded']){
  const th=el('th',title);th.scope='col';head.append(th);
 }
 for(const {player,wins,mvp} of leaders){
  if(!wins.some(r=>matches(awardFor(r.award),[r],query,t)))continue;
  const row=body.insertRow(),name=row.insertCell(),titles=row.insertCell(),count=row.insertCell(),score=row.insertCell();
  const link=action(player.current||player.name,()=>openPlayer({key:player.key,name:player.current||player.name}),'report-link');
  link.translate=false;name.append(link);
  const history=el('details'),toggle=el('summary'),entries=el('div');
  toggle.append(el('span',awardFor(wins[0].award)[1]));
  if(wins.length>1)toggle.append(literal('small',' +'+(wins.length-1)));
  for(const r of wins){
   const entry=el('div');
   entry.append(literal('bdi','#'+r.event+' · '),el('span',awardFor(r.award)[1]));
   entries.append(entry);
  }
  history.append(toggle,entries);titles.append(history);
  count.append(literal('bdi',mvp));score.append(bar(wins.length,max),literal('strong',wins.length));
 }
 return body.children.length?table:el('p','No results','report-empty');
}
export function setupStars({call,openPlayer}){
 const root=document.querySelector('[data-section="stars"]'),wrap=el('div',null,'hub-report as-board');
 const control=el('div'),body=el('div');
 wrap.append(heading('stars','Alliance Performance','Alliance Stars',control),body);root.replaceChildren(wrap);
 let query='',award='',view='awards';
 const load=eventHistory({
  control,body,label:'Ceremony',read:event=>read(call,{event}),
  options:data=>data.events.map(item=>({...item,id:String(item.event)})),
  describe:item=>literal('span',eventText(item)),
  render(events){
   const all=events.flatMap(e=>e.rows),tools=el('div',null,'report-tools'),results=el('div',null,'as-results');
   const summary=stats(['Stars awarded','Winners','Multiple wins'],winners(all));
   ['stars','trophy','medal'].forEach((id,i)=>summary.children[i].prepend(icon(id)));
   const select=el('select');select.setAttribute('aria-label','Awards');
   for(const [id,name] of [['','All awards'],...categories]){
    const option=el('option',name);option.value=id;select.append(option);
   }
   select.value=award;select.onchange=()=>{award=select.value;draw();};
   const field=finder('Find a player or award',value=>{query=value;draw();});field.querySelector('input').value=query;
   const toggle=switcher([['awards','Awards','medal'],['winners','Winners','players']],view,next=>{view=next;draw();});
   tools.append(toggle,select,field);
   body.replaceChildren(summary,tools,results);
   function draw(){
    results.replaceChildren();
    const filtered=all.filter(r=>!award||r.award===award);
    const totals=winners(filtered);
    summary.querySelectorAll('strong').forEach((value,i)=>value.textContent=totals[i]);
    if(view==='winners'){
     results.append(winnerTable(filtered,query,openPlayer));return;
    }
    for(const event of events){
     const grid=el('div',null,'as-grid');
     for(const category of categories){
      if(award&&category[0]!==award)continue;
      const entries=event.rows.filter(r=>r.award===category[0]).sort((a,b)=>a.slot-b.slot);
      if(!entries.length||!matches(category,entries,query,t))continue;
      const item=card(category,entries,openPlayer);
      if(!matches(category,entries.slice(0,1),query,t))item.querySelector('details').open=true;
      grid.append(item);
     }
     if(!grid.children.length)continue;
     if(events.length>1)results.append(literal('h3',eventText(event),'as-date'));
     if(event.inferred)results.append(el('p','Week estimated from Alliance Duel standings.','report-note'));
     results.append(grid);
    }
    if(!results.children.length)results.append(el('p','No results','report-empty'));
   }
   draw();
  }
 });
 window.addEventListener('nova-stars-open',load);
}
export async function playerStars(root,call,playerKey){
 root.className='as-board as-history';root.replaceChildren(el('p','Loading…'));
 try{
  const data=await read(call,{playerKey});
  if(!root.isConnected)return;
  if(!data.allowed){root.replaceChildren(el('p','Leadership only'));return;}
  if(!data.results.length){root.replaceChildren(el('p','No results yet.'));return;}
  root.replaceChildren(stats(['Lifetime stars','MVP wins','Most won'],playerStats(data.results)));
  for(const event of data.events){
   const group=el('section',null,'as-week'),title=literal('h3',eventText(event));
   group.append(title);
   if(event.inferred)group.append(el('small','Week estimated from Alliance Duel standings.'));
   for(const r of data.results.filter(row=>row.event===event.event)){
    const category=stars.find(a=>a[0]===r.award);
    if(category)group.append(card(category,[r]));
   }
   root.append(group);
  }
 }catch{error(root,()=>playerStars(root,call,playerKey));}
}
