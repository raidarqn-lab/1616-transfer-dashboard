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
 if(spec.patterns)header(4,L['Activity and eligibility are unknown. Repeated positions alone do not prove automation.'],white,ink,10,23);
 else header(4,'Nova Scout    /    '+L.Records+'    '+(spec.comparison?.records??spec.records.length)+'    /    '+L.Claims+'    '+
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
   cell.numFmt=numeric?(['rate','share','frequency','median','low','high'].includes(key)?'0.0%':Number.isInteger(value)?'#,##0':'#,##0.0'):'@';
   const highlighted=['rank','claims','total','first'].includes(key);
   cell.fill=fill(highlighted?ice:i%2?'F3F7FA':white);
   cell.font=font(highlighted?teal:ink,highlighted);
   cell.alignment={horizontal:numeric||rtl?'right':'left',vertical:'middle',indent:1,wrapText:!numeric};
   if(cell.value&&!numeric)lines=Math.max(lines,Math.ceil(widthOf(cell.value)/(width*.78)));
  });
  row.height=Math.min(409,lines*16+5);
 });
 sheet.autoFilter={from:{row:5,column:1},to:{row:rows.length+5,column:visible.length}};
}

export async function rewardWorkbook(ExcelJS,spec){
 const book=new ExcelJS.Workbook(),{labels:L,active:a}=spec;
 book.creator='Nova Sapphire';book.title=L.Rewards+' · '+spec.title;
 const clocks=[[L['Claim time (ms)'],19,'ms',true],[L['Time source'],24,'basis',true],
  [L.Scouts,12,'observers',true],[L['Spread (ms)'],16,'spread',true]];
 const timingSummary=[[L['Timed claims'],16,'samples'],[L['Median (ms)'],18,'medianMs'],
  [L['Fastest (ms)'],18,'fastestMs'],[L['Time range (ms)'],19,'rangeMs'],['≈',8,'approx',true]];
 if(spec.patterns){
  const c=spec.patterns;
  addSheet(book,spec,L['Claims by player'],c.criteria,[
   [L.Player,32,'name'],[L.UID,25,'uid'],[L.Reward,25,'type'],[L.Claims,14,'total'],[L.Records,15,'recorded'],
   [L.Participation,19,'rate'],[L.Type,22,'mode'],[L.Position,14,'place'],[L['Matching positions'],18,'hits'],
   [L['Usable positions'],18,'known'],[L['Position frequency'],20,'frequency'],[L['Peer median'],16,'median'],
   [L['Peer median']+' · '+L.Recipients,19,'peers'],[L['Longest streak'],16,'longest'],[L['Longest streak']+' · #',18,'streakPlace'],
   [L['Own shares excluded'],18,'excluded'],[L['Distinct senders'],17,'senders'],[L['Sender listed first'],21,'first'],
   [L['Review criteria'],45,'reasons'],
   [L['Claim order']+' · #',18,'rankHits'],[L['Claim order']+' · '+L['Usable positions'],22,'ranks'],
   [L['List position']+' · #',18,'listHits'],[L['List position']+' · '+L['Usable positions'],22,'positions'],...timingSummary
  ],c.rows);
  addSheet(book,spec,L.Selected,c.player,[
   [L['First observed']+' · UTC',28,'observed'],[c.owner,27,'sender'],[c.owner+' · '+L.UID,25,'senderUid'],
   [L.Type,24,'label'],[L['Claim order'],18,'rank'],[L.Tied,14,'tie',true],[L['List position'],20,'position'],
   [L.Details,19,'note',true],[L.UTC,27,'utc',true],[L['Game time'],21,'game',true],[L.Diamonds,17,'diamonds',true],
   [L.Bonus,14,'bonus',true],[L['Shared by'],26,'sharedBy',true],[L['Shared by']+' · '+L.UID,25,'sharedByUid',true],
   [L['Offered rewards'],42,'offered',true],[L['Claimed rewards'],42,'claimed',true],...clocks
  ],c.history);
  return book.xlsx.writeBuffer();
 }
 const dig=spec.category==='dig',party=spec.category==='party';
 const bundled=dig||party&&(spec.comparison||spec.records.some(r=>
  r.remaining!=null||r.offers.length||r.rows.some(row=>row.items.length)));
 const owner=L[dig?'Dig owner':party?'Hosted by':'Shared by'];
 const sharing=dig?[[L['Shared by'],28,'sharedBy',true],[L['Shared by']+' · '+L.UID,25,'sharedByUid',true]]:[];
 const offerFields=bundled?[[L['Offered rewards'],46,'offered'],[L['Remaining (estimate)'],26,'remaining',true]]:[];
 const claimedFields=bundled?[[L['Claimed rewards'],42,'claimed',true]]:[];
 if(spec.comparison){
  const c=spec.comparison;
  addSheet(book,spec,L['Fair share'],[c.period,c.mode+' #'+c.place,L.Members+' '+c.members,L['Current roster · Observed claims only']].join('    /    '),[
   [L.Player,35,'name'],[L.UID,26,'uid'],[L.Claims,16,'total'],[L.Participation,20,'rate'],
   [L['Share of claims'],22,'share'],['#'+c.place,12,'hits'],[c.mode,22,'known'],[L['Longest streak'],23,'longest'],[L.Records,18,'recorded'],...timingSummary
  ],c.rows);
  if(c.history.length)addSheet(book,spec,L.Selected,[c.player,c.uid,c.period].join('    /    '),[
   [L['First observed']+' · UTC',28,'observed'],[owner,30,'host'],
   [L['Claim order'],20,'rank'],[L.Tied,15,'tie'],[L['List position'],22,'position'],
   ...(bundled?[[owner+' · '+L.UID,25,'senderUid'],[L.Type,24,'label'],...sharing,...offerFields,...claimedFields]:[]),...clocks
  ],c.history);
  return book.xlsx.writeBuffer();
 }
 const who=spec.owner+' · '+(a.sender||L.Unknown)+(a.senderUid?' · '+a.senderUid:'');
 const observed=L['First observed']+' · '+L.UTC;
 const fields=[
  [L.Player,31,'name'],[L.UID,25,'uid'],[L[spec.observer?'Receipt order':'Claim order'],17,'rank',true],[L.Tied,13,'tie',true],
  [L['List position'],17,'position',true],[L.Claims,14,'claims',true],[L.UTC,30,'utc',true],
  [L['Game time'],23,'game',true],[L.Diamonds,15,'diamonds',true],[L.Bonus,15,'bonus',true],...claimedFields,
  [L.Records,18,'recorded',true],[L.Participation,20,'rate',true],...clocks
 ];
 // Keep an unclaimed event visible in Excel without counting an empty row as a player.
 const bundleFields=[...sharing,...offerFields,...(spec.observer?[[L['Remaining (estimate)'],22,'remaining',true],
   [L.Total,22,'capacity',true]]:[])];
 const recordRows=record=>(record.rows.length?record.rows:[{}]).map(row=>({
  ...row,index:record.index,sender:record.sender,senderUid:record.senderUid,observed:record.observed,
  label:record.label,note:record.note,sharedBy:record.sharedBy,sharedByUid:record.sharedByUid,
  offered:record.offered,remaining:record.remaining,capacity:record.capacity
 }));
 const selectedFields=a.rows.length?fields:[[L.Type,24,'label'],[L.Details,25,'note']];
 addSheet(book,spec,L.Selected,[who,a.label,a.observed+' UTC',a.note].join('    /    '),
  [...selectedFields,...bundleFields],recordRows(a));
 addSheet(book,spec,L.Records,L['First observed']+'    /    '+L.UTC+'    ·    '+L['Equal times share a place.'],[
  [L.Record,12,'index'],[spec.owner,28,'sender'],[spec.owner+' · '+L.UID,25,'senderUid'],
  [observed,28,'observed'],[L.Type,29,'label'],...fields,...bundleFields,[L.Details,49,'note']
 ],spec.records.flatMap(recordRows));
 if(spec.timeline?.length)addSheet(book,spec,L['Dig timeline'],L['Map appearance']+' · '+L['Observer delay']+' (ms)',[
  [L.Record,14,'index'],[L.Scouts+' #',14,'observer'],[L.Type,30,'type'],[L.UTC,31,'utc'],
  [L['Observer delay']+' (ms)',22,'ms'],[L.Player,32,'name'],[L.UID,26,'uid']
 ],spec.timeline);
 if(spec.dispatch?.length)addSheet(book,spec,L.Dispatches,L['Squads before the first observed share'],[
  [L.Player,32,'name'],[L.UID,25,'uid'],[L.Dispatches,17,'total'],[L['Before share ≤ 1 s'],21,'fast'],
  [L['Before share ≤ 1 s']+' / '+L.Records,24,'comparable'],[L['Before share ≤ 1 s']+' %',24,'rate'],
  [L['95% range']+' ↓',18,'low'],[L['95% range']+' ↑',18,'high'],[L['Before share'],20,'before'],
  [L['Median (ms)'],19,'ms'],[L['No share observed'],21,'missing'],[L['Uncertain order'],21,'uncertain'],
  [L['Reward observed'],22,'rewarded'],[L['Pool depleted'],21,'empty'],[L['Remaining (estimate)']+' · '+L.Records,26,'knownPool']
 ],spec.dispatch);
 if(bundled){
  // One row per offer or awarded item. An offer is written once per event,
  // regardless of how many players claimed something from that dig.
  const items=[];
  for(const record of spec.records){
   for(const item of record.offers)items.push({...item,index:record.index,scope:L['Offered rewards']});
   for(const row of record.rows)for(const item of row.items)items.push({...item,index:record.index,
    scope:L['Claimed rewards'],name:row.name,uid:row.uid});
  }
  if(items.length)addSheet(book,spec,L.Rewards,L['Offered rewards']+'    /    '+L['Claimed rewards'],[
   [L.Record,13,'index'],[L.Type,25,'scope'],[L.Reward,42,'label'],[L.Quantity,19,'quantity'],
   [L['Item type'],15,'type'],[L['Item ID'],18,'id'],[L.Player,30,'name',true],[L.UID,25,'uid',true]
  ],items);
 }
 if(spec.totals.length)addSheet(book,spec,L['Claims by player'],L['Claims across loaded records'],[
  [L.Player,35,'name'],[L.UID,27,'uid'],[L.Claims,17,'total'],[L.Records,18,'recorded'],[L.Participation,20,'rate'],[L['Timed lists'],22,'timed'],[L['First without ties'],24,'first']
 ],spec.totals);
 return book.xlsx.writeBuffer();
}
