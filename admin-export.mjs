// The caller projects its results to counts before opening this module.
// Do not pass search terms, IDs, login details or messages to any renderer.
import {button,locale,node,translate} from './admin-directory.mjs?v=1';

const navy='082B50',ice='F4F8FC',cyan='27DDE8',teal='07565B',paper='FFFFFF';
const rate=(n,total,language)=>new Intl.NumberFormat(language,{style:'percent',maximumFractionDigits:1}).format(n/total);
export function snapshot(report){
 const language=locale(),t=translate;
 return {
  name:report.title==='Member Access'?'Members':'Leadership',
  language,title:t(report.title),total:report.total,
  context:[t('Filtered results'),t(report.scope),t('Total')+' '+report.total,new Date().toISOString().slice(0,16).replace('T',' ')+' UTC'].join('   ·   '),
  labels:[t('Status'),t('Total'),'%'],
  metrics:report.metrics.map(([key,value])=>[t(key),value]),
  footer:t('Counts can overlap. Each person is counted once per category.')
 };
}
export async function workbook(ExcelJS,data){
 const book=new ExcelJS.Workbook();
 book.creator='Nova Sapphire';
 const sheet=book.addWorksheet('Nova Sapphire',{views:[{state:'frozen',ySplit:3,rightToLeft:data.language==='ar'}]});
 sheet.columns=[{width:49},{width:20},{width:20}];
 const fill=rgb=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+rgb}});
 function line(values,background,color,height=30,bold=false){
  const row=sheet.addRow(values);
  row.height=height;
  if(values.length===1)sheet.mergeCells(row.number,1,row.number,3);
  row.eachCell((cell,i)=>{
   cell.fill=fill(background);
   cell.font={name:'Aptos',size:height===44?16:12,bold,color:{argb:'FF'+color}};
   cell.alignment={vertical:'middle',horizontal:i===1?'left':'center',indent:i===1?1:0,wrapText:true};
   if(i===3&&typeof cell.value==='number')cell.numFmt='0.0%';
  });
 }
 line(['NOVA SAPPHIRE     /     '+data.title],navy,paper,44,true);
 line([data.context],navy,cyan,36);
 line(data.labels,teal,paper,30,true);
 data.metrics.forEach(([key,n],i)=>line([key,n,n/data.total],i%2?ice:paper,navy));
 sheet.autoFilter='A3:C'+(data.metrics.length+3);
 line([data.footer],ice,teal,42);
 return book.xlsx.writeBuffer();
}
function chart(data){
 const canvas=document.createElement('canvas');
 canvas.width=1684;canvas.height=1190;
 const ctx=canvas.getContext('2d'),rtl=data.language==='ar';
 const rectangle=(x,y,w,h,color)=>{
  ctx.fillStyle='#'+color;ctx.fillRect(rtl?canvas.width-x-w:x,y,w,h);
 };
 const text=(label,x,y,w,size,color,weight=600)=>{
  ctx.fillStyle='#'+color;ctx.font=weight+' '+size+'px system-ui,sans-serif';
  ctx.direction=rtl?'rtl':'ltr';ctx.textAlign=rtl?'right':'left';
  ctx.fillText(label,rtl?canvas.width-x:x,y,w);
 };
 rectangle(0,0,1684,1190,ice);
 rectangle(0,0,1684,240,navy);
 rectangle(0,0,1684,10,cyan);
 text('NOVA SAPPHIRE    /    1616',64,72,1450,29,cyan,750);
 text(data.title,64,146,1556,55,paper,730);
 text(data.context,64,204,1556,28,ice);
 const step=760/data.metrics.length;
 data.metrics.forEach(([label,n],i)=>{
  const y=280+step*i;
  rectangle(48,y,1588,step-10,paper);
  text(label,80,y+step/2+5,494,31,navy);
  rectangle(605,y+step/2-17,628,24,ice);
  rectangle(605,y+step/2-17,628*n/data.total,24,teal);
  text(n+' / '+data.total,1284,y+step/2+5,145,28,navy);
  text(rate(n,data.total,data.language),1460,y+step/2+5,145,28,teal);
 });
 text(data.footer,64,1124,1556,27,teal);
 return canvas;
}
async function download(data,format){
 let blob;
 if(format==='xlsx'){
  await import('./vendor/exceljs/exceljs-4.4.0.min.js');
  blob=new Blob([await workbook(window.ExcelJS,data)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 }else if(format==='pdf'){
  const {pdfFromCanvases}=await import('./report-export.js?v=report-polish-20260926');
  blob=pdfFromCanvases([chart(data)]);
 }else{
  blob=await new Promise(resolve=>chart(data).toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.94));
 }
 if(!blob?.size)throw Error('Export failed.');
 const a=node('a');
 a.href=URL.createObjectURL(blob);
 a.download='Nova-Sapphire-'+data.name+'-'+new Date().toISOString().slice(0,10)+'.'+format;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
export function openReport(report){
 const data=snapshot(report),dialog=node('dialog'),heading=node('h2',report.title);
 dialog.id='admin-report';
 heading.id='ad-report-title';
 dialog.setAttribute('aria-labelledby',heading.id);
 const close=button('Close',()=>dialog.close());
 const top=node('div',null,'ad-actions'),formats=node('div',null,'ad-formats'),message=node('p');
 top.append(heading,close);
 message.setAttribute('role','status');
 dialog.append(top,node('p',data.context),node('p','Only summary counts are exported. Names and login details stay private.'));
 for(const [label,count] of data.metrics){
  const row=node('div',null,'ad-progress'),bar=node('progress');
  bar.max=data.total;bar.value=count;bar.setAttribute('aria-label',label);
  row.append(node('span',label),bar,node('bdi',count+' · '+rate(count,data.total,data.language)));
  dialog.append(row);
 }
 for(const format of ['xlsx','pdf','png','jpg']){
  const control=button(format==='xlsx'?'Excel':format.toUpperCase(),async()=>{
   for(const b of formats.children)b.disabled=true;
   message.textContent='Loading…';
   try{await download(data,format);message.textContent=''}
   catch{message.textContent='Export failed.'}
   finally{for(const b of formats.children)b.disabled=false}
  });
  control.translate=false;
  formats.append(control);
 }
 dialog.append(node('p',data.footer),formats,message);
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);dialog.showModal();
}
