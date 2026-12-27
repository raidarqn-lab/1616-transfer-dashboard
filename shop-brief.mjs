const key=s=>String(s).toLowerCase().replace(/[^a-z0-9]/g,'');
const day=t=>new Date(Date.parse(t)-7200000).toISOString().slice(0,10);

export function mergeCalendar(saved,schedule){
 const rows=saved.map(x=>({...x}));
 for(const x of schedule){
  if(!Number.isSafeInteger(x?.aid)||!Number.isInteger(x.art)||x.art<0||x.art>11||
     typeof x.title!=='string'||typeof x.body!=='string'||!(Date.parse(x.endsAt)>=Date.parse(x.startsAt)))continue;
  const same=rows.find(r=>r.status==='published'&&Number.isFinite(Date.parse(r.startsAt))&&
   day(r.startsAt)===day(x.startsAt)&&(r.payload?.aid===x.aid||key(r.title)===key(x.title)||
    (x.aid===10302310&&r.payload?.shopType==='energy')));
  if(same){same.dealArt=x.art;continue;}
  rows.push({id:'calendar-'+x.aid,title:x.title,body:x.body,startsAt:x.startsAt,endsAt:x.endsAt,
   status:'published',payload:{aid:x.aid},dealArt:x.art,fromCalendar:true});
 }
 return rows;
}
export function dealIcon(item){
 const p=item.dealArt;
 if(!Number.isInteger(p)||p<0||p>11)return '';
 const row=Math.floor(p/3);
 return '<span class="deal-art" aria-hidden="true" style="--x:'+p%3*50+'%;--y:'+ [2.6,32.2,61.2,91.6][row]+'%;--night:'+ [2.9,31.6,60,90][row]+'%"></span>';
}
export function briefGroups(rows,date){
 const groups=[[],[],[],[]];
 for(const row of rows){
  if(!Number.isFinite(Date.parse(row.startsAt))||!Number.isFinite(Date.parse(row.endsAt))){groups[3].push(row);continue;}
  const start=day(row.startsAt),end=day(row.endsAt);
  groups[end<date?3:start>date?2:end===date?0:1].push(row);
 }
 return groups;
}

export function selectOffers(items,date,filter,search){
 const query=search.trim().toLowerCase();
 return items.filter(x=>{
  if(!(x.title+' '+x.body).toLowerCase().includes(query))return false;
  if(filter==='all')return true;
  if(filter==='draft'||filter==='archived')return x.status===filter;
  if(x.status!=='published'||!Number.isFinite(Date.parse(x.endsAt)))return false;
  return filter==='past'?day(x.endsAt)<date:day(x.endsAt)>=date;
 }).sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
}
