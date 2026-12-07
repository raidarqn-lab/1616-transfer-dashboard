export const AWARDS_PLAN=Object.freeze([
 {day:0,award:'Top VS Score',description:'Highest VS score from the previous week.'},
 {day:1,award:'Top Donations',description:'Highest donation total from the previous week.'},
 {day:2,award:'Alliance Standout',description:'Leadership chooses a standout member for this week.'},
 {day:3,award:'Dice Roll',description:'Leadership enters the dice-roll winner.'},
 {day:4,award:'Alliance Standout',description:'Leadership chooses another standout member for this week.'},
 {day:5,award:'R4 Rotation',description:'R4 rotation, starting with the longest since their last Awards train.'},
 {day:6,award:'R4 Rotation',description:'R4 rotation, starting with the longest since their last Awards train.'}
].map(Object.freeze));

function score(value){
 if(typeof value!=='number'&&typeof value!=='string')return null;
 if(typeof value==='string'&&!value.trim())return null;
 const number=Number(value);
 return Number.isFinite(number)&&number>=0?number:null;
}
const byName=(a,b)=>String(a.name??'').localeCompare(String(b.name??''),'en',{sensitivity:'base'})||String(a.key??'').localeCompare(String(b.key??''),'en');

// Eligibility (including Awards cooldown) is resolved by the caller for the train date.
export function awardSuggestion(players,day){
 if(day===0||day===1){
  const metric=day===0?'vs':'donations';
  const ranked=players.map(player=>({player,score:score(player[metric])})).filter(row=>row.score!==null).sort((a,b)=>b.score-a.score);
  if(!ranked.length)return {player:null,tied:false};
  if(ranked.length>1&&ranked[0].score===ranked[1].score)return {player:null,tied:true};
  return {player:ranked[0].player,tied:false};
 }
 if(day===5||day===6){
  const ranked=players.filter(player=>player.rank==='R4').sort((a,b)=>String(a.lastTrain||'').localeCompare(String(b.lastTrain||''))||byName(a,b));
  return {player:ranked[0]||null,tied:false};
 }
 return {player:null,tied:false};
}
