// Report input is a six-row aggregate. No roster, notes or leader metadata.
const typeExcel='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function palette(){
 const css=getComputedStyle(document.body);
 const color=name=>css.getPropertyValue('--portal-'+name).trim();
 return Object.fromEntries(['midnight','sapphire','cyan','ice','night','sun','surface','selected','text','muted','accent','desk-red','desk-teal','desk-gold'].map(name=>[name,color(name)]));
}
async function workbook(spec,colors){
 // Load the Hub's bundled dependency only after the user asks for a workbook.
 if(!window.ExcelJS)await import('./vendor/exceljs/exceljs-4.4.0.min.js');
 const book=new window.ExcelJS.Workbook();
 book.creator='Nova Sapphire';
 const sheet=book.addWorksheet('NvSP VS',{views:[{state:'frozen',ySplit:4,rightToLeft:spec.rtl}],
  pageSetup:{orientation:'landscape',fitToPage:true,fitToHeight:1,fitToWidth:1}});
 const color=key=>({argb:'FF'+colors[key].slice(1).toUpperCase()});
 sheet.columns=spec.headings.map((label,i)=>({width:Math.max(i===0?22:19,label.length+5)}));
 function row(values,fill,ink,height=30,size=12,bold=false){
  const line=sheet.addRow(values);line.height=height;
  for(let i=1;i<=7;i++){
   const cell=line.getCell(i);
   cell.fill={type:'pattern',pattern:'solid',fgColor:color(fill)};
   cell.font={name:'Aptos',size,bold,color:color(ink)};
   cell.alignment={horizontal:i===1?'left':'right',vertical:'middle',indent:1,wrapText:true};
   if(typeof cell.value==='number')cell.numFmt='#,##0';
  }
  if(values.length===1)sheet.mergeCells(line.number,1,line.number,7);
 }
 row([spec.brand],'midnight','cyan',25,11,true);
 row([spec.title],'sapphire','ice',42,21,true);
 row([spec.subtitle],'sapphire','ice');
 row(spec.headings,'selected','accent',42,11,true);
 for(const [i,values] of spec.rows.entries())row(values,i%2?'selected':'surface','text');
 row([spec.foot],'midnight','ice',36,11);
 sheet.autoFilter='A4:G10';
 return new Blob([await book.xlsx.writeBuffer()],{type:typeExcel});
}

async function graphic(spec,colors,format){
 const canvas=document.createElement('canvas');
 canvas.width=1700;canvas.height=1050;
 const ctx=canvas.getContext('2d'),right=spec.rtl;
 const box=(x,y,w,h,color)=>{ctx.fillStyle=colors[color];ctx.fillRect(right?1700-x-w:x,y,w,h);};
 const text=(value,x,y,max,size,color,weight=600)=>{
  ctx.direction=right?'rtl':'ltr';ctx.textAlign='start';ctx.fillStyle=colors[color];
  ctx.font=weight+' '+size+'px "Source Sans 3",system-ui,sans-serif';
  ctx.fillText(value,right?1700-x:x,y,max);
 };
 box(0,0,1700,1050,'surface');box(0,0,1700,230,'midnight');box(0,0,1700,8,'cyan');
 ctx.save();
 if(right){ctx.translate(1700,0);ctx.scale(-1,1);}
 ctx.fillStyle=colors.sun;ctx.beginPath();ctx.arc(1460,112,62,0,2*Math.PI);ctx.fill();
 for(const [tint,points] of [['sapphire',[[1000,230],[1310,118],[1410,151],[1560,100],[1700,142],[1700,230]]],
  ['night',[[1170,230],[1400,158],[1510,176],[1700,127],[1700,230]]]]){
  ctx.fillStyle=colors[tint];ctx.beginPath();
  for(const [x,y] of points)ctx.lineTo(x,y);
  ctx.closePath();ctx.fill();
 }
 ctx.restore();
 text(spec.brand,64,65,1050,24,'cyan',750);text(spec.title,64,133,1100,56,'ice',800);
 text(spec.subtitle,64,192,1050,30,'ice');
 const xs=[64,310,565,820,1040,1230,1450,1660];
 spec.headings.forEach((label,i)=>text(label,xs[i],293,xs[i+1]-30,25,'muted'));
 const tones=['desk-red','desk-teal','desk-gold'];
 spec.rows.forEach((row,i)=>{
  const y=320+100*i;
  if(i%2===0)box(38,y,1624,100,'selected');
  row.forEach((value,j)=>{
   const label=typeof value==='number'?value.toLocaleString(spec.locale):value;
   if(j>=4)box(xs[j],y+28,10,24,tones[j-4]);
   text(label,xs[j]+(j>=4?22:0),y+51,xs[j+1]-36,30,j===0?'accent':'text',j===0?750:600);
  });
  if(typeof row[3]==='number'){
   let x=820;
   row.slice(4).forEach((n,k)=>{const width=n/row[3]*785;box(x,y+73,width,8,tones[k]);x+=width;});
  }
 });
 text(spec.foot,64,995,1560,23,'muted',500);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Export failed.')),format==='jpg'?'image/jpeg':'image/png',0.95));
}

export async function downloadWeek(spec,format){
 const colors=palette();
 const blob=format==='xlsx'?await workbook(spec,colors):await graphic(spec,colors,format);
 const a=document.createElement('a');
 a.download='NvSP-VS-'+spec.week+'-'+spec.mode+'.'+format;
 a.href=URL.createObjectURL(blob);
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
