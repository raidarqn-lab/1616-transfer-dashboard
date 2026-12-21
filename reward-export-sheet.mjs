const color=hex=>({argb:'FF'+hex});
const ink='0E1F4A',teal='07565B',ice='EAF2FF',white='FFFFFF';
const fill=hex=>({type:'pattern',pattern:'solid',fgColor:color(hex)});
const font=(hex,bold=false,size=11)=>({name:'Aptos',size,bold,color:color(hex)});
const widthOf=value=>Array.from(String(value)).reduce((sum,c)=>sum+(/[^\u0000-\u02ff]/u.test(c)?2:1),0);

function addSheet(book,spec,title,subtitle,columns,rows){
 const {rtl,labels:L}=spec;
 const sheet=book.addWorksheet(title.slice(0,31),{
  properties:{tabColor:color(teal)},
  views:[{state:'frozen',rightToLeft:rtl,xSplit:2,ySplit:5,showGridLines:false}],
  pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:5',
   margins:{top:.25,bottom:.25,left:.25,right:.25,header:.1,footer:.1}}
 });
 const visible=columns.filter(([,,key,optional])=>!optional||rows.some(r=>r[key]!=null&&r[key]!==''));
 sheet.columns=visible.map(([,width])=>({width}));
 const header=(n,value,bg,fg,size,height)=>{
  sheet.mergeCells(n,1,n,visible.length);
  const cell=sheet.getCell(n,1);
  cell.value=value;cell.fill=fill(bg);cell.font=font(fg,n<4,size);
  cell.alignment={horizontal:rtl?'right':'left',vertical:'middle',indent:1,shrinkToFit:true};
  sheet.getRow(n).height=height;
 };
 header(1,'NOVA SAPPHIRE    /    '+L['Alliance Hub']+'    /    '+L.Rewards,ink,'72E7F4',11,24);
 header(2,spec.title+'    ·    '+title,ink,white,18,34);
 header(3,subtitle,'E0EEE4',teal,11,25);
 header(4,'Nova Scout    /    '+L.Records+'    '+(spec.comparison?.records??spec.records.length)+'    /    '+L.Claims+'    '+
  (spec.comparison?.claims??spec.records.reduce((n,r)=>n+r.rows.length,0)),white,ink,10,23);
 visible.forEach(([label,width],i)=>{
  const cell=sheet.getCell(5,i+1);
  cell.value=label;cell.fill=fill(teal);cell.font=font(white,true);
  cell.alignment={horizontal:'center',vertical:'middle',wrapText:true};
  const row=sheet.getRow(5);
  row.height=Math.max(row.height||30,16*Math.ceil(widthOf(label)/(width*.88))+5);
 });
 rows.forEach((record,i)=>{
  const row=sheet.getRow(i+6);
  let lines=1;
  visible.forEach(([,width,key],j)=>{
   const cell=row.getCell(j+1),value=record[key];
   // Numeric-looking UIDs and names starting with '=' are literal strings.
   const numeric=typeof value==='number';
   cell.value=value==null||value===''?null:numeric?value:String(value);
   cell.numFmt=numeric?(['rate','share'].includes(key)?'0.0%':'#,##0'):'@';
   const highlighted=['rank','claims','total','first'].includes(key);
   cell.fill=fill(highlighted?ice:i%2?'F3F7FA':white);
   cell.font=font(highlighted?teal:ink,highlighted);
   cell.alignment={horizontal:numeric||rtl?'right':'left',vertical:'middle',indent:1,wrapText:!numeric};
   if(cell.value&&!numeric)lines=Math.max(lines,Math.ceil(widthOf(cell.value)/(width*.78)));
  });
  row.height=lines*16+5;
 });
 sheet.autoFilter={from:{row:5,column:1},to:{row:rows.length+5,column:visible.length}};
}

export async function rewardWorkbook(ExcelJS,spec){
 const book=new ExcelJS.Workbook(),{labels:L,active:a}=spec;
 book.creator='Nova Sapphire';book.title=L.Rewards+' · '+spec.title;
 if(spec.comparison){
  const c=spec.comparison;
  addSheet(book,spec,L['Fair share'],[c.period,c.mode+' #'+c.place,L.Members+' '+c.members,L['Current roster · Observed claims only']].join('    /    '),[
   [L.Player,35,'name'],[L.UID,26,'uid'],[L.Claims,16,'total'],[L.Participation,20,'rate'],
   [L['Share of claims'],22,'share'],['#'+c.place,12,'hits'],[c.mode,22,'known'],[L['Longest streak'],23,'longest']
  ],c.rows);
  if(c.history.length)addSheet(book,spec,L.Selected,[c.player,c.uid,c.period].join('    /    '),[
   [L['First observed']+' · UTC',28,'observed'],[L['Shared by'],30,'host'],[L['Claim order'],20,'rank'],
   [L.Tied,15,'tie'],[L['List position'],22,'position']
  ],c.history);
  return book.xlsx.writeBuffer();
 }
 const who=spec.owner+' · '+(a.sender||L.Unknown)+(a.senderUid?' · '+a.senderUid:'');
 const observed=L['First observed']+' · '+L.UTC;
 const fields=[
  [L.Player,31,'name'],[L.UID,25,'uid'],[L['Claim order'],17,'rank',true],[L.Tied,13,'tie',true],
  [L['List position'],17,'position',true],[L.Claims,14,'claims',true],[L.UTC,30,'utc',true],
  [L['Game time'],23,'game',true],[L.Diamonds,15,'diamonds',true],[L.Bonus,15,'bonus',true]
 ];
 addSheet(book,spec,L.Selected,[who,a.label,a.observed+' UTC',a.note].join('    /    '),fields,a.rows);
 addSheet(book,spec,L.Records,L['First observed']+'    /    '+L.UTC+'    ·    '+L['Equal times share a place.'],[
  [L.Record,12,'index'],[spec.owner,28,'sender'],[spec.owner+' · '+L.UID,25,'senderUid'],
  [observed,28,'observed'],[L.Type,29,'label'],...fields,[L.Details,49,'note']
 ],spec.records.flatMap(({index,sender,senderUid,observed,label,note,rows})=>
  rows.map(r=>({index,sender,senderUid,observed,label,note,...r}))));
 if(spec.totals.length)addSheet(book,spec,L['Claims by player'],L['Claims across loaded records'],[
  [L.Player,35,'name'],[L.UID,27,'uid'],[L.Claims,17,'total'],[L['Timed lists'],22,'timed'],[L['First without ties'],24,'first']
 ],spec.totals);
 return book.xlsx.writeBuffer();
}
