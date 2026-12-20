// Pure projections shared by the three views. Never mutate a captured board.
export const boards=[
 ['alliance_power','Alliance Power'],['alliance_kills','Alliance Kills'],
 ['total_power','Individual Power'],['hq','Headquarters Level'],['kills','Individual Kills'],
 ['thp','Total Hero Power'],['hero_power','Strongest Hero Power'],['overlord','Overlord Stage']
];
export const modes=['Table','Chart','Visual'];
export const professions=new Map([[101,'Engineer'],[102,'War Leader']]);
export const measured=Number.isSafeInteger;
export const boardName=id=>boards.find(([key])=>key===id)?.[1]||'Members';
const fold=text=>String(text??'').normalize('NFKC').trim().toLocaleLowerCase('en-US');
const compareNames=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
const previous={role:'previousRole',hq:'previousHQ',rank:'previousRank',score:'previousScore',
 kills:'previousKills',professionLevel:'previousProfessionLevel'};
export function movement(row,field='score'){
 const before=row[previous[field]],value=row[field];
 if(!measured(before)||!measured(value))return null;
 if(field==='professionLevel'&&(!row.professionType||row.previousProfessionType!==row.professionType))return null;
 return (value-before)*(field==='rank'?-1:1);
}
// No numeric change for a stage ID. Use actual rank movement instead.
export function changeFor(row,board){
 return movement(row,board==='overlord'?'rank':'score');
}
export function allianceLabel(a){
 const parts=[a.tag?'['+a.tag+']':'',a.name].filter(Boolean);
 if(parts.length)return parts.join(' ');
 return [a.leader?'R5 · '+a.leader:a.first,a.count].filter(Boolean).join(' · ')||'—';
}
export function selectRankings(rows,query='',role=''){
 const q=fold(query);
 return rows.filter(r=>{
  if(role&&String(r.role)!==role)return false;
  if(!q)return true;
  if(/^#\d+$/.test(q))return '#'+r.rank===q;
  if(/^\[.+\]$/.test(q))return fold(r.tag)===q.slice(1,-1);
  return [r.name,r.tag,r.tag&&'['+r.tag+'] '+r.name].some(v=>fold(v).includes(q));
 });
}
export const defaultDirection=key=>['rank','name'].includes(key)?1:-1;
export function displayRows(rows,{query,role,hq,profession,change,board,sort='rank',direction=1}){
 const value=r=>sort==='change'?changeFor(r,board):sort==='places'?movement(r,'rank'):r[sort];
 const match=(v,f)=>!f||(f==='missing'?!measured(v):String(v)===f);
 const selected=selectRankings(rows,query,role).filter(r=>{
  if(!match(r.hq,hq)||!match(r.professionType,profession))return false;
  const delta=changeFor(r,board);
  return !change||change===(delta==null?'missing':delta>0?'up':delta<0?'down':'same');
 });
 return selected.sort((a,b)=>{
  if(sort==='name')return direction*compareNames.compare(a.name,b.name)||a.rank-b.rank;
  const left=value(a),right=value(b);
  if(measured(left)!==measured(right))return measured(left)?-1:1;
  return measured(left)&&left!==right?direction*(left-right):a.rank-b.rank;
 });
}
export function rosterOverview(rows){
 const complete=rows.length&&rows.every(r=>measured(r.score));
 return {total:complete?rows.reduce((n,r)=>n+r.score,0):null,
  highest:rows.reduce((n,r)=>Math.max(n,r.hq||0),0)||null,leader:rows.find(r=>r.role===5)};
}
export function columnsFor(board){
 if(board==='members')return [['rank','Position'],['name','Player'],['role','Alliance rank'],['hq','HQ'],
   ['professionLevel','Profession'],['kills','Kills'],['score','Individual Power'],['change','Change']];
 const columns=[['rank','Rank'],['name',board.startsWith('alliance_')?'Alliance':'Player'],['places','Rank change'],
   ['score',board==='overlord'?'Stage ID':'Score']];
 if(board!=='overlord')columns.push(['change','Change']);
 return columns;
}
export function readMode(view){
 try{
  const mode=localStorage.getItem('nova-hub-standings-view-'+view);
  if(modes.includes(mode))return mode;
 }catch{}
 return 'Table';
}
export function rememberMode(view,mode){
 // Store the layout preference only. No private results or identifiers.
 try{if(modes.includes(mode))localStorage.setItem('nova-hub-standings-view-'+view,mode);}catch{}
}
