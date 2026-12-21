// Scope, validate and sort a single Scout observation. Never assign a new rank.
export function standingList(snapshot){
 if(snapshot?.allowed!==true || snapshot.server!==1616 ||
    !Array.isArray(snapshot.rows) || snapshot.rows.length>100)throw Error('Invalid scope');
 const rows=snapshot.rows;
 if(!rows.length && snapshot.observed==null)return [];
 if(!rows.length||!Number.isSafeInteger(snapshot.observed)||snapshot.observed<=0||
    snapshot.observed<Date.parse('2026-12-21T02:00:00Z')/1000||
    snapshot.observed>=Date.parse('2026-12-28T02:00:00Z')/1000)throw Error('Invalid observation');
 const seen=new Set(),optional=(n,min)=>n==null||(Number.isSafeInteger(n)&&n>=min);
 return rows.map((r,i)=>{
  if(!r||typeof r.uid!=='string'||!/^\d+$/.test(r.uid)||seen.has(r.uid)||r.rank!==i+1||
   typeof r.name!=='string'||!r.name.trim()||typeof r.tag!=='string'||
   !Number.isSafeInteger(r.popularity)||r.popularity<1||i&&r.popularity>rows[i-1].popularity||
   !optional(r.level,1)||!optional(r.likes,0))throw Error('Invalid row');
  seen.add(r.uid);
  return {...r,find:[r.uid,r.name,r.tag].join(' ').normalize('NFKC').toLowerCase()};
 });
}
export function selectStandings(rows,{query='',alliance='',sort='rank',reverse=false}={}){
 const q=query.trim().normalize('NFKC').toLowerCase();
 const chosen=rows.filter(r=>(!q||r.find.includes(q))&&(!alliance||r.tag===alliance));
 return chosen.sort((a,b)=>{
  if((a[sort]==null)!==(b[sort]==null))return a[sort]==null?1:-1;
  const order=sort==='name'?a.name.localeCompare(b.name):sort==='rank'?a.rank-b.rank:b[sort]-a[sort];
  return (reverse?-order:order)||a.rank-b.rank;
 });
}
