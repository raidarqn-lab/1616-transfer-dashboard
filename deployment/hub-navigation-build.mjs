import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {hubNavigation,seasonViews} from '../hub-navigation.mjs';

// A string uses the canonical route. Tuples deep-link to a workspace's own tabs.
export const sidebarGroups=[
 ['news','Home','overview',['overview','home','announcements','alliance-announcements']],
 ['players','Players','records',['roster','records','server-1616','movement-report','name-history']],
 ['performance','Alliance Performance','vs',['vs','donations','stars']],
 // PvP and PvE are separate groups. Their links still open the events workspace tabs (view 'events').
 ['pvp-events','PvP','pvp',[
  {label:hubNavigation.pvp[0],icon:'pvp',links:[
   ['board','Draft Board','pvp','pvp'],['members','Members','records','pvp'],['stats','Statistics','review','pvp'],
   ['canyon','Canyon Storm','rankings'],['desert','Desert Storm','rankings'],['desert-roster','Pre-event roster','roster']]},
  {label:'Meteorite',icon:'meteorite',links:[
   ['alliance','Alliance standings','rankings','meteorite'],['player','Individual standings','records','meteorite'],['meteorite','Results','review']]}]],
 ['pve-events','PvE','season',[
  {label:"Marshall's Guard (MG)",icon:'stars',links:[['mg','Latest','rankings'],['mg-all','Player history','records']]},
  {label:'Zombie Siege',icon:'season',links:[['siege','Latest','rankings'],['siege-all','Player history','records']]},
  {label:'Street Rush',icon:'rankings',links:[['street','Alliance','roster'],['street-server','Server top 100','rankings']]},
  {label:hubNavigation.rampage[0],icon:'rampage',restricted:true,links:[
   ['player','Individual Ranking','records','rampage'],['reminders','Hit reminders','announcements','rampage'],
   ['alliance','Alliance Ranking','rankings','rampage'],['rewards','Ranking Rewards','stars','rampage']]},
  {label:'Code Boss',icon:'review',links:[['boss','All codes','review'],...[39,64,87].map(code=>['boss-'+code,'#'+code,'rankings'])]}]],
 ['rewards',null,'rewards',[
  ['fireworks','Fireworks','stars'],['gift','Lucky Gifts','rewards'],['party','Alliance Parties','roster'],['dig','Dig Rewards','season'],['patterns','Claim patterns','review']]],
 ['seasonal','Seasonal Events','seasonal',['seasonal']],
 ['trains',null,'trains',[['Schedule','Schedule','events'],['Rotation queue','Rotation queue','records'],['History','History','season-data'],['Stats','Stats','review'],['Rules','Rules','guidelines'],['Messages','Messages','announcements'],['Settings','Settings','admin']]],
 ['intel','Alliance & Player Intel','coupons',['server-top-100','alliance-members','alliance-tech','squads','kills','war-logs','member-logs','total-power','coupons','winwin']],
 ['planning','Planning','events',['hive','shop',['schedule','Event schedule','events','events']]],
 ['season-data',null,'season-data',seasonViews],
 ['leadership','Leadership','responsibilities',['responsibilities','meetings','rankings','avr','penalties','chat-intelligence','guidelines']],
 ['developer','Developer Tools','feedback',['feedback','portal-updates','lw-field-legend','developer-access']],
 ['admin',null,'admin',[['members','Logins & passwords','roster'],['leadership','Leadership & Access','responsibilities'],['ownership','Ownership Reconciliation','roster'],['tags','Tag Manager','season'],'recruitment',['portal-reminders','Portal Reminders','announcements'],['game-reminders','In-Game Reminders','guidelines'],'data-governance']],
 ['raid-only',null,'raid-only',['raid-discord','raid-only']]
];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
function button(target,label,icon){
 const tag=target?'button':'summary';
 const text=escape(label);
 return `<${tag}${target?' '+target+' type="button"':''} aria-label="${text}" title="${text}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${hubNavigation[icon][1]}</svg><span>${text}</span></${tag}>`;
}
function groupMarkup([key,label,icon,children],index){
 const id=key==='season-data'?'hub-season-nav':'hub-sub-'+key;
 const target='data-hub-group="'+key+'" aria-controls="'+id+'" aria-expanded="false"';
 const trigger=button(target,label??hubNavigation[key][0],icon);
 const links=children.map((child,i)=>{
  if(key==='raid-only')return button('data-hub-view="'+child+'" hidden',child==='raid-only'?'Private tools':hubNavigation[child][0],child);
  if(key==='developer'||['war-logs','member-logs','chat-intelligence','name-history'].includes(child))return button('data-hub-view="'+child+'" hidden',hubNavigation[child][0],child);
  if(child==='movement-report')return button('data-hub-view="movement-report" id="move-link" hidden',hubNavigation[child][0],child);
  if(child==='server-1616')return `<details class="hub-event-menu" id="hub-server-1616-menu">
            <summary><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg><span>Server 1616</span></summary>
            ${button('data-hub-view="server-1616"',hubNavigation[child][0],child)}
            <div data-server-teams translate="no"></div>
            <div data-server-status role="status" hidden></div>
            <button type="button" data-server-retry hidden>Try Again</button>
          </details>`;
  if(typeof child==='string')return button('data-hub-view="'+child+'"',hubNavigation[child][0],child);
  if(child.links){
   const {label,icon,links}=child;
   const heading=button('',label,icon);
   const items=links.map(([tab,name,symbol,view='events'],index)=>{
    const attr=view!=='events'&&index===0?'data-hub-view':'data-hub-shortcut';
    return button(`${attr}="${view}" data-hub-tab="${escape(tab)}"`,name,symbol);
   });
   return `<details class="hub-event-menu"${child.restricted?' id="hub-'+escape(icon)+'-menu" hidden':''}>${heading}
            ${items.join('\n            ')}
          </details>`;
  }
  const [tab,name,symbol,view]=child;
  if(view)return button(`data-hub-view="${view}" data-hub-tab="${escape(tab)}"`,name,symbol);
  const attr=i===0?'data-hub-view':'data-hub-shortcut';
  return button(`${attr}="${key}" data-hub-tab="${escape(tab)}"`,name,symbol);
 });
 const restricted=key==='seasonal'?' id="hub-seasonal-menu" hidden':key==='rewards'?' id="hub-rewards-menu" hidden':
   ['admin','developer','raid-only'].includes(key)?' hidden':'';
 return `      <div class="hub-nav-group" style="--hub-nav-order:${index}"${restricted}>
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
