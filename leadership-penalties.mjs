import {shortcuts,incidentName,penaltyState,symbol,formatted,appendAttribution} from './player-penalties.mjs?v=4';

const normalize=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
const t=label=>window.NovaHubI18n?.t(label)||label;
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function button(label,fn,cls){
  const b=el('button',label,cls);b.type='button';b.onclick=fn;return b;
}
function identity(name){
  const label=el('bdi',name);label.setAttribute('translate','no');return label;
}
function search(label){
  const input=el('input');input.type='search';input.autocomplete='off';input.placeholder=label;
  input.setAttribute('aria-label',label);return input;
}
export function recentPenalties(data,filter,query,translate=x=>x){
  const players=new Map(data.players.map(p=>[p.key,p]));
  const q=normalize(query);
  // Server days start at 02:00 UTC. Automatic rows have no staff timestamp.
  const stamp=e=>Date.parse(e.reversedAt||e.recordedAt||e.day+'T02:00:00Z');
  return data.entries.filter(e=>{
    if(!players.has(e.playerKey))return false;
    if(filter!=='all'&&filter!==(e.automatic?'automatic':e.reversed?'reversed':'manual'))return false;
    const reason=incidentName(e.category);
    return !q||normalize([players.get(e.playerKey).name,e.recordedBy,e.reversedBy,reason,translate(reason),e.day].join(' ')).includes(q);
  }).sort((a,b)=>stamp(b)-stamp(a));
}

export function setupLeadershipPenalties({call,openPlayer}){
  const root=document.querySelector('[data-section="penalties"]');
  let session,writing;
  function close(){session=null;root.replaceChildren();}
  function open(){
    close();
    const desk=el('div',null,'pen-desk');root.append(desk);session=desk;
    let data,selected,expanded=false,limit=20,busy=false;
    const active=()=>session===desk&&!root.hidden;
    const head=el('header'),title=el('div'),refresh=button('Refresh',()=>load());
    title.append(el('small','NvSP · R4 / R5'),el('h2','Penalties'));head.append(title,refresh);
    const grid=el('div',null,'pen-grid'),quick=el('div',null,'pen-card'),feed=el('div',null,'pen-card');
    const notice=el('div',null,'pen-notice');notice.setAttribute('role','status');
    const pick=search('Find an NvSP player'),matches=el('div',null,'pen-matches'),picked=el('div',null,'pen-pick');
    const day=el('input'),dateLabel=el('label'),tiles=el('div',null,'pen-grid-tiles');
    day.type='date';day.required=true;dateLabel.append(el('span','Server date'),day);
    const more=button('All categories',()=>{expanded=!expanded;paintQuick();});
    const status=el('div',null,'pen-status');status.setAttribute('role','status');
    quick.append(el('h3','Quick entry'),pick,matches,picked,dateLabel,
      el('small','One tap saves immediately. Use Undo to reverse an entry.'),tiles,more,status);
    const buttons=shortcuts.map(([key,label,path])=>{
      const tile=button(null,()=>save('avr-add',{playerKey:selected,day:day.value,category:key}));
      tile.title=incidentName(key);tile.setAttribute('aria-label',incidentName(key));
      const mark=el('b');tile.append(symbol(path),el('span',label),mark);tiles.append(tile);
      return {key,tile,mark};
    });
    const tools=el('div',null,'pen-tools'),query=search('Player, leader or reason'),filter=el('select');
    filter.setAttribute('aria-label','Filter history');
    for(const [key,label] of [['all','All entries'],['manual','Applied by leadership'],['automatic','Automatic'],['reversed','Reversed']]){
      const opt=el('option',label);opt.value=key;filter.append(opt);
    }
    const list=el('div',null,'pen-list'),count=el('b'),caption=el('h3');
    caption.append(el('span','Recent history'),count);
    tools.append(query,filter);
    feed.append(caption,el('small','Current roster · Last 28 server days · Action times are local'),tools,list,
      el('small','VS, donations and Storm attendance update automatically. Correct automatic entries at the source.'));
    grid.append(quick,feed);desk.append(head,notice);
    function choose(key){
      selected=key;pick.value='';status.replaceChildren();paintQuick();
      if(!key)pick.focus();
    }
    function results(){
      matches.replaceChildren();
      const q=normalize(pick.value);
      const players=data.players.filter(p=>normalize(p.name).includes(q));
      for(const p of players){
        const row=button(null,()=>choose(p.key));row.append(identity(p.name));matches.append(row);
      }
      if(!players.length)matches.append(el('small','No players found.'));
    }
    function paintQuick(){
      const player=data.players.find(p=>p.key===selected);
      pick.hidden=matches.hidden=!!player;picked.hidden=!player;
      picked.replaceChildren();
      if(player)picked.append(identity(player.name),button('Change player',()=>choose(null)));
      else results();
      more.textContent=expanded?'Fewer categories':'All categories';more.setAttribute('aria-expanded',String(expanded));
      const entries=data.entries.filter(r=>r.playerKey===selected);
      buttons.forEach(({key,tile,mark},i)=>{
        const state=penaltyState(key,day.value,data.today,entries);
        tile.hidden=i>5&&!expanded;tile.disabled=!player||state!=='available'||!day.validity.valid;
        mark.textContent=state==='recorded'?'✓':'+';
      });
    }
    function undo(e){
      return button('Undo',()=>save('avr-undo',{id:e.id,playerKey:e.playerKey}),'pen-undo');
    }
    function history(){
      const rows=recentPenalties(data,filter.value,query.value,t);
      list.replaceChildren();count.textContent=rows.length;
      if(!rows.length)list.append(el('p','No matching entries.'));
      for(const e of rows.slice(0,limit)){
        const member=data.players.find(p=>p.key===e.playerKey);
        const row=el('article'),copy=el('div',null,'pen-reason'),player=button(null,()=>openPlayer(member),'pen-person');
        player.append(identity(member.name));
        const reason=el(e.reversed?'s':'strong',incidentName(e.category));
        copy.append(player,reason);
        if(e.value!=null)copy.append(el('small',Number(e.value).toLocaleString(document.documentElement.lang||'en')));
        appendAttribution(copy,e);row.append(formatted(e.day,true),copy);
        row.append(e.automatic||e.reversed?el('span',e.automatic?'Automatic':'Reversed','pen-badge'):undo(e));
        list.append(row);
      }
      if(rows.length>limit)list.append(button('Show more',()=>{limit+=20;history();}));
    }
    function render(result){
      if(!active())return;
      if(result?.allowed===false){desk.replaceChildren(el('p','Access denied'));session=null;return;}
      if(!result?.allowed||!Array.isArray(result.players)||!Array.isArray(result.entries))throw Error();
      if(!day.value||day.value===data?.today)day.value=result.today;
      day.max=result.today;data=result;notice.replaceChildren();status.replaceChildren();
      if(!data.players.some(p=>p.key===selected))selected=null;
      if(!grid.isConnected)desk.append(grid);
      paintQuick();history();
    }
    function failure(){
      if(!active())return;
      grid.remove();notice.replaceChildren(el('p','Unable to verify penalty history.'),button('Try Again',()=>load()));
    }
    function lock(value){
      busy=value;grid.inert=value;refresh.disabled=value;grid.setAttribute('aria-busy',String(value));
    }
    async function load(){
      if(busy||!active())return;
      lock(true);notice.textContent='Loading…';
      try{
        if(writing)await writing.catch(()=>{});
        if(active())render(await call({action:'player-search',operation:'avr-history',leadership:true}));
      }catch{failure();}finally{lock(false);}
    }
    async function save(operation,fields){
      if(busy||!active()||!fields.playerKey)return;
      lock(true);status.textContent='Saving…';
      try{
        writing=call({action:'save-review',operation,leadership:true,...fields});
        const result=await writing;
        if(result?.changed)document.querySelector('.member-directory-card')?.dispatchEvent(new CustomEvent('nova-penalty-saved'));
        if(!active())return;
        render(result);
        if(!active())return;
        status.append(el('strong',!result.changed?'No changes':fields.id?'Reversed':'Saved'));
        if(result.changed&&!fields.id){
          const e=data.entries.find(r=>r.playerKey===fields.playerKey&&!r.reversed&&r.day===fields.day&&r.category===fields.category);
          if(e)status.append(el('span',incidentName(e.category)),undo(e));
        }
      }catch{failure();}finally{writing=null;lock(false);}
    }
    pick.oninput=results;day.oninput=paintQuick;
    query.oninput=filter.onchange=()=>{limit=20;history();};
    desk.refresh=load;desk.localize=()=>{if(data)history();};
    void load();
  }
  window.addEventListener('nova-penalties-open',open);
  window.addEventListener('nova-penalties-close',close);
  window.addEventListener('nova-penalty-updated',()=>session?.refresh());
  window.addEventListener('nova-language-change',()=>session?.localize());
}
