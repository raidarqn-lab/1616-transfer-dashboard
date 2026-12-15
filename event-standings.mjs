// Immutable event snapshots. Never used for attendance, rotations, ratings or awards.
export const sections = [
 ['schedule','Event schedule'], ['mg',"Marshall's Guard (MG)"], ['siege','Zombie Siege'], ['street','Street Rush'], ['desert','Desert Storm'],
 ['canyon','Canyon Storm'], ['meteorite','Meteorite'], ['boss','Code Boss']
];
const norm = s => String(s ?? '').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
// day: one server day; from: first server day of a period (YYYY-MM-DD).
export function selectRows(reports, profiles, {kind, date='', query='', own=false, code='', day='', from=''}) {
 const q=norm(query);
 return reports.filter(r=>r.kind===kind && (!date || r.day+' '+r.time===date) && (!code || String(r.meta.code)===code)
   && (!day || r.day===day) && (!from || r.day>=from))
  .flatMap(report=>report.rows.filter(p=>!own || p.tag==='NvSP')
   .map(p=>({p,report,profile:profiles[p.uid]})))
  .filter(({p,profile})=>!q || norm([p.uid,p.name,p.tag,profile?.name].join(' ')).includes(q))
  .sort((a,b)=>b.report.day.localeCompare(a.report.day) || b.report.time.localeCompare(a.report.time) ||
     (a.p.rank??0)-(b.p.rank??0) || (b.p.score??0)-(a.p.score??0) || a.p.name.localeCompare(b.p.name));
}

// First server day (UTC-2) of the last n days, today included.
export function periodStart(days,now=Date.now()){
 const d=new Date(now-2*3600e3);d.setUTCHours(0,0,0,0);d.setUTCDate(d.getUTCDate()-(Number(days)-1));
 return d.toISOString().slice(0,10);
}
export function mountStandings(root,category,data,ui,filter,onChange=()=>{}) {
 const {el,grid,fmt,stats,button,identity,openPlayer}=ui;
 const {reports,profiles={}}=data;
 const personal=category==='boss';
 const storm=category==='desert'||category==='canyon';
 const title=sections.find(([key])=>key===category)[1];
 const card=el('section',null,'hub-card siege-report event-history standings-card');
 const header=el('div',null,'standings-title');
 const art=el('img',null,'event-art');art.alt='';art.decoding='async';art.onerror=()=>art.remove();
 const slug={street:'street-rush',desert:'desert-storm',canyon:'canyon-storm',meteorite:'meteorite',boss:'code-boss'};
 art.src='./event-art/'+slug[category]+'-small.webp';
 header.append(art,el('h2',title),el('small','Leadership only'));
 const filters=el('div',null,'siege-filters'), output=el('div');
 card.append(header,filters,output);
 root.replaceChildren(card);
 const choose=(label,options)=>{
  const field=el('select');field.setAttribute('aria-label',label);
  for(const [value,caption] of options)field.add(new Option(caption,value));
  field.onchange=show;
  return field;
 };
 const scope=choose('View',category==='street' ? [['street','Alliance'],['server','Server top 100']] :
   category==='desert' ? [['desert','Results'],['roster','Pre-event roster']] : [[category,title]]);
 if(scope.options.length>1)filters.append(scope);
 const dates=choose('Event date',[]);
 const query=el('input');query.type='search';query.placeholder='Find a player';query.setAttribute('aria-label','Find a player');
 query.oninput=show;
 const code=choose('Code Boss',[['','All codes'],['39','39'],['64','64'],['87','87']]);
 const day=choose('Report day',[]);
 const period=choose('Period',[['','All time'],['7','Last 7 days'],['14','Last 14 days'],['30','Last 30 days'],['90','Last 3 months']]);
 function fillDays(){
  const keep=day.value;
  const days=[...new Set(reports.filter(r=>r.kind==='boss'&&(!code.value||String(r.meta.code)===code.value)).map(r=>r.day))].sort().reverse();
  day.replaceChildren(new Option('All days',''),...days.map(d=>{const o=new Option(d,d);o.translate=false;return o;}));
  day.value=days.includes(keep)?keep:'';
  period.disabled=!!day.value;
 }
 code.onchange=()=>{fillDays();show();};
 day.onchange=()=>{period.disabled=!!day.value;show();};
 if(category==='boss')filters.append(code,day,period);
 if(filter){
  if(personal)code.value=filter;
  else scope.value=filter;
 }
 const own=choose('Alliance',[['own','NvSP'],['all','All alliances']]);
 if(category==='canyon')filters.append(own);
 const reset=button('Clear Filters',()=>{query.value='';own.value='own';code.value='';day.value='';period.value='';initial();});
 if(!personal)filters.append(dates,query);
 filters.append(reset);
 function initial(){
  if(personal)fillDays();
  dates.replaceChildren();
  const options=reports.filter(x=>x.kind===scope.value);
  for(const item of options) {
   const suffix=item.meta.alliances?.map(a=>a.tag).join(' / ');
   const opt=new Option(item.day+' · '+item.time+(suffix?' · '+suffix:''),item.day+' '+item.time);
   opt.translate=false;dates.add(opt);
  }
  dates.add(new Option('All events',''));
  if(personal)dates.value='';
  show();
 }
 scope.onchange=initial;
 function player({p,profile}){
  const name=profile?.name||p.name;
  const who=profile?.key && openPlayer ? button(name,()=>openPlayer({key:profile.key,name})) : identity(name);
  who.translate=false;who.title=p.uid;
  if(name!==p.name)who.append(el('small',p.name));
  return who;
 }
 function show(){
  const kind=scope.value, roster=kind==='roster', street=kind==='street'||kind==='server', canyon=kind==='canyon';
  const selected=personal?code.value:kind!==category?kind:'';
  onChange(selected?category+'-'+selected:category);
  const allDates=!dates.value;
  const rows=selectRows(reports,profiles,{kind,date:dates.value,query:query.value,
    own:canyon && own.value==='own',code:category==='boss'?code.value:'',
    day:personal?day.value:'',from:personal&&!day.value&&period.value?periodStart(period.value):''});
  const current=reports.find(r=>r.kind===kind&&r.day+' '+r.time===dates.value);
  output.replaceChildren();
  const note=personal ? 'Personal mails and tool rankings (NvSP players). These do not affect alliance scoring.' :
    roster ? 'Selection only. This roster does not confirm attendance.' :
    kind==='meteorite' ? 'Only the players listed in the report are shown.' :
    canyon ? 'Player scores include battle, tactics and cooperation. Match totals cover both sides.' :
    'Dates use server mail time.';
  output.append(el('p',note,'standings-note'));
  if(!rows.length){output.append(el('p','No matching entries.'));return;}
  const max=Math.max(0,...rows.map(x=>x.p.score||0));
  const ranks=rows.map(x=>x.p.rank).filter(Number.isFinite);
  const items=[['Reports',fmt(new Set(rows.map(r=>r.report)).size)],['Players',fmt(new Set(rows.map(x=>x.p.uid)).size)]];
  if(ranks.length)items.push(['Best rank','#'+fmt(Math.min(...ranks))]);
  if(!roster)items.push([street?'Best distance':category==='boss'?'Damage':'Best score',fmt(max)+(street?' m':'')]);
  if(current && storm && !roster){
   items.push(['Results',current.meta.won?'Win':'Loss'],['Score',fmt(current.meta.home)+' / '+fmt(current.meta.away)]);
  }
  if(current && category==='meteorite')items.push(['Alliance',fmt(current.meta.total)+' · #'+current.meta.rank]);
  if(current && roster)items.push(['Event date',current.meta.match]);
  output.append(stats(items));
  if(current?.meta.awards?.length){
   const details=el('details');
   details.append(el('summary','MVP'));
   const categories={killScoreMvp:'Kills',collectScoreMvp:'Gathering',occupyScoreMvp:'Occupation',brokeScoreMvp:'Destruction'};
   details.append(grid(['MVP','Player','Alliance','Score'],current.meta.awards.map(a=>
    [categories[a.category]||a.category,identity(a.name),identity(a.tag),fmt(a.score)])));
   output.append(details);
  }
  const headers=[...(allDates?['Event date']:[]),...(category==='boss'?['Code Boss']:[]),
    ...(ranks.length?['Rank']:[]),'Player',...(kind==='server'||canyon?['Alliance']:[]),
    ...(roster?['Level','Power','Army power','State code']:canyon?['Battle','Tactics','Cooperation']:[]),
    ...(kind==='meteorite'?['MVP']:[]),...(roster?[]:[street?'Distance':category==='boss'?'Damage':'Score'])];
  const entries=rows.map(row=>{
   const {p,report}=row;
   const values=[];
   if(allDates)values.push(identity(report.meta.week||report.day+(storm&&!roster?' · '+report.time:'')));
   if(category==='boss')values.push(String(report.meta.code));
   if(ranks.length)values.push('#'+fmt(p.rank));
   values.push(player(row));
   if(kind==='server'||canyon)values.push(identity(p.tag));
   if(roster)values.push(fmt(p.level),fmt(p.power),fmt(p.army),String(p.state));
   if(canyon)values.push(fmt(p.battle),fmt(p.tactics),fmt(p.cooperation));
   if(kind==='meteorite')values.push(p.mvp?'MVP':'—');
   if(!roster){
    const cell=el('div',null,'standings-measure');
    const track=el('span'),bar=el('i');
    bar.style.width=(max?100*p.score/max:0)+'%';track.append(bar);
    cell.append(track,identity(fmt(p.score)+(street?' m':'')));
    values.push(cell);
   }
   return values;
  });
  output.append(grid(headers,entries));
 }
 initial();
}
