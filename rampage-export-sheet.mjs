// ExcelJS is supplied by the local worker. Data is a snapshot, so no formulas,
// hyperlinks or remote references are needed, even for names beginning with =.
const ink='0E1F4A',sapphire='163875',accent='076E85',ice='EAF2FF',stripe='F1F7FF';
const color=rgb=>({argb:'FF'+rgb});
const font=(rgb,bold=false,size=10)=>({name:'Helvetica Neue',size,bold,color:color(rgb)});
const fill=rgb=>({type:'pattern',pattern:'solid',fgColor:color(rgb)});
const rule=rgb=>({style:'thin',color:color(rgb)});
const textWidth=s=>Array.from(s).reduce((sum,ch)=>sum+(/[^\u0000-\u02ff]/u.test(ch)?2:1),0);

function addSheet(book,title,spec,columns,records,caption){
  const L=spec.labels,rtl=spec.locale==='ar';
  const sheet=book.addWorksheet(L[title].slice(0,31),{
    properties:{tabColor:color(title==='Rewards'?accent:sapphire)},
    views:[{state:'frozen',rightToLeft:rtl,xSplit:3,ySplit:7,showGridLines:false,activeCell:'D8'}],
    pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,
      printTitlesRow:'1:7',margins:{top:.25,bottom:.25,left:.25,right:.25,header:.1,footer:.1}}
  });
  sheet.columns=[{width:2.83},...columns.map(([,width])=>({width}))];
  const titleCell=sheet.getCell('B2');
  titleCell.value=['Nova Sapphire',L['Rampage Bosses'],spec.season].join('    /    ');
  titleCell.font=font(ink,true,14);
  sheet.getRow(2).height=24;
  for(let i=2;i<=columns.length+1;i++)sheet.getCell(2,i).border={bottom:rule('7BBDDC')};
  const subtitle=sheet.getCell('B3');
  subtitle.value=L[title];
  subtitle.font=font(accent,true);
  const schedule=sheet.getCell('B4');
  schedule.value=spec.schedule;
  schedule.font=font('475F80');
  for(let i=2;i<=6;i++){
    sheet.mergeCells(i,2,i,columns.length+1);
    sheet.getCell(i,2).alignment={shrinkToFit:true,horizontal:rtl?'right':'left',readingOrder:rtl?'rtl':'ltr'};
  }
  const source=sheet.getCell('B5');
  source.value=[L.Server+' '+spec.server,spec.day,caption,spec.filtered&&title!=='Rewards'?L['Filtered standings']:'']
    .filter(Boolean).join('    /    ');
  source.font=font(ink,true);
  const snapshot=sheet.getCell('B6'),stamp=title==='Rewards'?spec.rewardStamp:spec.stamp;
  snapshot.value=title==='Rewards'&&spec.rewardsSource
    ?spec.rewardsSource:'Nova Scout · '+L.Snapshot+(stamp?'    '+stamp:'');
  snapshot.font={...font('475F80'),italic:true};
  sheet.getRow(6).height=19;
  columns.forEach(([label],i)=>{
    const cell=sheet.getCell(7,i+2);
    cell.value=L[label];
    cell.font=font('FFFFFF',true);
    cell.fill=fill(sapphire);
    cell.alignment={horizontal:'center',vertical:'middle',shrinkToFit:true};
    cell.border={right:rule('FFFFFF')};
  });
  sheet.getRow(7).height=19;
  records.forEach((record,index)=>{
    const row=sheet.getRow(index+8);
    let lines=1;
    columns.forEach(([,width,key,pattern],i)=>{
      const cell=row.getCell(i+2),value=record[key]??null;
      // Force every label and identifier to a literal string. Never let an
      // object be interpreted as an ExcelJS formula, link or rich-text cell.
      const numeric=Boolean(pattern)&&typeof value==='number';
      cell.value=value==null?null:numeric?value:String(value);
      cell.numFmt=numeric?pattern:'@';
      cell.alignment={horizontal:pattern||rtl?'right':'left',vertical:'middle',indent:1,wrapText:!pattern};
      const emphasize=key==='score'||key==='quantity'||key==='rank';
      cell.font=font(emphasize?accent:ink,emphasize);
      cell.fill=fill(key==='score'||key==='quantity'?ice:index%2?stripe:'FFFFFF');
      if(typeof cell.value==='string'&&!pattern)
        lines=Math.max(lines,Math.ceil(textWidth(cell.value)/(width*.84)));
    });
    row.height=14*lines;
  });
  sheet.autoFilter={from:{row:7,column:2},to:{row:7+records.length,column:columns.length+1}};
}

export async function rampageWorkbook(ExcelJS,spec){
  const book=new ExcelJS.Workbook();
  book.creator='Nova Sapphire';
  book.title=spec.labels['Rampage Bosses'];
  const player=spec.board==='player';
  if(spec.board==='reminders'){
    addSheet(book,'Hit reminders',spec,[
      ['Rank',13,'rank','0'],['Commander',31,'name'],['Tag',14,'tag'],
      ['THP',22,'score','#,##0'],['Reminder draft',62,'draft']
    ],spec.rows,spec.scope);
  }else if(spec.rows.length){
    const columns=[
      ['Rank',12,'rank','0'],[player?'Commander':'Alliance',30,'name'],
      ['Tag',13,'tag'],['Damage',27,'score','#,##0'],
      ...(player?[
        ['Power',21,'power','#,##0'],['Profession',20,'profession'],['Profession level',22,'level','0'],
        ['Alliance',28,'allianceName'],['Player ID',25,'uid'],['Alliance ID',45,'allianceId']
      ]:[['Alliance ID',45,'uid']])
    ];
    // Some boards expose only a tag or omit auxiliary profile information.
    const visible=columns.filter(([, ,key])=>spec.rows.some(r=>r[key]!=null&&r[key]!==''));
    addSheet(book,player?'Individual damage':'Alliance damage',spec,visible,spec.rows,spec.scope);
  }
  if(spec.rewards.length){
    const items=spec.rewards.flatMap(tier=>tier.items.map(item=>({from:tier.from,to:tier.to,...item})));
    const columns=[
      ['From rank',16,'from','0'],['To rank',15,'to','0'],['Reward',48,'name'],
      ['Quantity',17,'quantity','#,##0'],['Item ID',24,'id']
    ];
    if(items.some(item=>item.type))columns.push(['Item type',17,'type']);
    addSheet(book,'Rewards',spec,columns,items,spec.labels.rewardTitle);
  }
  return book.xlsx.writeBuffer();
}
