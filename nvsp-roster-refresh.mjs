import {parseRoster,enrichRoster,rosterBookmark,SNAPSHOT_URL} from './nvsp-roster-import.mjs?v=snapshot-3';
export function rosterRequestError(error,operation){
 const message=String(error?.message||'');
 const generic=!message||/selected screenshots|request timed out|request took too long/i.test(message)||
  ['TimeoutError','AbortError'].includes(error?.name);
 if(!generic)return message;
 return operation==='preview'
  ?'The Hub could not check this roster. Nothing was saved. Your export is still here. Try Review Changes again.'
  :'The Hub could not confirm the save. Your selection is still here. Retry Apply with the same selection to avoid duplicate changes.';
}
const el=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
const labels={name:'Game Name',avatarUrl:'Photo',hqLevel:'HQ',power:'Hero Power (M)',gamePower:'Total Power',kills:'Kills',profession:'Profession Level',allianceRank:'Rank',sourceUid:'Player ID',server:'Server',alliance:'Alliance'};
const display=(key,value)=>value==null?'—':key==='avatarUrl'?'Photo':typeof value==='number'?value.toLocaleString(undefined,{maximumFractionDigits:2}):String(value);
export function addRosterRefresh(controls,{call,onSaved,onReviewRecord}){
 const open=el('button','Refresh Roster');open.type='button';open.className='nvsp-refresh-button';open.onclick=()=>openRefresh({call,onSaved,onReviewRecord});
 const info=el('span');info.className='nvsp-refresh-last';info.setAttribute('role','status');
 call({action:'hub-content-list',kind:'nvsp-roster-refresh'}).then(result=>{
  if(!controls.isConnected)return;
  if(result.canImport)controls.append(open);
  if(result.lastImport){info.textContent='Refreshed '+new Date(result.lastImport.at).toLocaleDateString();info.title='Last roster import: '+new Date(result.lastImport.at).toLocaleString();controls.append(info);}
 }).catch(()=>{if(controls.isConnected){info.textContent='Roster refresh unavailable';controls.append(info);}});
}
function openRefresh({call,onSaved,onReviewRecord}){
 const dialog=el('dialog');dialog.className='nvsp-roster-refresh';dialog.setAttribute('aria-label','Refresh NvSP Roster');document.body.append(dialog);
 let busy=false,prepared=null,preview=null,snapshot=null,snapshotAt=0;
 const header=el('header'),titles=el('div'),eyebrow=el('small','NVSP · ROSTER'),heading=el('h2','Refresh Roster'),close=el('button','×');close.type='button';close.setAttribute('aria-label','Close Roster Refresh');titles.append(eyebrow,heading);header.append(titles,close);
 const content=el('div');content.className='nvsp-refresh-content';const status=el('p');status.className='nvsp-refresh-status';status.setAttribute('role','status');
 const footer=el('footer'),back=el('button','Cancel'),review=el('button','Review Changes');back.type=review.type='button';review.className='primary';footer.append(back,review);dialog.append(header,content,status,footer);
 const guardClose=()=>{if(!busy)dialog.close();};close.onclick=guardClose;back.onclick=guardClose;dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>dialog.remove());
 const setBusy=value=>{busy=value;close.disabled=back.disabled=review.disabled=value;content.querySelectorAll('button,input,textarea').forEach(n=>n.disabled=value);};
 const intro=el('p','Copy NvSP’s roster while signed in to LWServers, then paste it here. Available profile photos are refreshed too.');
 const setup=el('details'),summary=el('summary','Set Up the Roster Bookmark');setup.append(summary);const setupText=el('p','Drag the bookmark below to your browser’s bookmarks bar. Open LWServers, sign in, then click that bookmark.');
 const bookmark=el('a','NvSP Roster → Hub');bookmark.className='nvsp-bookmark';bookmark.href=rosterBookmark();bookmark.draggable=true;bookmark.onclick=e=>{e.preventDefault();status.textContent='Drag this link to your bookmarks bar and click it while on LWServers.';};
 const copy=el('button','Copy Bookmark Code');copy.type='button';const code=el('textarea');code.readOnly=true;code.hidden=true;code.value=bookmark.href;code.setAttribute('aria-label','Roster Bookmark Code');copy.onclick=async()=>{try{await navigator.clipboard.writeText(bookmark.href);status.textContent='Code copied. Create a bookmark and paste the code into its URL field.';}catch{code.hidden=false;code.focus();code.select();status.textContent='Copy the selected code and use it as a bookmark URL.';}};
 const source=el('a','Open LWServers ↗');source.href='https://lwservers.com/home';source.target='_blank';source.rel='noopener noreferrer';setup.append(setupText,bookmark,copy,code);
 const inputLabel=el('label','Paste Roster Export'),input=el('textarea');input.rows=5;input.placeholder='Paste the roster copied from LWServers…';input.setAttribute('aria-label','NvSP Roster Export');input.spellcheck=false;inputLabel.append(input);
 const paste=el('button','Paste From Clipboard');paste.type='button';paste.onclick=async()=>{try{input.value=await navigator.clipboard.readText();status.textContent='Roster pasted. Choose Review Changes.';}catch{input.focus();status.textContent='Paste directly into the field using Ctrl+V or Command+V.';}};
 const options=el('label'),names=el('input');names.type='checkbox';options.className='nvsp-refresh-option';options.append(names,document.createTextNode('Update Game Names and Keep Past Names Searchable'));
 const note=el('p','Missing photos keep the current image. Matched players are updated to NvSP on server 1616. Existing ranks, R3+, nicknames, assignments and history are preserved. New members are optional; missing members are never removed by this refresh.');note.className='nvsp-refresh-note';
 const inputNodes=[intro,setup,source,inputLabel,paste,options,note];
 function inputView(){content.replaceChildren(...inputNodes);back.textContent='Cancel';back.onclick=guardClose;review.textContent='Review Changes';review.onclick=previewImport;prepared=preview=null;setBusy(false);}
 async function previewImport(){
  try{prepared=parseRoster(input.value);prepared.updateNames=names.checked;}catch(error){status.textContent=error.message;return;}
  setBusy(true);status.textContent='Checking player IDs, profile photos and available stats…';let snapshotWarning='';
  try{
   try{
    // A recheck always reads live Hub records. Only reuse the public stats
    // within this dialog so a retry needn't redownload the whole server.
    if(!snapshot||Date.now()-snapshotAt>=60000){
     const response=await fetch(SNAPSHOT_URL,{cache:'no-store',signal:AbortSignal.timeout(15000)});
     if(!response.ok)throw Error();
     snapshot=await response.json();snapshotAt=Date.now();
    }
    prepared=enrichRoster(prepared,snapshot);
   }catch{
    snapshot=null;
    snapshotWarning='The public snapshot is unavailable. Only values in your roster export will be reviewed; missing photos and stats stay unchanged. ';
   }
   const result=await call({action:'hub-content-save',kind:'nvsp-roster-refresh',operation:'preview',import:prepared});
   if(result.error)throw Error(result.error);if(!Array.isArray(result.rows)||!result.digest)throw Error('The import preview is unavailable.');
   preview=result;
   paintPreview();status.textContent=snapshotWarning+'Review the changes, then apply the selected players.';
  }catch(error){status.textContent=rosterRequestError(error,'preview');}finally{setBusy(false);if(preview)updateSelection();}
 }
 let selected=new Set();
 function updateSelection(){review.textContent=`Apply ${selected.size} Selected`;review.disabled=busy||selected.size===0;}
 function paintPreview(){
  content.replaceChildren();selected=new Set(preview.rows.filter(r=>r.state==='update').map(r=>r.uid));
  const summary=el('div');summary.className='nvsp-refresh-summary';for(const [state,label] of [['update','Updated'],['new','New'],['unchanged','Unchanged'],['blocked','Skipped · Review Records']]){const stat=el('span');stat.append(el('strong',preview.rows.filter(r=>r.state===state).length),document.createTextNode(' '+label));summary.append(stat);}content.append(summary,el('p','Copied '+new Date(prepared.at).toLocaleString()+' · '+prepared.members.length+' source members'));
  const wrap=el('div');wrap.className='nvsp-refresh-table';const table=el('table'),thead=el('thead'),head=el('tr');['Apply','Member','Changes'].forEach(text=>head.append(el('th',text)));thead.append(head);table.append(thead);const body=el('tbody');
  for(const row of preview.rows.filter(r=>r.state!=='unchanged')){
   const tr=el('tr'),checkCell=el('td'),nameCell=el('td'),changesCell=el('td');nameCell.append(el('strong',row.name),el('small',row.state==='new'?'New Member':row.state==='blocked'?'Skipped — review records':'Existing Member'));
   if(['update','new'].includes(row.state)){const check=el('input');check.type='checkbox';check.checked=selected.has(row.uid);check.setAttribute('aria-label','Apply Changes for '+row.name);check.onchange=()=>{check.checked?selected.add(row.uid):selected.delete(row.uid);updateSelection();};checkCell.append(check);}
   if(row.reason)changesCell.append(el('span',row.reason));
   if(row.state==='blocked'){
    const details=el('details'),summary=el('summary','Review player records');details.append(summary,el('p','LWServers player ID: '+row.uid));
    const help=row.reason?.includes('archived')?'This record is archived or merged. Open the records below to locate its active record; this import will not reactivate an archived copy.':row.reason?.includes('more than one')?'These records share a player ID. Check which record belongs to the current member. Ambiguous records are skipped; they are never merged by this import.':'A record already uses this name or ID. Compare the IDs below before linking or correcting the existing record.';
    details.append(el('p',help));
    for(const record of row.reviewRecords||[]){
     const item=el('div');item.className='nvsp-review-record';item.append(el('strong',record.name||'Unnamed player'),el('small',`[${record.alliance||'No alliance'}] · Server ${record.server||'Unknown'} · Player ID ${record.uid||'Not linked'} · Record ${record.key}`));
     if(record.deleted||record.mergedInto)item.append(el('small',record.mergedInto?'Merged into '+record.mergedInto:'Archived record'));
     if(onReviewRecord){const open=el('button','Open player record');open.type='button';open.onclick=async()=>{try{await onReviewRecord(record);}catch(error){status.textContent=error.message;}};item.append(open);}details.append(item);
    }
    const recheck=el('button','Recheck after corrections');recheck.type='button';recheck.onclick=previewImport;details.append(recheck,el('p','You can apply the other selected players while this player remains skipped.'));changesCell.append(details);
   }
   for(const [key,value] of Object.entries(row.patch||{})){
    if(row.state==='new'&&['sourceUid','server','alliance','name'].includes(key))continue;
    const line=el('div');line.className='nvsp-change';line.append(el('b',(labels[key]||key)+': '));
    if(key==='avatarUrl'){for(const [src,label] of [[row.before?.avatarUrl,'Current Photo'],[value,'New Photo']]){if(src){const img=el('img');try{const url=new URL(src);if(url.protocol==='https:'&&url.hostname==='lastwar-cdn.akamaized.net'){img.src=url.href;img.alt=label;img.referrerPolicy='no-referrer';line.append(img);}}catch{}}if(label==='Current Photo')line.append(document.createTextNode(' → '));}}
    else line.append(document.createTextNode(display(key,row.before?.[key])+' → '+display(key,value)));changesCell.append(line);
   }
   tr.append(checkCell,nameCell,changesCell);body.append(tr);
  }
  table.append(body);wrap.append(table);content.append(wrap);
  if(preview.rows.every(r=>r.state==='unchanged'))content.append(el('p','All matched profiles already have the available values.'));
  if(preview.missing?.length){const details=el('details');details.append(el('summary',preview.missing.length+' Hub Members Not in This Export — Kept Unchanged'),el('p',preview.missing.map(p=>p.name).join(' · ')));content.append(details);}
  content.append(el('p','New members are unchecked until you choose to add them. Existing ranks and R3+ remain unchanged.'));
  back.textContent='Back';back.onclick=()=>{inputView();status.textContent='';};review.onclick=applyImport;updateSelection();
 }
 async function applyImport(){
  setBusy(true);status.textContent='Saving selected changes…';
  try{const result=await call({action:'hub-content-save',kind:'nvsp-roster-refresh',operation:'apply',import:prepared,expectedDigest:preview.digest,selected:[...selected]});if(result.error)throw Error(result.error);if(!result.ok)throw Error('The import could not be verified.');
   content.replaceChildren(el('h3','Roster Updated'),el('p',`${result.updated} profiles updated · ${result.added} members added`));status.textContent='Saved to the Alliance Hub. Reload any Passport or Hub pages already open to see the refreshed photos. Ranks, R3+, nicknames and assignments were preserved.';preview=null;review.hidden=true;back.textContent='Done';back.onclick=guardClose;await onSaved?.();
  }catch(error){status.textContent=preview?rosterRequestError(error,'apply'):'Roster saved. Reload the Hub to see the updated players.';}finally{setBusy(false);if(preview)updateSelection();}
 }
 inputView();dialog.showModal();input.focus();
}
