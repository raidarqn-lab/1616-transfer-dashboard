import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hubNavigation,seasonViews} from '../hub-navigation.mjs';
export const sidebarOrder=['home','records','roster','responsibilities','vs','donations','pvp','hive','recruitment','coupons','winwin','trains','season-data','events','shop','announcements','guidelines','admin'];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function navigationButton(key,index){
 const [label,icon]=hubNavigation[key];
 const target=key==='season-data'?'data-hub-group="season-data" aria-controls="hub-season-nav" aria-describedby="hub-season-label"':'data-hub-view="'+key+'"';
 const order=index==null?'':' style="--hub-nav-order:'+index+'"';
 const marker=key==='season-data'?'<b id="hub-season-short" dir="ltr" translate="no" aria-hidden="true">S4</b>':'';
 return `      <button ${target} type="button" aria-label="${escape(label)}" title="${escape(label)}"${order}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icon}</svg>${marker}<span>${escape(label)}</span></button>`;
}
export function sidebarMarkup(){
 return '<nav aria-label="Alliance Hub navigation" class="hub-nav-reveal">\n'+sidebarOrder.map(navigationButton).join('\n')+'\n    </nav>';
}
export function seasonMarkup(){
 return '<nav id="hub-season-nav" aria-label="'+escape(hubNavigation['season-data'][0])+'" hidden>\n        <strong id="hub-season-label" aria-live="polite">Season 4</strong>\n'+seasonViews.map(key=>navigationButton(key)).join('\n')+'\n      </nav>';
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const file=new URL('../alliance-hub.html',import.meta.url),html=await fs.readFile(file,'utf8');
 await fs.writeFile(file,html.replace(/<nav aria-label="Alliance Hub navigation"[^>]*>[\s\S]*?<\/nav>/,sidebarMarkup())
  .replace(/<nav id="hub-season-nav"[^>]*>[\s\S]*?<\/nav>/,seasonMarkup()));
}
