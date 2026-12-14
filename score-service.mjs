// End dates are exclusive. No service data means a legacy record, not a join.
export function inScoreService(player,date,{days=1,score}={}){
 const periods=player.scoreService;
 if(!periods?.length)return true;
 const end=new Date(Date.parse(date+'T00:00:00Z')+(days-1)*86400000).toISOString().slice(0,10);
 return periods.some(p=>(!p.start||p.start<=date)&&(!p.end||p.end>end)
  &&!(days===1&&p.start===date&&Number(score)===0&&new Date(date+'T00:00Z').getUTCDay()>1));
}
