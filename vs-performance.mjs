export const VS_DAILY_MINIMUM=7200000;
export function vsScoreStatus(value,minimum=VS_DAILY_MINIMUM){
 if(value===null||value===undefined||value===''||!Number.isFinite(Number(value))||Number(value)<0)return 'missing';
 return Number(value)>=minimum?'good':'low';
}
export function vsWeekPerformance(player,week,minimum=VS_DAILY_MINIMUM){
 const start=new Date(week+'T00:00:00Z'),days=player.daily?.vs?.days||{};
 const belowDays=[];let recorded=0;
 for(let i=0;i<6;i++){const date=new Date(start);date.setUTCDate(date.getUTCDate()+i);const key=date.toISOString().slice(0,10),status=vsScoreStatus(days[key],minimum);if(status!=='missing')recorded++;if(status==='low')belowDays.push(key);}
 return {belowDays,recorded,needsRankReview:belowDays.length>2};
}
export function createRankReviewFlag(document,performance,attachHint){
 if(!performance.needsRankReview)return null;
 const flag=document.createElement('button');flag.type='button';flag.className='vs-rank-review-flag';
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
 const pole=document.createElementNS(svg.namespaceURI,'path');pole.setAttribute('d','M5 3v18');pole.setAttribute('fill','none');pole.setAttribute('stroke','currentColor');pole.setAttribute('stroke-width','2');pole.setAttribute('stroke-linecap','round');
 const cloth=document.createElementNS(svg.namespaceURI,'path');cloth.setAttribute('d','M6 4c4-3 8 3 13 0v10c-5 3-9-3-13 0Z');cloth.setAttribute('fill','currentColor');svg.append(pole,cloth);flag.append(svg);
 attachHint(flag,'Rank Review Suggested',performance.belowDays.length+' recorded days below the 7,200,000 daily minimum this week. Consider whether this member’s rank needs review. Missing scores do not count; no rank is changed automatically.');
 return flag;
}
