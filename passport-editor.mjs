import {PLAYER_LANGUAGES,PASSPORT_LANGUAGES,SQUAD_TYPES,snapshotChanges,planningInput,wholeNumber,configureSquadPower} from './passport-edit-core.mjs?v=hundredths-1';
import {BASE_SKINS,TURKEY_ID} from './player-base-catalog.mjs?v=classic-1';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn)=>{const n=el('button',text);n.type='button';n.onclick=fn;return n;};
function field(parent,label,value,{options,type='text',min,max,step,required=true}={}){
 const wrap=el('label',label),input=el(options?'select':'input');
 input.setAttribute('aria-label',label);
 if(options)for(const entry of options){const [key,text]=Array.isArray(entry)?entry:[entry,entry],o=el('option',text);o.value=key;input.append(o);}
 else{input.type=type;if(min!==undefined)input.min=min;if(max!==undefined)input.max=max;if(step!==undefined)input.step=step;}
 input.value=value??'';input.required=required;wrap.append(input);parent.append(wrap);return input;
}
function section(form,title){const details=el('details',null,'passport-edit-section');details.append(el('summary',title));const grid=el('div',null,'passport-edit-grid');details.append(grid);form.append(details);return grid;}
export function renderPassportEditor(root,record,{save,cancel,reload,onSaved,accountsOnly=false,gameLanguage=false}){
 const current=record.current;if(!current||record.canEditPassport!==true)return;
 root.replaceChildren();root.className='record-passport';
 const form=el('form',null,'passport-editor'),title=el('h3','Edit Passport · '+record.playerName);
 title.tabIndex=-1;form.append(title,el('p','These statistics are shared with the main player record. Each update is kept in the player’s history and appears on their Passport.'));
 const basic=el('div',null,'passport-edit-grid');form.append(basic);
 const coupons=field(basic,'Coupons',current.coupons,{type:'number',min:0,max:999999999,step:1});
 const total=field(basic,'Total hero power',current.totalHeroPower,{type:'number',min:1,max:999999999999,step:1});
 const sharedInputs={};if(record.sharedStatsSupported)for(const [key,label,max] of [['professionLevel','Profession level',1000],['kills','Kills',1000000000000000],['hqLevel','HQ level',100]])sharedInputs[key]=field(basic,label,current[key],{type:'number',min:0,max,step:1,required:false});
 const profession=field(basic,'Profession',current.profession,{options:['Engineer','War Leader']});
 const preferred=current.preferredLanguage||record.preferredLanguage||'';
 const language=gameLanguage
  ?field(basic,'Preferred language',PLAYER_LANGUAGES[preferred]||'Not recorded',{required:false})
  :field(basic,'Preferred language',preferred,{options:[['','Choose language'],...Object.entries(PASSPORT_LANGUAGES)]});
 if(gameLanguage)language.readOnly=true;
 const winWin=field(basic,'Win Win unlocked',current.winWinUnlocked?'yes':'no',{options:[['yes','Yes'],['no','No']]});
 const updateProfession=()=>{winWin.disabled=profession.value!=='Engineer';};profession.addEventListener('change',updateProfession);updateProfession();
 form.append(el('h4','Squad lineup'),el('p','Enter squad power in millions. For example, 54.92 means 54,920,000.','passport-edit-note'));
 const squads=el('div',null,'passport-edit-squads'),squadInputs=[];
 for(let i=0;i<4;i++){
  const card=el('fieldset');card.append(el('legend','Squad '+(i+1)));
  const type=field(card,`Squad ${i+1} type`,current.squads?.[i]?.type||(i===3?'none':''),{options:[...(i===3?[['none','Not used']]:[['','Choose type']]),...SQUAD_TYPES]});
  const power=field(card,`Squad ${i+1} power (M)`,current.squads?.[i]?.power==null?'':current.squads[i].power/1e6,{type:'number',max:999999.999999});
  configureSquadPower(power);
  const update=()=>{power.disabled=type.value==='none';power.required=!power.disabled;};type.addEventListener('change',update);update();
  squadInputs.push({type,power});squads.append(card);
 }
 form.append(squads);

 const bases=section(form,'Base collection'),b=current.baseCollection;
 const turkey=field(bases,'Turkey Parade Float',b?.turkey||'unknown',{options:[['unknown','Not reported'],['yes','Owned'],['no','Not owned']]});
 const reported=field(bases,'Other bases reported',b?.otherReported?'yes':'no',{options:[['no','Not reported'],['yes','Yes — update the collection below']]});
 const baseList=el('div',null,'passport-base-options');baseList.setAttribute('role','group');baseList.setAttribute('aria-label','Owned bases');bases.append(baseList);
 const baseChecks=[];const catalog=[...BASE_SKINS,...(b?.owned||[]).filter(id=>!BASE_SKINS.some(base=>base.id===id)).map(id=>({id,name:'Base '+id}))];
 for(const base of catalog.filter(base=>base.id!==TURKEY_ID)){
  const label=el('label'),check=el('input');check.type='checkbox';check.checked=(b?.owned||[]).includes(base.id);label.append(check,document.createTextNode(base.name));baseList.append(label);baseChecks.push({id:base.id,check});
 }
 const other=field(bases,'Other base names',b?.other||'',{required:false});other.maxLength=300;
 const updateBases=()=>{for(const {check} of baseChecks)check.disabled=reported.value!=='yes';other.disabled=reported.value!=='yes';};reported.addEventListener('change',updateBases);updateBases();
 const baseValues=()=>({turkey:turkey.value,owned:reported.value==='yes'?baseChecks.filter(x=>x.check.checked).map(x=>x.id).sort():[],other:reported.value==='yes'?other.value.trim():'',otherReported:reported.value==='yes'});
 const originalBases=JSON.stringify(baseValues());

 const plan=section(form,'Premium gifts, accounts & availability');const p=current.planning||{};
 const planEnabled=field(plan,'Planning details',p.timezone?'edit':'keep',{options:[['keep','Keep recorded planning details'],['edit','Edit planning details']]});
 const planFields=el('fieldset',null,'passport-planning-fields');planFields.append(el('legend','Member planning'));plan.append(planFields);
 const main=field(planFields,'Account type',p.isMainAccount===false?'alt':'main',{options:[['main','Main account'],['alt','Alt account']]});
 const hasGifts=field(planFields,'Premium gifts',p.hasGifts||'unknown',{options:[['unknown','Not reported'],['no','None available'],['yes','Has premium gifts']]});
 const willing=field(planFields,'Willing to distribute gifts',p.willing===true?'yes':'no',{options:[['no','No'],['yes','Yes']]});
 const giftCount=field(planFields,'Premium gift count',p.giftCount??0,{type:'number',min:0,max:999999,step:1});
 const updateGifts=()=>{willing.disabled=hasGifts.value!=='yes';giftCount.disabled=hasGifts.value!=='yes'||willing.value!=='yes';};hasGifts.addEventListener('change',updateGifts);willing.addEventListener('change',updateGifts);updateGifts();
 const hasAlts=field(planFields,'Other accounts',p.hasAlts?'yes':'no',{options:[['no','No other accounts'],['yes','Has other accounts']]});
 const alts=el('div',null,'passport-edit-alts');planFields.append(alts);const altInputs=[];
 const addAlt=(alt={})=>{
  const row=el('fieldset');row.append(el('legend','Other account'));
  const name=field(row,'Alt player name',alt.name||'');name.maxLength=100;
  const server=field(row,'Alt server',alt.server||'',{type:'number',min:1,max:999999,step:1});
  const id=field(row,'Alt player ID (optional)',alt.playerId||'',{required:false});id.pattern='[0-9]{0,30}';id.inputMode='numeric';
  const entry={row,name,server,id};altInputs.push(entry);
  row.append(button('Remove account',()=>{altInputs.splice(altInputs.indexOf(entry),1);row.remove();add.disabled=altInputs.length>=5;markDirty();}));alts.append(row);
 };
 const add=button('Add other account',()=>{if(altInputs.length<5)addAlt();add.disabled=altInputs.length>=5;markDirty();});planFields.append(add);
 for(const alt of p.alts||[])addAlt(alt);add.disabled=altInputs.length>=5;
 const updateAlts=()=>{alts.hidden=add.hidden=hasAlts.value!=='yes';for(const {row} of altInputs)row.disabled=hasAlts.value!=='yes';};hasAlts.addEventListener('change',updateAlts);updateAlts();
 const zones=[...new Set([p.timezone||'UTC','UTC',...Intl.supportedValuesOf('timeZone')])].sort();
 const timezone=field(planFields,'Member timezone',p.timezone||'UTC',{options:zones});
 const availability=field(planFields,'Weekly availability','keep',{options:[['keep','Keep recorded availability'],['edit','Update two-hour availability blocks']]});
 const week=el('div',null,'passport-week-editor');week.hidden=true;planFields.append(week,el('p','Availability uses the member’s timezone. Usually and Sometimes describe each two-hour period.','passport-edit-note'));
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],dayInputs=[];
 days.forEach((day,i)=>{
  const old=p.blocks?.find(d=>d.day===i+1),row=el('fieldset');row.append(el('legend',day));
  const status=field(row,day+' availability',old?.status||'unknown',{options:[['unknown','Not reported'],['blocks','Choose times'],['variable','Varies'],['unavailable','Unavailable']]});
  const slots=el('div',null,'passport-time-slots');row.append(slots);const inputs=[];
  for(let j=0;j<12;j++){const range=String(j*2).padStart(2,'0')+':00–'+String((j+1)*2).padStart(2,'0')+':00';inputs.push(field(slots,day+' '+range,old?.slots?.[j]??0,{options:[['0','—'],['1','Usually'],['2','Sometimes']]}));}
  const show=()=>{slots.hidden=status.value!=='blocks';};status.addEventListener('change',show);show();week.append(row);dayInputs.push({status,inputs});
 });
 availability.addEventListener('change',()=>{week.hidden=availability.value!=='edit';});
 const updatePlanning=()=>{planFields.disabled=planEnabled.value!=='edit';};planEnabled.addEventListener('change',updatePlanning);updatePlanning();
 const planValues=()=>({isMainAccount:main.value==='main',hasAlts:hasAlts.value==='yes',alts:hasAlts.value==='yes'?altInputs.map(a=>({name:a.name.value.trim(),server:a.server.value,playerId:a.id.value.trim()})):[],timezone:timezone.value,hasGifts:hasGifts.value,willing:hasGifts.value==='yes'&&willing.value==='yes'?'yes':'no',giftCount:hasGifts.value==='yes'&&willing.value==='yes'?wholeNumber(giftCount.value,'Premium gift count',{max:999999}):0});
 const originalPlanning=JSON.stringify(planValues());

 const actions=el('div',null,'record-save-bar'),state=el('span','Editing Passport','record-edit-status'),status=el('p');status.setAttribute('role','status');
 let busy=false,conflict=false;
 const cancelButton=button('Cancel',()=>{if(!busy&&(!form.dataset.recordDirty||confirm('Discard unsaved Passport changes?')))cancel();});
 const submit=el('button','Save Passport','primary record-save');submit.type='submit';
 const reloadButton=button('Reload latest Passport',()=>{if(!busy&&confirm('Discard these unsaved changes and load the latest Passport?'))reload();});reloadButton.hidden=true;
 actions.append(state,cancelButton,submit);form.append(actions,status,reloadButton);root.append(form);
 function markDirty(){form.dataset.recordDirty='true';state.textContent='Unsaved Changes';}
 form.addEventListener('input',markDirty);form.addEventListener('change',markDirty);
 form.onsubmit=async event=>{
  event.preventDefault();if(busy||conflict||!form.reportValidity())return;
  let changes;
  try{
   changes=accountsOnly?{}:snapshotChanges(current,{...Object.fromEntries(Object.entries(sharedInputs).map(([key,input])=>[key,input.value])),coupons:coupons.value,totalHeroPower:total.value,profession:profession.value,preferredLanguage:gameLanguage?preferred:language.value,winWinUnlocked:winWin.value==='yes',squads:squadInputs.map((s,i)=>i===3&&s.type.value==='none'?null:{type:s.type.value,power:s.power.value})},{gameLanguage});
   if(!accountsOnly&&JSON.stringify(baseValues())!==originalBases)changes.baseCollection=baseValues();
   if(planEnabled.value==='edit'&&(JSON.stringify(planValues())!==originalPlanning||availability.value==='edit'||!p.timezone)){
    changes.planning={...(p.timezone?planningInput(p):{hours:[]}),...planValues()};
    if(accountsOnly&&p.timezone){
     const {isMainAccount,hasAlts,alts}=changes.planning;
     changes.planning={...planningInput(p),isMainAccount,hasAlts,alts};
    }
    if(changes.planning.hasAlts&&!changes.planning.alts.length)throw Error('Add at least one other account or choose “No other accounts”.');
    if(availability.value==='edit')changes.planning.blocks=dayInputs.map((d,i)=>({day:i+1,status:d.status.value,slots:d.inputs.map(input=>d.status.value==='blocks'?Number(input.value):0)}));
   }
   if(!Object.keys(changes).length){delete form.dataset.recordDirty;state.textContent='No changes';status.textContent='No changes to save.';return;}
  }catch(error){status.textContent=error.message;return;}
  busy=true;form.dataset.recordSaving='true';submit.disabled=cancelButton.disabled=true;status.textContent='Saving Passport…';state.textContent='Saving…';
  const enabled=[...form.elements].filter(input=>!input.disabled);enabled.forEach(input=>input.disabled=true);
  try{
   const result=await save(changes,current.revision);
   delete form.dataset.recordDirty;delete form.dataset.recordSaving;
   await onSaved(result);
  }catch(error){
   conflict=error.code==='record_changed';reloadButton.hidden=!conflict;
   status.textContent=conflict?'Another person updated this Passport. Your changes are still shown here. Reload the latest Passport before editing again.':error.confirmed?'Not saved. '+error.message:'The save could not be confirmed. Reload the Passport to check before retrying. '+error.message;
   if(!error.confirmed)reloadButton.hidden=false;state.textContent='Not saved';
  }finally{busy=false;delete form.dataset.recordSaving;enabled.forEach(input=>input.disabled=false);submit.disabled=conflict;cancelButton.disabled=false;}
 };
 if(accountsOnly){
  title.textContent='Add alt';
  const fields=el('div',null,'passport-edit-grid');
  fields.append(main.parentElement,hasAlts.parentElement);
  if(!p.timezone)fields.append(timezone.parentElement);
  form.replaceChildren(title,el('strong',record.playerName),fields,alts,add,actions,status,reloadButton);
  planEnabled.value='edit';hasAlts.value='yes';updateAlts();
  form.classList.add('passport-accounts-only');
  if(!add.disabled)addAlt();
  add.disabled=altInputs.length>=5;
  altInputs.at(-1)?.name.focus();
 }else title.focus();
}
