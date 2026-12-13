// Observed positions only. Partial uploads need not start at 1 or end at 100.
export function coverage(rows,fileCount){
 const live=rows.filter(r=>!r.excluded);
 const positions=[...new Set(live.map(r=>Number(r.rank)).filter(n=>Number.isInteger(n)&&n>0))].sort((a,b)=>a-b);
 const pages=new Set(rows.map(r=>r.page));
 const gaps=[],empty=[];
 for(let i=1;i<positions.length;i++){
  const low=positions[i-1]+1,high=positions[i]-1;
  if(low<=high)gaps.push(low===high?String(low):low+'–'+high);
 }
 for(let i=1;i<=fileCount;i++)if(!pages.has(i))empty.push(i);
 const range=positions.length?positions[0]+'–'+positions.at(-1):'';
 return {range,gaps,empty,unknown:live.filter(r=>!Number(r.rank)).length,repeats:rows.filter(r=>r.autoDuplicate&&r.excluded).length};
}

// Run only on fresh OCR output. Never rewrite a score or an existing decision.
// A score that rises at a lower rank could mean either reading is wrong.
export function checkScoreOrder(rows){
 const ordered=rows.filter(r=>r.rank>0&&!r.ocrRankConflict&&/^\d{1,12}$/.test(r.score)).sort((a,b)=>a.rank-b.rank);
 for(let i=1;i<ordered.length;i++){
  const a=ordered[i-1],b=ordered[i];
  if(b.rank===a.rank+1&&Number(a.score)<Number(b.score)){
   for(const row of [a,b]){row.orderWarning=true;row.ocrScoreConflict=true;}
  }
 }
 return rows;
}
