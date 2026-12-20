// Standalone exports have a fixed palette in both Hub themes. Canvas keeps
// multilingual game text in the browser's system fonts. No external art,
// player photos, markup, links or identifiers are embedded in the images.
import {pdfFromCanvases} from './report-export.js?v=report-polish-20260926';

const W=1660,H=1148,margin=58;
const number=(spec,value)=>BigInt(value).toLocaleString(spec.locale);
const light={bg:'#ffffff',stripe:'#f1f6fd',ink:'#0e1f4a',muted:'#415578',line:'#ccd9ed',
  accent:'#046e85',bar:'#148ba9',track:'#dce8f7',first:'#a7600b'};
const night={bg:'#081127',stripe:'#0d1c3d',ink:'#f6f9ff',muted:'#aec4e7',line:'#273e65',
  accent:'#57e2f4',bar:'#3ed6f2',track:'#183157',first:'#ffd284'};

function label(c,value,x,y,size,color,width,weight=500,align='left'){
  c.textAlign=align;
  c.textBaseline='middle';
  c.font=weight+' '+size+'px "Helvetica Neue", Arial, sans-serif';
  c.fillStyle=color;
  // Preserve full names and numbers. Canvas fits the label to its column.
  c.fillText(String(value),x,y,width);
}

function rect(c,x,y,w,h,fill){
  c.fillStyle=fill;
  c.fillRect(x,y,w,h);
}

function path(c,d,fill){
  c.fillStyle=fill;
  c.fill(new Path2D(d));
}

// Original skyline. The repeating facets and four-point star continue the
// Hub's blue and ice palette without depending on an external image.
function skyline(c){
  const sky=c.createLinearGradient(530,40,1660,180);
  sky.addColorStop(0,'#09183a');sky.addColorStop(.55,'#17387c');sky.addColorStop(1,'#145490');
  rect(c,0,0,W,184,sky);
  const glow=c.createRadialGradient(1305,198,12,1305,198,260);
  glow.addColorStop(0,'#79f8ff');glow.addColorStop(.65,'#2b96dc80');glow.addColorStop(1,'#206fff00');
  rect(c,980,0,620,184,glow);
  c.save();
  c.beginPath();c.rect(860,0,800,184);c.clip();
  for(let i=1;i<=95;i++){
    const x=885+i*191%790,y=i*109%160,r=i%6?.85:1.8;
    rect(c,x,y,r,r,'#e3faffbd');
  }
  for(const [x,y,r] of [[986,27,7],[1126,69,6],[1305,32,10],[1380,44,6],[1574,82,5]]){
    c.save();c.translate(x,y);c.scale(r,r);
    path(c,'M0 -1 L.18 -.18 1 0 .18 .18 0 1 -.18 .18 -1 0 -.18 -.18Z','#d1fdff');c.restore();
  }
  c.strokeStyle='#85eaff77';c.lineWidth=1.5;
  for(const r of [112,123,160]){
    c.beginPath();c.arc(1305,168,r,Math.PI,2*Math.PI);c.stroke();
  }
  path(c,'M875 184 L1080 125 1110 138 1168 95 1250 142 1355 137 1445 91 1484 112 1548 86 1572 102 1660 49 1660 184Z','#4277b0');
  path(c,'M1110 138 L1168 95 1192 109 1164 104 1153 120 1142 119Z M1360 136 L1445 91 1471 105 1446 102 1422 121 1413 116Z M1572 102 L1660 49 1660 68 1639 68 1612 92 1609 84Z','#76d4ee');
  path(c,'M866 184 L1070 145 1118 151 1198 127 1264 155 1346 157 1401 131 1453 143 1507 110 1566 132 1660 88 1660 184Z','#234c85');
  path(c,'M1186 184 L1186 171 1210 171 1210 158 1230 158 1230 118 1244 118 1251 98 1258 118 1269 118 1269 145 1282 145 1282 98 1305 52 1328 98 1328 145 1341 145 1341 118 1352 118 1359 98 1366 118 1380 118 1380 158 1400 158 1400 171 1424 171 1424 184Z','#0c244e');
  path(c,'M1282 98 L1305 52 1328 98 1305 79Z M1299 108 L1305 91 1311 108 1305 143Z M1248 127h6v15h-6Z M1356 127h6v15h-6Z','#7ff4ff');
  path(c,'M860 184 L992 149 1038 168 1106 139 1150 159 1185 153 1270 184 1375 184 1488 141 1544 150 1660 112 1660 184Z','#0a1a39');
  c.restore();
  rect(c,0,182,W,3,'#3ed6f2');
}

function page(spec,subtitle,p,position,total,contentHeight=H){
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=contentHeight;
  const c=canvas.getContext('2d'),L=spec.labels;
  c.direction=spec.locale==='ar'?'rtl':'ltr';
  rect(c,0,0,W,canvas.height,p.bg);
  skyline(c);
  path(c,'M73 19 L77 31 89 35 77 39 73 51 69 39 57 35 69 31Z','#62e8ff');
  label(c,['NOVA  SAPPHIRE',L['Alliance Hub'].toLocaleUpperCase(spec.locale),spec.season].join('    /    '),104,36,19,'#88e9ff',650,700);
  label(c,L['Rampage Bosses'],margin,92,57,'#ffffff',860,700);
  label(c,subtitle,margin,150,25,'#d9ebff',905,500);
  const foot=canvas.height-64;
  rect(c,margin,foot,W-2*margin,1,p.line);
  label(c,L.Server+' '+spec.server+(spec.day?'    /    '+spec.day:''),margin,foot+32,20,p.muted,413,600);
  const stamp=spec.source||('Nova Scout · '+L.Snapshot+(spec.stamp?'    '+spec.stamp:''));
  label(c,stamp,W/2,foot+32,20,p.muted,664,500,'center');
  label(c,total>1?L.Page+' '+position+' / '+total:'PvE',W-margin,foot+32,20,p.muted,240,600,'right');
  return c;
}

function standingsPage(spec,rows,peak,poster,position,total){
  const p=poster?night:light;
  const alliance=spec.board==='alliance';
  const L=spec.labels;
  const count=(poster&&spec.rows.length>rows.length?L['Top 10']+' / ':'')+spec.rows.length;
  const subtitle=[spec.scope,alliance?L.Alliances:L.Players,count,spec.filtered?L['Filtered standings']:'']
    .filter(Boolean).join('    /    ');
  const step=poster?82:51;
  const c=page(spec,subtitle,p,position,total,poster?328+step*rows.length:H);
  const power=!poster&&!alliance&&spec.rows.some(r=>r.power!=null);
  const tag=spec.rows.some(r=>r.tag);
  const size=poster?29:23;
  const start=tag?352:200,barLeft=power?787:846,barRight=power?1042:1238;
  const scoreRight=power?1342:W-margin-16;
  const head=(s,x,w,align='left')=>label(c,L[s].toLocaleUpperCase(spec.locale),x,226,18,p.muted,w,700,align);
  head('Rank',margin+18,108);
  if(tag)head('Tag',202,134);
  head(alliance?'Alliance':'Commander',start,barLeft-start-28);
  head('Damage',scoreRight,300,'right');
  if(power)head('Power',W-margin-16,224,'right');
  rect(c,margin,250,W-2*margin,2,p.line);
  rows.forEach((row,i)=>{
    const top=252+step*i,y=top+step/2,first=Number(row.rank)===1;
    if(!(i%2))rect(c,margin,top,W-2*margin,step,p.stripe);
    const accent=first?p.first:p.accent;
    if(first)rect(c,margin,top,5,step,accent);
    label(c,'#'+row.rank,margin+18,y,size,accent,105,700);
    if(tag)label(c,row.tag||'—',202,y,size-2,p.muted,134,600);
    label(c,row.name||row.tag||'—',start,y,size,p.ink,barLeft-start-28,600);
    const bar=barRight-barLeft,h=poster?14:9;
    rect(c,barLeft,y-h/2,bar,h,p.track);
    if(peak>0)rect(c,barLeft,y-h/2,bar*Number(row.score)/peak,h,first?p.first:p.bar);
    label(c,number(spec,row.score),scoreRight,y,size,p.ink,scoreRight-barRight-14,700,'right');
    if(power)label(c,row.power==null?'—':number(spec,row.power),W-margin-16,y,size-1,p.muted,224,500,'right');
  });
  return c.canvas;
}

function rewardPage(spec,groups,poster,position,total){
  const p=poster?night:light;
  const c=page({...spec,stamp:spec.rewardStamp,source:spec.rewardsSource},
    spec.labels.rewardTitle,p,position,total,poster?328+groups.length*138:H);
  label(c,spec.labels['Rank band'].toLocaleUpperCase(spec.locale),margin+18,226,18,p.muted,220,700);
  label(c,spec.labels['Rewards per commander'].toLocaleUpperCase(spec.locale),320,226,18,p.muted,700,700);
  rect(c,margin,250,W-2*margin,2,p.line);
  groups.forEach(({from,to,items},i)=>{
    const top=252+i*138;
    if(!(i%2))rect(c,margin,top,W-2*margin,138,p.stripe);
    const rank=from===to?'#'+from:'#'+from+' – '+to;
    label(c,rank,margin+18,top+69,31,from===1?p.first:p.accent,212,700);
    const lines=Math.ceil(items.length/2);
    items.forEach((item,j)=>{
      const x=320+j%2*644,y=top+69+(Math.floor(j/2)-(lines-1)/2)*40;
      label(c,number(spec,item.quantity)+' ×',x+98,y,23,p.accent,100,700,'right');
      label(c,item.name,x+115,y,23,p.ink,502,500);
    });
  });
  return c.canvas;
}

function chunks(items,limit){
  const sections=[];
  for(let i=0;i<items.length;i+=limit)sections.push(items.slice(i,i+limit));
  return sections;
}

export async function renderRampage(format,spec){
  const peak=spec.rows.reduce((n,row)=>Math.max(n,Number(row.score)),0);
  const rewards=spec.rewards.flatMap(tier=>chunks(tier.items,6).map(items=>({...tier,items})));
  if(format==='pdf'){
    // Balance pages so the final page never contains a lone rank.
    const pageCount=Math.ceil(spec.rows.length/16);
    const tables=chunks(spec.rows,pageCount?Math.ceil(spec.rows.length/pageCount):16);
    const tiers=chunks(rewards,6),total=tables.length+tiers.length;
    const pages=tables.map((rows,i)=>standingsPage(spec,rows,peak,false,i+1,total));
    tiers.forEach((group,i)=>pages.push(rewardPage(spec,group,false,tables.length+i+1,total)));
    try{return pdfFromCanvases(pages);}
    finally{for(const canvas of pages)canvas.width=0;}
  }
  const top=[...spec.rows].sort((a,b)=>a.rank-b.rank).slice(0,10);
  const canvas=top.length?standingsPage(spec,top,peak,true,1,1):rewardPage(spec,rewards,true,1,1);
  try{
    return await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.96));
  }finally{canvas.width=0;}
}
