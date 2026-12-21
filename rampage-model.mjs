// Rank, scope and observation time always come from the same reading.
// Missing boss IDs, explicit zero and positive 64-bit IDs are distinct.
// Alliance roles and positions on a damage board have different names in the game.
export function rankLabel(i18n=globalThis.NovaHubI18n){
 return i18n&&i18n.language!=='en'?i18n.t('Leaderboard rank'):'Rank';
}
export const scopeId=s=>s.boss==null?'event':String(s.boss);
// Catalog 41200, activity_berserkboss_config → lw_world_monster.
// Times are scheduled spawns. A capture timestamp is not a spawn time.
const slots=[
 {time:'00:00',heroes:'Tank heroes'},
 {time:'06:00',heroes:'Aircraft heroes'},
 {time:'12:00',heroes:'Missile vehicle heroes'}
];
function lineup(key,season,label,bosses){
 return {key,season,label,encounters:bosses.map(([monster,name],i)=>({...slots[i],monster,name}))};
}
const onis=lineup('onis','S4','S4 off-season',[
 [2341001,'Oni Dōji'],[2342001,'Oni Samurai'],[2343001,'Oni Tengu']
]);
const plague=lineup('plague','S5','S5',[
 [2351001,'Plague Ringmaster'],[2352001,'Plague Ravager'],[2353001,'Plague Marauder']
]);
const families=[onis,plague];
function family(s){
 if(!scoped(s))return;
 return families.find(f=>f.encounters.some(b=>b.monster===s.monster));
}
export function encounterFor(s){
 return family(s)?.encounters.find(b=>b.monster===s.monster);
}
export function lineupFor(data){
 // The reader supplies the last confirmed lineup as of this observation,
 // including on days with only an aggregate board. Default to the S4 off-season.
 const seen=new Set((data?.snapshots||[]).map(family).filter(Boolean));
 if(seen.size===1)return [...seen][0];
 return data?.lineup==='plague'?plague:onis;
}
const scoped=s=>['player','alliance','detail'].includes(s?.period)&&/^[1-9][0-9]{0,18}$/.test(s.boss);
const describe=b=>b.name+' · '+b.heroes;
// First sighting sets an upper bound on spawn time. Keep every assignment
// consistent with that bound and the verified monsters. A later observation
// can still be of a boss that appeared earlier in the same server day.
function scheduled(data,id){
 const lineup=lineupFor(data).encounters;
 const groups=new Map();
 for(const s of data?.snapshots||[]){
  if(!scoped(s))continue;
  if(!groups.has(scopeId(s)))groups.set(scopeId(s),[]);
  groups.get(scopeId(s)).push(s);
 }
 if(!groups.has(id)||groups.size>lineup.length)return;
 const choices=[];
 for(const [key,group] of groups){
  const confirmed=new Set(group.map(s=>s.monster).filter(v=>v!=null));
  if(confirmed.size>1)return;
  const latest=Math.max(...group.map(s=>s.observed));
  const times=[...group,...(data.captures||[]).filter(s=>scoped(s)&&scopeId(s)===key&&s.observed<=latest)]
   .map(s=>s.observed).filter(t=>Number.isSafeInteger(t)&&t>0&&t<1e10&&new Date((t-7200)*1000).toISOString().slice(0,10)===data.day);
  if(!times.length)return;
  const first=timeST(Math.min(...times)).slice(0,5);
  choices.push([key,lineup.filter(b=>confirmed.size?confirmed.has(b.monster):b.time<=first)]);
 }
 const outcomes=new Set(),assigned=new Map();
 function visit(i){
  if(i===choices.length){outcomes.add(assigned.get(id));return;}
  const [key,options]=choices[i];
  for(const option of options){
   if([...assigned.values()].includes(option))continue;
   assigned.set(key,option);visit(i+1);assigned.delete(key);
  }
 }
 visit(0);
 if(outcomes.size===1)return [...outcomes][0];
}
export function rankingInfo(s,data){
 // In Damage Ranking the player's explicit zero scope is the overall
 // Individual Ranking. The unscoped alliance board is a separate report.
 if(s?.period==='player'&&s.boss==='0')return {label:'Individual Ranking'};
 if(s?.period==='alliance'&&s.boss==null)return {label:'Alliance Ranking'};
 if(s?.boss==null)return {label:'Event board'};
 const known=encounterFor(s);
 if(known)return {boss:known,label:describe(known)};
 if(scoped(s)&&s.monster==null&&data){
  const id=scopeId(s);
  const manual=lineupFor(data).encounters.find(b=>b.monster===data.bossLabels?.get(id));
  if(manual)return {boss:manual,label:describe(manual),source:'Manual',editable:true};
  const estimate=scheduled(data,id);
  if(estimate)return {boss:estimate,label:describe(estimate),source:'Estimated from schedule',editable:true};
 }
 const time=Number.isSafeInteger(s.observed)&&s.observed>0&&s.observed<1e10?timeST(s.observed):'';
 return {label:['Unidentified boss',time].filter(Boolean).join(' · '),editable:scoped(s)&&s.monster==null};
}
export function boardIds(data,period){
 const ids=new Set();
 for(const s of [...(data?.snapshots||[]),...(data?.captures||[])]){
  if(s.period===period)ids.add(scopeId(s));
 }
 const times=new Map(readings(data,period).map(s=>[scopeId(s),rankingInfo(s,data).boss?.time]));
 const order=id=>id==='event'?'':id==='0'?'!':times.get(id)??'unknown';
 return [...ids].sort((a,b)=>order(a).localeCompare(order(b))||a.length-b.length||a.localeCompare(b));
}
export function scopeLabel(s,data){
 const {label,source}=rankingInfo(s,data);
 return [label,source].filter(Boolean).join(' · ');
}
export function readings(data,period){
 return (data?.snapshots||[]).filter(s=>s.period===period&&Array.isArray(s.rows)&&s.rows.length)
  .sort((a,b)=>b.observed-a.observed);
}
export function selectReading(data,period,id){
 const options=readings(data,period);
 if(id!=null)return options.find(s=>scopeId(s)===id);
 return options.find(s=>s.boss==null)??options.find(s=>period==='player'&&s.boss==='0')??options[0];
}
export function rankingRows(data,reading){
 const alliance=selectReading(data,'alliance',reading&&scopeId(reading))??selectReading(data,'alliance','event');
 const names=new Map((alliance?.rows||[]).map(row=>[row.uid,row.name]));
 return (reading?.rows||[]).map(row=>({...row,server:data.server,
  allianceName:names.get(row.allianceId),careerLevel:row.professionLevel,careerType:row.professionType}));
}
export function selectRows(rows,{query='',order='rank',tag='',tier=''}={}){
 const term=query.trim().toLowerCase().replace(/^@/,'');
 const [low,high]=tier.split('-').map(Number);
 const match=rows.filter(r=>(!tag||r.tag===tag)&&(!tier||(r.rank>=low&&r.rank<=high))&&
  (!term||('#'+r.rank)===term||[r.name,r.tag,r.uid,r.allianceId,r.allianceName].some(value=>value&&value.toLowerCase().includes(term))));
 return match.sort((a,b)=>{
  if(order==='name')return a.name.localeCompare(b.name)||a.rank-b.rank;
  if(order==='power')return (b.power??-1)-(a.power??-1)||a.rank-b.rank;
  if(order==='low')return a.score-b.score||a.rank-b.rank;
  return a.rank-b.rank;
 });
}
export const band=r=>r.low===r.high?'#'+r.low:'#'+r.low+'–'+r.high;
export const timeST=t=>new Date((t-7200)*1000).toISOString().slice(11,19)+' ST';
export const tierFor=(tiers,rank)=>tiers.find(t=>rank>=t.low&&rank<=t.high);
// The numeric type identifies an item namespace. Unknown goods keep their IDs.
const goods=new Map([
 ['7:230006','Hero Recruitment Ticket'],['7:520018','Resource Choice Chest (SSR)'],
 ['7:520023','Resource Choice Chest (SR)'],['7:200221','5m Research Speed-up'],
 ['27:7005','Dielectric Ceramic']
]);
// S4 catalog 41200. Activities 80004 and 80005 -> target_rank_reward type 51,
// records 657–662 and 663–668 -> reward 107215000–107215005. Resource 7005 is
// resolved through aps_resource_item. These are offers, never claim receipts.
export const catalog=[
 [1,1,50,20,0,100,200],[2,2,30,15,0,80,150],[3,3,20,10,0,60,100],
 [4,10,10,0,60,55,80],[11,50,0,0,40,50,60],[51,100,0,0,20,40,50]
].map(([low,high,...amounts])=>({low,high,items:[...goods.keys()].flatMap((key,i)=>{
 const [type,id]=key.split(':');
 return amounts[i]?[{type:Number(type),id,num:amounts[i]}]:[];
})}));
export function itemLabel({type,id}){
 return goods.get(type+':'+id)??('#'+type+(id?' / '+id:''));
}
export function exportData(data,reading,rows,tiers,filtered){
 return {lineup:lineupFor(data).key,day:data.day,server:data.server,board:reading?.period==='alliance'?'alliance':'player',
  scope:scopeLabel(reading,data),boss:reading?.boss,observed:reading?.observed,rows,filtered,
  rewardsObserved:tiers===catalog?null:selectReading(data,'rewards','event')?.observed,
  rewardsSource:tiers===catalog?'Game catalog 41200':'Scout',
  rewards:tiers.map(t=>({from:t.low,to:t.high,items:t.items.map(i=>({
   type:i.type,id:i.id||('Type '+i.type),name:itemLabel(i),quantity:i.num
  }))}))};
}

// The overall top 100 can omit players who ranked on a boss. Only a
// specific boss selection should narrow the evidence for a hit.
export function reminderScope(reading,all=false){
 return !all&&scoped(reading)?scopeId(reading):'all';
}

// The server projects exactly ranks 1–50 from one validated THP leaderboard.
// A missing or incomplete data source must never become a list of 50 suspects.
export function reminderCandidates(data,reading,all=false){
 const thp=data?.thp;
 if(data?.server!==1616||reading?.period!=='player'||!reading.rows?.length||
    !Number.isSafeInteger(thp?.observed)||thp.observed<=0||!Array.isArray(thp.rows)||thp.rows.length!==50)return null;
 const ids=new Set(),scope=reminderScope(reading,all);
 const boards=scope==='all'?readings(data,'player'):[reading];
 const visible=new Set(boards.flatMap(b=>b.rows.map(r=>r.uid)));
 const missing=[];
 for(const [i,row] of thp.rows.entries()){
  if(typeof row.uid!=='string'||!/^\d+$/.test(row.uid)||ids.has(row.uid)||row.rank!==i+1||
     !Number.isSafeInteger(row.score)||row.score<=0||typeof row.name!=='string'||!row.name.trim()||
     (row.seen!=null&&!Array.isArray(row.seen)))return null;
  ids.add(row.uid);
  // 'seen' includes earlier observations even when the player has since
  // fallen below the cutoff. Alliance totals never identify participants.
  if(visible.has(row.uid)||(scope==='all'?row.seen?.length:row.seen?.includes(scope)))continue;
  missing.push(row);
 }
 return missing;
}
