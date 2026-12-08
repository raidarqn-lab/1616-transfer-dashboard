import {availablePlayer,vsCandidates,vsRowCandidates} from './vs-import-core.mjs?v=auto-roster-3';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function openVsPlayerPicker({container,row,roster,getCandidates,getRows,isCurrent,call,searchPlayers,scopeLabel='',onSelect,onClose=()=>{}}){
 const box=el('section');box.className='vs-player-picker score-simple-picker';box.setAttribute('aria-label','Find Player');
 const head=el('header'),title=el('strong','Choose the player'),close=el('button','Close');close.type='button';close.onclick=()=>{box.remove();onClose();};head.append(title,close);
 const input=el('input');input.type='search';input.placeholder='Search name, nickname, previous name or player ID';input.setAttribute('aria-label','Find player by name or player ID');input.autocomplete='off';
 const info=el('p');info.className='score-picker-status';info.setAttribute('role','status');
 const list=el('div');list.className='vs-player-options';box.append(head,input,info,list);container.append(box);
 let request=0,timer;
 function option(p,external){const available=availablePlayer(p,getRows(),row);if(!available)return null;
  const pick=el('button');pick.type='button';pick.className='score-player-option';pick.setAttribute('aria-label','Select '+p.name);const identity=el('span');identity.append(el('strong',p.name||'Unnamed'),el('small',[p.alliance||'No alliance','Server '+(p.server||'—'),p.matchedName&&p.matchedName!==p.name?'Also known as '+p.matchedName:''].filter(Boolean).join(' · ')));pick.append(identity,el('span','Select →'));
  pick.onclick=()=>{if(!isCurrent()||!availablePlayer(p,getRows(),row)){info.textContent='This player has already been matched. Choose another.';render();return;}onSelect(p,external);box.remove();};return pick;
 }
 function section(label,people,external){const items=people.map(p=>option(p,external)).filter(Boolean);if(!items.length)return;const group=el('div');group.className='score-player-group';group.append(el('small',label),...items);list.append(group);}
 async function render(){const ticket=++request;list.replaceChildren();if(!isCurrent())return;
  const query=input.value.trim(),pool=getCandidates?getCandidates({query:query||undefined,browse:true}):query?vsCandidates(roster,[query],true):vsRowCandidates(roster,row,true);
  const candidates=pool.filter(p=>availablePlayer(p,getRows(),row)&&(!query||p.nameSimilarity>=.3||String(p.uid||p.sourceUid||'').includes(query))).slice(0,6);
  section(query?(scopeLabel||'Alliance Roster'):'Closest Available Matches',candidates,false);
  info.textContent=query.length>=2?'Searching '+(scopeLabel||'player records')+'…':'Select a name to save the match. Type to search '+(scopeLabel||'all player records')+'.';
  if(query.length<2){if(query&&!candidates.length)info.textContent='Type at least two characters to search.';return;}
  try{const result=await (searchPlayers?searchPlayers(query):call({action:'player-search',query,browse:true,directoryView:true,page:0,pageSize:100,sort:'name',filter:{mode:'all',children:[]}}));if(ticket!==request||!box.isConnected||!isCurrent())return;if(!Array.isArray(result.players))throw Error('Player search unavailable.');const used=new Set(candidates.map(p=>p.key));const other=result.players.filter(p=>!used.has(p.key)&&availablePlayer(p,getRows(),row)).slice(0,8);section(scopeLabel?'More '+scopeLabel+' Matches':'Other Player Records',other,true);info.textContent=list.children.length?'Select a name to save the match.':'No available '+(scopeLabel?scopeLabel+' member':'player')+' found. Try a previous name or player ID.';}catch(e){if(ticket===request&&box.isConnected)info.textContent='Roster matches are available. Player search could not load; type again to retry.';}
 }
 input.oninput=()=>{clearTimeout(timer);request++;timer=setTimeout(render,220);};
 box.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();close.click();}if(event.key==='ArrowDown'&&event.target===input){event.preventDefault();list.querySelector('button')?.focus();}});
 render();input.focus({preventScroll:true});return box;
}
