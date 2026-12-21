'use strict';
// Static event information, independent of player observations. Table 41200,
// party 99209 → sleigh 99210 / drop group 10006 → level rows 3001–3004.
// The four preview lists agree with settlement bundles 279850256–279850259.
// No rank payout is established by the separate Christmas Eve Defense tables.
globalThis.NovaChristmas2026 = (() => {
 const items=[
  [710027,'Deluxe Choice Chest','choice'],
  [2270000,'UR Hero Universal Shard','shards'],
  [701000,'Universal Decor Component','decor'],
  [700001,'Decoration Chest','case']
 ];
 const levels=[
  {level:1,minimum:0,counts:[1,1,20,1]},
  {level:2,minimum:2000,counts:[2,2,30,1]},
  {level:3,minimum:5000,counts:[3,4,40,1]},
  {level:4,minimum:10000,counts:[3,5,50,2]}
 ];
 function table(sprite){
  const heads=levels.map(({level,minimum})=>'<th scope="col"><b>'+level+'</b><small>'+minimum.toLocaleString('en-US')+'+</small></th>').join('');
  const artwork=symbol=>symbol==='shards'?'<img src="./hero_fragment_orange.png" alt="">':
   '<svg viewBox="0 0 64 64" aria-hidden="true"><use href="'+sprite+'#rail-'+symbol+'"/></svg>';
  const rows=items.map(([id,name,symbol],index)=>
   '<tr data-item="'+id+'"><th scope="row"><span>'+artwork(symbol)+'<span>'+name+'</span></span></th>'+
   levels.map(row=>'<td>'+row.counts[index]+'</td>').join('')+'</tr>').join('');
  return '<div class="sleighLoot"><table aria-label="Sleigh level rewards"><thead><tr><th scope="col"><span>Level</span><small>Popularity</small></th>'+
   heads+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
 }
 const bonus={item:200201,minutes:5,perPoints:100};
 return {activity:99210,start:'2026-12-21',end:'2026-12-27',entry:2000,
         levels,items,bonus,rankPrizes:null,table};
})();
