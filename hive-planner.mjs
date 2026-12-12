import {loadCurrentRoster} from './hub-roster-data.mjs?v=batch-1';
import {template,radius,validate,cleanPlan,move,fill,assign,draftRequest,toCSV} from './hive-core.mjs?v=1';
import {frame,drawMap} from './hive-map.mjs?v=1';

const labels={center:'Alliance Center',base:'Base',rock:'Mountain',beacon:'Beacon'};
const markup=`
  <header><div><small>NvSP · 1616</small><h2>Hive Planner</h2></div>
    <div class="hp-row">
      <select id="hp-plans" aria-label="Saved plans"><option value="">New plan</option></select>
      <input id="hp-title" maxlength="60" aria-label="Plan name" placeholder="Plan name">
      <button id="hp-save" class="hp-main">Save plan</button>
    </div>
  </header>
  <div class="hp-line"><div class="hp-row">
    <span><b id="hp-count"></b> <span>Assigned</span></span>
    <span><b id="hp-free"></b> <span>Open bases</span></span>
    <span><b id="hp-away"></b> <span>Former members</span></span>
  </div><div class="hp-row">
    <button id="hp-import">Import JSON</button><input id="hp-file" type="file" accept=".json" hidden>
    <button id="hp-json">JSON</button><button id="hp-csv">CSV</button><button id="hp-png">PNG</button>
  </div></div>
  <span id="hp-status" role="status"></span>
  <div class="hp-grid">
    <div class="hp-stage">
      <div class="hp-tools hp-row">
        <select id="hp-layout" aria-label="Layout">
          <option value="1">Spaced · 100</option><option value="0">Compact · 100</option><option value="">Empty map</option>
        </select><button id="hp-new">New plan</button>
        <button id="hp-undo" title="Undo" aria-label="Undo">↶</button><button id="hp-redo" title="Redo" aria-label="Redo">↷</button>
        <button id="hp-zone" title="Recharge area" aria-label="Recharge area" aria-pressed="false">41 × 41</button>
        <div class="hp-row hp-zoom"><button id="hp-minus" aria-label="Zoom out">−</button><button id="hp-fit">Fit map</button><button id="hp-plus" aria-label="Zoom in">+</button></div>
      </div>
      <canvas id="hp-map" tabindex="0" aria-label="Hive map"></canvas>
      <div class="hp-line hp-note"><span id="hp-tip">Drag a base to move it. Drag the grid to pan.</span><b id="hp-coords" translate="no" dir="ltr"></b></div>
    </div>
    <aside>
      <div class="hp-row hp-build">
        <button data-place="base">+ <span>Base</span></button><button data-place="rock">+ <span>Mountain</span></button><button data-place="beacon">+ <span>Beacon</span></button>
      </div>
      <div class="hp-detail">
        <div class="hp-row"><strong id="hp-object" dir="auto"></strong><button id="hp-lock">Lock</button></div>
        <form class="hp-row" id="hp-move">
          <label>X<input required type="number" min="0" max="999" id="hp-x"></label>
          <label>Y<input required type="number" min="0" max="999" id="hp-y"></label>
          <button>Move</button>
        </form>
        <label class="hp-row" id="hp-shift"><input type="checkbox" id="hp-all" checked> <span>Move whole hive</span></label>
        <div class="hp-row"><button id="hp-release">Unassign</button><button id="hp-delete">Remove</button></div>
      </div>
      <div class="hp-row hp-auto"><strong>NvSP</strong><button id="hp-fill" class="hp-main">Auto-fill</button></div>
      <small>Fills open bases by rank, then power. Existing assignments stay in place.</small>
      <input type="search" id="hp-search" placeholder="Search players" aria-label="Search players">
      <div id="hp-roster"></div>
    </aside>
  </div>
  <div class="hp-line hp-bottom"><button id="hp-refresh">Refresh</button></div>`;

function download(blob,extension){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='NvSP-hive.'+extension;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}

export function setupHive({call}){
  const root=document.createElement('section');
  root.className='hub-section hive';root.dataset.section='hive';root.hidden=true;
  root.innerHTML=markup;
  document.querySelector('main>footer').before(root);
  const el=id=>root.querySelector('#hp-'+id),canvas=el('map'),title=el('title'),plans=el('plans');
  let plan=template(),roster=[],names=new Map(),records=[],record=null,selected=0;
  let view,zone=false,placing='',drag=null,dirty=false,busy=false,history=[],future=[],loaded=false;
  const status=(message,error=false)=>{el('status').textContent=message;el('status').classList.toggle('hp-error',error);};
  const guard=()=>!dirty||confirm(el('discard').textContent);
  const notice=document.createElement('span');notice.id='hp-discard';notice.hidden=true;
  notice.textContent='Discard unsaved changes?';root.append(notice);
  function coords(o,index){
    const name=names.get(o.key)||o.name;
    el('coords').textContent=(index?'#'+index+'   ':'')+(name?name+'   ':'')+'X '+o.x+'   Y '+o.y;
  }
  const hit=p=>plan.objects.findIndex(o=>Math.max(Math.abs(o.x-p.x),Math.abs(o.y-p.y))<=radius[o.kind]);
  const point=e=>{
    const r=canvas.getBoundingClientRect();
    return {x:Math.round(view.x+(e.clientX-r.left-r.width/2)/view.scale),y:Math.round(view.y-(e.clientY-r.top-r.height/2)/view.scale)};
  };
  const draw=(temp={})=>{if(view)drawMap(canvas,plan,names,view,{selected,zone,...temp});};
  function fit(){
    if(!canvas.clientWidth)return;
    view=frame(plan.objects,canvas.clientWidth,canvas.clientHeight);draw();
  }
  function place(kind){
    placing=kind;
    for(const button of root.querySelectorAll('[data-place]'))button.setAttribute('aria-pressed',String(button.dataset.place===kind));
    el('tip').textContent=kind?'Select a clear spot on the map.':'Drag a base to move it. Drag the grid to pan.';
  }
  function changed(){
    dirty=true;status('Unsaved changes');el('save').disabled=busy||!loaded;
  }
  function commit(edit,select=selected){
    if(busy)return false;
    const next=structuredClone(plan);
    if(edit(next)===false||!validate(next)){
      status('Check locks, overlaps and map boundaries.',true);draw();return false;
    }
    if(JSON.stringify(next)===JSON.stringify(plan))return true;
    history.push(plan);if(history.length>60)history.shift();
    future=[];plan=next;selected=select;changed();render();return true;
  }
  function travel(from,to){
    if(!from.length||busy)return;
    to.push(plan);plan=from.pop();selected=Math.min(selected,plan.objects.length-1);place('');changed();render();
  }
  function focus(index){
    selected=index;place('');
    const o=plan.objects[index];
    if(Math.abs(o.x-view.x)*view.scale>canvas.clientWidth*.42||Math.abs(o.y-view.y)*view.scale>canvas.clientHeight*.42){
      view.x=o.x;view.y=o.y;
    }
    render();
  }
  function renderRoster(){
    const lookup=new Map();
    plan.objects.forEach((o,i)=>{if(o.key)lookup.set(o.key,i);});
    const list=el('roster'),query=el('search').value.trim().toLocaleLowerCase();
    const rows=document.createDocumentFragment();
    for(const p of roster){
      const key=String(p.key),idx=lookup.get(key);
      if(!p.name.toLocaleLowerCase().includes(query))continue;
      const btn=document.createElement('button'),text=document.createElement('b'),tag=document.createElement('span');
      text.textContent=p.name;text.dir='auto';btn.translate=false;
      btn.setAttribute('aria-pressed',String(idx===selected));
      tag.textContent=idx?'#'+idx:(p.allianceRank||'')+' ＋';btn.append(text,tag);
      btn.onclick=()=>{
        if(idx){focus(idx);return;}
        const current=plan.objects[selected];
        const target=current.kind==='base'&&!current.key&&!current.locked?selected:plan.objects.findIndex(o=>o.kind==='base'&&!o.locked&&!o.key);
        if(target<0){status('No open bases',true);return;}
        if(commit(next=>assign(next.objects[target],p),target))focus(target);
      };
      rows.append(btn);
    }
    list.replaceChildren(rows);
    el('count').textContent=[...lookup.keys()].filter(k=>names.has(k)).length+' / '+roster.length;
    el('free').textContent=plan.objects.filter(o=>o.kind==='base'&&!o.key&&!o.locked).length;
    el('away').textContent=[...lookup.keys()].filter(k=>!names.has(k)).length;
    el('fill').disabled=!roster.length||busy;
  }
  function render(){
    const o=plan.objects[selected],player=names.get(o.key)||o.name;
    const label=el('object');label.translate=!player;label.textContent=player||labels[o.kind];
    el('x').value=o.x;el('y').value=o.y;
    el('lock').textContent=o.locked?'Unlock':'Lock';
    el('shift').hidden=selected!==0;
    el('delete').hidden=!selected;el('delete').disabled=!!o.locked;
    el('release').hidden=!o.key;el('release').disabled=!!o.locked;
    for(const field of el('move').elements)field.disabled=!!o.locked;
    el('undo').disabled=!history.length;el('redo').disabled=!future.length;
    coords(o,selected);
    renderRoster();draw();
  }
  function open(next,entry=null){
    plan=cleanPlan(next);record=entry;selected=0;dirty=false;history=[];future=[];place('');
    const baseName='NvSP '+new Intl.DateTimeFormat('sv-SE').format(new Date());
    let suggested=baseName;
    for(let i=2;records.some(r=>r.title===suggested);i++)suggested=baseName+' · '+i;
    title.value=entry?.title||suggested;
    plans.value=entry?.id||'';el('all').checked=true;status('');render();fit();
  }
  function options(){
    while(plans.options.length>1)plans.remove(1);
    for(const entry of records){
      const option=new Option(entry.title,entry.id);option.translate=false;plans.add(option);
    }
    plans.value=record?.id||'';
  }
  function pending(value){
    busy=value;root.querySelector('.hp-grid').inert=value;
    for(const id of ['refresh','save','plans','title','import'])el(id).disabled=value;
    el('save').disabled=value||!loaded;
  }
  async function load(){
    if(busy||!guard())return;
    pending(true);status('Loading…');
    try{
      const [data,players]=await Promise.all([call({action:'hub-content-list'}),loadCurrentRoster(call,{force:loaded})]);
      if(!Array.isArray(data))throw Error();
      records=data.filter(r=>r.kind==='event'&&r.status==='draft'&&r.alliance==='NvSP'&&validate(r.payload?.hivePlan));
      roster=players;names=new Map(roster.map(p=>[String(p.key),p.name]));
      const entry=records.find(r=>r.id===record?.id)||records[0];
      options();open(entry?.payload.hivePlan||template(),entry);loaded=true;
    }catch{status('Could not load plans and roster. Refresh to retry.',true);}
    finally{pending(false);render();}
  }
  el('refresh').onclick=load;
  title.oninput=changed;
  el('save').onclick=async()=>{
    if(!title.value.trim()){title.focus();status('Plan name',true);return;}
    if(!loaded||busy)return;
    if(records.some(r=>r.id!==record?.id&&r.title===title.value.trim())){
      title.focus();status('Choose a different plan name.',true);return;
    }
    pending(true);status('Saving…');
    try{
      const req=draftRequest(plan,title.value.trim(),record);
      for(const o of req.payload.hivePlan.objects)if(names.has(o.key))o.name=names.get(o.key);
      const saved=await call(req);
      if(!saved?.id||saved.revision==null)throw Error();
      record={...req,id:saved.id,revision:saved.revision};
      records=[record,...records.filter(r=>r.id!==record.id)];options();dirty=false;status('Saved for leadership');
    }catch{status('Could not save. Export JSON before refreshing.',true);}
    finally{pending(false);render();}
  };
  function newPlan(){
    if(!guard()){plans.value=record?.id||'';return;}
    open(template(el('layout').value===''?null:Number(el('layout').value)));
  }
  plans.onchange=()=>{
    const entry=records.find(r=>String(r.id)===plans.value);
    if(!entry)return newPlan();
    if(guard())open(entry.payload.hivePlan,entry);else plans.value=record?.id||'';
  };
  el('new').onclick=newPlan;
  el('undo').onclick=()=>travel(history,future);
  el('redo').onclick=()=>travel(future,history);
  el('fill').onclick=()=>commit(next=>fill(next,roster));
  el('zone').onclick=()=>{zone=!zone;el('zone').setAttribute('aria-pressed',String(zone));draw();};
  el('search').oninput=renderRoster;
  el('lock').onclick=()=>commit(next=>{const site=next.objects[selected];site.locked=!site.locked;});
  el('release').onclick=()=>commit(next=>assign(next.objects[selected],null));
  el('delete').onclick=()=>commit(next=>{if(!selected||next.objects[selected].locked)return false;next.objects.splice(selected,1);},0);
  const moveTo=(x,y)=>commit(next=>move(next,selected,x,y,!selected&&el('all').checked));
  el('move').onsubmit=e=>{e.preventDefault();if(moveTo(el('x').valueAsNumber,el('y').valueAsNumber))fit();};
  for(const button of root.querySelectorAll('[data-place]'))button.onclick=()=>place(placing===button.dataset.place?'':button.dataset.place);
  function zoom(factor){
    const o=plan.objects[selected];
    view.scale=Math.min(110,Math.max(.25,view.scale*factor));
    if(factor>1){view.x=o.x;view.y=o.y;}draw();
  }
  el('plus').onclick=()=>zoom(1.45);el('minus').onclick=()=>zoom(1/1.45);el('fit').onclick=fit;
  canvas.onpointerdown=e=>{
    if(!view||!e.isPrimary||e.button!==0||busy)return;
    const p=point(e),index=hit(p);
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,view:{...view},index,p};
  };
  function destination(e){
    const p=point(e),o=plan.objects[drag.index];
    return {x:o.x+p.x-drag.p.x,y:o.y+p.y-drag.p.y};
  }
  canvas.onpointermove=e=>{
    if(!drag&&view&&e.pointerType==='mouse'){
      const index=hit(point(e));
      coords(plan.objects[index]||plan.objects[selected],index<0?selected:index);
      return;
    }
    if(!drag||drag.id!==e.pointerId||placing)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    drag.moved=true;
    if(drag.index<0||plan.objects[drag.index].locked){
      view.x=drag.view.x-dx/view.scale;view.y=drag.view.y+dy/view.scale;draw();return;
    }
    const p=destination(e);
    const temp=structuredClone(plan);
    const valid=move(temp,drag.index,p.x,p.y,!drag.index&&el('all').checked,true);
    el('coords').textContent='X '+p.x+'   Y '+p.y;
    draw({preview:temp.objects[drag.index],valid});
  };
  canvas.onpointerup=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const {index,moved}=drag;
    if(placing){
      const o={kind:placing,...point(e)};
      if(commit(next=>{next.objects.push(o);},plan.objects.length))place('');
    }else if(index>=0){
      if(!moved)focus(index);
      else if(!plan.objects[index].locked){
        const p=destination(e);selected=index;commit(next=>move(next,index,p.x,p.y,!index&&el('all').checked,true));render();
      }
    }
    drag=null;
  };
  canvas.onpointerleave=()=>coords(plan.objects[selected],selected);
  canvas.onlostpointercapture=()=>{drag=null;draw();};
  canvas.onkeydown=e=>{
    if(e.key==='Escape')place('');
    const delta={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(delta){e.preventDefault();const o=plan.objects[selected];moveTo(o.x+delta[0],o.y+delta[1]);}
  };
  el('json').onclick=()=>download(new Blob([JSON.stringify(cleanPlan(plan))],{type:'application/json'}),'json');
  el('csv').onclick=()=>download(new Blob(['\ufeff',toCSV(plan,names)],{type:'text/csv;charset=utf-8'}),'csv');
  el('png').onclick=()=>{
    const img=document.createElement('canvas');img.width=img.height=3200;
    drawMap(img,plan,names,frame(plan.objects,img.width,img.height),{zone,exporting:true});
    img.toBlob(blob=>{if(blob)download(blob,'png');});
  };
  el('import').onclick=()=>el('file').click();
  el('file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file)return;
    try{
      if(file.size>500000)throw Error();
      const next=cleanPlan(JSON.parse(await file.text()));
      if(!busy&&guard()){open(next);changed();}
    }catch{status('Invalid hive plan',true);}
  };
  window.addEventListener('nova-roster-imported',async()=>{
    try{
      const players=await loadCurrentRoster(call,{force:true});
      roster=players;names=new Map(players.map(p=>[String(p.key),p.name]));render();
    }catch{status('Could not load plans and roster. Refresh to retry.',true);}
  });
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
  new ResizeObserver(fit).observe(canvas);
  window.addEventListener('nova-theme-change',()=>requestAnimationFrame(()=>draw()));
  open(plan);load();
}
