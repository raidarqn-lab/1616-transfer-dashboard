// All storage and comparisons use exact VS points. A maximum of null is open-ended.
export const DEFAULT_MINIMUM=7_200_000, DEFAULT_HOLD_MAX=14_000_000, MAX_POINTS=1_000_000_000_000;
const defaults=Object.fromEntries(['hold','win'].map(mode=>[mode,
 Object.freeze(Array.from({length:6},(_,i)=>Object.freeze({min:DEFAULT_MINIMUM,max:mode==='hold'&&i<4?DEFAULT_HOLD_MAX:null})))
]));
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_POINTS;
export function weekLimits(limits){
 const copy={};
 for(const mode of ['hold','win']){
  const days=limits==null?defaults[mode]:limits[mode];
  if(!Array.isArray(days)||days.length!==6)throw Error('Invalid VS week');
  copy[mode]=Array.from(days,day=>{
   if(!valid(day?.min)||!(day.max===null||valid(day.max)&&day.max>=day.min))throw Error('Invalid VS limits');
   return {min:day.min,max:day.max};
  });
 }
 return copy;
}
export function dayLimits(mode,limits,index){
 if(mode!=='hold'&&mode!=='win')return defaults.win[0];
 return limits?.[mode]?.[index]??defaults[mode][index];
}
export const dayIndex=date=>(new Date(date+'T00:00Z').getUTCDay()+6)%7;
export const minimumTotal=(mode,limits)=>(limits?.[mode]??defaults[mode]??defaults.win).reduce((sum,{min})=>sum+min,0);
export function vsBand(value,{min,max}){
 if(!['number','string'].includes(typeof value)||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<0)return 'missing';
 return Number(value)<min?'low':max!=null&&Number(value)>max?'over':'good';
}
export const pointLabel=n=>n===null?'∞':n===0?'0':(n/1e6).toFixed(6).replace(/\.?0+$/,'')+'M';
export function limitLabel({min,max}){
 return pointLabel(min)+(max===null?'+':max===min?'':'–'+pointLabel(max));
}
