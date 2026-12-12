import {hubNavigation} from './hub-navigation.mjs?v=1';
const roles={
 'Officer team & coverage':['roster','home'],
 'Diplomacy & alliance relationships':['guidelines','home'],
 'Member conduct & conflict resolution':['guidelines','records'],
 'Reward policy & fairness':['trains','review'],
 'Recruitment — internal (1616)':['recruitment','roster'],
 'Recruitment — external':['recruitment','records'],
 'Transfer Planning Lead':['recruitment','records'],
 'New-member onboarding':['roster','guidelines','announcements'],
 'Alliance morale & activities':['events','announcements'],
 'Player development & mentoring':['records','winwin'],
 'Alliance research & donations':['donations','announcements'],
 'Daily Alliance Reminders':['announcements','events','trains'],
 'Guides, graphics & translation':['guidelines','announcements'],
 'Hub & Discord administration':['admin','announcements'],
 'Canyon Storm & Desert Storm':['battles','storm','pvp'],
 'VS strategy & tracking':['vs','records'],
 'SvS planning — Warzone coordination':['pvp','season'],
 'Meteorite planning':['pvp','events'],
 'Alliance Trains':['trains'],
 'MG / Alliance Exercise':['events','announcements'],
 'Zombie Siege':['events','announcements'],
 'Season preparation — mechanics & training':['season','announcements'],
 'Season preparation — war & SvS strategy':['season','pvp'],
 'Season preparation — map planning':['season','home'],
 'Hive positioning & alliance movement':['hive','roster','season'],
 'End-of-season review & transition':['review','contributions'],
 'Alliance performance — data':['records','vs','donations','contributions'],
 'Alliance performance — analysis':['review','records'],
 'Alliance performance — rank changes':['roster','records'],
 'Alliance performance — cut communications':['records','recruitment'],
 'Attendance, absences & participation support':['roster','storm','events']
};
const normal=value=>String(value||'').trim().toLocaleLowerCase();
export function responsibilityLinks(title){
 const key=Object.keys(roles).find(key=>normal(key)===normal(title));
 if(!key)return [];
 const links=roles[key].filter(view=>hubNavigation[view]).map(view=>({view,label:hubNavigation[view][0],href:'./alliance-hub.html#'+view}));
 if(key==='Alliance Trains'||key==='Reward policy & fairness')links.push({view:'trains',tab:'Rules',label:'Train rules',href:'./alliance-hub.html?trainTab=Rules#trains'});
 if(key==='Canyon Storm & Desert Storm')links.push({label:'DS / CS member rules',href:'https://nova.join1616.com/intake.html#rules-pvp',external:true});
 if(['New-member onboarding','Member conduct & conflict resolution','Recruitment — external','Diplomacy & alliance relationships'].includes(key))links.push({label:'Published alliance rules',href:'https://join1616.com/alliances/nvsp/',external:true});
 return links;
}
export function renderResponsibilityLinks(title,{openArea,document:doc=document}={}){
 const links=responsibilityLinks(title).filter(link=>link.external||!doc.querySelector('[data-hub-view="'+link.view+'"]')?.hidden);
 if(!links.length)return null;
 const section=doc.createElement('section');section.className='responsibility-related';section.setAttribute('aria-label','Related areas for '+title);
 const heading=doc.createElement('h4');heading.textContent='Related areas';section.append(heading);const list=doc.createElement('div');
 for(const link of links){const a=doc.createElement('a');a.href=link.href;a.textContent=link.label+(link.external?' ↗':' →');
  if(link.external){a.target='_blank';a.rel='noopener';a.setAttribute('aria-label',link.label+' (opens in a new tab)');}
  else if(openArea)a.onclick=event=>{if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();openArea(link.view,{tab:link.tab});};
  list.append(a);
 }
 section.append(list);return section;
}
