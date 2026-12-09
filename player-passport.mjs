import {squadIcon,squadSummary} from './roster-squads.mjs?v=record-1';
import {BASE_SKINS,TURKEY_ID} from './player-base-catalog.mjs?v=classic-1';
import {fullNumber} from './player-record-ui.mjs?v=1';
const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;};
const languages={en:'English',ar:'العربية',fr:'Français',de:'Deutsch',es:'Español',pt:'Português',ko:'한국어',vi:'Tiếng Việt'};
const stamp=t=>t&&!Number.isNaN(Date.parse(t))?new Date(t).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Not submitted';
export function passportFacts(record){
 const current=record.current,p=current?.planning,b=current?.baseCollection;
 const owned=[...new Set((b?.owned||[]).map(String))].filter(id=>id!==TURKEY_ID);
 if(b?.turkey==='yes')owned.unshift(TURKEY_ID);
 const coupons=current?.coupons??record.prefill?.coupons??null;
 const giftCount=p?.hasGifts==='no'?0:p?.hasGifts==='yes'&&p?.willing===true?p.giftCount:null;
 return {current,coupons,owned,giftCount,turkey:b?.turkey==='yes'?'Owned':b?.turkey==='no'?'Not Owned':'Not Reported',giftNote:p?.hasGifts==='yes'&&p?.willing===false?'Not offered for distribution':p?.hasGifts==='no'?'None available':giftCount!=null?'Offered for distribution':'Not reported',language:languages[current?.preferredLanguage||record.preferredLanguage]||'Not reported'};
}
function heading(title,note){const h=el('div',null,'passport-section-heading');h.append(el('h3',title));if(note)h.append(el('small',note));return h;}
function baseImage(base){const img=el('img');img.src=base.image;img.alt='';img.loading='lazy';img.decoding='async';img.width=80;img.height=80;img.onerror=()=>{if(base.fallbackImage&&img.src!==base.fallbackImage){img.src=base.fallbackImage;}else img.hidden=true;};return img;}
function snapshot(root,record){
 const f=passportFacts(record),c=f.current;
 const metrics=el('div',null,'passport-metrics');
 for(const [label,value,note] of [['Total Hero Power',fullNumber(c?.totalHeroPower),'THP · Member reported'],['Profession',c?.profession||'Not reported',f.language],['Coupons',fullNumber(f.coupons),c?.coupons==null&&record.prefill?.coupons!=null?'Recorded by leadership':'Reported balance'],['Premium Gifts',fullNumber(f.giftCount),f.giftNote]]){const item=el('div',null,'passport-metric');item.append(el('span',label),el('strong',value),el('small',note));metrics.append(item);}root.append(metrics);
 if(!c){root.append(el('p','This player has not submitted their Passport yet. Any coupon balance recorded by leadership is retained.','passport-notice'));}
 root.append(heading('Squad Lineup','Power in millions'));
 const squads=el('div',null,'passport-squads');const max=Math.max(1,...(c?.squads||[]).map(s=>Number(s?.power)||0));
 for(let i=0;i<4;i++){const s=c?.squads?.[i],item=squadSummary(c,i),card=el('article',null,'passport-squad');card.dataset.type=(item.type||'unknown').toLowerCase();const top=el('div',null,'passport-squad-heading');top.append(el('span','S'+(i+1)),squadIcon(item.type));card.append(top,el('strong',item.label),el('span',item.type||(!c?'Not submitted':i===3?'Not used':'Not recorded')));const track=el('div',null,'passport-power-track');track.setAttribute('aria-hidden','true');const fill=el('span');fill.style.width=(Math.max(0,Number(s?.power)||0)/max*100)+'%';track.append(fill);card.append(track);squads.append(card);}root.append(squads);
 root.append(heading('Base Collection',f.owned.length?f.owned.length+' owned · Member reported':'Member reported'));
 const bases=el('div',null,'passport-bases-layout'),turkey=el('article',null,'passport-turkey');turkey.dataset.owned=String(f.turkey==='Owned');const turkeyBase=BASE_SKINS.find(b=>b.id===TURKEY_ID),copy=el('div');copy.append(el('small','SEASON 5 PRIORITY'),el('h4','Turkey Parade Float'),el('strong',f.turkey,'passport-ownership'));turkey.append(baseImage(turkeyBase),copy);bases.append(turkey);
 const gallery=el('div',null,'passport-base-gallery');for(const id of f.owned.filter(id=>id!==TURKEY_ID)){const base=BASE_SKINS.find(b=>b.id===id),card=el('figure');if(base)card.append(baseImage(base));card.append(el('figcaption',base?.name||'Base '+id));gallery.append(card);}if(!gallery.childElementCount)gallery.append(el('p',c?.baseCollection?'No other bases reported.':'Base collection not reported yet.','passport-muted'));bases.append(gallery);root.append(bases);if(c?.baseCollection?.other)root.append(el('p','Other bases: '+c.baseCollection.other,'passport-other'));
 const foot=el('div',null,'passport-footnote');foot.append(el('span','Account: '+(c?.planning?.isMainAccount===true?'Main':c?.planning?.isMainAccount===false?'Alt':'Not reported')),el('span','Preferred Language: '+f.language));root.append(foot);
}
export function renderPassport(root,record){
 root.replaceChildren();root.className='record-passport';const meta=el('div',null,'passport-meta');meta.append(el('span','Member-reported information'),el('time','Updated '+stamp(record.current?.updatedAt)));root.append(meta);
 const nav=el('div',null,'passport-view-tabs');nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Passport views');const view=el('section');view.className='passport-view';view.setAttribute('role','tabpanel');view.id='passport-view';root.append(nav,view);
 const draw=async(key)=>{for(const b of nav.children){b.setAttribute('aria-selected',String(b.dataset.key===key));b.tabIndex=b.dataset.key===key?0:-1;}view.setAttribute('aria-labelledby','passport-view-'+key);const panel=el('div');view.replaceChildren(panel);if(key==='snapshot'){snapshot(panel,record);return;}panel.textContent='Loading '+(key==='growth'?'growth journal':'planning')+'…';try{if(key==='growth'){const {renderSquadHistory}=await import('./squad-history.js?v=record-1');if(panel.isConnected)renderSquadHistory(panel,record,{growthOnly:true});}else{const {renderPlayerPlanning}=await import('./player-planning.js?v=blocks-1');if(!panel.isConnected)return;panel.replaceChildren();renderPlayerPlanning(panel,record);if(!panel.childElementCount)panel.append(el('p','No planning details submitted yet.'));}}catch(error){if(panel.isConnected){panel.textContent='Unable to load this view. ';const retry=el('button','Retry');retry.type='button';retry.onclick=()=>draw(key);panel.append(retry);}}};
 for(const [key,label] of [['snapshot','Snapshot'],['growth','Growth Journal'],['planning','Planning & Alts']]){const b=el('button',label);b.type='button';b.dataset.key=key;b.id='passport-view-'+key;b.setAttribute('role','tab');b.setAttribute('aria-controls','passport-view');b.onclick=()=>draw(key);b.onkeydown=e=>{const list=[...nav.children],i=list.indexOf(b);let next;if(e.key==='ArrowRight')next=(i+1)%list.length;else if(e.key==='ArrowLeft')next=(i+list.length-1)%list.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=list.length-1;else return;e.preventDefault();list[next].click();list[next].focus();};nav.append(b);}draw('snapshot');
}
