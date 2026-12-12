import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hubNavigation} from '../hub-navigation.mjs';
export const sidebarOrder=['home','records','roster','responsibilities','vs','donations','battles','storm','pvp','hive','recruitment','coupons','winwin','trains','season','contributions','review','events','shop','announcements','guidelines','admin'];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
export function sidebarMarkup(){
 return '<nav aria-label="Alliance Hub navigation" class="hub-nav-reveal">\n'+sidebarOrder.map((key,index)=>{
  const [label,icon]=hubNavigation[key];
  return `      <button data-hub-view="${key}" type="button" aria-label="${escape(label)}" title="${escape(label)}" style="--hub-nav-order:${index}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${icon}</svg><span>${escape(label)}</span></button>`;
 }).join('\n')+'\n    </nav>';
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const file=new URL('../alliance-hub.html',import.meta.url),html=await fs.readFile(file,'utf8');
 await fs.writeFile(file,html.replace(/<nav aria-label="Alliance Hub navigation"[^>]*>[\s\S]*?<\/nav>/,sidebarMarkup()));
}
