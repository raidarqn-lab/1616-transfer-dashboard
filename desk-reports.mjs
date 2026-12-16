import {HUB_LANGUAGES,languageCode} from './hub-i18n-core.mjs?v=3';
const labels={duplicate:'Same issue as',addon:'Add-on to',related:'Related to'};
const incoming={duplicate:'Duplicate',addon:'Add-on',related:'Related to'};
const make=(tag,text='',cls='')=>{
 const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;
};
const literal=(tag,text)=>{const el=make(tag,text);el.translate=false;el.dir='auto';return el};
function action(text,run,cls){
 const b=make('button',text,cls);b.type='button';b.onclick=run;return b;
}
function field(name,control){
 const label=make('label');label.append(make('span',name),control);return label;
}
function select(options){
 const el=make('select');
 for(const [k,label] of Object.entries(options))el.add(new Option(label,k));
 return el;
}
export function relationships({report,manager,request,canLeave,open,write,denied}){
 const root=make('article','','fd-links');
 const {id,revision,links=[]}=report;
 root.append(make('h3','Linked reports'));
 for(const link of links){
  const row=make('div','','fd-row fd-link-row');
  const title=action('',()=>{if(canLeave())open(link.id)},'fd-jump');
  title.append(make('small',(link.incoming?incoming:labels)[link.relation]),literal('span',link.reference+' · '+link.title));
  row.append(title,action('Unlink',()=>{
   if(canLeave()&&confirm('Remove this link? Both reports will be kept.'))write('unlink',{id,revision,reference:link.reference});
  }));
  root.append(row);
 }
 const relation=select(labels),term=make('input'),choices=make('select'),hint=make('small');
 term.type='search';term.maxLength=100;term.placeholder='Search title or ID';
 const send=action('Link reports',()=>{
  if(!choices.value||!canLeave())return;
  write('link',{id,revision,relation:relation.value,reference:choices.value});
 },'fd-primary');
 const results=field('Report',choices),status=make('small');status.setAttribute('role','status');
 const controls=make('div','','fd-row');
 let generation=0;
 function reset(){
  generation++;choices.replaceChildren();results.hidden=send.hidden=true;status.textContent='';
 }
 function update(){
  hint.textContent=relation.value==='related'?'Both reports stay on the board.':'This report will move under the selected report. You can unlink it later.';
  send.disabled=!choices.value;
 }
 async function search(){
  reset();const ticket=generation;
  if(!term.value.trim()){term.focus();return}
  status.textContent='Loading…';
  try{
   const response=await request('plan',{search:term.value.trim(),scope:'all',page:0});
   if(ticket!==generation||!root.isConnected)return;
   if(response.allowed!==true)return denied();
   const matches=response.reports.filter(r=>r.id!==id&&!links.some(l=>l.id===r.id));
   if(!matches.length){status.textContent='No reports found';return}
   status.textContent='';choices.add(new Option('—',''));
   for(const r of matches){
    const item=new Option(r.reference+' · '+r.title,r.reference);item.translate=false;choices.add(item);
   }
   results.hidden=send.hidden=false;update();choices.focus();
  }catch{if(ticket===generation)status.textContent='Could not load reports. Try again.'}
 }
 term.oninput=reset;term.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();search()}};
 choices.onchange=relation.onchange=update;
 controls.append(field('Search title or ID',term),action('Search',search));
 root.append(field('Relationship',relation),hint,controls,status,results,send);
 reset();update();
 if(manager){
  const remove=action('Delete report',()=>{
   if(!canLeave())return;
   const warning='Permanently delete this report, its comments, images and public summary? Linked reports will be kept. Type the report ID to confirm.';
   const typed=prompt((window.NovaHubI18n?.t(warning)||warning)+'\n\n'+report.reference);
   if(typed==null)return;
   if(typed.trim()!==report.reference){status.textContent='Report ID does not match.';return}
   write('delete',{id,revision,confirmation:typed.trim()});
  },'fd-delete');
  remove.append(literal('span',' · '+report.reference));root.append(remove);
 }
 return root;
}

// Use only the browser's on-device models. The translation never replaces saved copy.
export function translationBox(getText){
 const group=make('div','','fd-translation'),output=literal('p',''),status=make('small');
 const src=select({'':'Auto',...HUB_LANGUAGES}),dest=select(HUB_LANGUAGES);
 dest.value=languageCode(document.documentElement.lang)||'en';
 dest.translate=false;
 for(const o of src.options)if(o.value)o.translate=false;
 output.hidden=status.hidden=true;status.setAttribute('role','status');
 const run=action('Translate',async()=>{
  const text=getText().trim();if(!text)return;
  output.hidden=true;status.hidden=false;status.textContent='Loading…';
  run.disabled=src.disabled=dest.disabled=true;
  let detector,translator;
  try{
   if(!globalThis.Translator)throw Error();
   let from=src.value;
   if(!from){
    if(!globalThis.LanguageDetector)throw Error();
    detector=await LanguageDetector.create();
    const [best]=await detector.detect(text);
    if(!best||best.detectedLanguage==='und')throw Error();
    from=languageCode(best.detectedLanguage);
    if(Object.hasOwn(HUB_LANGUAGES,from))src.value=from;
   }
   if(!group.isConnected)return;
   const lang=code=>code==='zh-CN'?'zh-Hans':code==='zh-TW'?'zh-Hant':code;
   const options={sourceLanguage:lang(from),targetLanguage:lang(dest.value)};
   if(from!==dest.value){
    if(await Translator.availability(options)==='unavailable')throw Error();
    translator=await Translator.create(options);
   }
   const result=translator?await translator.translate(text):text;
   if(group.isConnected){output.textContent=result;output.lang=dest.value;output.hidden=false;status.hidden=true}
  }catch{status.textContent='On-device translation unavailable. Choose the source language or try a supported browser.'}
  finally{
   translator?.destroy();detector?.destroy();run.disabled=src.disabled=dest.disabled=false;
  }
 });
 const tools=make('div','','fd-row'),toggle=action('Translate',()=>{
  tools.hidden=!tools.hidden;toggle.setAttribute('aria-expanded',String(!tools.hidden));
  if(!tools.hidden){dest.value=languageCode(document.documentElement.lang);src.focus()}
  else output.hidden=status.hidden=true;
 });
 src.onchange=dest.onchange=()=>{output.hidden=status.hidden=true};
 toggle.setAttribute('aria-expanded','false');
 tools.hidden=true;
 tools.append(field('From',src),field('To',dest),run);group.append(toggle,tools,status,output);return group;
}
