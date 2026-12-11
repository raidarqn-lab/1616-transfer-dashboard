// A self-contained bookmark: the URL carries this week's opponent, never the bookmark.
export function opponentLookupUrl({server,tag}) {
 if(!Number.isInteger(Number(server))||Number(server)<1||Number(server)>999999||!tag?.trim()||tag.length>40)throw Error('Set a valid opponent first.');
 const url=new URL('https://lwservers.com/ava');
 url.searchParams.set('a',Number(server)+'.'+tag.trim());url.searchParams.set('b','1616.NvSP');
 return url.href;
}
export function opponentBookmark(){return 'javascript:'+encodeURIComponent('void ('+runOpponentRosterBookmark.toString()+')()');}
export async function runOpponentRosterBookmark(adapter) {
 if(location.hostname!=='lwservers.com'&&!location.hostname.endsWith('.lwservers.com')){alert('Open the opponent from Alliance Hub first, then use this bookmark on LWServers.');return;}
 const existing=document.getElementById('nova-opponent-roster-export');if(existing){existing.focus();return;}
 const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
 const dialog=node('dialog');dialog.id='nova-opponent-roster-export';dialog.setAttribute('aria-label','Alliance Hub Roster Export');
 dialog.style.cssText='background:#fff8e8;color:#392c23;border:1px solid #b89b66;border-radius:18px;padding:22px;width:min(540px,calc(100vw - 24px));max-height:90vh;overflow:auto;box-sizing:border-box;font:14px/1.5 system-ui';
 const header=node('div'),title=node('h2','Find Alliance Roster'),close=node('button','Close');header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px';title.style.cssText='font-size:21px;color:#07565b;margin:0';close.type='button';close.onclick=()=>dialog.close();header.append(title,close);
 const intro=node('p','Use this same bookmark every week. Find the alliance, confirm its server, then copy its full roster.');
 const form=node('form'),fields=node('div'),serverLabel=node('label','Server'),server=node('input'),queryLabel=node('label','Alliance Tag or Name'),query=node('input'),search=node('button','Find Alliance');
 fields.style.cssText='display:grid;grid-template-columns:110px 1fr;gap:12px';serverLabel.style.display=queryLabel.style.display='grid';server.type='number';server.min=1;server.max=999999;server.required=true;query.required=true;query.minLength=2;query.maxLength=80;serverLabel.append(server);queryLabel.append(query);fields.append(serverLabel,queryLabel);search.type='submit';
 const raw=new URLSearchParams(location.search).get('a')||'',split=raw.lastIndexOf('.');if(split>0&&/^\d{1,6}$/.test(raw.slice(0,split))){server.value=raw.slice(0,split);query.value=raw.slice(split+1);}
 const status=node('p'),results=node('div'),output=node('section');status.setAttribute('role','status');output.hidden=true;form.append(fields,search);dialog.append(header,intro,form,status,results,output);dialog.onclose=()=>dialog.remove();document.body.append(dialog);
 const styleControls=()=>{for(const n of dialog.querySelectorAll('input,button'))n.style.cssText='box-sizing:border-box;max-width:100%;min-height:44px;padding:9px 12px;border:1px solid #b89b66;border-radius:8px;background:#fffaf0;color:#07565b;font:inherit';for(const n of dialog.querySelectorAll('input'))n.style.fontSize='16px';};styleControls();dialog.showModal();
 const explain=e=>e?.proError==='signed-out'?'Sign in to LWServers, then click Find Alliance again.':e?.proError==='forbidden'?'LWServers did not allow this roster request. Check that your signed-in account has access.':e?.message||'LWServers could not load the roster. Try again in a moment.';
 let modules,sequence=0;
 const load=async()=>modules||=(adapter?.loadModules?await adapter.loadModules():await Promise.all([import('/js/fetcher.js'),import('/js/dsb-roster.js')]));
 async function find(event){event?.preventDefault();const wz=Number(server.value),q=query.value.trim();if(!Number.isInteger(wz)||wz<1||wz>999999||q.length<2){status.textContent='Enter the server and at least two characters of the alliance tag or name.';return;}
  const seq=++sequence;search.disabled=true;results.replaceChildren();output.hidden=true;status.textContent='Finding alliances on server '+wz+'…';
  try{const [api]=await load(),response=await api.proFetch('/world/alliances/search?q='+encodeURIComponent(q));if(seq!==sequence||!dialog.isConnected)return;const hits=(response?.alliances||[]).filter(a=>Number(a.server_id)===wz&&typeof a.abbr==='string'&&a.abbr.trim());
   hits.sort((a,b)=>Number(b.abbr.toLowerCase()===q.toLowerCase())-Number(a.abbr.toLowerCase()===q.toLowerCase()));
   status.textContent=hits.length?'Choose the correct alliance below.':'No matching alliance on server '+wz+'. Check the spelling, or search by its full name.';
   for(const alliance of hits){const choose=node('button',alliance.abbr+' · '+(alliance.name||alliance.abbr)+' · Server '+wz+(alliance.memberCount?' · '+alliance.memberCount+' listed members':''));choose.type='button';choose.style.display='block';choose.onclick=()=>copyRoster(alliance,wz,seq);results.append(choose);}styleControls();
  }catch(e){if(seq===sequence)status.textContent=explain(e);}finally{if(seq===sequence)search.disabled=false;}
 }
 async function copyRoster(alliance,wz,seq){for(const n of results.querySelectorAll('button'))n.disabled=true;status.textContent='Loading '+alliance.abbr+'’s full roster…';
  try{const [,api]=await load(),rows=await api.loadRoster(wz,alliance.abbr);if(seq!==sequence||!dialog.isConnected)return;if(!Array.isArray(rows)||rows.length<1||rows.length>150)throw Error('A full roster was not returned. No partial ranking list will be exported.');const ids=new Set(),members=rows.map(p=>{const uid=String(p.uid??''),name=String(p.name??'').trim();if(!/^\d{1,30}$/.test(uid)||ids.has(uid)||!name||name.length>160)throw Error('LWServers returned missing or duplicate player IDs. Try refreshing before importing.');ids.add(uid);let avatarUrl='';try{const u=new URL(p.avatarUrl);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password&&!u.port)avatarUrl=u.href;}catch{}return{uid,name,...(avatarUrl?{avatarUrl}:{})};});
   const data=JSON.stringify({vsRoster:1,wz,alliance:alliance.abbr,at:new Date().toISOString(),members});output.replaceChildren(node('h3',members.length+' Members Ready'),node('p',alliance.abbr+' · '+(alliance.name||alliance.abbr)+' · Server '+wz));const text=node('textarea');text.value=data;text.readOnly=true;text.setAttribute('aria-label','Opponent Roster Export');text.style.cssText='box-sizing:border-box;width:100%;height:110px;font:13px monospace;background:#fffaf0;color:#392c23';const copy=node('button','Copy Roster');copy.type='button';copy.onclick=async()=>{try{await navigator.clipboard.writeText(data);copy.textContent='Copied ✓';status.textContent='Return to the Hub, paste this roster, then review it.';}catch{text.focus();text.select();status.textContent='Press Ctrl+C or Command+C to copy, then paste into the Hub.';}};output.append(text,copy,node('p','Alliance Hub → Alliance Duel / VS → Import Opponent Roster'));output.hidden=false;status.textContent='Roster found. Copy it below; nothing is saved to the Hub until you review and import.';styleControls();
  }catch(e){if(seq===sequence)status.textContent=explain(e);}finally{for(const n of results.querySelectorAll('button'))n.disabled=false;}
 }
 form.onsubmit=find;if(server.value&&query.value)await find();else query.focus();
}
