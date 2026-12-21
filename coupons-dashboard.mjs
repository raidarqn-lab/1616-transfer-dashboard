import {loadCurrentRoster,passportSummary} from './hub-roster-data.mjs?v=batch-1';
import {currentMembers,knownMemberNames,previousMemberNames,memberIdentity} from './alliance-members.mjs?v=response-1';
import {couponRow,summarizeCoupons,sortCouponRows} from './coupon-data.mjs?v=1';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
const stamp=value=>value?new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'Not Submitted';
const format=value=>value===null?'—':value.toLocaleString();
export function setupCoupons({call,fetchPassport,root=document.querySelector('[data-section="coupons"]'),openPlayer=member=>window.dispatchEvent(new CustomEvent('nova-coupon-player-open',{detail:{member}}))}){
 if(!root)return;
 root.classList.add('coupons-section');root.replaceChildren();
 const header=el('header');header.className='coupon-header';const titles=el('div');titles.append(el('p','NOVA SAPPHIRE · MEMBER RESOURCES'),el('h1','Coupons'),el('span','Coupon balances and premium gifts from Player Passports.'));
 const refresh=el('button','Refresh');refresh.type='button';refresh.className='coupon-refresh';header.append(titles,refresh);root.append(header);
 const summary=el('div');summary.className='coupon-summary';
 const giftCard=el('section');giftCard.className='coupon-total-gifts';giftCard.setAttribute('aria-label','Total premium gifts available');
 const giftNumber=el('strong','—'),giftNote=el('span','Loading member reports…');giftNumber.dataset.giftTotal='';giftCard.append(el('small','Premium Gifts Available'),giftNumber,giftNote,el('p','From members willing to distribute gifts as instructed.'));
 const balanceCard=el('section');balanceCard.className='coupon-total-balance';const couponNumber=el('strong','—'),couponNote=el('span','Loading coupon balances…');couponNumber.dataset.couponTotal='';balanceCard.append(el('small','Coupons Reported'),couponNumber,couponNote,el('p','Individual coupon balances for store redemptions.'));
 summary.append(giftCard,balanceCard);root.append(summary);
 const toolbar=el('div');toolbar.className='coupon-toolbar';const search=el('input');search.type='search';search.placeholder='Name, nickname or previous name';search.setAttribute('aria-label','Search coupon players');
 const filterLabel=el('label','Show'),filter=el('select');filter.setAttribute('aria-label','Filter premium gift availability');for(const [value,label] of [['all','All Players'],['available','Offering Gifts'],['none','No Gifts Available'],['not-offered','Not Offered'],['missing','Needs Details']]){const option=el('option',label);option.value=value;filter.append(option);}filterLabel.append(filter);
 const visibleCount=el('span');visibleCount.className='coupon-player-count';toolbar.append(search,filterLabel,visibleCount);root.append(toolbar);
 const status=el('p');status.className='coupon-load-status';status.setAttribute('role','status');root.append(status);
 const tableWrap=el('div');tableWrap.className='coupon-table-wrap';const table=el('table');table.className='coupon-table';table.setAttribute('aria-label','NvSP coupon balances and premium gifts');
 const head=el('thead'),headerRow=el('tr'),body=el('tbody'),headingButtons=[];let sort='gifts',direction='desc';
 for(const [key,label] of [['name','Player'],['coupons','Coupons'],['gifts','Premium Gifts'],['status','Distribution'],['updated','Last Updated']]){
  const th=el('th'),button=el('button');th.scope='col';button.type='button';button.className='coupon-sort';button.append(el('span',label),el('span','↕'));button.lastChild.setAttribute('aria-hidden','true');button.setAttribute('aria-label','Sort by '+label);
  button.onclick=()=>{direction=sort===key?(direction==='desc'?'asc':'desc'):['name','status'].includes(key)?'asc':'desc';sort=key;paintRows();};th.append(button);headerRow.append(th);headingButtons.push({key,th,button});
 }
 head.append(headerRow);table.append(head,body);tableWrap.append(table);root.append(tableWrap);
 const empty=el('p');empty.className='coupon-empty';empty.hidden=true;root.append(empty);
 const foot=el('p','— means not reported. Totals always use the full current NvSP roster, regardless of filters.');foot.className='coupon-footnote';root.append(foot);
 let rows=[],loading=false,loadedAt=0,scheduled=null,refreshPending=false;
 function selectedRows(){const query=search.value.trim().normalize('NFKC').toLocaleLowerCase();return sortCouponRows(rows.filter(row=>{
  const member=row.member;if(query&&![member.name,...knownMemberNames(member),...previousMemberNames(member),member.sourceUid].some(v=>String(v||'').normalize('NFKC').toLocaleLowerCase().includes(query)))return false;
  return filter.value==='all'||filter.value==='available'&&row.giftState==='offered'&&row.gifts>0||filter.value==='none'&&row.giftState==='none'||filter.value==='not-offered'&&row.giftState==='not-offered'||filter.value==='missing'&&(row.giftState==='unreported'||row.status==='error');
 }),sort,direction);}
 function paintRows(){
  const visible=selectedRows();body.replaceChildren();visibleCount.textContent=visible.length+' of '+rows.length+' Players';
  for(const row of visible){const tr=el('tr'),name=el('td'),button=el('button');button.type='button';button.className='coupon-player';button.setAttribute('aria-label','Open '+row.member.name+' player profile');button.append(memberIdentity(row.member.name,{key:row.member.key,avatarUrl:row.member.avatarUrl,subtitle:row.member.allianceRank||'Member Rank not recorded'}));button.onclick=()=>openPlayer(row.member);name.append(button);
   const coupons=el('td',row.status==='loading'?'…':row.status==='error'?'Unavailable':format(row.coupons));coupons.dataset.label='Coupons';coupons.className='coupon-number';if(row.couponSource==='prefill'){coupons.append(el('small','Pre-entered'));coupons.title='Saved by leadership; retained until the member updates it.';}
   const gifts=el('td',row.status==='loading'?'…':row.status==='error'?'Unavailable':format(row.gifts));gifts.dataset.label='Premium Gifts';gifts.className='coupon-number coupon-gift-count';if(row.giftState==='not-offered')gifts.title='The member has gifts but has not offered them for distribution.';
   const availability=el('td'),label=el('span',row.giftLabel);availability.dataset.label='Distribution';label.className='coupon-distribution';label.dataset.state=row.giftState;availability.append(label);
   const updated=el('td',row.status==='loading'?'Loading…':row.status==='error'?'Unavailable':stamp(row.updatedAt));updated.dataset.label='Last Updated';updated.className='coupon-updated';if(row.updatedAt)updated.title='Passport saved '+new Date(row.updatedAt).toLocaleString();
   tr.append(name,coupons,gifts,availability,updated);body.append(tr);
  }
  for(const heading of headingButtons){const selected=heading.key===sort;heading.th.setAttribute('aria-sort',selected?(direction==='desc'?'descending':'ascending'):'none');heading.button.lastChild.textContent=selected?(direction==='desc'?'▾':'▴'):'↕';}
  empty.hidden=!!visible.length;empty.textContent=loading?'Loading NvSP members…':rows.length?'No players match these filters.':'No current NvSP members are recorded.';
 }
 function paint(){
  const total=summarizeCoupons(rows),pending=loading&&total.loading>0;
  giftNumber.textContent=pending||!rows.length?'—':total.giftReports+total.notOffered?format(total.gifts):'—';
  giftNote.textContent=pending?`Loading ${total.loaded+total.errors} of ${total.members} players…`:`${total.contributors} ${total.contributors===1?'member':'members'} offering gifts${total.errors?' · Confirmed subtotal':''}`;
  giftCard.lastChild.textContent=pending?'Checking every member before showing the total.':`${total.unreported} not reported · ${total.notOffered} not offered${total.errors?' · '+total.errors+' unavailable':''}`;
  couponNumber.textContent=pending||!total.couponReports?'—':format(total.coupons);couponNote.textContent=pending?'Loading coupon balances…':`${total.couponReports} of ${total.members} players with a balance${total.errors?' · Confirmed subtotal':''}`;
  paintRows();
 }
 function schedulePaint(){if(scheduled!==null)return;scheduled=requestAnimationFrame(()=>{scheduled=null;if(root.isConnected&&!root.hidden)paint();});}
 async function load(force=false){
  if(loading){if(force)refreshPending=true;return;}if(!force&&loadedAt&&Date.now()-loadedAt<30000)return;
  loading=true;refresh.disabled=true;status.textContent='Loading the current NvSP roster…';root.setAttribute('aria-busy','true');
  try{
   const members=currentMembers(await loadCurrentRoster(call,{force}));
   const missing=[];
   rows=members.map((member,index)=>{
    const summary=passportSummary(member);
    if(!summary)missing.push(index);
    return couponRow(member,summary,summary?'ready':'loading');
   });
   // A complete roster batch needs only one render. Stream legacy gaps as they arrive.
   if(missing.length){
    paint();status.textContent='Reading Player Passports…';
    await Promise.allSettled(missing.map(async index=>{
     const member=members[index];
     try{rows[index]=couponRow(member,await fetchPassport(member.key,{force}));}
     catch{rows[index]=couponRow(member,null,'error');}
     schedulePaint();
    }));
   }
   loadedAt=Date.now();const total=summarizeCoupons(rows);status.textContent=total.errors?`${total.errors} ${total.errors===1?'player could':'players could'} not be loaded. Totals are confirmed subtotals. Refresh to retry.`:`Updated ${new Date(loadedAt).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})} · ${total.members} current NvSP members`;
  }catch(error){status.textContent='Could not refresh Coupons. '+error.message;loadedAt=0;}
  finally{loading=false;refresh.disabled=false;root.removeAttribute('aria-busy');if(scheduled!==null){cancelAnimationFrame(scheduled);scheduled=null;}paint();if(refreshPending){refreshPending=false;void load(true);}}
 }
 refresh.onclick=()=>load(true);search.oninput=filter.onchange=paintRows;
 window.addEventListener('nova-coupons-open',()=>load());for(const event of ['nova-roster-imported','nova-passport-saved'])window.addEventListener(event,()=>{loadedAt=0;if(!root.hidden)load(true);});
 return {load};
}

