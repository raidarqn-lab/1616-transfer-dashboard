const el=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
const fmt=new Intl.NumberFormat();
function literal(tag,text){const node=el(tag,text);node.translate=false;return node;}
function button(text,run){const node=el('button',text);node.type='button';node.onclick=run;return node;}
const read=(call,params)=>call({action:'player-search',operation:'meteorite',...params}).then(data=>{
  if(!data?.allowed||!Array.isArray(data.results))throw Error();
  return data;
});
export function selectStandings(rows,round,board,query=''){
  const search=query.trim().toLowerCase();
  return rows.filter(r=>r.round===round&&r.board===board&&
    [r.tag,r.name,r.server].some(value=>String(value||'').toLowerCase().includes(search))).sort((a,b)=>a.rank-b.rank);
}
export function missingRanks(rows){
  const places=new Set(rows.map(r=>r.rank));
  return Array.from({length:Math.max(0,...places)},(_,i)=>i+1).filter(rank=>!places.has(rank));
}
export function setupMeteorite({call,openPlayer,onTabChange}){
  const root=document.querySelector('[data-section="meteorite"]');
  const panel=el('section'),head=el('div'),date=el('select'),summary=el('div'),tools=el('div'),search=el('input'),results=el('div');
  panel.className='panel meteor-board';head.className='meteor-head';tools.className='meteor-tools';summary.className='meteor-rounds';
  date.setAttribute('aria-label','Server date');date.onchange=()=>load(date.value);
  head.append(el('h2','Meteorite Iron War'),date);
  let version=0,rows=[],round=1,board='alliance';
  const alliance=button('Alliance standings',()=>switchBoard('alliance'));
  const players=button('Individual standings',()=>switchBoard('player'));
  function switchBoard(next){board=next;onTabChange?.(board);search.value='';draw();}
  search.type='search';search.placeholder='Search players or alliances';search.setAttribute('aria-label',search.placeholder);
  search.oninput=draw;tools.append(alliance,players,search);
  panel.append(head,summary,tools,results);root.replaceChildren(panel);
  function draw(){
    for(const [i,b] of [...summary.children].entries())b.setAttribute('aria-pressed',String(i+1===round));
    alliance.setAttribute('aria-pressed',String(board==='alliance'));players.setAttribute('aria-pressed',String(board==='player'));
    results.replaceChildren();
    const isAlliance=board==='alliance',all=selectStandings(rows,round,board),missing=missingRanks(all);
    if(missing.length){
      const note=el('p');note.append(el('span','Ranks missing from the upload'),literal('b',' · '+missing.join(', ')));results.append(note);
    }
    if(!isAlliance)results.append(el('p','Scores use the precision shown in game. Select a linked name to open its profile.'));
    const table=el('table'),thead=el('thead'),h=el('tr'),body=el('tbody');
    for(const label of ['Rank',isAlliance?'Alliance':'Player','Score']){
      const th=el('th',label);th.scope='col';h.append(th);
    }
    thead.append(h);table.append(thead,body);
    for(const r of selectStandings(rows,round,board,search.value)){
      const tr=el('tr'),identity=el('td'),tag=literal('small','['+r.tag+']'+(r.server?' #'+r.server:''));
      const name=r.key?button(r.name,()=>openPlayer({key:r.key,name:r.name})):literal('strong',r.name);
      name.translate=false;identity.append(name,tag);tr.classList.toggle('meteor-home',r.tag==='NvSP');
      tr.append(literal('td','#'+r.rank),identity,literal('td',isAlliance?fmt.format(Number(r.score)):r.score));body.append(tr);
    }
    results.append(body.children.length?table:el('p','No results'));
  }
  async function load(eventDay){
    const request=++version;results.replaceChildren(el('p','Loading…'));summary.replaceChildren();tools.hidden=true;
    try{
      const data=await read(call,{eventDay});if(request!==version)return;
      rows=data.results;date.replaceChildren(...data.dates.map(d=>literal('option',d)));
      date.value=eventDay||data.dates[0]||'';search.value='';
      if(!rows.length){results.replaceChildren(el('p','No confirmed activity yet'));return;}
      for(const n of [1,2]){
        const home=rows.find(r=>r.board==='alliance'&&r.round===n&&r.tag==='NvSP');
        const pick=button('',()=>{round=n;draw();});
        pick.append(el('span',n===1?'Round 1':'Round 2'),literal('b',home?'NvSP  #'+home.rank:'NvSP  —'),literal('strong',home?fmt.format(Number(home.score)):'—'));
        summary.append(pick);
      }
      tools.hidden=false;draw();
    }catch{if(request===version)results.replaceChildren(button('Try Again',()=>load(eventDay)));}
  }
  window.addEventListener('nova-meteorite-open',({detail})=>{
    if(['player','alliance'].includes(detail?.tab))board=detail.tab;
    onTabChange?.(board);
    load(date.value||undefined);
  });
}
export async function renderMeteoriteHistory(body,call,playerKey){
  const panel=el('section');panel.className='player-info-card';panel.append(el('p','Loading…'));body.append(panel);
  try{
    const {results}=await read(call,{playerKey});if(!panel.isConnected)return;
    panel.replaceChildren();
    if(!results.length){panel.append(el('p','No confirmed activity yet'));return;}
    panel.append(el('h3','Meteorite Iron War'));
    const list=el('dl');
    for(const r of results){
      const entry=el('div'),title=el('dt');title.append(literal('span',r.date+' · '),el('span',r.round===1?'Round 1':'Round 2'));
      entry.append(title,literal('dd','#'+r.rank+' · '+r.score+' · ['+r.tag+']'));list.append(entry);
    }
    panel.append(list);
  }catch{panel.replaceChildren(button('Try Again',()=>{panel.remove();renderMeteoriteHistory(body,call,playerKey);}));}
}
