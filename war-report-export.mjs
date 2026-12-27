// Local-only snapshot. Render every ranked player, including tied ranks and zeroes.
import {summarizeWarReport} from './war-report.mjs?v=4';

export function warCanvas(logs,scope,order){
 const totals=summarizeWarReport(logs);
 const players=order?.players||totals.players;
 const width=1280,columns=players.length>48?2:1,count=Math.ceil(players.length/columns);
 const canvas=document.createElement('canvas');
 canvas.width=width;canvas.height=470+count*76;
 const c=canvas.getContext('2d');
 // Resolve the active portal theme at export time, including the chart's mixed colours.
 const style=getComputedStyle(document.querySelector('.war-report'));
 const token=name=>style.getPropertyValue('--portal-'+name).trim();
 const navy=token('surface'),panel=token('raised'),ice=token('text'),cyan=token('accent'),soft=token('muted'),rose=token('danger');
 const colors=['base-attack','base-defend','rally-attack','rally-defend','tile-attack','tile-defend']
  .map(name=>style.getPropertyValue('--wr-'+name).trim()).concat(soft);
 const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
 const label=(text,x,y,size,color=ice,align='left',max=1190,weight=700)=>{
  c.fillStyle=color;c.textAlign=align;c.font=weight+' '+size+'px system-ui,sans-serif';
  c.fillText(String(text),x,y,max);
 };
 rect(0,0,width,canvas.height,navy);
 const light=c.createLinearGradient(0,0,width,260);
 light.addColorStop(0,token('selected'));light.addColorStop(1,navy);rect(0,0,width,250,light);
 rect(0,0,width,7,cyan);
 label('NOVA SAPPHIRE    /    WAR LOGS',40,52,24,cyan);
 label('1616',1240,52,24,cyan,'right');
 label(scope,40,107,34);
 const stats=[['Hits',totals.hits],['Wins',totals.wins],['Losses',totals.losses],['Attack',totals.attack],['Defend',totals.defend]];
 if(totals.unknown)stats.push(['Unknown',totals.unknown]);
 stats.forEach(([k,v],i)=>{const x=40+i*1200/stats.length;label(k,x,157,22,soft);label(v,x,217,53,i===1?token('success'):i===2?rose:ice);});
 ['Base attack','Base defense','Rally attack','Rally defense','Tile attack','Tile defense'].forEach((k,i)=>{
  const x=40+i%3*405,y=290+Math.floor(i/3)*40;
  rect(x,y-18,19,19,colors[i]);label(k,x+30,y,22);label(totals.mix[i],x+350,y,23,cyan,'right');
 });
 const peak=totals.players[0].hits;
 for(let j=0;j<columns;j++){
  const x=j*width/columns+36,end=(j+1)*width/columns-36;
  const heads=[[x,'#'],[x+61,'NvSP player'],[end-188,'Hits'],[end-97,'Wins'],[end,'Losses']];
  heads.forEach(([left,t],i)=>label(t,left,389,21,soft,i<2?'left':'right'));
  players.slice(j*count,(j+1)*count).forEach((p,i)=>{
   const y=405+i*76;
   if(i%2===0)rect(x-12,y,end-x+24,76,panel);
   label(p.rank,x,y+34,23,soft);label(p.name,x+61,y+34,26,ice,'left',end-x-300);
   label(p.hits,end-188,y+34,26,ice,'right');label(p.wins,end-97,y+34,26,token('success'),'right');label(p.losses,end,y+34,26,rose,'right');
   let cursor=x+61;
   const length=end-cursor;
   rect(cursor,y+48,length,12,token('border'));
   p.mix.forEach((n,index)=>{const w=length*n/(order?.mode==='mix'?p.hits:peak);rect(cursor,y+48,w,12,colors[index]);cursor+=w;});
  });
 }
 label(players.length+' players    /    '+(order?.mode==='mix'?'Each bar = 100%':'Bar length = hits')+'    /    Ranked by '+(order?.sort||'hits'),36,canvas.height-24,21,soft);
 label('SERVER TIME   UTC−2',1244,canvas.height-24,20,cyan,'right');
 return canvas;
}
export async function saveWarReport(logs,scope,order){
 const canvas=warCanvas(logs,scope,order);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 if(!blob)throw Error('PNG unavailable');
 const link=document.createElement('a');link.download='NvSP-War-report.png';link.href=URL.createObjectURL(blob);
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
}
