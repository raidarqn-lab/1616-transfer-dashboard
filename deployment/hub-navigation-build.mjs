import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hubNavigation,seasonViews} from '../hub-navigation.mjs';

// A string uses the canonical route. Tuples deep-link to a workspace's own tabs.
export const sidebarGroups=[
 ['news','Announcements','home',['home','announcements']],
 ['players','Players','records',['roster','records','recruitment']],
 ['performance','Alliance Performance','vs',['vs','donations']],
 ['pvp',null,'pvp',[['board','Draft Board','pvp'],['members','Members','records'],['stats','Statistics','review']]],
 ['trains',null,'trains',[['Schedule','Schedule','events'],['Rotation queue','Rotation queue','records'],['History','History','season-data'],['Rules','Rules','guidelines'],['Messages','Messages','announcements'],['Settings','Settings','admin']]],
 ['intel','Player Intel','coupons',['coupons','winwin']],
 ['planning','Planning','events',['hive','events','shop']],
 ['season-data',null,'season-data',seasonViews],
 ['leadership','Leadership','responsibilities',['responsibilities','guidelines']],
 ['admin',null,'admin',[['members','Logins & passwords','roster'],['leadership','Leadership & Access','responsibilities'],['initiatives','Player Initiatives','season']]]
];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function button(target,label,icon,marker=''){
 const text=escape(label);
 return `<button ${target} type="button" aria-label="${text}" title="${text}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${hubNavigation[icon][1]}</svg>${marker}<span>${text}</span></button>`;
}
function groupMarkup([key,label,icon,children],index){
 const season=key==='season-data';
 const id=season?'hub-season-nav':'hub-sub-'+key;
 const target=`data-hub-group="${key}" aria-controls="${id}" aria-expanded="false"`+(season?' aria-describedby="hub-season-label"':'');
 const marker=season?'<b id="hub-season-short" dir="ltr" translate="no" aria-hidden="true">S4</b>':'';
 const trigger=button(target,label??hubNavigation[key][0],icon,marker);
 const links=children.map((child,i)=>{
  if(typeof child==='string')return button('data-hub-view="'+child+'"',hubNavigation[child][0],child);
  const [tab,name,symbol]=child;
  const attr=i===0?'data-hub-view':'data-hub-shortcut';
  return button(`${attr}="${key}" data-hub-tab="${escape(tab)}"`,name,symbol);
 });
 if(season)links.unshift('<strong id="hub-season-label" aria-live="polite">Season 4</strong>');
 return `      <div class="hub-nav-group" style="--hub-nav-order:${index}"${key==='admin'?' hidden':''}>
        ${trigger}
        <div class="hub-submenu" id="${id}" hidden>
          ${links.join('\n          ')}
        </div>
      </div>`;
}
export function sidebarMarkup(){
 return '<nav aria-label="Alliance Hub navigation" class="hub-nav-reveal">\n'+sidebarGroups.map(groupMarkup).join('\n')+'\n    </nav>';
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const file=new URL('../alliance-hub.html',import.meta.url),html=await fs.readFile(file,'utf8');
 await fs.writeFile(file,html.replace(/<nav aria-label="Alliance Hub navigation"[^>]*>[\s\S]*?<\/nav>/,sidebarMarkup()));
}
