// The move feed is scoped to one Monday and one alliance. Keep the original
// directory intact so leaders can still correct a date or see a return.
export function readNvSPMoves(call,week){
 return call({action:'hub-content-list',kind:'vs-membership',week,alliance:'NvSP',server:1616});
}

const home=tag=>['nvsp','novasapphire','nvspnovasapphire'].includes(String(tag||'').toLowerCase().replace(/[^a-z0-9]/g,''));
const returned=event=>home(event.destination)&&String(event.destinationServer||1616)==='1616';

// This is a display rule only. Keep the wider matching pool below so that a
// new member's first screenshot can put them in the standings.
export function nvspVsStandings(players,week,notes=[]){
 const byKey=new Map(notes.map(note=>[note.key,note]));
 const nextMonday=new Date(Date.parse(week+'T00:00:00Z')+7*86400000).toISOString().slice(0,10);
 return players.filter(player=>{
  const vs=player.daily?.vs;
  if((!vs?.week||vs.week===week)&&Number(vs?.weeklyTotal)>0)return true;
  if(Object.entries(vs?.days||{}).some(([day,value])=>day>=week&&day<nextMonday&&Number(value)>0))return true;

  // Only a verified move for this exact player can override service dates.
  const note=byKey.get(player.key);
  const move=note?.uid===String(player.sourceUid||player.uid||player.key)
   ?note.events.findLast(e=>e.confirmed&&e.destination&&e.date<=week):null;
  const periods=player.scoreService||[];
  const monday=periods.find(p=>(!p.start||p.start<=week)&&(!p.end||p.end>week));
  if(move&&!(monday?.start>move.date))return returned(move);
  if(periods.length)return !!monday;

  // Legacy records may have dated membership events but no service periods.
  const events=(player.membershipEvents||[]).filter(e=>home(e.alliance)&&['left','removed','readmitted'].includes(e.type))
   .sort((a,b)=>a.date.localeCompare(b.date));
  const last=events.findLast(e=>e.date<=week);
  if(last)return last.type==='readmitted';
  if(events.length)return events[0].type!=='readmitted';
  return (player.alliance===undefined||home(player.alliance))&&String(player.server||1616)==='1616';
 });
}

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
