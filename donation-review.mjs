export const donationScopeError='Choose a current NvSP member for this donation total.';
export function isNvSPMember(player){
 return !!player?.key&&!player.deleted&&!player.mergedInto&&String(player.server)==='1616'&&['nvsp','novasapphire','nvspnovasapphire'].includes(String(player.alliance||'').toLowerCase().replace(/[^a-z0-9]/g,''));
}
export async function searchDonationPlayers(call,query){
 const result=await call({action:'player-search',query,browse:true,directoryView:true,page:0,pageSize:30,sort:'name',filter:{mode:'all',children:[{field:'alliance',op:'eq',value:'NvSP'},{field:'server',op:'eq',value:'1616'}]}});
 if(!Array.isArray(result?.players))throw Error('NvSP player search unavailable.');
 return {...result,players:result.players.filter(isNvSPMember)};
}
// Keep the screenshot's original reading, but donation records always belong to NvSP.
// A saved link outside the roster remains visible for correction; never reassign it silently.
export function scopeDonationRows(rows,roster){
 const keys=new Set(roster.members.map(p=>String(p.contactKey||p.key)));let changed=0;
 for(const row of rows){
  if(row.excluded)continue;
  if(row.alliance!=='NvSP'||row.allianceServer!=='1616'||!row.allianceSet){
   row.sourceAlliance??=row.alliance||'';Object.assign(row,{alliance:'NvSP',allianceServer:'1616',allianceSet:true});changed++;
  }
  if(row.playerKey&&!keys.has(String(row.playerKey))){
   if(row.publicationError!==donationScopeError||row.playerChecked){row.publicationError=donationScopeError;row.playerChecked=false;changed++;}
  }else if(row.publicationError===donationScopeError){delete row.publicationError;changed++;}
 }
 return changed;
}
