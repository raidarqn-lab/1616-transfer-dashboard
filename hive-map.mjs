import {radius} from './hive-core.mjs?v=1';

export function frame(objects,width,height){
  const edge=(k,d)=>Math.max(...objects.map(o=>o[k]*d+radius[o.kind]));
  const left=-edge('x',-1),right=edge('x',1),top=edge('y',1),bottom=-edge('y',-1);
  return {x:(left+right)/2,y:(top+bottom)/2,scale:Math.min(width/Math.max(18,right-left+5),height/Math.max(18,top-bottom+5))};
}

export function drawMap(canvas,plan,names,view,{selected=-1,zone=false,preview=null,valid=true,exporting=false}={}){
  const w=exporting?canvas.width:canvas.clientWidth,h=exporting?canvas.height:canvas.clientHeight;
  if(!w||!h)return;
  const ratio=exporting?1:Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  const c=canvas.getContext('2d'),style=getComputedStyle(document.documentElement);
  const color=k=>style.getPropertyValue('--portal-'+k).trim();
  const ink=color('text'),paper=color('surface'),teal=color('accent'),line=color('border'),gold=color('warning');
  const s=view.scale,px=x=>w/2+(x-view.x)*s,py=y=>h/2-(y-view.y)*s;
  c.setTransform(ratio,0,0,ratio,0,0);
  c.fillStyle=color('raised');c.fillRect(0,0,w,h);
  c.fillStyle=paper;c.fillRect(px(-.5),py(999.5),1000*s,1000*s);
  const rect=(x,y,b,d,r,fill,stroke,lw=1)=>{
    c.beginPath();c.roundRect(x,y,b,d,r);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke();}
  };
  const label=(text,x,y,size,fill,max,weight=650)=>{
    c.font=weight+' '+size+'px system-ui';c.fillStyle=fill;c.textAlign='center';c.textBaseline='middle';
    c.fillText(text,x,y,max);
  };
  const step=s>=7?1:s>=2?5:25;
  c.lineWidth=1;c.strokeStyle=line;
  for(const [vertical,center,span] of [[true,view.x,w],[false,view.y,h]]){
    const start=Math.max(0,Math.floor((center-span/s/2)/step)*step);
    for(let i=start;i<=Math.min(1000,center+span/s/2+1);i+=step){
      const a=vertical?px(i-.5):py(i-.5);
      c.globalAlpha=i%5===0?.56:.22;
      c.beginPath();c.moveTo(vertical?a:0,vertical?0:a);c.lineTo(vertical?a:w,vertical?h:a);c.stroke();
    }
  }
  c.globalAlpha=1;
  if(zone){
    const center=plan.objects[0],x=px(center.x-20.5),y=py(center.y+20.5);
    c.globalAlpha=.09;c.fillStyle=teal;c.fillRect(x,y,41*s,41*s);c.globalAlpha=1;
    c.setLineDash([7,4]);rect(x,y,41*s,41*s,0,null,teal,2);c.setLineDash([]);
  }
  function paint(o,i,ghost=false){
    const x=px(o.x),y=py(o.y),size=(2*radius[o.kind]+.91)*s,a=size/2;
    if(x+a<0||x-a>w||y+a<0||y-a>h)return;
    const focus=selected===i,base=o.kind==='base',center=o.kind==='center';
    const accent=ghost&&!valid?color('danger'):center||o.kind==='beacon'?gold:o.kind==='rock'?color('muted'):teal;
    const active=base&&o.key;
    c.save();c.translate(x,y);
    c.globalAlpha=ghost?.8:1;
    if(!active&&base)c.setLineDash([Math.max(2,s*.3),Math.max(2,s*.2)]);
    rect(-a,-a,size,size,size*.13,active?color('primary'):center?color('warning-surface'):paper,active?paper:accent,1.2);
    c.setLineDash([]);
    if(focus||ghost)rect(-a-2,-a-2,size+4,size+4,size*.16,null,ghost?accent:color('danger'),3);
    const text=active?color('on-primary'):accent;
    if(center){
      c.strokeStyle=gold;c.lineWidth=size*.022;
      for(const r of [.26,.20]){
        c.beginPath();
        for(let j=0;j<6;j++)c.lineTo(Math.sin(j*Math.PI/3)*size*r,Math.cos(j*Math.PI/3)*size*r-size*.105);
        c.closePath();c.stroke();
      }
      label('✦',0,-size*.11,size*.27,gold,size*.45);
      label('NvSP',0,size*.265,size*.166,gold,size*.88,800);
    }else if(base){
      const name=names.get(o.key)||o.name;
      const chars=Array.from(name||'');
      const short=chars.length>7?chars.slice(0,6).join('')+'…':name;
      const numberOnly=!exporting&&size<48;
      const caption=active&&!numberOnly?(exporting||size>76?name:short):String(i).padStart(2,'0');
      if(size>9)label(caption,0,size>=56?-size*.105:0,Math.min(exporting?40:16,size*(numberOnly?.46:.32)),text,size*.91);
    }else label(o.kind==='rock'?'▲':'⚑',0,size>=56?-size*.11:0,size*.48,text,size*.8);
    if(size>=56)label(o.x+' · '+o.y,0,size*(center?.425:.24),Math.min(exporting?26:12,size*(center?.08:.18)),center?ink:text,size*.90,500);
    if(o.locked){c.fillStyle=color('warning-surface');c.beginPath();c.arc(a*.73,-a*.73,a*.21,0,2*Math.PI);c.fill();c.strokeStyle=gold;c.lineWidth=1;c.stroke();}
    c.restore();
  }
  plan.objects.forEach((o,i)=>{if(i!==selected)paint(o,i);});
  if(plan.objects[selected])paint(plan.objects[selected],selected);
  if(preview)paint(preview,-1,true);
}
