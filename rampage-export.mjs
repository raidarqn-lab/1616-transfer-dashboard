// Project the current Hub selection before handing it to a renderer or worker.
// Only the fields below may leave the page. In particular, never copy portal
// keys, profile objects, other observations or a signed-in player's private row.
import {timeST,rankLabel,lineupFor,itemLabel} from './rampage-model.mjs?v=1';

const text=value=>typeof value==='string'
  ?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,'').trim()
  :Number.isSafeInteger(value)?String(value):'';

function integer(value,positive=false){
  // Never silently round a large decimal sent as a string. Excel has 15
  // significant digits and will receive longer integers as explicit text.
  const raw=text(value);
  if(!/^\d{1,19}$/.test(raw)||(positive&&Number(raw)===0))
    throw Error('This ranking has a missing or invalid number.');
  return raw.length>15?raw:Number(raw);
}

function stamp(seconds){
  const time=Number(seconds);
  return Number.isFinite(time)&&time>0&&time<1e10?timeST(time):'';
}

// Translate only presentation strings and known catalog values. Keep the
// result structured-cloneable for the local workbook worker.
function reportLabels(t,i18n){
  const keys=['Alliance Hub','Rampage Bosses','Server','Page','Snapshot','Top 10','Filtered standings',
    'Individual damage','Alliance damage','Players','Alliances','Rewards','Rank band','Rewards per commander',
    'Commander','Alliance','Tag','Damage','Power','Profession','Profession level','Player ID','Alliance ID',
    'Hit reminders','THP','THP Top 50','Reminder draft','From rank','To rank','Reward','Quantity','Item ID','Item type'];
  return {...Object.fromEntries(keys.map(key=>[key,t(key)])),Rank:rankLabel(i18n),
    rewardTitle:!i18n||i18n.language==='en'?'Individual ranking rewards':t('Individual Ranking Rewards')};
}

export function rampageSelection(data,i18n=globalThis.NovaHubI18n){
  const t=value=>value==null?'':i18n?.t(value)??value;
  const locale=i18n?.language||'en',labels=reportLabels(t,i18n);
  const lineup=lineupFor(data);
  const season=t(lineup.label);
  const schedule=lineup.encounters.map(b=>b.time+' ST '+t(b.name)+' · '+t(b.heroes)).join('    /    ');
  const catalogOnly=!data.rows?.length&&data.rewards?.length&&!data.rewardsObserved&&text(data.rewardsSource);
  const day=text(data.day);
  const validDay=day?/^\d{4}-\d{2}-\d{2}$/.test(day):catalogOnly;
  if(!['player','alliance','reminders'].includes(data.board)||!validDay)
    throw Error('Choose an event and a ranking to export.');
  const {board,filtered=false}=data;
  const server=integer(data.server,true);
  if(board==='reminders'){
    if(!data.rows?.length||data.rows.length>50||!stamp(data.thpObserved)||!stamp(data.observed))
      throw Error('No standings or rewards are available for this selection.');
    const rows=data.rows.map(r=>({rank:integer(r.rank,true),name:text(r.name),tag:text(r.tag),
      score:integer(r.score,true),draft:text(r.draft)}));
    const thpDate=new Date((data.thpObserved-7200)*1000).toISOString().slice(0,10);
    return {locale,labels,season,day,server,board,scope:t(text(data.scope)),filtered:Boolean(filtered),
      schedule:t('These players haven’t appeared in the selected rankings. They may have hit below the cutoff.'),
      stamp:stamp(data.observed)+'    /    '+labels['THP Top 50']+'    '+thpDate+' '+stamp(data.thpObserved),rows,rewards:[]};
  }
  const rows=(data.rows||[]).map(row=>({
    rank:integer(row.rank,true),name:text(row.name),tag:text(row.tag),
    uid:text(row.uid),score:integer(row.score),
    ...(board==='player'?{
      allianceId:text(row.allianceId),allianceName:text(row.allianceName),
      power:row.power==null?null:integer(row.power),
      profession:t(({101:'Engineer',102:'War Leader'})[Number(row.careerType)])||text(row.careerType),
      level:row.careerLevel==null?null:integer(row.careerLevel)
    }:{})
  }));
  const rewards=(data.rewards||[]).map(tier=>{
    const from=integer(tier.from,true),to=integer(tier.to,true);
    if(Number(to)<Number(from)||!tier.items?.length)throw Error('Incomplete ranking rewards.');
    return {from,to,items:tier.items.map(item=>({
      id:text(item.id),type:text(item.type),name:item.name===itemLabel(item)?t(item.name):text(item.name)||('#'+text(item.id)),
      quantity:integer(item.quantity)
    }))};
  });
  if(!rows.length&&!rewards.length)throw Error('No standings or rewards are available for this selection.');
  const rewardStamp=stamp(data.rewardsObserved);
  return {locale,labels,season,schedule,day,server,board,stamp:stamp(data.observed),rewardStamp,
    rewardsSource:rewardStamp?'':data.rewardsSource==='Game catalog 41200'?t('Game catalog')+' 41200':text(data.rewardsSource),
    scope:t(text(data.scope)),filtered:Boolean(filtered),rows,rewards};
}

function workbook(spec){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./rampage-export-worker.js?v=1',import.meta.url));
    const done=(error,buffer)=>{
      worker.terminate();
      clearTimeout(timeout);
      if(error)reject(Error(error));
      else resolve(new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
    };
    const timeout=setTimeout(()=>done('Excel export timed out. Try again.'),30000);
    worker.onerror=worker.onmessageerror=()=>done('The Excel export could not be opened.');
    worker.onmessage=({data})=>done(data.error,data.buffer);
    worker.postMessage(spec);
  });
}

export async function downloadRampage(format,data){
  if(!['xlsx','pdf','png','jpg'].includes(format))throw Error('Unknown export format.');
  const spec=rampageSelection(data);
  if(spec.board==='reminders'&&format!=='xlsx')throw Error('Unknown export format.');
  const blob=format==='xlsx'?await workbook(spec):
    await (await import('./rampage-export-art.mjs?v=1')).renderRampage(format,spec);
  if(!blob?.size)throw Error('The report could not be created.');
  const url=URL.createObjectURL(blob),link=document.createElement('a');
  const subject=spec.rows.length?spec.board:'rewards';
  const scope=spec.rows.length?spec.scope.replace(/[^\p{L}\p{N}_-]+/gu,'-').slice(0,60).replace(/^-|-$/g,''):'';
  link.download=['Nova-Sapphire','Rampage',spec.server,spec.day,subject,scope,
    spec.filtered?'filtered':''].filter(Boolean).join('-')+'.'+format;
  link.href=url;
  document.body.append(link);
  try{link.click();}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  return link.download;
}
