import {loadCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {rosterIdentity} from './roster-photo.mjs?v=2';
import {rankedRatings,weeklyChange,showRatingGuide} from './roster-avr.mjs?v=loyalty-1';
import {componentLabel,componentRows,comparison} from './player-ranking.mjs?v=4';

const periods={overall:'Overall',recent:'Recent',lifetime:'Lifetime'};
const normalize=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
export function standings(members,records){
  const ratings=rankedRatings(records);
  return members.map(({key,name,avatarUrl,alliance,server})=>{
    const rating=ratings.get(String(key));
    return {member:{key,name,avatarUrl,alliance,server},rating,delta:rating?weeklyChange(rating):null};
  });
}
export function summary(rows){
  const rated=rows.filter(r=>r.rating);
  return {rated:rated.length,average:rated.length?rated.reduce((sum,r)=>sum+r.rating.overall,0)/rated.length:null,
    up:rated.filter(r=>r.delta>0).length,down:rated.filter(r=>r.delta<0).length,
    compared:rated.filter(r=>r.delta!==null).length};
}
export function selectStandings(rows,query,order,filter){
  const q=normalize(query),byChange=order==='gain'||order==='loss';
  return rows.filter(({member,rating,delta})=>normalize(member.name).includes(q)&&
    (filter==='all'||(filter==='up'&&delta>0)||(filter==='down'&&delta<0)||
     (filter==='new'&&rating?.weeks<3)||(filter==='unrated'&&!rating)))
    .sort((a,b)=>{
      const value=r=>byChange?(r.delta===null?-Infinity:r.delta*(order==='loss'?-1:1)):r.rating?.[order]??-Infinity;
      return value(b)-value(a)||(b.rating?.overall??-1)-(a.rating?.overall??-1)||
        String(a.member.name).localeCompare(String(b.member.name));
    });
}
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(text,run,cls){
  const n=el('button',text,cls);n.type='button';n.onclick=run;return n;
}
function select(label,options){
  const n=el('select');n.setAttribute('aria-label',label);
  for(const [key,text] of Object.entries(options)){
    const option=el('option',text);option.value=key;n.append(option);
  }
  return n;
}
function identity(member){
  const n=rosterIdentity(member);n.setAttribute('translate','no');return n;
}
function fmt(value,precision=1){
  return Number.isFinite(value)?value.toLocaleString(document.documentElement.lang||'en',
    {minimumFractionDigits:precision,maximumFractionDigits:precision}):'—';
}
function movement(delta,digits=1){
  const n=el('span',delta==null?'—':(delta>0?'↑ ':delta<0?'↓ ':'')+fmt(Math.abs(delta),digits),'av-move');
  n.dir='ltr';n.dataset.trend=delta>0?'up':delta<0?'down':'flat';
  if(delta==null)n.title='No previous week';
  return n;
}
function renderParts(body,current,prior){
  const table=el('table'),head=el('thead'),heading=el('tr'),lines=el('tbody');
  for(const label of ['Points breakdown','Recent','Lifetime']){
    const th=el('th',label);th.scope='col';heading.append(th);
  }
  head.append(heading);
  for(const {key,cells} of componentRows(current,prior)){
    const tr=el('tr'),label=el('th',componentLabel(key,current));label.scope='row';tr.append(label);
    for(const {points,change} of cells){
      const cell=el('td'),number=el('bdi',fmt(points,2));number.dir='ltr';
      cell.append(number);
      if(change)cell.append(movement(change,2));
      tr.append(cell);
    }
    lines.append(tr);
  }
  table.append(head,lines);body.replaceChildren(table);
  if(prior?.parts)body.append(el('small','Arrows compare points with the previous week.'));
}
export function setupRankings({call,openPlayer}){
  const root=document.querySelector('[data-section="rankings"]');
  let session;
  function close(){
    session?.observer.disconnect();session=null;root.replaceChildren();
  }
  function open(){
    close();
    const panel=el('div',null,'av-board'),head=el('div',null,'av-header'),title=el('div');
    const tools=el('div',null,'av-tools'),stats=el('div',null,'av-stats'),content=el('div',null,'av-content');
    const list=el('div',null,'av-list'),side=el('aside',null,'av-detail'),column=el('div',null,'av-column');
    const search=el('input'),order=select('Rank by',{...periods,gain:'Biggest gains',loss:'Biggest drops'});
    const filter=select('Filter rankings',{all:'All players',up:'Improving',down:'Declining',new:'Under three weeks',unrated:'Unrated'});
    const refresh=button('Refresh',()=>load(true));
    const status=el('div',null,'av-status');status.setAttribute('role','status');
    title.append(el('small','NvSP · R4 / R5'),el('h2','AVR Rankings'));
    head.append(title,button('How AVR works',showRatingGuide),refresh);
    search.type='search';search.placeholder='Find an NvSP player';search.autocomplete='off';search.setAttribute('aria-label',search.placeholder);
    tools.append(search,order,filter);
    column.append(tools,list,el('small','* Fewer than three recorded weeks. Weekly change is for overall AVR.'));
    const prompt=el('div','Select a player to see how their AVR is calculated.','av-placeholder');
    content.append(column,side,prompt);panel.append(head,stats,status,content);root.append(panel);
    let rows=[],recentWeight,totals,chosen,anchor,request=0,detailRequest=0,compact=panel.clientWidth<900;
    const active=()=>session?.panel===panel&&!root.hidden;
    const observer=new ResizeObserver(()=>{
      if(!active()||compact===(panel.clientWidth<900))return;
      compact=!compact;placeDetail();
    });
    function placeDetail(){
      if(compact&&anchor)anchor.after(side);else if(side.parentElement!==content)content.append(side);
      if(anchor)anchor.setAttribute('aria-expanded','true');
    }
    function denied(){close();root.append(el('p','Access denied'));}
    function drawStats(){
      stats.replaceChildren();
      for(const control of [order,filter]){
        for(const option of control.options){
          if(['gain','loss','up','down'].includes(option.value))option.disabled=!totals.compared;
        }
        if(control.selectedOptions[0]?.disabled)control.selectedIndex=0;
      }
      const counts=[['Rated players',totals.rated+' / '+rows.length],['Average AVR',fmt(totals.average)],
        ['Improving',totals.compared?'↑ '+totals.up:'—'],['Declining',totals.compared?'↓ '+totals.down:'—']];
      for(const [label,value] of counts){
        const box=el('div'),number=el('strong',value);number.dir='ltr';box.append(el('small',label),number);stats.append(box);
      }
      status.replaceChildren();
      if(totals.rated&&!totals.compared)status.append(el('small','Weekly changes appear after the first Monday snapshot.'));
    }
    function clearDetail(){
      ++detailRequest;
      if(anchor)anchor.setAttribute('aria-expanded','false');
      chosen=null;anchor=null;side.hidden=true;side.replaceChildren();prompt.hidden=false;
    }
    async function inspect(row,target){
      clearDetail();
      const version=detailRequest,{member,rating}=row;
      chosen=row;anchor=target;placeDetail();side.hidden=false;prompt.hidden=true;
      const bar=el('div',null,'av-person');
      const dismiss=button('×',()=>{target.focus();clearDetail();});
      dismiss.setAttribute('aria-label','Close');bar.append(identity(member),dismiss);
      const body=el('div',null,'av-parts');body.setAttribute('aria-live','polite');
      side.append(bar);
      if(rating){
        const metrics=el('div',null,'av-metrics');
        for(const [field,label] of Object.entries(periods)){
          const box=el('div');box.append(el('small',label),el('strong',fmt(rating[field])),el('bdi','#'+rating.places[field]));metrics.append(box);
        }
        const compare=el('div',null,'av-compare');
        const difference=Math.round((rating.overall-totals.average)*10)/10;
        compare.append(el('span','Vs. alliance average'),el('bdi',(difference>0?'+':'')+fmt(difference)));
        const split=el('small');
        split.append(el('span','Recent'),' '+recentWeight+'% · ',el('span','Lifetime'),' '+(100-recentWeight)+'%');
        side.append(metrics,compare,split);
        if(rating.weeks<3)side.append(el('small','Fewer than three recorded weeks.'));
      }
      side.append(body,button('Open weekly history',()=>openPlayer(member),'av-history'));
      if(!rating){body.append(el('p','No rating recorded yet.'));return;}
      body.textContent='Loading…';
      try{
        const data=await call({action:'player-search',operation:'avr-history',playerKey:member.key,includeRanking:true});
        if(!active()||version!==detailRequest)return;
        if(data?.allowed===false){denied();return;}
        const current=data?.timeline?.[0];
        if(!data?.allowed||!current?.parts||current.through!==data.today)throw Error();
        if(Object.keys(periods).some(k=>current[k]!==rating[k])){
          body.replaceChildren(el('p','Scores have changed. Refresh the rankings.'),button('Refresh',()=>load(true)));return;
        }
        renderParts(body,current,comparison(data.timeline,0));
      }catch{
        if(active()&&version===detailRequest)body.replaceChildren(el('p','Unable to load the breakdown.'),button('Try Again',()=>inspect(row,target)));
      }
    }
    function draw(auto=false){
      const key=chosen?.member.key;
      const selected=Object.hasOwn(periods,order.value)?order.value:'overall';
      const visible=selectStandings(rows,search.value,order.value,filter.value);
      const keep=chosen&&visible.includes(chosen);
      if(!keep)clearDetail();
      list.replaceChildren();list.scrollTop=0;
      if(!visible.length){list.append(el('p','No matching players.'));return;}
      const labels=el('div',null,'av-row av-labels');
      for(const label of ['#','Player','Overall','Recent','Lifetime','Week'])labels.append(el('span',label));
      list.append(labels);
      let next;
      for(const row of visible){
        const {member,rating,delta}=row;
        const line=button(null,()=>chosen===row?clearDetail():inspect(row,line),'av-row');
        line.setAttribute('aria-expanded','false');line.setAttribute('aria-controls','av-active-detail');
        const rank=rating?.places[selected],place=el('bdi',rank??'—','av-place');
        line.append(place,identity(member));
        for(const k of Object.keys(periods)){
          const cell=el('span',null,'av-number');
          cell.append(el('small',periods[k]),el('bdi',fmt(rating?.[k])+(rating?.weeks<3&&k===selected?'*':'')));
          if(k===selected)cell.classList.add('av-primary');
          line.append(cell);
        }
        line.append(movement(delta));list.append(line);
        if(member.key===key||(!next&&auto&&!compact&&rating))next=[row,line];
      }
      if(keep){anchor=next[1];placeDetail();}
      else if(next)void inspect(...next);
    }
    async function load(force=false){
      const version=++request;
      ++detailRequest;refresh.disabled=true;status.textContent='Loading…';stats.hidden=content.hidden=true;
      try{
        const [data,members]=await Promise.all([
          call({action:'player-search',operation:'roster-avr',alliance:'NvSP',server:'1616'}),
          loadCurrentRoster(call,{force})
        ]);
        if(!active()||version!==request)return;
        if(data?.allowed===false){denied();return;}
        if(!data?.allowed||!data.ratings)throw Error();
        const keys=new Set(members.map(m=>String(m.key)));
        if(Object.keys(data.ratings).some(k=>!keys.has(k))){
          if(!force)return load(true);
          throw Error();
        }
        recentWeight=data.recentWeight??65;
        rows=standings(members,data.ratings);totals=summary(rows);
        stats.hidden=content.hidden=false;drawStats();draw(true);
      }catch{
        if(active()&&version===request)status.replaceChildren(el('p','Could not load rankings.'),button('Try Again',()=>load(true)));
      }finally{if(version===request)refresh.disabled=false;}
    }
    side.id='av-active-detail';side.hidden=true;
    search.oninput=()=>draw();order.onchange=filter.onchange=()=>draw();
    session={panel,observer,load};observer.observe(panel);void load();
  }
  window.addEventListener('nova-rankings-open',open);
  window.addEventListener('nova-rankings-close',close);
  window.addEventListener('nova-penalty-updated',()=>session?.load(true));
}
