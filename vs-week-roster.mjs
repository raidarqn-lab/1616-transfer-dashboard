// The move feed is scoped to one Monday and one alliance. Keep the original
// directory intact so leaders can still correct a date or see a return.
export function readNvSPMoves(call,week){
 return call({action:'hub-content-list',kind:'vs-membership',week,alliance:'NvSP',server:1616});
}

const home=tag=>['nvsp','novasapphire','nvspnovasapphire'].includes(String(tag||'').toLowerCase().replace(/[^a-z0-9]/g,''));
const returned=event=>home(event.destination)&&String(event.destinationServer||1616)==='1616';

export function nvspVsRoster(players,week,notes){
 const byKey=new Map(notes.map(n=>[n.key,n]));
 const sunday=new Date(Date.parse(week+'T00:00:00Z')+6*86400000).toISOString().slice(0,10);
 return players.filter(player=>{
  const note=byKey.get(player.key);
  if(!note||note.uid!==String(player.sourceUid||player.uid||player.key))return true;
  // Events are chronological. Any return after a confirmed departure keeps
  // the player eligible, even if they transferred out again midweek.
  const moves=note.events;
  const departure=moves.findLastIndex(e=>e.date<=week&&e.confirmed===true&&e.destination&&!returned(e));
  if(departure<0||moves.slice(departure+1).some(returned))return true;
  const inWeek=date=>date>=week&&date<=sunday;
  if(player.membershipEvents?.some(e=>e.type==='readmitted'&&home(e.alliance)&&inWeek(e.date))
    ||player.scoreService?.some(p=>inWeek(p.start)&&p.start>moves[departure].date))return true;
  const vs=player.daily?.vs;
  // Never let a zero total mask a positive daily reading (or vice versa).
  return !!(vs?.week&&vs.week!==week)||Number(vs?.weeklyTotal)>0||
   Object.entries(vs?.days||{}).some(([date,points])=>inWeek(date)&&Number(points)>0);
 });
}
