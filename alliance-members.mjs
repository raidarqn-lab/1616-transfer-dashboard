import {profileGenderMarker} from './profile-gender.mjs?v=1';
import {rosterTimeCell} from './roster-time.mjs?v=1';
import {presenceLabel,mountChatRestriction} from './player-presence.mjs?v=chat-1';
import {createProfileFlagSelect,UNRECOGNIZED_PROFILE_FLAG} from './profile-flag-controls.mjs?v=2';
import {profileFlagInfo} from './profile-flags.mjs?v=2';
import {profileFlagBadge} from './profile-flag-badge.mjs?v=2';
import {ratingFields,rankedRatings,paintRating,showRatingGuide} from './roster-avr.mjs?v=loyalty-1';
import {showPlayerPortrait,clearPhotos} from './roster-photo.mjs?v=2';
import {passportSummary} from './hub-roster-data.mjs?v=batch-1';
import {rosterPassportCurrent,couponCount} from './coupon-data.mjs?v=1';
import {rosterProfession,renderRosterProfession,appendProfessionLegend} from './roster-profession.mjs?v=4';
import {renderRosterSquad,rosterSquadLegend} from './roster-squads.mjs?v=1';
import {configureAbsences,createAbsenceControl} from './member-absences.mjs?v=self-absence-2';
import {addRosterRefresh} from './nvsp-roster-refresh.mjs?v=snapshot-4';
import {isR3Plus, loadR3Plus} from './r3-plus.mjs?v=r3-pill-20261206';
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

const ranks=['R5','R4','R3+','R3','R2','R1'];
const displayedRank=p=>isR3Plus(p)?'R3+':p.allianceRank||'';
const rankOrder=p=>isR3Plus(p)?3.5:Number(String(p.allianceRank||'').slice(1))||0;

export function selectMembers(players, {query = '', rank = '', sort = 'rank', support = '', profileFlag = ''} = {}) {
  const search = query.trim().toLocaleLowerCase(),selectedFlag=profileFlagInfo(profileFlag)?.code;
  return currentMembers(players).filter(player => (!rank || displayedRank(player) === rank) && (!support || isR3Plus(player)) &&
    (!profileFlag || (profileFlag===UNRECOGNIZED_PROFILE_FLAG?!profileFlagInfo(player.profileFlag):!!selectedFlag&&profileFlagInfo(player.profileFlag)?.code===selectedFlag)) &&
    (!search || [player.name, ...knownMemberNames(player), ...previousMemberNames(player), player.sourceUid, player.key].some(value => String(value ?? '').toLocaleLowerCase().includes(search))))
    .sort((a, b) => (sort === 'rank' ? rankOrder(b)-rankOrder(a) :
      sort === 'power' ? (Number(b.power) || 0) - (Number(a.power) || 0) : 0) || String(a.name || '').localeCompare(String(b.name || '')));
}

export function memberIdentity(name, {key, avatarUrl, subtitle, profileGender, flagBadge=null} = {}) {
  const identity = document.createElement('span'); identity.className = 'member-identity';
  const avatar = document.createElement('span'); avatar.className = 'member-monogram';
  showPlayerPortrait(avatar,{key,avatarUrl});
  const text = document.createElement('span'); text.className = 'member-identity-text';
  const primary = document.createElement('strong'); primary.setAttribute('translate','no'); primary.textContent = name || 'Unnamed member'; text.append(primary);
  if (subtitle) {const secondary = document.createElement('small'); secondary.textContent = subtitle; secondary.title = subtitle; text.append(secondary);}
  identity.append(avatar, text);
  const marker=profileGenderMarker({key,profileGender});
  if(marker)identity.append(marker);
  if(flagBadge)identity.append(flagBadge); return identity;
}

export async function saveMemberRank(member, nextRank, call) {
  if (!ranks.includes(nextRank)) throw Error('Choose a Member Rank from R1 to R5.');
  const current = await call({action: 'profile', playerKey: member.key});
  if (!current.details || current.revision == null) throw Error('Unable to load this player. Refresh the roster and try again.');
  if (!currentMembers([{...current.details, key: member.key}]).length ||
      (current.details.allianceRank || '') !== (member.allianceRank || '') ||
      (current.r3Plus===true)!==isR3Plus(member) ||
      (member.r3PlusRevision!=null && member.r3PlusRevision!==current.r3PlusRevision)) {
    throw Error('This member changed elsewhere. Refresh the roster before changing Member Rank.');
  }
  const saved = await call({action: 'profile', profileOperation: 'save', playerKey: member.key,
    expectedRevision: current.revision, confirmed: true, changes: {allianceRank: nextRank,...(current.r3PlusRevision==null?{}:{r3PlusRevision:current.r3PlusRevision})}});
  if (!saved.details || displayedRank({...saved.details,r3Plus:saved.r3Plus}) !== nextRank) throw Error('Member Rank could not be verified. Refresh the roster before retrying.');
  return {...saved.details,r3Plus:saved.r3Plus===true,r3PlusRevision:saved.r3PlusRevision};
}

// Sort raw values, keep missing data last in either direction, and use names for ties.
export function sortRosterRows(rows,field='rank',direction='desc',passports=new Map(),ratings=new Map()) {
  const number=value=>value==null||value===''||!Number.isFinite(Number(value))?null:Number(value);
  const value=member=>{
    if(field==='name')return String(member.name||'');
    if(field==='rank')return rankOrder(member)||null;
    if(field==='profileFlag')return profileFlagInfo(member.profileFlag)?.label||null;
    const current=passports.get(String(member.key));
    if(/^squad[1-4]$/.test(field))return number(current?.squads?.[Number(field.slice(-1))-1]?.power);
    if(field==='professionType')return rosterProfession(current);
    if(field==='coupons')return couponCount(current?.coupons);
    if(Object.hasOwn(ratingFields,field))return number(ratings.get(String(member.key))?.[field]);
    return number(member[field]);
  };
  return [...rows].sort((a,b)=>{const av=value(a),bv=value(b);if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;const result=av==null?0:typeof av==='string'?av.localeCompare(bv,field==='profileFlag'?'en':undefined):av-bv;return result*(direction==='asc'?1:-1)||String(a.name||'').localeCompare(String(b.name||''));});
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

export function drawMembers(players, host, {element: el, openProfile, tabs, saveRank, vsHistory, designationCall, designationRead, onRosterSaved, workspace={}, canSeeActivity, fetchPlayerPassport}) {
  const whole=new Intl.NumberFormat(undefined,{maximumFractionDigits:0});
  const power=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
  const members = currentMembers(players);
  const passportRecords=new Map(members.filter(member=>passportSummary(member)).map(member=>[String(member.key),rosterPassportCurrent(passportSummary(member))])),passportPending=new Map();let activePassportLoads=0;const passportQueue=[];
  const pumpPassport=()=>{while(activePassportLoads<3&&passportQueue.length){const job=passportQueue.shift();activePassportLoads++;Promise.resolve().then(()=>fetchPlayerPassport(job.key)).then(data=>{const current=rosterPassportCurrent(data);passportRecords.set(job.key,current);job.resolve(current);},job.reject).finally(()=>{activePassportLoads--;passportPending.delete(job.key);pumpPassport();});}};
  const readPassport=key=>{if(passportRecords.has(key))return Promise.resolve(passportRecords.get(key));if(passportPending.has(key))return passportPending.get(key);const promise=new Promise((resolve,reject)=>passportQueue.push({key,resolve,reject}));passportPending.set(key,promise);pumpPassport();return promise;};
  const passportObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;const row=entry.target,memberName=row.cells[0].dataset.playerName;passportObserver.unobserve(row);const squads=row.querySelectorAll('.member-squad-cell');readPassport(row.dataset.playerKey).then(current=>{if(!row.isConnected)return;renderRosterProfession(row.querySelector('.member-profession-cell'),current,{name:memberName});renderMemberCoupons(row.querySelector('.member-coupons-cell'),current);squads.forEach((cell,slot)=>renderRosterSquad(cell,current,slot,{name:memberName}));}).catch(()=>{if(row.isConnected){renderRosterProfession(row.querySelector('.member-profession-cell'),null,{status:'error',name:memberName});renderMemberCoupons(row.querySelector('.member-coupons-cell'),null,'error');squads.forEach((cell,slot)=>renderRosterSquad(cell,null,slot,{status:'error',name:memberName}));}});}}, {rootMargin:'360px 0px'});

  const absenceStore=designationCall?configureAbsences(designationCall):null;
  let supportReady = !designationCall, supportError = '';

  const summary = el('div'); summary.className = 'member-summary';
  function updateSummary() {
  summary.replaceChildren();
  for (const [label, value] of [['Recorded members', members.length], ['R5', members.filter(p => p.allianceRank === 'R5').length], ['R4', members.filter(p => p.allianceRank === 'R4').length], ['R3+', supportReady ? members.filter(isR3Plus).length : '—'], ['Member Rank not recorded', members.filter(p => !/^R[1-5]$/.test(p.allianceRank || '')).length]]) {
    const card = el('div'); card.append(el('strong', String(value)), el('span', label)); summary.append(card);
  }
  }
  summary.setAttribute('aria-label', 'NvSP roster summary'); host.append(summary);
  // Update the current rows in place. Sorting, filtering and later batches
  // all use the same two-week snapshot, without rebuilding the roster.
  const flagSlots=new Map(),ratingCells=new Map();
  const showRosterAvr=false;
  let ratings=new Map(),ratingAccess=showRosterAvr&&designationCall?'loading':'hidden';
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
  const rankLabel = el('label', 'Member Rank '), rank = el('select'); rank.setAttribute('aria-label', 'Filter member rank');
  for (const value of ['',...ranks]) {const option = el('option', value || 'All member ranks'); option.value = value; rank.append(option);} rankLabel.append(rank);
  const flagLabel=el('label','Profile flag '),flag=createProfileFlagSelect({value:workspace.profileFlag||'',allLabel:'All flags',unknownLabel:'No recognized profile flag',ariaLabel:'Filter member profile flag'});flagLabel.className='member-flag-filter';flagLabel.append(flag);
  const sortLabel = el('label', 'Sort '), sort = el('select'); sort.className='member-sort-select';sort.setAttribute('aria-label', 'Sort members');
  for (const [value, label] of [['rank','Member Rank'],['name','Player Name'],['profileFlag:asc','Profile flag (A–Z)'],['profileFlag:desc','Profile flag (Z–A)'],['professionType','Profession'],['squad1','S1 Power'],['squad2','S2 Power'],['squad3','S3 Power'],['squad4','S4 Power'],['coupons','Coupons'],['power','Hero Power'],['hqLevel','HQ'],['kills','Kills'],['profession','Profession Level']]) {const option = el('option', label); option.value = value; sort.append(option);} sortLabel.append(sort);
  const supportHelp=el('p');supportHelp.className='r3-plus-help';supportHelp.setAttribute('role','status');
  const count = el('span'); count.className = 'member-view-count'; count.setAttribute('role', 'status');
  const wrap = el('div'); wrap.className = 'records-table-wrap';
  const rankInputs = new Map();let activeSort='rank',sortDirection='desc',sorting=false,sortFailures=0;
  async function changeSort(field,direction){
    if(sorting)return;
    sort.value=field==='profileFlag'?field+':'+direction:field;sort.title=field==='profileFlag'?'Profile flags are sorted by English name; unrecognized flags appear last.':'';sortFailures=0;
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
    supportHelp.textContent = supportError || (supportReady?'':'Loading R3+ designations…');
    supportHelp.hidden=!supportHelp.textContent;
  }
  search.value=workspace.query||'';rank.value=workspace.rank||'';
  function render(initial=false) {
    Object.assign(workspace,{query:search.value,rank:rank.value,profileFlag:flag.value});
    let rowNumber=0;
    passportObserver.disconnect();flagSlots.clear();ratingCells.clear();rankInputs.clear(); updateSummary();
    updateSupportHelp();
    const visible = sortRosterRows(selectMembers(members, {query: search.value, rank: rank.value, profileFlag:flag.value, sort:'name'}),activeSort,sortDirection,passportRecords,ratings);
    count.textContent = sorting?'Loading all member Passports for accurate sorting…':`${visible.length} of ${members.length} members${sortFailures?' · '+sortFailures+' Passport(s) unavailable; missing values shown last':''}`;
    const table = el('table'); table.className = 'r4-table contacts-table roster-grid member-list-table';
    const thead = el('thead'), head = el('tr');
    const columns=[['Player','name'],['Local time',null],['Member Rank','rank'],['Profession','professionType'],['S1','squad1'],['S2','squad2'],['S3','squad3'],['S4','squad4'],['Coupons','coupons'],['Hero Power (M)','power'],['HQ','hqLevel'],['Kills','kills'],['Profession Level','profession']];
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
        help.type='button';help.className='avr-help';
        help.onclick=showRatingGuide;th.append(help);
      }
      head.append(th);
    }
    thead.append(head);table.append(thead);
    const body = el('tbody');
    function buildRow(member) {
      const row = el('tr'), name = el('td'), open = el('button'); open.type = 'button'; open.className = 'member-profile-link'; open.setAttribute('aria-label', `Open ${member.name || 'member'} profile`); open.onclick = () => openProfile(member);
      const flagBadge=profileFlagBadge(member.profileFlag);
      open.append(memberIdentity(member.name, {key:member.key,avatarUrl: member.avatarUrl, subtitle: memberNameSubtitle(member),profileGender:member.profileGender,flagBadge}));
      const description=[open.querySelector('.profile-gender-marker'),flagBadge].map(n=>n?.getAttribute('aria-label')).filter(Boolean).join('. ');
      if(description)open.setAttribute('aria-description',description);
      name.append(open);
      open.querySelector('.member-identity-text strong').after(presenceLabel(member.rosterPresence,open,canSeeActivity));
      if(vsHistory){
        const slot=el('span');slot.className='member-vs-flag';
        flagSlots.set(member,slot);
        paintFlag(slot,member);
        name.append(slot);
      }
      if(absenceStore)name.append(createAbsenceControl({member,store:absenceStore}));
      const identityRow=el('div');identityRow.className='member-row-identity';identityRow.append(...name.childNodes);name.append(identityRow);
      if(canSeeActivity)mountChatRestriction(name,member);
      const rankCell = el('td');
      if (saveRank) {
        const state = rankStates.get(member.key), input = el('select');
        input.className = 'member-rank-select'; input.dataset.rank = displayedRank(member);
        input.setAttribute('aria-label', `Member Rank for ${member.name}`);
        input.title = 'Change Member Rank · saves automatically';
        if (!/^R[1-5]$/.test(member.allianceRank || '')) {const unknown = el('option', '—'); unknown.value = ''; unknown.disabled = true; input.append(unknown);}
        for (const value of ranks) {const option = el('option', value); option.value = value; input.append(option);}
        input.value = state?.pending ? state.rank : displayedRank(member);
        input.disabled = !!state?.pending || !supportReady;
        const message = el('small', state?.message || ''); message.className = 'member-rank-status';
        if (state?.reason) message.append(' ', el('span', state.reason));
        message.setAttribute('role', 'status'); message.dataset.error = String(!!state?.error);
        input.onchange = async () => {
          const nextRank = input.value;
          if (nextRank === displayedRank(member) || rankStates.get(member.key)?.pending) return;
          rankStates.set(member.key, {pending: true, rank: nextRank, message: 'Saving…'});
          input.disabled = true; message.textContent = 'Saving…'; message.dataset.error = 'false';
          try {
            const details = await saveRank(member, nextRank);
            Object.assign(member, details);
            rankStates.set(member.key, {message: 'Saved'});
          } catch (error) {
            rankStates.set(member.key, {error: true, message: 'Not saved.', reason: error.message});
          }
          const restoreFocus = document.activeElement === input;
          if (host.isConnected) {render(); if (restoreFocus) rankInputs.get(member.key)?.focus();}
        };
        rankInputs.set(member.key, input); rankCell.append(input, message);
      } else {
        const badge = el('span', displayedRank(member) || '—'); badge.className = 'member-rank-badge'; badge.dataset.rank = displayedRank(member); rankCell.append(badge);
      }
      row.append(name,rosterTimeCell(el,member));
      if(ratingAccess!=='hidden'){
        const cell=el('td','…');cell.className='avr-cell';ratingCells.set(member,cell);
        fillRating(cell,member);row.append(cell);
      }
      row.append(rankCell);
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
      // Only the identity cell contains player text. Rank controls and save errors must translate.
      name.dataset.playerName=member.name;row.dataset.playerKey=key;if(!ready)passportObserver.observe(row);
      return row;
    }
    table.append(body);wrap.replaceChildren(table);
    const append=batch=>body.append(...batch.map(buildRow));
    if(initial===true)renderMemberBatches(visible,append,()=>body.isConnected);
    else append(visible);
    if (!visible.length) wrap.append(el('p', 'No recorded members match. Clear the search and filters.'));
  }
  search.oninput = render;rank.onchange=render;flag.onchange=render;sort.onchange=()=>{const [field,direction]=sort.value.split(':');changeSort(field,direction||(field==='name'?'asc':'desc'));};
  controls.append(search); if (tabs) controls.append(tabs); controls.append(rankLabel,flagLabel,sortLabel);
  if (designationCall) addRosterRefresh(controls,{call:designationCall,onSaved:async(...args)=>{clearPhotos();return onRosterSaved?.(...args);},onReviewRecord:record=>openProfile(record,'all')});
  const footer = el('div'); footer.className = 'member-directory-footer'; footer.append(count, el('span', saveRank ? 'Rank edits save automatically. Verified game ranks take priority.' : 'Saved membership · Server 1616'));
  const legend=rosterSquadLegend();appendProfessionLegend(legend);card.append(controls,legend,wrap,footer); if(designationCall)card.after(supportHelp); render(true);
  let ratingRequest=0;
  if(showRosterAvr)card.addEventListener('nova-penalty-saved',event=>void loadRatings(event.detail));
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
  if(showRosterAvr&&designationCall)void loadRatings();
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
    if(activeSort==='rank'||rank.value){render();return;}
    updateSummary();updateSupportHelp();
    for(const member of members){
      const input=rankInputs.get(member.key);
      if(!input)continue;
      input.value=input.dataset.rank=displayedRank(member);
      input.disabled=!!rankStates.get(member.key)?.pending;
    }
  }).catch(error=>{supportError='R3+ unavailable. '+error.message;supportHelp.dataset.error='true';if(card.isConnected)updateSupportHelp();});
}


