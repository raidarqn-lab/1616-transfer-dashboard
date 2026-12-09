import {vsScoreStatus} from './vs-performance.mjs?v=donations-1';
export const DONATION_DAILY_MINIMUM=5000;
const shift=(key,n)=>{const d=new Date(key+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
export const donationWeekDates=week=>Array.from({length:7},(_,i)=>shift(week,i));
export function donationDayLabel(key){const d=new Date(key+'T00:00:00Z');return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getUTCDay()]+' - Alliance Donations ('+key.slice(5,7)+'/'+key.slice(8,10)+'/'+key.slice(0,4)+')';}
export function donationWeekPerformance(player,week,minimum=DONATION_DAILY_MINIMUM,today=new Date().toISOString().slice(0,10)){
 const days={...player.donationRankHistory,...player.daily?.donations?.days},previousWeek=shift(week,-7),recentStart=shift(today,-29);
 const lows=dates=>dates.filter(key=>key<=today&&vsScoreStatus(days[key],minimum)==='low');
 const belowDays=lows(donationWeekDates(week)),previousBelowDays=lows(donationWeekDates(previousWeek)),triggerDays=[...previousBelowDays,...belowDays];
 const recentBelowDays=lows(Object.keys(days).filter(k=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&k>=recentStart&&k<=today).sort());
 const entries=dates=>dates.map(date=>({date,label:donationDayLabel(date),score:Number(days[date])}));
 return {week,previousWeek,today,recentStart,minimum,belowDays,previousBelowDays,triggerDays,recentBelowDays,recorded:donationWeekDates(week).filter(k=>k<=today&&vsScoreStatus(days[k],minimum)!=='missing').length,needsRankReview:triggerDays.length>=2,triggerEntries:entries(triggerDays),recentEntries:entries(recentBelowDays)};
}
export function mergeDonationScores(players,response){
 if(!Array.isArray(response?.players)||!response.week||!response.today)throw Error('Daily donations are unavailable. Refresh to retry.');
 const map=new Map(response.players.map(p=>[String(p.key),p]));
 return players.map(p=>{const score=map.get(String(p.key));if(!score)throw Error('The NvSP roster changed while donations were loading. Refresh to retry.');return {...p,donationRankHistory:score.days||{},daily:{...p.daily,donations:{days:Object.fromEntries(donationWeekDates(response.week).filter(d=>Object.hasOwn(score.days||{},d)).map(d=>[d,score.days[d]])),weeklyTotal:score.weeklyTotal}}};});
}
export function renderDonationOverview(document,players,week,today){
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
 const stats=players.map(p=>donationWeekPerformance(p,week,5000,today)),recorded=stats.reduce((n,s)=>n+s.recorded,0),flags=stats.filter(s=>s.needsRankReview).length;
 const root=el('section',null,'donation-dashboard');root.setAttribute('aria-label','NvSP donation overview');
 const cards=el('div',null,'donation-metrics');
 for(const [label,value,note,tone] of [['NvSP Members',players.length,'Current alliance roster','paper'],['Daily Minimum','5,000','Every day · Monday–Sunday','teal'],['Recorded This Week',recorded,`${players.length*7} possible daily records`,'sage'],['Rank Review',flags,'2+ recorded low days across two weeks','rose']]){const card=el('div',null,'donation-metric');card.dataset.tone=tone;card.append(el('span',label),el('strong',String(value)),el('small',note));cards.append(card);}
 const note=el('p','Daily scores: green at 5,000+ · red below 5,000 · — means unrecorded. Weekly screenshots stay separate and do not trigger daily flags.','donation-legend');root.append(cards,note);return root;
}
