// The same published document is read by the portal and the member Passport.
const languages={en:'English',fr:'Français',de:'Deutsch',es:'Español',pt:'Português','zh-CN':'简体中文','zh-TW':'繁體中文',vi:'Tiếng Việt',id:'Bahasa Indonesia',ko:'한국어',ar:'العربية',pl:'Polski'};
const element=(tag,text)=>{const node=document.createElement(tag);if(text!=null)node.textContent=text;return node;};
function inline(node,text){text.split('**').forEach((part,i)=>node.append(element(i%2?'strong':'span',part)));}
export function renderMemberGuide(root,text){
 root.replaceChildren();let list,table;
 for(const line of text.split('\n')){
  if(!line.trim())continue;
  if(line.startsWith('## ')){list=table=null;root.append(element('h3',line.slice(3)));}
  else if(line.startsWith('- ')){table=null;if(!list){list=element('ul');root.append(list);}const item=element('li');inline(item,line.slice(2));list.append(item);}
  else if(line.startsWith('|')){list=null;if(!table){table=element('table');table.className='train-queue-table';root.append(table);}const row=element('tr');line.split('|').slice(1,-1).forEach((text,i)=>{const cell=element(i?'td':'th');if(!i)cell.scope='row';inline(cell,text.trim());row.append(cell);});table.append(row);}
  else{list=table=null;const p=element('p');inline(p,line);root.append(p);}
 }
}
export function mountMemberRuleGuide(root,{cooldownDays,guide}){
 const section=element('section'),controls=element('div'),language=element('select'),topic=element('select'),content=element('div'),status=element('p');
 section.className='train-member-guide';controls.className='train-message-controls';
 section.append(element('h2','Member rules'),element('p','This guide is shared with the Passport. Members receive updates automatically.'),controls,status,content);root.append(section);
 for(const [value,label] of Object.entries(languages)){const option=element('option',label);option.value=value;language.append(option);}
 for(const [value,label] of [['train','Train rules'],['pvp','DS / CS rules']]){const option=element('option',label);option.value=value;topic.append(option);}
 language.setAttribute('aria-label','Guide language');topic.setAttribute('aria-label','Member guide');controls.append(topic,language);status.setAttribute('role','status');
 if(guide)topic.value=guide.split('/')[0];
 language.value=window.NovaHubI18n?.language||'en';
 content.setAttribute('translate','no');language.setAttribute('translate','no');
 window.addEventListener('nova-language-change',event=>{if(!section.isConnected)return;language.value=event.detail.language;if(published)paint();});
 let published;
 const paint=()=>{content.lang=language.value;content.dir=language.value==='ar'?'rtl':'ltr';renderMemberGuide(content,published.translations[language.value][topic.value].replaceAll('{cooldownDays}',String(cooldownDays)));};
 language.onchange=topic.onchange=()=>{if(published)paint();};
 async function load(){status.textContent='Loading published rules…';try{const response=await fetch('./member-guides.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw Error();const data=await response.json();if(data.schemaVersion!==1||Object.keys(languages).some(l=>['train','pvp'].some(t=>typeof data.translations?.[l]?.[t]!=='string')))throw Error();published=data;status.textContent='';paint();
 if(guide&&section.isConnected&&!section.closest('[hidden]')){
  const heading=content.querySelectorAll('h3')[Number(guide.split('/')[1])];
  if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'center'});}
 }}catch{status.replaceChildren(element('span','The published guide could not load. '));const retry=element('button','Try again');retry.type='button';retry.onclick=load;status.append(retry);}}
 load();
}
