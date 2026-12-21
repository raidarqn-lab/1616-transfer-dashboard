'use strict';
// Static event information, independent of player observations. Table 41200,
// party 99209 → sleigh 99210 / drop group 10006 → level rows 3001–3004.
// The four preview lists agree with settlement bundles 279850256–279850259.
// No rank payout is established by the separate Christmas Eve Defense tables.
globalThis.NovaChristmas2026 = (() => {
 const items=[
  [710027,'Deluxe Choice Chest','lyt_icon_xitongcailiaozixuanxiang.png','gold'],
  [2270000,'UR Hero Universal Shard','hero_fragment_orange.png','gold'],
  [701000,'Universal Decor Component','icon_zhuangshiwutujian.png','gold'],
  [700001,'Decoration Chest','icon_baoxiang_zi.png','purple']
 ];
 const levels=[
  {level:1,minimum:0,counts:[1,1,20,1]},
  {level:2,minimum:2000,counts:[2,2,30,1]},
  {level:3,minimum:5000,counts:[3,4,40,1]},
  {level:4,minimum:10000,counts:[3,5,50,2]}
 ];
 // Use each event item's catalog icon. The gold Train chest (700002)
 // has the same English name as the purple event chest (700001).
 function picture(file,tier){
  return '<img class="sleighItem" src="./'+file+'" data-tier="'+tier+'" width="46" height="46" alt="">';
 }
 function table(){
  const heads=levels.map(({level,minimum})=>'<th scope="col"><b>'+level+'</b><small>'+minimum.toLocaleString('en-US')+'+</small></th>').join('');
  const rows=items.map(([id,name,file,tier],index)=>
   '<tr data-item="'+id+'"><th scope="row"><span>'+picture(file,tier)+'<span>'+name+'</span></span></th>'+
   levels.map(row=>'<td>'+row.counts[index]+'</td>').join('')+'</tr>').join('');
  return '<div class="sleighLoot"><table aria-label="Sleigh level rewards"><thead><tr><th scope="col"><span>Level</span><small>Popularity</small></th>'+
   heads+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
 }
 const bonus={item:200201,minutes:5,perPoints:100};
 return {activity:99210,start:'2026-12-21',end:'2026-12-27',entry:2000,
         levels,items,bonus,rankPrizes:null,table,speedup:()=>picture('item200.png','green')};
})();
