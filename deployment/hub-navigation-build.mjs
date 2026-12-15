import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hubNavigation,seasonViews} from '../hub-navigation.mjs';

// A string uses the canonical route. Tuples deep-link to a workspace's own tabs.
export const sidebarGroups=[
 ['news','Announcements','home',['home','announcements']],
 ['players','Players','records',['roster','records']],
 ['performance','Alliance Performance','vs',['vs','donations','stars']],
 ['events',null,'events',['pvp','meteorite',['mg',"Marshall's Guard (MG)",'stars'],['siege','Zombie Siege','season'],
  ['street','Street Rush','rankings'],['boss','Code Boss','review'],['schedule','Event schedule','events']]],
 ['trains',null,'trains',[['Schedule','Schedule','events'],['Rotation queue','Rotation queue','records'],['History','History','season-data'],['Stats','Stats','review'],['Rules','Rules','guidelines'],['Messages','Messages','announcements'],['Settings','Settings','admin']]],
 ['intel','Player Intel','coupons',['coupons','winwin']],
 ['planning','Planning','events',['hive','shop']],
 ['season-data',null,'season-data',seasonViews],
 ['leadership','Leadership','responsibilities',['responsibilities','rankings','avr','penalties','guidelines']],
 ['admin',null,'admin',[['members','Logins & passwords','roster'],['leadership','Leadership & Access','responsibilities'],['initiatives','Player Initiatives','season'],'recruitment',['portal-reminders','Portal Reminders','announcements'],['game-reminders','In-Game Reminders','guidelines']]]
];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function button(target,label,icon){
 const text=escape(label);
 return `<button ${target} type="button" aria-label="${text}" title="${text}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${hubNavigation[icon][1]}</svg><span>${text}</span></button>`;
}
function groupMarkup([key,label,icon,children],index){
 const id=key==='season-data'?'hub-season-nav':'hub-sub-'+key;
 const target='data-hub-group="'+key+'" aria-controls="'+id+'" aria-expanded="false"';
 const trigger=button(target,label??hubNavigation[key][0],icon);
 const links=children.map((child,i)=>{
  if(typeof child==='string')return button('data-hub-view="'+child+'"',hubNavigation[child][0],child);
  const [tab,name,symbol]=child;
  const attr=(key==='events'?tab==='schedule':i===0)?'data-hub-view':'data-hub-shortcut';
  return button(`${attr}="${key}" data-hub-tab="${escape(tab)}"`,name,symbol);
 });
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
