// All map coordinates are tile centers, including the 9 × 9 alliance center.
export const radius = {center:4, base:1, rock:1, beacon:1};
export function template(gap=1,x=500,y=500) {
  const center={kind:'center',x,y};
  const objects=[center];
  if(gap!==null){
    const sites=[];
    for(let row=-6;row<=6;row++) for(let col=-6;col<=6;col++){
      if(Math.abs(row)<2 && Math.abs(col)<2)continue;
      sites.push({kind:'base',x:x+col*(3+gap),y:y+row*(3+gap)});
    }
    objects.push(...nearest(sites,center).slice(0,100));
  }
  return {version:1,objects};
}
function nearest(sites,c){
  const distance=o=>(o.x-c.x)**2+(o.y-c.y)**2;
  return [...sites].sort((a,b)=>distance(a)-distance(b)||b.y-a.y||a.x-b.x);
}
export function validate(plan){
  if(plan?.version!==1||!Array.isArray(plan.objects)||plan.objects.length>250)return false;
  const occupied=new Set(),players=new Set();
  for(const [i,o] of plan.objects.entries()){
    if(!o||typeof o.kind!=='string'||!Object.hasOwn(radius,o.kind)||(o.kind==='center')!==(i===0))return false;
    if(o.locked!==undefined&&typeof o.locked!=='boolean')return false;
    if(o.key!==undefined){
      if(o.kind!=='base'||typeof o.key!=='string'||!o.key||o.key.length>180||players.has(o.key)||typeof o.name!=='string'||o.name.length>180)return false;
      players.add(o.key);
    }
    const r=radius[o.kind];
    if(![o.x,o.y].every(v=>Number.isInteger(v)&&v>=r&&v<=999-r))return false;
    for(let x=o.x-r;x<=o.x+r;x++) for(let y=o.y-r;y<=o.y+r;y++){
      const id=x*1000+y;
      if(occupied.has(id))return false;
      occupied.add(id);
    }
  }
  return plan.objects.length>0;
}
export function cleanPlan(input){
  if(!validate(input))throw Error('Invalid hive plan');
  return {version:1,objects:input.objects.map(({kind,x,y,locked,key,name})=>({
    kind,x,y,...(locked?{locked:true}:{}),...(key?{key,name}:{})
  }))};
}
export function move(plan,index,x,y,all=false,swap=false){
  const selected=plan.objects[index];
  if(!selected||selected.locked||all&&plan.objects.some(o=>o.locked))return false;
  // Dropping one base onto another exchanges the two positions.
  if(swap&&selected.kind==='base'&&!all){
    const other=plan.objects.find(o=>o!==selected&&o.kind==='base'&&Math.abs(o.x-x)<=1&&Math.abs(o.y-y)<=1);
    if(other){
      if(other.locked)return false;
      [selected.x,other.x]=[other.x,selected.x];
      [selected.y,other.y]=[other.y,selected.y];
      return true;
    }
  }
  if(all){
    const dx=x-selected.x,dy=y-selected.y;
    for(const o of plan.objects){o.x+=dx;o.y+=dy;}
  }else Object.assign(selected,{x,y});
  return validate(plan);
}
export function assign(site,player){
  if(site.kind!=='base'||site.locked)return false;
  if(player){site.key=String(player.key);site.name=player.name;}
  else{delete site.key;delete site.name;}
  return true;
}
export function fill(plan,roster){
  const placed=new Set(plan.objects.map(o=>o.key));
  const waiting=roster.filter(p=>!placed.has(String(p.key))).sort((a,b)=>
    String(b.allianceRank||'').localeCompare(String(a.allianceRank||''))||
    (Number(b.power)||0)-(Number(a.power)||0)||a.name.localeCompare(b.name));
  for(const site of nearest(plan.objects.filter(o=>o.kind==='base'&&!o.key&&!o.locked),plan.objects[0])){
    if(!waiting.length)break;
    assign(site,waiting.shift());
  }
}
export function toCSV(plan,names){
  const quote=v=>'"'+String(v).replace(/^(?=\s*[=+@\-])/, "'").replaceAll('"','""')+'"';
  return ['Player,X,Y',...plan.objects.filter(o=>o.key).map(o=>[quote(names.get(o.key)||o.name),o.x,o.y].join(','))].join('\r\n');
}
export function draftRequest(plan,title,record){
  return {action:'hub-content-save',kind:'event',status:'draft',alliance:'NvSP',
    id:record?.id||'',revision:record?.revision||0,title,body:'NvSP',startsAt:'',endsAt:'',
    payload:{hivePlan:cleanPlan(plan)}};
}
