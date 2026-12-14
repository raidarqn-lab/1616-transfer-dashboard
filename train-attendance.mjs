import {departureDay} from './train-departures.mjs?v=swaps-1';
// Quick attendance applies to a published conductor, never to an unpublished edit.
export function completionControl(row,{week,today,published,supported,dirty=false}){
 const completed=row.status==='completed';
 let reason='';
 if(!supported)reason='Quick completion is awaiting its database update.';
 else if(!row.playerKey)reason='Choose and publish a conductor first.';
 else if(!today||new Date(Date.parse(week+'T00:00:00Z')+departureDay(published||row)*86400000).toISOString().slice(0,10)>today)reason='Available on the train’s scheduled day.';
 else if(!published||published.playerKey!==row.playerKey)reason='Publish this assignment to record attendance.';
 else if(!['scheduled','completed'].includes(row.status)||published.status!==row.status)reason='Use attendance details to review this status.';
 else if(dirty)reason='Save or publish your edits before recording attendance.';
 return {disabled:Boolean(reason),reason,label:completed?'Undo completion':'Mark completed',status:completed?'scheduled':'completed'};
}

export function rotationCompletionCandidates(rows,context){
 return rows.filter(row=>row.slot===2&&row.status==='scheduled'&&!completionControl(row,{
  ...context,published:context.published?.rows?.find(r=>r.day===row.day&&(r.slot??1)===2)
 }).disabled);
}
