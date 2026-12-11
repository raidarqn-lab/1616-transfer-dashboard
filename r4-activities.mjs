import {parseResponsibilityDuties} from './r4-duty-format.mjs?v=1';
export const responsibilityActivities=[
 {name:'Members & Recruitment',icon:'people',description:'Welcome, support & roster',match:/recruit|transfer|onboarding|member support|conduct|conflict|rank changes|cut communications|attendance|absences/i},
 {name:'Battles & Events',icon:'swords',description:'Prepare, coordinate & compete',match:/canyon|desert|meteorite|battle|\bpvp\b|\bsvs\b|warzone|\bwar\b|\bvs\b|map planning|hive positioning|alliance movement|\bmg\b|marshal|exercise|zombie/i},
 {name:'Trains & Rewards',icon:'train',description:'Conductor turns & recognition',match:/\btrains?\b|reward policy|end.of.season review/i},
 {name:'Alliance Development',icon:'book',description:'Grow, learn & improve',match:/morale|community|activities|mentoring|player development|research|mechanics|performance|guides|graphics|translation/i},
 {name:'Leadership & Diplomacy',icon:'shield',description:'Direction, communication & coverage',match:/officer|diplomacy|alliance direction|reminder|announcements|administration|calendar/i}
];
export function responsibilityActivity(item){
 const explicit=String(item.category||'').trim().toLocaleLowerCase();
 return responsibilityActivities.find(a=>a.name.toLocaleLowerCase()===explicit)||responsibilityActivities.find(a=>a.match.test(item.title||''))||responsibilityActivities[3];
}
// Presentation grouping only: saved categories, role records and assignments stay intact.
export function categorizeResponsibilities(items){return responsibilityActivities.map(activity=>({...activity,items:items.filter(item=>responsibilityActivity(item)===activity)})).filter(group=>group.items.length);}
export function responsibilitySummary(item){const first=parseResponsibilityDuties(item.duties).blocks[0];return first?.type==='list'?first.items[0]:first?.text||'Open for duties, contacts and related tools.';}
export function responsibilityCoverage(items){const assigned=items.filter(item=>item.lead?.trim()).length;return {total:items.length,assigned,unassigned:items.length-assigned};}
export function filterResponsibilities(items,query='',needsLead=false,translate=value=>value){const term=query.trim().toLocaleLowerCase();return items.filter(item=>(!needsLead||!item.lead?.trim())&&[item.title,item.lead,item.backup,item.cadence,item.duties,item.category,responsibilityActivity(item).name].some(value=>[String(value||''),...String(value||'').split('\n').map(line=>translate(line.replace(/^[-*\u2022]\s*/,'')))].some(text=>text.toLocaleLowerCase().includes(term))));}
