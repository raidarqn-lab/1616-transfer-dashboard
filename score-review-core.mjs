import {needsScoreReview,conflictingScoreRows,readableScore} from './vs-auto-match.mjs?v=auto-scores-1';
export function visibleReviewRows(rows,{onlyAttention=true,query=''}={}){
 const q=String(query).normalize('NFKC').toLocaleLowerCase().trim();
 return rows.filter(row=>(!onlyAttention||needsScoreReview(row,rows))&&(!q||[row.name,row.playerName,row.alliance,row.playerKey].some(v=>String(v||'').normalize('NFKC').toLocaleLowerCase().includes(q))));
}
export function reviewOverview(rows,fileCount){
 const included=rows.filter(r=>!r.excluded),pending=included.filter(r=>needsScoreReview(r,rows)),missingPages=Array.from({length:fileCount},(_,i)=>i+1).filter(p=>!rows.some(r=>Number(r.page)===p));
 const alliances=new Map();for(const row of included){const name=row.playerAlliance||row.alliance||'Unassigned';const item=alliances.get(name)||{name,rows:0,ready:0};item.rows++;if(!pending.includes(row))item.ready++;alliances.set(name,item);}
 return {total:included.length,ready:included.length-pending.length,pending:pending.length,excluded:rows.length-included.length,missingPages,conflicts:conflictingScoreRows(rows).size,alliances:[...alliances.values()],canPublish:included.length>0&&!pending.length&&!missingPages.length};
}

// Called only after an explicit reading choice or a completed score edit.
export function acceptReviewedReading(row){
 if(row.excluded||!row.playerKey||!row.playerChecked||!row.allianceChecked||!row.allianceSet||!row.allianceServer||!readableScore(row))return false;
 row.scoreChecked=true;return true;
}
