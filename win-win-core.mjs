export const searchKey=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().replace(/\s+/g,' ').trim();
export function pairingSummary(data){
 const pairs=data.pairs||[],roster=data.roster||[],assigned=new Set(pairs.flatMap(p=>[p.engineerKey,p.warLeaderKey]));
 const unassigned=roster.filter(p=>!assigned.has(p.key));
 const waiting=unassigned.filter(p=>p.profession==='War Leader');
 const ready=unassigned.filter(p=>p.profession==='Engineer'&&p.unlocked===true);
 const locked=unassigned.filter(p=>p.profession==='Engineer'&&p.unlocked!==true);
 const unknown=unassigned.filter(p=>!['Engineer','War Leader'].includes(p.profession));
 const warLeaders=roster.filter(p=>p.profession==='War Leader'),covered=warLeaders.filter(p=>assigned.has(p.key)).length;
 return {pairs,roster,waiting,ready,locked,unknown,needsDetails:[...locked,...unknown],warLeaders:warLeaders.length,covered,coverage:warLeaders.length?Math.round(covered/warLeaders.length*100):null};
}
export function visiblePairs(pairs,query='',sort='warleader'){
 const needle=searchKey(query);return pairs.filter(p=>searchKey(p.engineerName+' '+p.warLeaderName).includes(needle)).sort((a,b)=>sort==='newest'?(Date.parse(b.pairedAt)||0)-(Date.parse(a.pairedAt)||0):String(sort==='engineer'?a.engineerName:a.warLeaderName).localeCompare(String(sort==='engineer'?b.engineerName:b.warLeaderName),undefined,{sensitivity:'base'}));
}
export function pairingImpact(pairs,engineerKey,warLeaderKey){return pairs.filter(p=>(p.engineerKey===engineerKey||p.warLeaderKey===warLeaderKey)&&!(p.engineerKey===engineerKey&&p.warLeaderKey===warLeaderKey));}
