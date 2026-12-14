import {inScoreService} from './score-service.mjs?v=1';
export const DONATION_DAILY_MINIMUM=5000;
export const DONATION_WEEKLY_MINIMUM=DONATION_DAILY_MINIMUM*7;
const shift=(key,n)=>{const d=new Date(key+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const donationWeekDates=week=>Array.from({length:7},(_,i)=>shift(week,i));
export function donationWeekPerformance(player,week,minimum=DONATION_WEEKLY_MINIMUM){
 const raw=player.daily?.donations?.weeklyTotal;
 const total=raw==null||raw===''?null:Number(raw),recorded=total!==null&&Number.isFinite(total)&&total>=0;
 if(!inScoreService(player,week,{days:7}))return {week,minimum,total:recorded?total:null,recorded,status:'excused',remaining:null};
 return {week,minimum,total:recorded?total:null,recorded,status:!recorded?'missing':total>=minimum?'met':'below',remaining:recorded?Math.max(0,minimum-total):null};
}
export function mergeDonationScores(players,response){
 if(!Array.isArray(response?.players)||!response.week||!response.today)throw Error('Weekly donations are unavailable. Refresh to retry.');
 const map=new Map(response.players.map(p=>[String(p.key),p]));
 return players.map(p=>{const score=map.get(String(p.key));if(!score)throw Error('The NvSP roster changed while donations were loading. Refresh to retry.');return {...p,daily:{...p.daily,donations:{weeklyTotal:score.weeklyTotal}}};});
}
export function renderDonationOverview(document,players,week){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const stats=players.map(p=>donationWeekPerformance(p,week)),recorded=stats.filter(s=>s.recorded).length,met=stats.filter(s=>s.status==='met').length;
 const root=el('section',null,'donation-dashboard');root.setAttribute('aria-label','NvSP donation overview');const cards=el('div',null,'donation-metrics');
 for(const [label,value,note,tone] of [['NvSP Members',players.length,'Current alliance roster','paper'],['Weekly Minimum','35,000','5,000 × 7 days · Monday–Sunday','teal'],['Recorded This Week',recorded,'One total per member','sage'],['Target Met',met,'Weekly totals of 35,000 or more','sage']]){const card=el('div',null,'donation-metric');card.dataset.tone=tone;card.append(el('span',label),el('strong',String(value)),el('small',note));cards.append(card);}
 root.append(cards,el('p','Record the weekly total shown in-game. Green: target met · Red: below target · —: not recorded.','donation-legend'));return root;
}
