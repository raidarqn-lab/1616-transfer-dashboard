// Local exports use the same filtered, ordered rows and original ranks as the
// Hub. The workbook also includes the dated evidence behind every total.
import {pdfFromCanvases} from './report-export.js?v=report-polish-20260926';
import {scoreWeekLabel} from './score-week-navigation.mjs?v=dashboard-1';
const navy='082B50',ice='F4F8FC',cyan='27DDE8',white='FFFFFF',teal='07565B';

export function reportData({metric,week,rows,lifetime,showHigh,rule,open,plan,plans,reason,rankFilter,locale,tr}){
 const vs=metric==='vs',donationWeek=!vs&&!lifetime;
 const title=tr(vs?'Alliance Duel / VS':'Alliance Donations')+'  ·  '+tr('Underperformers');
 const period=lifetime?tr('Lifetime'):scoreWeekLabel(week,locale);
 const context=[period,vs&&tr(plans[plan]||'All plans'),open&&tr('In progress'),!vs&&lifetime&&tr('Only completed weeks count.'),
  reason==='low'&&tr('Below target'),reason==='high'&&tr('Over limit'),rankFilter!=='all'&&rankFilter].filter(Boolean).join('  ·  ');
 const labels=['#','Player',...(donationWeek?['Weekly total']:[vs?'Days missed':'Weeks missed','Recorded','Miss rate']),
  ...(showHigh?['Below target','Over limit']:[]),...(lifetime?['Average score']:[]),showHigh?'Total deviation':'Shortfall'];
 const values=rows.map(r=>[r.rank,r.player.name,...(donationWeek?[r.average]:[r.count,r.recorded,r.rate]),
  ...(showHigh?[r.low,r.high]:[]),...(lifetime?[r.average]:[]),r.gap]);
 return {title,context,rule:tr(rule),labels:labels.map(tr),values,rate:labels.indexOf('Miss rate'),locale};
}
export async function workbook(ExcelJS,spec){
 const {title,context,rule,labels,values,rate,locale}=reportData(spec);
 const {tr,plans,metric,rows}=spec,vs=metric==='vs';
 const file=new ExcelJS.Workbook();file.creator='Nova Sapphire';
 const fill=argb=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+argb}});
 function add(name,headers,data,rateIndex=-1){
  const sheet=file.addWorksheet(name,{views:[{state:'frozen',ySplit:4,rightToLeft:locale==='ar'}]});
  sheet.columns=headers.map((_,i)=>({width:i===1?34:i===0?9:22}));
  for(const [i,text] of ['NOVA SAPPHIRE    /    NvSP     ·     '+title,context,rule].entries()){
   const row=sheet.addRow([text]);
   sheet.mergeCells(i+1,1,i+1,headers.length);
   row.height=i===0?36:30;
   const cell=row.getCell(1);
   cell.fill=fill(i===2?ice:navy);
   cell.font={name:'Aptos',bold:i<2,size:i===0?15:11,color:{argb:'FF'+[white,cyan,teal][i]}};
   cell.alignment={vertical:'middle',indent:1,wrapText:true};
  }
  sheet.addRow(headers);sheet.addRows(data);
  sheet.autoFilter={from:{row:4,column:1},to:{row:data.length+4,column:headers.length}};
  sheet.eachRow((row,i)=>{
   if(i<4)return;
   row.height=i===4?38:30;
   row.eachCell((cell,j)=>{
    cell.fill=fill(i===4?teal:i%2?white:ice);
    cell.font={name:'Aptos',size:11,bold:i===4||j===2,color:{argb:'FF'+(i===4?white:navy)}};
    cell.alignment={vertical:'middle',indent:1,wrapText:true};
    if(typeof cell.value==='number')cell.numFmt=j===rateIndex+1?'0.0%':'#,##0';
   });
  });
 }
 add('NvSP',labels,values,rate);
 const detail=['#','Player','Date',...(vs?['Weekly strategy']:[]),'Score','Status',vs?'Total deviation':'Shortfall',...(vs?['Daily minimum','Daily maximum']:[])];
 add('NvSP · 02',detail.map(tr),rows.flatMap(r=>r.misses.map(e=>[
  r.rank,r.player.name,e.date,...(vs?[tr(plans[e.mode])]:[]),e.score,tr(e.over?'Over limit':'Below target'),e.gap,...(vs?[e.min,e.max??tr('No maximum')]:[])
 ])));
 return file.xlsx.writeBuffer();
}

function drawSheet({title,context,rule,labels,values,rate,locale},page){
 const canvas=document.createElement('canvas');
 canvas.width=1800;canvas.height=323+values.length*52;
 const ctx=canvas.getContext('2d');
 const rect=(x,y,w,h,c)=>{ctx.fillStyle='#'+c;ctx.fillRect(x,y,w,h);};
 function text(value,x,y,width,size,colour,weight=600,right=false){
  ctx.textAlign=right?'right':'left';ctx.fillStyle='#'+colour;
  ctx.font=weight+' '+size+'px "Source Sans 3",system-ui,sans-serif';
  ctx.fillText(value,right?x+width:x,y,width);
 }
 rect(0,0,1800,canvas.height,ice);rect(0,0,1800,194,navy);rect(0,0,1800,8,cyan);
 text('NOVA SAPPHIRE   /   NvSP',48,54,1100,24,cyan,750);
 text(page,1480,54,266,24,cyan,650,true);
 text(title,48,113,1704,43,white,750);text(context,48,161,1704,26,ice);
 rect(0,194,1800,58,teal);
 const width=(1704-416)/(labels.length-2);
 const formats=[new Intl.NumberFormat(locale,{maximumFractionDigits:0}),new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:1})];
 function line(cells,y,head){
  const rtl=locale==='ar';
  let left=48;
  cells.forEach((cell,i)=>{
   const w=i===0?76:i===1?340:width;
   const value=typeof cell==='number'?formats[Number(i===rate)].format(cell):cell;
   text(value,rtl?1800-left-w+10:left+10,y,w-20,head?21:23,head?white:i===1?teal:navy,i===1||head?700:540,rtl?i<2:i>=2);
   left+=w;
  });
 }
 line(labels,230,true);
 values.forEach((cells,i)=>{
  if(i%2===0)rect(0,252+i*52,1800,52,white);
  line(cells,285+i*52,false);
 });
 text(rule,48,canvas.height-25,1704,21,teal);
 return canvas;
}

export async function exportUnderperformers(spec,format){
 let blob;
 if(format==='xlsx'){
  await import('./vendor/exceljs/exceljs-4.4.0.min.js');
  blob=new Blob([await workbook(window.ExcelJS,spec)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }else{
  const data=reportData(spec);
  if(format==='pdf'){
   const count=Math.ceil(data.values.length/17);
   blob=pdfFromCanvases(Array.from({length:count},(_,i)=>
    drawSheet({...data,values:data.values.slice(i*17,(i+1)*17)},(i+1)+' / '+count)));
  }else{
   const canvas=drawSheet(data,'');
   blob=await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.94));
  }
 }
 if(!blob?.size)throw Error('Export failed');
 const link=document.createElement('a');
 link.href=URL.createObjectURL(blob);
 link.download='Nova-Sapphire-'+spec.metric+'-underperformers-'+(spec.lifetime?'lifetime':spec.week)+'.'+format;
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
