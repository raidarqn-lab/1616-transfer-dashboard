import {ratingFields,rankedRatings,paintRating,showRatingGuide} from './roster-avr.mjs?v=storm-signup-1';
import {playerImage,rosterPhotoUrl,clearPhotos} from './roster-photo.mjs?v=2';
import {passportSummary} from './hub-roster-data.mjs?v=batch-1';
import {rosterPassportCurrent,couponCount} from './coupon-data.mjs?v=1';
import {rosterProfession,renderRosterProfession,appendProfessionLegend} from './roster-profession.mjs?v=4';
import {renderRosterSquad,rosterSquadLegend} from './roster-squads.mjs?v=1';
import {configureAbsences,createAbsenceControl} from './member-absences.mjs?v=self-absence-2';
import {addRosterRefresh} from './nvsp-roster-refresh.mjs?v=snapshot-4';
import {isR3Plus, r3PlusBadge, loadR3Plus, saveR3Plus} from './r3-plus.mjs?v=r3-pill-20261206';
// Membership comes from the portal's recorded alliance, never a VS participation row.
export function currentMembers(players) {
  return players.filter(player => !player.deleted && !player.mergedInto &&
    String(player.server) === '1616' &&
    ['nvsp', 'novasapphire', 'nvspnovasapphire'].includes(String(player.alliance || '').toLowerCase().replace(/[^a-z0-9]/g, '')));
}

// Keep identity labels separate from the current in-game name and stable player key.
export function knownMemberNames(player) {
  const values=[player.nickname, player.translatedName, ...(Array.isArray(player.aliases)?player.aliases:[])];
  return [...new Set(values.filter(v=>typeof v==='string').map(v=>v.trim()).filter(v=>v && v.toLocaleLowerCase()!==String(player.name||'').toLocaleLowerCase()))];
}
export function isPreviousMemberName(value) {
  const name=typeof value==='string'?value:value?.name;
  return typeof name==='string'&&!!name.trim()&&!/^new\s+contact$/i.test(name.trim());
}
export function previousMemberNames(player) {
  return [...new Set([player.previousName,...(Array.isArray(player.previousGameNames)?player.previousGameNames:[])].map(v=>typeof v==='string'?v:v?.name).filter(isPreviousMemberName).map(v=>v.trim()))];
}
export function recentPreviousMemberNames(player) {
  const history=Array.isArray(player.previousGameNames)?player.previousGameNames:[];
  const entries=[...history,player.previousName].map((value,index)=>({
    name:typeof value==='string'?value.trim():typeof value?.name==='string'?value.name.trim():'',
    date:typeof value==='object'&&value ? Date.parse(value.date||value.recordedAt||'') : NaN,
    index
  })).filter(item=>isPreviousMemberName(item.name)&&item.name.toLocaleLowerCase()!==String(player.name||'').trim().toLocaleLowerCase());
  entries.sort((a,b)=>(Number.isFinite(b.date)?b.date:0)-(Number.isFinite(a.date)?a.date:0)||b.index-a.index);
  const seen=new Set();
  return entries.filter(item=>{const key=item.name.toLocaleLowerCase();if(seen.has(key))return false;seen.add(key);return true;}).slice(0,3).map(item=>item.name);
}
export function memberNameSubtitle(player) {
  const aliases=knownMemberNames(player), previous=recentPreviousMemberNames(player);
  return [
    aliases.length ? 'Aliases: '+aliases.join(', ') : '',
    previous.length ? 'Previous Names: '+previous.join(', ') : ''
  ].filter(Boolean).join(' · ');
}
export async function saveMemberNicknames(member, aliases, call) {
  const names=[...new Set(aliases.map(v=>v.trim()).filter(Boolean))];
  if(names.length>50||names.some(v=>v.length>160))throw Error('Use up to 50 nicknames, with no more than 160 characters each.');
  const current=await call({action:'profile',playerKey:member.key});
  if(!current.details||current.revision==null)throw Error('Unable to load this player. Refresh and try again.');
  if(!currentMembers([{...current.details,key:member.key}]).length || JSON.stringify(current.details.aliases||[])!==JSON.stringify(member.aliases||[]))throw Error('This member changed elsewhere. Refresh the roster before editing nicknames.');
  const saved=await call({action:'profile',profileOperation:'save',playerKey:member.key,expectedRevision:current.revision,confirmed:true,changes:{aliases:names}});
  if(JSON.stringify(saved.details?.aliases)!==JSON.stringify(names))throw Error('The nicknames could not be verified. Refresh before retrying.');
  return saved.details;
}

export function selectMembers(players, {query = '', rank = '', sort = 'rank', support = ''} = {}) {
  const search = query.trim().toLocaleLowerCase();
  return currentMembers(players).filter(player => (!rank || player.allianceRank === rank) && (!support || isR3Plus(player)) &&
    (!search || [player.name, ...knownMemberNames(player), ...previousMemberNames(player), player.sourceUid, player.key].some(value => String(value ?? '').toLocaleLowerCase().includes(search))))
    .sort((a, b) => (sort === 'rank' ? (Number(String(b.allianceRank || '').slice(1)) || 0) - (Number(String(a.allianceRank || '').slice(1)) || 0) :
      sort === 'power' ? (Number(b.power) || 0) - (Number(a.power) || 0) : 0) || String(a.name || '').localeCompare(String(b.name || '')));
}

export function memberIdentity(name, {avatarUrl, subtitle} = {}) {
  const identity = document.createElement('span'); identity.className = 'member-identity';
  const avatar = document.createElement('span'); avatar.className = 'member-monogram'; avatar.setAttribute('aria-hidden', 'true');
  const letters = String(name || '?').match(/[\p{L}\p{N}]/gu) || ['?'];
  avatar.textContent = letters.slice(0, 2).join('').toLocaleUpperCase();
  const source=rosterPhotoUrl(avatarUrl);
  if(source){
    const img=playerImage(source);
    img.onerror=()=>{avatar.textContent=letters.slice(0,2).join('').toLocaleUpperCase();};
    avatar.replaceChildren(img);
  }
  const text = document.createElement('span'); text.className = 'member-identity-text';
  const primary = document.createElement('strong'); primary.textContent = name || 'Unnamed member'; text.append(primary);
  if (subtitle) {const secondary = document.createElement('small'); secondary.textContent = subtitle; secondary.title = subtitle; text.append(secondary);}
  identity.append(avatar, text); return identity;
}

export async function saveMemberRank(member, nextRank, call) {
  if (!/^R[1-5]$/.test(nextRank)) throw Error('Choose a rank from R1 to R5.');
  const current = await call({action: 'profile', playerKey: member.key});
  if (!current.details || current.revision == null) throw Error('Unable to load this player. Refresh the roster and try again.');
  if (!currentMembers([{...current.details, key: member.key}]).length ||
      (current.details.allianceRank || '') !== (member.allianceRank || '')) {
    throw Error('This member changed elsewhere. Refresh the roster before changing their rank.');
  }
  const saved = await call({action: 'profile', profileOperation: 'save', playerKey: member.key,
    expectedRevision: current.revision, confirmed: true, changes: {allianceRank: nextRank}});
  if (saved.details?.allianceRank !== nextRank) throw Error('The rank could not be verified. Refresh the roster before retrying.');
  return saved.details;
}

// Sort raw values, keep missing data last in either direction, and use names for ties.
export function sortRosterRows(rows,field='rank',direction='desc',passports=new Map(),ratings=new Map()) {
  const number=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
  const value=member=>{
    if(field==='name')return String(member.name||'');
    if(field==='rank')return /^R[1-5]$/.test(member.allianceRank||'')?Number(member.allianceRank.slice(1)):null;
    if(field==='support')return isR3Plus(member)?1:0;
    const current=passports.get(String(member.key));
    if(/^squad[1-4]$/.test(field))return number(current?.squads?.[Number(field.slice(-1))-1]?.power);
    if(field==='professionType')return rosterProfession(current);
    if(field==='coupons')return couponCount(current?.coupons);
    if(Object.hasOwn(ratingFields,field))return number(ratings.get(String(member.key))?.[field]);
    return number(member[field]);
  };
  return [...rows].sort((a,b)=>{const av=value(a),bv=value(b);if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;const result=av==null?0:typeof av==='string'?av.localeCompare(bv):av-bv;return result*(direction==='asc'?1:-1)||String(a.name||'').localeCompare(String(b.name||''));});
}

function renderMemberCoupons(cell,current,status='ready'){
 if(!cell)return;const count=couponCount(current?.coupons);cell.textContent=status==='loading'?'…':status==='error'?'Unavailable':count===null?'—':count.toLocaleString();
 cell.title=status==='loading'?'Loading coupons':status==='error'?'Coupon balance could not be loaded':count===null?'Coupons not reported':current?.couponsPrefilled?'Pre-entered coupon balance · retained until the member updates it':'Coupons reported in Player Passport';
}

// Mount enough rows for the first screen, then yield between small batches.
// If the user sorts, filters or leaves, stop populating the old table.
export function renderMemberBatches(rows,append,isCurrent,schedule=requestAnimationFrame){
  let offset=0;
  function next(){
    if(!isCurrent())return;
    const end=Math.min(offset+20,rows.length);
    append(rows.slice(offset,end));
    offset=end;
    if(offset<rows.length)schedule(next);
  }
  next();
}

export function drawMembers(players, host, {element: el, openProfile, tabs, saveRank, vsHistory, designationCall, designationRead, onRosterSaved, workspace={}, fetchPlayerPassport}) {
  const whole=new Intl.NumberFormat(undefined,{maximumFractionDigits:0});
  const power=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
  const members = currentMembers(players);
  const passportRecords=new Map(members.filter(member=>passportSummary(member)).map(member=>[String(member.key),rosterPassportCurrent(passportSummary(member))])),passportPending=new Map();let activePassportLoads=0;const passportQueue=[];
  const pumpPassport=()=>{while(activePassportLoads<3&&passportQueue.length){const job=passportQueue.shift();activePassportLoads++;Promise.resolve().then(()=>fetchPlayerPassport(job.key)).then(data=>{const current=rosterPassportCurrent(data);passportRecords.set(job.key,current);job.resolve(current);},job.reject).finally(()=>{activePassportLoads--;passportPending.delete(job.key);pumpPassport();});}};
  const readPassport=key=>{if(passportRecords.has(key))return Promise.resolve(passportRecords.get(key));if(passportPending.has(key))return passportPending.get(key);const promise=new Promise((resolve,reject)=>passportQueue.push({key,resolve,reject}));passportPending.set(key,promise);pumpPassport();return promise;};
  const passportObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const row=entry.target;passportObserver.unobserve(row);const squads=row.querySelectorAll('.member-squad-cell');readPassport(row.dataset.playerKey).then(current=>{if(!row.isConnected)return;renderRosterProfession(row.querySelector('.member-profession-cell'),current,{name:row.dataset.playerName});renderMemberCoupons(row.querySelector('.member-coupons-cell'),current);squads.forEach((cell,slot)=>renderRosterSquad(cell,current,slot,{name:row.dataset.playerName}));}).catch(()=>{if(row.isConnected){renderRosterProfession(row.querySelector('.member-profession-cell'),null,{status:'error',name:row.dataset.playerName});renderMemberCoupons(row.querySelector('.member-coupons-cell'),null,'error');squads.forEach((cell,slot)=>renderRosterSquad(cell,null,slot,{status:'error',name:row.dataset.playerName}));}});}}, {rootMargin:'360px 0px'});

  const absenceStore=designationCall?configureAbsences(designationCall):null;
  const supportStates = new Map(), supportInputs = new Map();
  let supportReady = !designationCall, supportError = '';

  const summary = el('div'); summary.className = 'member-summary';
  function updateSummary() {
  summary.replaceChildren();
  for (const [label, value] of [['Recorded members', members.length], ['R5', members.filter(p => p.allianceRank === 'R5').length], ['R4', members.filter(p => p.allianceRank === 'R4').length], ['R3+', supportReady ? members.filter(isR3Plus).length : '—'], ['Rank not recorded', members.filter(p => !/^R[1-5]$/.test(p.allianceRank || '')).length]]) {
    const card = el('div'); card.append(el('strong', String(value)), el('span', label)); summary.append(card);
  }
  }
  summary.setAttribute('aria-label', 'NvSP roster summary'); host.append(summary);
  // Update the current rows in place. Sorting, filtering and later batches
  // all use the same two-week snapshot, without rebuilding the roster.
  const flagSlots=new Map(),ratingCells=new Map();
  let ratings=new Map(),ratingAccess=designationCall?'loading':'hidden';
  const ratingField=()=>Object.hasOwn(ratingFields,activeSort)?activeSort:'overall';
  function fillRating(cell,member){
    cell.hidden=ratingAccess==='hidden';
    if(ratingAccess==='ready')paintRating(el,cell,member,ratings.get(String(member.key)),ratingField(),{openProfile});
  }
  function paintFlag(slot,member){
    if(!vsHistory.ready)return;
    const flag=vsHistory.flagFor(document,member);
    if(flag)slot.replaceChildren(flag);
  }
  const rankStates = new Map();
  const card = el('div'); card.className = 'member-directory-card'; host.append(card);
  const controls = el('div'); controls.className = 'member-list-controls';
  const search = el('input'); search.type = 'search'; search.placeholder = 'Name, nickname or past name'; search.setAttribute('aria-label', 'Search NvSP members'); search.className = 'member-search';
  const rankLabel = el('label', 'Rank '), rank = el('select'); rank.setAttribute('aria-label', 'Filter member rank');
  for (const value of ['', 'R5', 'R4', 'R3', 'R2', 'R1']) {const option = el('option', value || 'All ranks'); option.value = value; rank.append(option);} rankLabel.append(rank);
  const sortLabel = el('label', 'Sort '), sort = el('select'); sort.setAttribute('aria-label', 'Sort members');
  for (const [value, label] of [['rank','Rank'],['name','Player Name'],['support','R3+'],['professionType','Profession'],['squad1','S1 Power'],['squad2','S2 Power'],['squad3','S3 Power'],['squad4','S4 Power'],['coupons','Coupons'],['power','Hero Power'],['hqLevel','HQ'],['kills','Kills'],['profession','Profession Level']]) {const option = el('option', label); option.value = value; sort.append(option);} sortLabel.append(sort);
  const supportLabel = el('label', 'Hub role '), support = el('select');support.setAttribute('aria-label', 'Filter Hub designation');
  for (const [value,label] of [['','All members'],['r3-plus','R3+']]) {const option=el('option',label);option.value=value;support.append(option);}supportLabel.append(support);
  const supportHelp=el('p');supportHelp.className='r3-plus-help';supportHelp.setAttribute('role','status');
  const count = el('span'); count.className = 'member-view-count'; count.setAttribute('role', 'status');
  const wrap = el('div'); wrap.className = 'records-table-wrap';
  const rankInputs = new Map();let activeSort='rank',sortDirection='desc',sorting=false,sortFailures=0;
  async function changeSort(field,direction){
    if(sorting)return;
    sort.value=field;sortFailures=0;
    if(/^squad[1-4]$/.test(field)||field==='professionType'||field==='coupons'){
      sorting=true;sort.disabled=true;count.textContent='Loading all member Passports for accurate sorting…';wrap.setAttribute('aria-busy','true');
      wrap.querySelectorAll('.member-sort-button').forEach(button=>button.disabled=true);
      const results=await Promise.allSettled(members.map(member=>readPassport(String(member.key))));
      sortFailures=results.filter(result=>result.status==='rejected').length;
      sorting=false;sort.disabled=false;wrap.removeAttribute('aria-busy');
    }
    activeSort=field;sortDirection=direction;
    if(host.isConnected){render();wrap.querySelector('[data-sort-field="'+field+'"]')?.focus({preventScroll:true});}
  }
  function updateSupportHelp(){
    supportHelp.textContent = supportError || (!supportReady ? 'Loading R3+ designations…' : 'R3+ = leadership support. Use the switch to add or remove R3+: Off is unassigned, teal is active. Their rank stays R3.');
  }
  function paintSwitch(toggle,member){
    const enabled=isR3Plus(member);
    toggle.setAttribute('aria-checked',String(enabled));
    toggle.title=enabled?'Remove R3+ · rank stays R3':'Add R3+ · rank stays R3';
    toggle.querySelector('.member-support-label').textContent=enabled?'R3+':'Off';
    toggle.disabled=!supportReady||!!supportStates.get(member.key)?.pending||!!rankStates.get(member.key)?.pending;
  }
  search.value=workspace.query||'';rank.value=workspace.rank||'';support.value=workspace.support||'';
  function render(initial=false) {
    Object.assign(workspace,{query:search.value,rank:rank.value,support:support.value});
    let rowNumber=0;
    passportObserver.disconnect();flagSlots.clear();ratingCells.clear();rankInputs.clear(); supportInputs.clear(); updateSummary();
    updateSupportHelp();
    const visible = sortRosterRows(selectMembers(members, {query: search.value, rank: rank.value, sort:'name', support: support.value}),activeSort,sortDirection,passportRecords,ratings);
    count.textContent = sorting?'Loading all member Passports for accurate sorting…':`${visible.length} of ${members.length} members${sortFailures?' · '+sortFailures+' Passport(s) unavailable; missing values shown last':''}`;
    const table = el('table'); table.className = 'r4-table contacts-table roster-grid member-list-table';
    const thead = el('thead'), head = el('tr');
    const columns=[['Player','name'],['Rank','rank'],['R3+','support'],['Profession','professionType'],['S1','squad1'],['S2','squad2'],['S3','squad3'],['S4','squad4'],['Coupons','coupons'],['Hero Power (M)','power'],['HQ','hqLevel'],['Kills','kills'],['Profession Level','profession']];
    if(ratingAccess!=='hidden')columns.splice(1,0,[ratingFields[ratingField()],ratingField()]);
    for(const [label,field] of columns){
      const th=el('th');th.scope='col';
      if(field){
        const active=activeSort===field,button=el('button'),caption=el('span',label),arrow=el('span',active?(sortDirection==='asc'?'▴':'▾'):'↕');
        const next=active&&sortDirection==='desc'?'asc':active?'desc':field==='name'?'asc':'desc';
        th.setAttribute('aria-sort',active?(sortDirection==='asc'?'ascending':'descending'):'none');
        button.type='button';button.className='member-sort-button';button.dataset.sortField=field;button.disabled=sorting;
        button.setAttribute('aria-label',`Sort by ${label}, ${next==='asc'?'ascending':'descending'}`);arrow.className='member-sort-arrow';arrow.setAttribute('aria-hidden','true');button.append(caption,arrow);
        button.onclick=()=>changeSort(field,next);th.append(button);
      }else th.textContent=label;
      if(/^S[1-4]$/.test(label)){th.className='member-squad-heading';th.title='Squad '+label.slice(1)+' · Type and power';}
      if(Object.hasOwn(ratingFields,field)){
        th.className='avr-heading';
        th.querySelector('button').disabled=sorting||ratingAccess!=='ready';
        const help=el('button','How it works');
        help.type='button';help.className='avr-help';help.setAttribute('aria-haspopup','dialog');
        help.onclick=()=>showRatingGuide(el);th.append(help);
      }
      head.append(th);
    }
    thead.append(head);table.append(thead);
    const body = el('tbody');
    function buildRow(member) {
      const row = el('tr'), name = el('td'), open = el('button'); open.type = 'button'; open.className = 'member-profile-link'; open.setAttribute('aria-label', `Open ${member.name || 'member'} profile`); open.onclick = () => openProfile(member);
      open.append(memberIdentity(member.name, {avatarUrl: member.avatarUrl, subtitle: memberNameSubtitle(member)})); name.append(open); if (isR3Plus(member)) name.append(r3PlusBadge());
      if(vsHistory){
        const slot=el('span');slot.className='member-vs-flag';
        flagSlots.set(member,slot);
        paintFlag(slot,member);
        name.append(slot);
      }
      if(absenceStore)name.append(createAbsenceControl({member,store:absenceStore}));
      const identityRow=el('div');identityRow.className='member-row-identity';identityRow.append(...name.childNodes);name.append(identityRow);
      const rankCell = el('td');
      if (saveRank) {
        const state = rankStates.get(member.key), input = el('select');
        input.className = 'member-rank-select'; input.dataset.rank = member.allianceRank || '';
        input.setAttribute('aria-label', `Rank for ${member.name}`);
        input.title = 'Change portal rank · saves automatically';
        if (!/^R[1-5]$/.test(member.allianceRank || '')) {const unknown = el('option', '—'); unknown.value = ''; unknown.disabled = true; input.append(unknown);}
        for (const value of ['R5', 'R4', 'R3', 'R2', 'R1']) {const option = el('option', value); option.value = value; input.append(option);}
        input.value = state?.pending ? state.rank : member.allianceRank || '';
        input.disabled = !!state?.pending || !!supportStates.get(member.key)?.pending;
        const message = el('small', state?.message || ''); message.className = 'member-rank-status';
        message.setAttribute('role', 'status'); message.dataset.error = String(!!state?.error);
        input.onchange = async () => {
          const nextRank = input.value;
          if (nextRank === member.allianceRank || rankStates.get(member.key)?.pending) return;
          rankStates.set(member.key, {pending: true, rank: nextRank, message: 'Saving…'});
          input.disabled = true; message.textContent = 'Saving…'; message.dataset.error = 'false';
          try {
            const details = await saveRank(member, nextRank);
            Object.assign(member, details);
            rankStates.set(member.key, {message: 'Saved'});
          } catch (error) {
            rankStates.set(member.key, {error: true, message: 'Not saved. ' + error.message});
          }
          const restoreFocus = document.activeElement === input;
          if (host.isConnected) {render(); if (restoreFocus) rankInputs.get(member.key)?.focus();}
        };
        rankInputs.set(member.key, input); rankCell.append(input, message);
      } else {
        const badge = el('span', member.allianceRank || '—'); badge.className = 'member-rank-badge'; badge.dataset.rank = member.allianceRank || ''; rankCell.append(badge);
      }
      const supportCell=el('td');supportCell.className='member-support-cell';
      if(member.allianceRank==='R3' && designationCall) {
        const state=supportStates.get(member.key),toggle=el('button');toggle.type='button';toggle.className='member-support-toggle';
        toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',`R3+ designation for ${member.name}`);
        const track=el('span');track.className='member-support-track';track.setAttribute('aria-hidden','true');
        const label=el('span');label.className='member-support-label';label.setAttribute('aria-hidden','true');toggle.append(track,label);
        paintSwitch(toggle,member);
        const status=el('small',state?.message||'');status.className='member-support-status';status.setAttribute('role','status');status.dataset.error=String(!!state?.error);
        toggle.onclick=async()=>{
          if(!supportReady||supportStates.get(member.key)?.pending)return;
          supportStates.set(member.key,{pending:true,message:'Saving…'});toggle.disabled=true;rankInputs.get(member.key)?.setAttribute('disabled','');status.textContent='Saving…';
          try {const result=await saveR3Plus({key:member.key,revision:member.r3PlusRevision},!isR3Plus(member),designationCall);member.r3Plus=result.r3Plus;member.r3PlusRevision=result.revision;supportStates.set(member.key,{message:'Saved'});window.dispatchEvent(new Event('nova-r3-plus-updated'));}
          catch(error){supportStates.set(member.key,{error:true,message:'Not saved. '+error.message});}
          const focus=document.activeElement===toggle;if(host.isConnected){render();if(focus)supportInputs.get(member.key)?.focus();}
        };
        supportInputs.set(member.key,toggle);supportCell.append(toggle,status);
      } else {const mark=el('span',isR3Plus(member)?'R3+':'—');mark.setAttribute('aria-label',isR3Plus(member)?'R3+ leadership support':'R3+ applies to R3 members');supportCell.append(mark);}
      row.append(name);
      if(ratingAccess!=='hidden'){
        const cell=el('td','…');cell.className='avr-cell';ratingCells.set(member,cell);
        fillRating(cell,member);row.append(cell);
      }
      row.append(rankCell,supportCell);
      // Leave names, rank controls and sortable values in the DOM for every member.
      // Expensive squad badges below the first screen hydrate just ahead of scrolling.
      const key=String(member.key),ready=++rowNumber<=14&&passportRecords.has(key);
      const professionCell=el('td');professionCell.className='member-profession-cell';
      if(ready)renderRosterProfession(professionCell,passportRecords.get(key),{name:member.name});
      row.append(professionCell);
      for(let slot=0;slot<4;slot++){
        const squad=el('td');squad.className='member-squad-cell';
        if(ready)renderRosterSquad(squad,passportRecords.get(key),slot,{name:member.name});
        row.append(squad);
      }
      const coupons=el('td');coupons.className='member-coupons-cell';
      if(ready)renderMemberCoupons(coupons,passportRecords.get(key),'ready');
      row.append(coupons);
      for (const field of ['power', 'hqLevel', 'kills', 'profession']) row.append(el('td', member[field] == null ? '—' : Number.isFinite(Number(member[field])) ? (field==='power'?power:whole).format(Number(member[field])) : String(member[field])));
      row.dataset.playerKey=key;row.dataset.playerName=member.name;if(!ready)passportObserver.observe(row);
      return row;
    }
    table.append(body);wrap.replaceChildren(table);
    const append=batch=>body.append(...batch.map(buildRow));
    if(initial===true)renderMemberBatches(visible,append,()=>body.isConnected);
    else append(visible);
    if (!visible.length) wrap.append(el('p', 'No recorded members match. Clear the search or choose All ranks.'));
  }
  search.oninput = render;rank.onchange=support.onchange=render;sort.onchange=()=>changeSort(sort.value,sort.value==='name'?'asc':'desc');
  controls.append(search); if (tabs) controls.append(tabs); controls.append(rankLabel, supportLabel, sortLabel);
  if (designationCall) addRosterRefresh(controls,{call:designationCall,onSaved:async(...args)=>{clearPhotos();return onRosterSaved?.(...args);},onReviewRecord:record=>openProfile(record,'all')});
  const footer = el('div'); footer.className = 'member-directory-footer'; footer.append(count, el('span', saveRank ? 'Portal ranks · changes save automatically' : 'Saved membership · Server 1616'));
  const legend=rosterSquadLegend();appendProfessionLegend(legend);card.append(controls,legend,wrap,footer); if(designationCall)card.after(supportHelp); render(true);
  let ratingRequest=0;
  card.addEventListener('nova-penalty-saved',event=>void loadRatings(event.detail));
  async function loadRatings(pending){
    const request=++ratingRequest;
    try{
      const data=await (pending||designationCall({action:'player-search',operation:'roster-avr',alliance:'NvSP',server:'1616'}));
      if(!card.isConnected||request!==ratingRequest)return;
      if(data?.allowed===false){
        ratingAccess='hidden';wrap.querySelector('.avr-heading')?.remove();
        ratingCells.forEach(cell=>cell.remove());ratingCells.clear();return;
      }
      if(!data?.allowed||!data.ratings)throw Error('AVR');
      const refresh=ratingAccess==='ready';
      ratings=rankedRatings(data.ratings);ratingAccess='ready';
      if(refresh){
        if(Object.hasOwn(ratingFields,activeSort))render();
        else ratingCells.forEach(fillRating);
        return ratings;
      }
      for(const [field,label] of Object.entries(ratingFields)){
        const option=el('option',label);option.value=field;sort.append(option);
      }
      const button=wrap.querySelector('.avr-heading .member-sort-button');
      if(button)button.disabled=sorting;
      ratingCells.forEach(fillRating);
    }catch{
      if(!card.isConnected||request!==ratingRequest)return;
      const message=el('div'),retry=el('button','Retry');
      message.className='vs-rank-history-warning';message.setAttribute('role','status');
      retry.type='button';retry.onclick=()=>{message.remove();void loadRatings();};
      message.append(el('span','AVR unavailable'),retry);controls.after(message);
    }
  }
  if(designationCall)void loadRatings();
  if(vsHistory){
    vsHistory.onChange=()=>{
      if(!card.isConnected)return;
      if(vsHistory.ready){flagSlots.forEach(paintFlag);return;}
      const message=el('div'),retry=el('button','Retry');
      message.className='vs-rank-history-warning';message.setAttribute('role','status');
      retry.type='button';
      retry.onclick=()=>{message.remove();void vsHistory.start();};
      message.append(el('span','VS history could not be read.'),retry);
      controls.after(message);
    };
    void vsHistory.start();
  }
  if(designationCall)(designationRead||loadR3Plus(designationCall)).then(records=>{
    if(!card.isConnected)return;
    const byKey=new Map(records.map(p=>[p.key,p]));
    for(const member of members){
      const record=byKey.get(member.key);
      member.r3Plus=record?.r3Plus===true;member.r3PlusRevision=record?.revision??0;
    }
    supportReady=true;
    if(activeSort==='support'||support.value){render();return;}
    updateSummary();updateSupportHelp();
    for(const member of members){
      const toggle=supportInputs.get(member.key);
      if(!toggle)continue; // Later batches read the new designation when they mount.
      paintSwitch(toggle,member);
      const identity=toggle.closest('tr').querySelector('.member-row-identity');
      const badge=identity.querySelector('.r3-plus-badge');
      if(isR3Plus(member)){if(!badge)identity.querySelector('.member-profile-link').after(r3PlusBadge());}
      else badge?.remove();
    }
  }).catch(error=>{supportError='R3+ unavailable. '+error.message;supportHelp.dataset.error='true';if(card.isConnected)updateSupportHelp();});
}


