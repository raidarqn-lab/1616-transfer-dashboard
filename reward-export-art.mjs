// Fixed print palette for paper, darker poster palette for image downloads.
// The starbursts are drawn on the page with no external fonts or artwork.
import {pdfFromCanvases} from './report-export.js?v=report-polish-20260926';
const width=1440,pad=54;
const paper={bg:'#fffdf7',stripe:'#f4f1e6',ink:'#192e36',muted:'#4b615a',accent:'#07565b',gold:'#885f0a',line:'#d3d6c6'};
const night={bg:'#081127',stripe:'#0e1f4a',ink:'#eaf2ff',muted:'#b5c7e8',accent:'#55e2f7',gold:'#ffd58b',line:'#354c76'};

function sky(c,rtl){
 c.save();
 if(rtl){c.translate(width,0);c.scale(-1,1);}
 c.beginPath();c.rect(0,0,width,198);c.clip();
 const wash=c.createLinearGradient(0,0,width,210);
 wash.addColorStop(0,'#061333');wash.addColorStop(.68,'#122d69');wash.addColorStop(1,'#07565b');
 c.fillStyle=wash;c.fillRect(0,0,width,198);
 for(const [x,y,r,hue] of [[1082,123,68,'#ffc86a'],[1340,154,86,'#a1f3eb'],[1226,65,113,'#60e8ff']]){
  const glow=c.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,hue+'8a');glow.addColorStop(1,hue+'00');
  c.fillStyle=glow;c.fillRect(x-r,y-r,r*2,r*2);
  c.fillStyle=hue;c.strokeStyle=hue;c.lineCap='round';
  for(let i=0;i<32;i++){
   const theta=Math.PI*i/16,dx=Math.cos(theta)*r,dy=Math.sin(theta)*r;
   const length=.65+((11*i)%7)/18;
   c.lineWidth=i%3===0?3:1.45;
   c.beginPath();c.moveTo(x+.18*dx,y+.18*dy);
   c.quadraticCurveTo(x+.48*dx,y+.48*dy-6,x+dx*length,y+dy*length+5);c.stroke();
   c.beginPath();c.arc(x+dx*(length+.12),y+dy*(length+.12)+9,1.8,0,2*Math.PI);c.fill();
  }
 }
 for(const [x,y,r] of [[965,112,8],[1111,26,6],[1372,32,10],[1226,65,19],[54,32,11]]){
  c.save();c.translate(x,y);c.scale(r,r);c.fillStyle='#fffade';
  c.fill(new Path2D('M0 -1 L.2 -.2 1 0 .2 .2 0 1 -.2 .2 -1 0 -.2 -.2Z'));c.restore();
 }
 c.fillStyle='#3ed6f2';c.fillRect(0,194,width,4);
 c.restore();
}

// An event's offered items are independent of its individual payouts. Separate
// the two in the report and never split a recipient's bundle across PDF pages.
function bundleLayout(active,poster){
 const offers=active.offers.length;
 const heading=360+Math.max(1,Math.ceil(offers/3))*27;
 const pages=[{height:heading,rows:[]}];
 for(const row of active.rows){
  const height=Math.max(poster?56:48,Math.ceil(row.items.length/2)*27+16);
  let page=pages.at(-1);
  if(!poster&&page.height+height>930&&page.rows.length){
   page={height:heading,rows:[]};pages.push(page);
  }
  page.rows.push({row,top:page.height,height});
  page.height+=height;
 }
 return pages;
}

const percentage=rate=>(rate*100).toFixed(1).replace(/\.0$/,'')+'%';
function drawBundle(c,text,spec,bundle,p){
 const {active,labels:L}=spec;
 const remaining=active.remaining==null?'':L['Remaining (estimate)']+'    '+active.remaining;
 text(L.Recipients+'   ·   '+active.rows.length,pad,230,340,25,p.ink,750);
 text(remaining,435,230,315,23,p.accent,700);
 text(active.note,width-pad,230,600,20,p.muted,500,'right');
 text(L['Offered rewards'],pad,272,1170,20,p.gold,700);
 const offers=active.offers.length?active.offers.map(it=>it.label):[L.Unknown];
 offers.forEach((v,i)=>text(v,pad+i%3*446,302+Math.floor(i/3)*27,426,20,p.ink,550));
 if(!bundle.rows.length)return;
 const headY=bundle.rows[0].top-24;
 const key=active.rows[0].rank?'Claim order':active.rows[0].position?'List position':'';
 text(L[key],pad+12,headY,155,18,p.muted,700);
 text(L.Player,238,headY,222,18,p.muted,700);
 text(L.Claims,596,headY,116,18,p.muted,700,'right');
 text(L['Claim time (ms)'],770,headY,152,18,p.muted,700,'right');
 text(L['Claimed rewards'],800,headY,554,18,p.muted,700);
 bundle.rows.forEach(({row:r,top,height},index)=>{
  const mid=top+height/2;
  if(index%2===0){c.fillStyle=p.stripe;c.fillRect(pad,top,width-pad*2,height);}
  const position=r.rank??r.position;
  text(position?'#'+position:'—',pad+12,mid,70,23,r.rank===1?p.gold:p.accent,750);
  text(r.tie,142,mid,76,17,p.muted,550);
  text(r.name||L.Unknown,238,r.bonus?mid-9:mid,224,22,p.ink,620);
  if(r.bonus)text(r.bonus,238,mid+12,224,16,p.gold,650);
  text(r.claims==null?'—':r.claims+' / '+r.recorded,596,mid-8,114,21,p.accent,700,'right');
  if(r.rate!=null)text(percentage(r.rate),596,mid+13,114,16,p.muted,600,'right');
  text(r.display||r.game||'—',770,mid,150,20,p.muted,550,'right');
  if(!r.items.length)text('—',800,mid,300,20,p.muted);
  const single=r.items.length===1,lines=Math.ceil(r.items.length/2);
  r.items.forEach((it,i)=>text(it.label,800+i%2*292,mid+(Math.floor(i/2)-(lines-1)/2)*27,
    single?560:277,single?21:19,p.ink,550));
 });
}

function page(spec,rows,poster,pageIndex=0,total=1,bundle=null){
 const {active,labels:L,rtl}=spec,p=poster?night:paper;
 const step=poster?(rows.length>70?48:rows.length>24?59:74):48;
 const canvas=document.createElement('canvas');
 const height=poster?(bundle?bundle.height+76:380+step*rows.length):1000;
 // Large bundles can be much taller than a standard 200-person reward list.
 const scale=Math.min(1,32000/height,Math.sqrt(16000000/(width*height)));
 canvas.width=Math.floor(width*scale);canvas.height=Math.floor(height*scale);
 const c=canvas.getContext('2d');
 c.scale(canvas.width/width,canvas.height/height);
 c.fillStyle=p.bg;c.fillRect(0,0,width,height);sky(c,rtl);
 function text(value,x,y,w,size,color,weight=500,align='left'){
  if(value==null||value==='')return;
  c.fillStyle=color;c.font=weight+' '+size+'px "Helvetica Neue", system-ui, sans-serif';
  c.textBaseline='middle';c.direction=rtl?'rtl':'ltr';
  c.textAlign=rtl?(align==='left'?'right':'left'):align;
  c.fillText(String(value),rtl?width-x:x,y,w);
 }
 text('NOVA  SAPPHIRE     /     '+L['Alliance Hub']+'     /     '+L.Rewards,80,33,820,18,'#84f2ff',700);
 text(bundle?spec.title+'   ·   '+active.label:spec.title,pad,90,860,bundle?46:54,'#fffdf7',750);
 const shared=bundle&&(active.sharedBy||active.sharedByUid);
 text(spec.owner+'   ·   '+(active.sender||L.Unknown),pad,151,shared?417:875,29,'#ffe3ae',650);
 if(shared)text(L['Shared by']+'   ·   '+(active.sharedBy||L.Unknown),500,151,421,25,'#b3f6ef',650);
 if(bundle)drawBundle(c,text,spec,bundle,p);
 else{
  const count=active.rows.length+(active.capacity?' / '+active.capacity:'');
  text(L.Recipients+'   ·   '+count,pad,234,460,27,p.ink,750);
  text(active.note,width-pad,234,825,22,p.muted,500,'right');
  const relative=active.rows.some(r=>r.game),absolute=active.rows.some(r=>r.utc);
  const delay=active.rows.some(r=>r.display);
  const timing=delay?L[spec.observer?'Observer delay':'Claim time (ms)']:[absolute?L.UTC:'',relative?L['Game time']:''].filter(Boolean).join(' / ');
  const end=spec.category==='gift'?L.Diamonds:active.rows.some(r=>r.bonus)?L.Bonus:'';
  const nameWidth=timing?422:774;
  const head=(v,x,w,align)=>text(v,x,284,w,18,p.muted,700,align);
  head(active.rows[0].rank?L[spec.observer?'Receipt order':'Claim order']:active.rows[0].position?L['List position']:'',pad+14,175);
  head(L.Player,268,nameWidth);head(timing,728,342);
  head(L.Claims,end?1200:1370,128,'right');head(end,1370,145,'right');
  const peak=Math.max(1,spec.denominator);
  rows.forEach((r,i)=>{
   const top=306+i*step,mid=top+step/2,size=Math.min(29,step*.48);
   if(i%2===0){c.fillStyle=p.stripe;c.fillRect(pad,top,width-pad*2,step);}
   const place=r.rank??r.position;
   text(place?'#'+place:'—',pad+14,mid,82,size,r.rank===1?p.gold:p.accent,750);
   text(r.tie,157,mid,88,size*.72,p.muted,550);
   text(r.name||L.Unknown,268,mid,nameWidth,size,p.ink,640);
   if(r.display||r.utc||r.game)text('\u2066'+(delay?(r.display||'—'):(r.utc||r.game))+'\u2069',728,mid,342,size*.83,p.muted);
   const right=end?1200:1370;
   if(r.claims!=null){
    const x=right-158;
    c.fillStyle=p.line;c.fillRect(rtl?width-x-55:x,mid-3,55,6);
    const w=Math.max(2,55*r.claims/peak);
    c.fillStyle=p.accent;c.fillRect(rtl?width-x-w:x,mid-3,w,6);
    text(r.claims+' / '+r.recorded,right,mid-8,101,Math.min(size,22),p.accent,750,'right');
    if(r.rate!=null)text(percentage(r.rate),right,mid+13,101,16,p.muted,600,'right');
   }
   text(end?(r.diamonds??r.bonus):'',1370,mid,140,size,p.gold,700,'right');
  });
 }
 c.fillStyle=p.line;c.fillRect(pad,height-56,width-pad*2,1);
 text('Nova Scout   /   '+active.label,pad,height-28,475,18,p.muted,650);
 text(L['First observed']+'    \u2066'+active.observed+' UTC\u2069',565,height-28,526,18,p.muted);
 text(total>1?L.Page+' '+(pageIndex+1)+' / '+total:L.Records+'  '+spec.records.length,
  width-pad,height-28,243,18,p.muted,600,'right');
 return canvas;
}

export async function renderReward(format,spec){
 const rows=spec.active.rows;
 const bundled=spec.category==='dig'||spec.category==='party'&&
  (spec.active.offers.length||spec.active.remaining!=null||rows.some(r=>r.items.length));
 const bundle=bundled?bundleLayout(spec.active,format!=='pdf'):null;
 if(format==='pdf'){
  const perPage=13,total=bundle?.length??Math.ceil(rows.length/perPage);
  // The shared PDF writer asks for pages in order. Keep only one rasterized
  // canvas at a time, including when numerous large bundles span many pages.
  const pages=Array.from({length:total},(_,i)=>({
   width,height:1000,toDataURL(...args){
    const canvas=page(spec,rows.slice(i*perPage,(i+1)*perPage),false,i,total,bundle?.[i]);
    try{return canvas.toDataURL(...args);}finally{canvas.width=1;}
   }
  }));
  return pdfFromCanvases(pages);
 }
 const canvas=page(spec,rows,true,0,1,bundle?.[0]);
 try{return await new Promise(resolve=>canvas.toBlob(resolve,format==='jpg'?'image/jpeg':'image/png',.95));}
 finally{canvas.width=1;}
}
