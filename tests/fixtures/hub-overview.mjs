// Fictional leadership workspace. No network or production records.
export const sampleNow='2026-12-17T05:30:00Z';
export const sampleAccess={role:'master',displayName:'Sky River',accountsManage:true,alliances:['NvSP'],events:true,announcements:true};
export function sampleRead(body){
 const {action,kind,week='2026-12-14',operation,profileOperation}=body;
 const names=['Aurora','River Song','Echo','Kestrel','Lemon Drop','Northwind','Briar','Sage','Solstice','Indigo','Orion','Blue Jay','Atlas','Sol','Wren','Skye','Juniper','Cinder','Saltwater','Ember','Red Robin','Nova Ray','Luna','Pine','Birch','Ash','Comet','Leaf','Scout','Cedar','Blaze','Spruce','Sparrow','Willow','Dawn','Coral','Flint','Canyon','Wilder','Rowan','Starling','Copper','Snow','Violet','Teal','Vale'];
 const dates=Array.from({length:6},(_,i)=>new Date(Date.parse(week)+i*86400000).toISOString().slice(0,10));
 const members=names.map((name,i)=>({key:'m'+i,name,uid:String(i+1),server:'1616',alliance:'NvSP',totalCount:names.length,
  daily:{vs:{week,days:Object.fromEntries(dates.slice(0,week==='2026-12-14'?4:6).map((d,j)=>[d,
   i===0&&j<2?15000000:i===1?5200000:i===2&&j===1?null:i===4?7200000:(7.4+((i+3*j)%5)*.75)*1e6]))}}}));
 if(action==='hub-access')return sampleAccess;
 if(action==='hub-staff-list')return {staff:[]};
 if(action==='profile'&&profileOperation==='week-get')return {mode:'hold'};
 if(profileOperation==='overview-chat-bans')return {allowed:true,asOf:sampleNow,rows:[
  {key:'m0',name:'Aurora',server:'1616',alliance:'NvSP',observedAt:'2026-12-17T05:10:00Z',endsAt:'2026-12-17T07:45:00Z'},
  {key:'m1',name:'Briar',server:'1627',alliance:null,observedAt:'2026-12-16T02:10:00Z',endsAt:'2026-12-16T07:45:00Z'}
 ]};
 if(profileOperation==='overview-absences')return {allowed:true,rows:[
  {key:'m1',name:names[1],start:'2026-12-15',end:'2026-12-18'},
  {key:'m4',name:names[4],start:'2026-12-19',end:'2026-12-21'},
  {key:'m3',name:names[3],start:'2026-12-22',end:'2026-12-28'}]};
 if(profileOperation==='overview-conduct')return {allowed:true,rows:[
  {key:'m3',name:names[3],date:'2026-12-13',due:'2026-12-15',status:'Open',noteId:'note-1'},
  {key:'m7',name:names[7],date:'2026-12-14',status:'Resolved',noteId:'note-2'}]};
 if(profileOperation==='overview-discord')return {allowed:true,accounts:['Sea Glass','Sundial','Kodiak'].map((display,i)=>({
  id:String(i+1),revision:1,state:i===2?'unmatched':'pending',display,username:display.replace(' ','').toLowerCase(),
  alliance:i<2?'NvSP':'',joined_at:'2026-12-'+(17-i)+'T04:00:00Z'}))};
 if(action==='train-load')return {revision:1,trainToday:'2026-12-17',players:members,history:[],
  published:{mode:'hold',rows:members.slice(0,14).map((p,i)=>({day:Math.floor(i/2),slot:i%2+1,playerKey:p.key,name:p.name,status:'scheduled'}))}};
 if(kind==='vs-opponents')return {opponent:{tag:'WILD',server:'1610'},members:members.map((p,i)=>({...p,daily:{vs:{days:Object.fromEntries(dates.slice(0,4).map((d,j)=>[d,8000000+j*750000+i*5000]))}}}))};
 if(kind==='vs-membership')return {today:'2026-12-17',notes:[]};
 if(kind==='vs-score-editor')return {week,finals:[[762312000,661570000],[618900000,792000000],[1021000000,899325000],[412291000,374526000]].flatMap(([a,b],i)=>[
  {date:dates[i],alliance:'NvSP',server:'1616',score:a},{date:dates[i],alliance:'WILD',server:'1610',score:b}]).slice(0,6)};
 if(kind==='vs-train-protection')return {days:[],today:'2026-12-17'};
 if(kind==='donation-score-editor')return {week,today:'2026-12-17',players:members.map(({key},i)=>({key,weeklyTotal:i===2?null:i===3?35000:i===4?0:Math.round(21400+i*750)}))};
 if(operation==='server-standings'&&body.board==='server_moves')return {
  allowed:true,server:1616,board:'server_moves',asOf:sampleNow,
  names:['Polar Sky','Lake','BeyondTheNorthernLights','Blue Hawk'].map((before,i)=>({
   key:'m'+i,before,after:names[i],tag:i===1?null:'NvSP',
   observed:new Date(Date.parse(sampleNow)-(i+1)*15000000).toISOString()
  })),
  results:[['NvSP','WaE'],['WaE',null],['STAR','NvSP'],['MV','SUN']].map(([before,after],i)=>({
   moveId:after?'move-'+(20-i):'exit-'+'a'.repeat(32),key:'m'+i,name:names[i],before,after,
   observed:new Date(Date.parse(sampleNow)-(i+1)*15000000).toISOString(),source:'fixture'
  }))};
 if(operation==='meteorite')return {allowed:true,dates:['2026-12-13'],results:[{board:'alliance',round:1,tag:'NvSP',rank:3,score:1732435},{board:'alliance',round:2,tag:'NvSP',rank:1,score:2180560}]};
 if(operation==='avr-history')return {allowed:true,players:members,today:'2026-12-17',entries:[
  {playerKey:'m5',category:'shield',day:'2026-12-16'},{playerKey:'m4',category:'orders',day:'2026-12-15',reversed:true},
  {playerKey:'m1',category:'vs',automatic:true,day:'2026-12-14'}]};
 if(kind==='passport-lineup')return {week,drafts:[{id:'cs',mode:'canyon',slots:[{team:'A'}]},{id:'ds',mode:'desert',slots:[{team:'B'}]}],published:{canyon:{slots:[{team:'A'}]}}};
 if(kind==='nvsp-draft'){
  const players=Object.fromEntries(members.map(p=>[p.uid,{...p,inAlliance:true}]));
  const ids=Object.keys(players);
  const storm=(id,mode,date,count)=>({id,mode,date,status:'planning',times:{A:'10:00',B:'19:00'},registrations:Object.fromEntries(ids.map(k=>[k,null])),
   teams:{A:{start:ids.slice(0,count),sub:ids.slice(39,42)},B:{start:ids.slice(20,20+count-1),sub:ids.slice(42,44)}},noShows:[]});
  return {revision:4,players,events:{cs:storm('cs','canyon','2026-12-17',20),ds:storm('ds','desert','2026-12-18',16),
   old:{...storm('old','desert','2026-12-11',16),status:'done',noShows:['5','8']}},
   settings:{fairness:{banScope:1,banDays:14}}};
 }
 if(kind==='r4-announcements')return {posts:[{title:'Confirm Friday coverage',author:'Aurora',body:'Please review the second team.',pinned:true,createdAt:'2026-12-16T16:00Z'}]};
 if(action==='hub-content-list'&&!kind)return [{kind:'event',title:'Zombie Siege',status:'published',startsAt:'2026-12-18T19:00Z'}];
 if(action==='player-search'&&body.browse)return members.slice(30*body.page,30*(body.page+1));
 if(body.report==='discord-review')return {allowed:true,pending:[]};
 return [];
}
