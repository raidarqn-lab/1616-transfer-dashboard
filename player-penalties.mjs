import {mountEligibility} from './hub-eligibility.mjs?v=1';
import {suggestions} from './eligibility-suggestions.mjs?v=1';
import {flagControl,alertRef,revealAlert} from './profile-alerts.mjs?v=1';
const categories={
  event:'Dig or drone launch during MG, DS or another scheduled event',
  loss:'Avoidable alliance troop losses',
  nap:'Non-aggression pact (NAP) violation',
  announcement:'No response to an R4/R5 announcement',marker:'No response to an alliance marker',
  dm:'No response to an R4/R5 direct message',
  shield:'Missing shield',position:'Incorrect base placement in the hive',
  relocation:'Missed seasonal hive relocation',gap:'Gap left in the seasonal hive defenses',
  abandon:'Left war position',orders:'Ignored war orders'
};
const automatic={
  'siege-miss':'Zombie Siege · below wave 20',
  vs:'Below the daily VS minimum (7.2M)',donations:'Below the weekly donation minimum (35,000)',
  'desert-signup':'Missed Desert Storm signup','canyon-signup':'Missed Canyon Storm signup',
  'desert-absent':'Desert Storm no-show','canyon-absent':'Canyon Storm no-show',
  'desert-withdrawn':'Late Desert Storm withdrawal','canyon-withdrawn':'Late Canyon Storm withdrawal'
};

export const incidentName=key=>categories[key]||automatic[key];

// Keep all reasons in the same order in both quick-entry views.
export const shortcuts=[
  ['dm','No DM response','M3 5h18v14H3z M3 6l9 7 9-7'],
  ['marker','Missed marker','M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  ['announcement','Missed notice','M3 9h5l12-5v16L8 15H3z M8 9v6 M5 15l2 6h4l-2-6'],
  ['shield','No shield','M4 6l8-4 8 4v6a10 10 0 0 1-1 4 M4 10v2c0 5 5 9 8 10l4-3 M2 2l20 20'],
  ['position','Hive placement','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['event','Digs or drones','M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M10 13l4 5 M14 13l-4 5'],
  ['loss','Troop losses','M4 4v16h16 M7 8l5 5 3-3 6 6 M16 16h5v-5'],
  ['nap','NAP violation','M6 3h12v18H6z M9 7h6 M10 12l4 5 M14 12l-4 5'],
  ['relocation','Hive relocation','M3 12h18 M12 3v18 M3 12l3-3 M3 12l3 3 M21 12l-3-3 M21 12l-3 3 M9 6l3-3 3 3 M9 18l3 3 3-3'],
  ['gap','Defense gap','M3 4h6v5H3z M15 4h6v5h-6z M3 14h18v6H3z M12 14v6'],
  ['abandon','Left war position','M5 22V3 M5 4h14l-4 5 4 5H5'],
  ['orders','Ignored war orders','M4 4h16v16H4z M12 8v5 M12 16h.01']
];
export function groupPenaltyWeeks(entries){
  const counts=new Map(),weeks=new Map();
  for(const row of [...entries].sort((a,b)=>a.day.localeCompare(b.day))){
    const date=new Date(row.day+'T00:00:00Z');
    date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
    const monday=date.toISOString().slice(0,10);
    if(!weeks.has(monday))weeks.set(monday,{monday,active:0,rows:[]});
    const week=weeks.get(monday);
    const occurrence=(counts.get(row.category)||0)+1;
    if(!row.reversed){week.active++;counts.set(row.category,occurrence);}
    week.rows.unshift({...row,occurrence:row.reversed?0:occurrence});
  }
  const list=[...weeks.values()].reverse();
  return {weeks:list,total:list.reduce((sum,w)=>sum+w.active,0),repeated:[...counts.values()].filter(n=>n>1).length};
}
export function penaltyState(key,date,today,entries){
  if(!date||date>today)return 'invalid';
  return entries.some(e=>e.day===date&&e.category===key&&!e.reversed)?'recorded':'available';
}
function node(tag,label,cls){
  const n=document.createElement(tag);
  if(label!=null)n.textContent=label;
  if(cls)n.className=cls;
  return n;
}
function button(label,cls,action){
  const b=node('button',label,cls);b.type='button';b.onclick=action;return b;
}
export function symbol(path){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),shape=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  shape.setAttribute('d',path);svg.append(shape);return svg;
}
export function formatted(day,year=false){
  const format={month:'short',day:'numeric',timeZone:'UTC'};
  if(year)format.year='numeric';
  const time=node('time',new Date(day+'T00:00:00Z').toLocaleDateString(document.documentElement.lang||'en',format));
  time.dateTime=day;return time;
}

export function appendAttribution(copy,entry){
  for(const [label,author,stamp] of [['Applied by',entry.recordedBy,entry.recordedAt],['Reversed by',entry.reversedBy,entry.reversedAt]]){
    if(!author)continue;
    const line=node('small'),person=node('bdi',author);
    person.setAttribute('translate','no');
    line.append(node('span',label),document.createTextNode(' '),person);
    if(stamp){
      const when=node('time',new Date(stamp).toLocaleString(document.documentElement.lang||'en',{dateStyle:'medium',timeStyle:'short'}));
      when.dateTime=stamp;when.title=new Date(stamp).toISOString();
      line.append(document.createTextNode(' · '),when);
    }
    copy.append(line);
  }
}

// Scoped to one signed-in profile. The existing ledger enforces both staff
// membership and R4/R5 rank on every read and write.
export function preparePenaltyTab(call,playerKey,onLedger=()=>{},adminFallback=false){
  const read=()=>call({action:'player-search',operation:'avr-history',playerKey});
  const tabs=new Set();
  let writing,first=read().catch(()=>null),started=Date.now();
  first.then(onLedger);
  return {
    gate(button){
      tabs.add(button);button.hidden=true;
      first.then(async data=>{
        if(adminFallback&&button.dataset?.key==='penalties'&&!data?.allowed){
          try{
            const scope=await call({action:'player-search',operation:'eligibility-queue',countOnly:true});
            button.hidden=scope?.allowed!==true;
          }catch{button.hidden=true;}
        }else button.hidden=data?.allowed!==true;
      });
    },
    async ranking(panel){
      panel.className='rank-panel';
      const load=async()=>{
        panel.replaceChildren(node('p','Loading…'));
        try{
          if(writing)await writing.catch(()=>{});
          const [data,view]=await Promise.all([readRanking(),import('./player-ranking.mjs?v=1')]);
          if(!panel.isConnected)return;
          if(data?.allowed===false){
            onLedger(null);for(const tab of tabs)tab.hidden=true;
            panel.replaceChildren(node('p','Access denied'));return;
          }
          if(!data?.allowed||!Array.isArray(data.timeline))throw Error();
          view.renderRanking(panel,data);
        }catch{
          if(panel.isConnected)panel.replaceChildren(button('Try Again','penalty-link',load));
        }
      };
      const readRanking=()=>call({action:'player-search',operation:'avr-history',playerKey,includeRanking:true});
      await load();
    },
    async mount(panel,alertId){
      panel.className='penalty-panel';
      const active=()=>panel.isConnected;
      const deny=()=>{
        onLedger(null);for(const tab of tabs)tab.hidden=true;
        if(active())panel.replaceChildren(node('p','Access denied'));
      };
      let epoch=0,ledger,selected,custom=false;
      const date=node('input'),tiles=node('div',null,'penalty-tiles'),status=node('div',null,'penalty-status');
      const timeline=node('div',null,'penalty-timeline'),summary=node('div',null,'penalty-stats');
      const amount=node('b','…'),total=node('b'),repeat=node('b'),detailsOpen=new Map();
      date.type='date';date.required=true;date.setAttribute('aria-label','Server date');
      status.setAttribute('role','status');status.setAttribute('aria-live','polite');
      const controls=node('div',null,'penalty-controls'),label=node('label');
      label.append(node('span','Server date'),date);controls.append(node('h3','Quick entry'),label);
      const quick=shortcuts.map(([key,title,icon])=>{
        const item=button(null,'penalty-tile',()=>save('avr-add',{category:key,day:selected}));
        const mark=node('b');mark.setAttribute('aria-hidden','true');
        item.append(symbol(icon),node('span',title),mark);tiles.append(item);
        return {key,item,mark};
      });
      const info=node('div',null,'penalty-options');
      info.append(node('small','One tap saves immediately. Use Undo to reverse an entry.'));
      const history=node('div',null,'penalty-history-head');
      history.append(node('h3','Weekly history'));
      for(const [text,value] of [['Current deduction',amount],['Incidents',total],['Repeat types',repeat]]){
        const stat=node('div');stat.append(node('span',text),value);summary.append(stat);
      }
      const auto=node('small','Correct automatic entries at the source.');
      const note=node('small','For example, starting a zombie boss or general you cannot defeat without warning the alliance first.');
      const loss=node('div',null,'penalty-example');loss.append(node('strong','Avoidable alliance troop losses'),note);
      const hint=node('small');hint.className='penalty-date-hint';
      function paintAvailability(){
        const busy=!!writing;
        date.disabled=busy;
        hint.textContent=!selected||selected>ledger.today?'Choose a valid server date.':'';
        quick.forEach(({key,item,mark})=>{
          const state=penaltyState(key,selected,ledger.today,ledger.entries);
          const recorded=state==='recorded';
          item.disabled=busy||state!=='available';
          item.dataset.state=state;item.title=categories[key];
          item.setAttribute('aria-label',categories[key]);mark.textContent=recorded?'✓':state==='available'?'+':'–';
        });
        panel.querySelectorAll('.penalty-undo,.alert-toggle').forEach(b=>b.disabled=busy);
      }
      date.onchange=()=>{selected=date.value;custom=selected!==ledger.today;paintAvailability();};
      function flag(entry){
        return flagControl({entry,playerKey,source:'penalty',call,
          busy(value){
            panel.querySelectorAll('.alert-toggle,.penalty-undo').forEach(b=>b.disabled=value);
            if(value)quick.forEach(({item})=>item.disabled=true);
            else paintAvailability();
          },
          changed(){
            panel.querySelectorAll('.alert-control').forEach(control=>control.refreshFlag());
            onLedger(ledger);window.dispatchEvent(new Event('nova-penalty-updated'));
          }
        });
      }
      function drawLedger(data){
        ledger=data;onLedger(data);date.max=data.today;
        const byId=new Map(data.entries.map(e=>[alertRef(e),e]));
        let target;
        if(!custom)selected=data.today;
        date.value=selected;
        const result=groupPenaltyWeeks(data.entries);
        total.textContent=result.total;repeat.textContent=result.repeated;
        for(const block of timeline.children)if(block.dataset.week)detailsOpen.set(block.dataset.week,block.open);
        timeline.replaceChildren();
        if(!result.weeks.length)timeline.append(node('p','No penalties recorded.'));
        result.weeks.forEach(({monday,active,rows},index)=>{
          const block=node('details'),heading=node('summary'),week=node('span'),count=node('span');
          block.dataset.week=monday;
          block.open=detailsOpen.get(monday)??(index<2||rows.some(r=>r.day===selected));
          week.append(node('span','Week of'),formatted(monday,true));
          count.append(node('span','Incidents'),node('b',active));heading.append(week,count);block.append(heading);
          for(const entry of rows){
            const row=node('div',null,'penalty-row'),copy=node('div',null,'penalty-copy');
            const name=categories[entry.category]||automatic[entry.category];
            copy.append(node(entry.reversed?'s':'strong',name));
            if(entry.value!=null)copy.append(node('small',Number(entry.value).toLocaleString(document.documentElement.lang||'en')));
            if(entry.occurrence>1){
              const n=node('small',null,'penalty-repeat');n.append(node('span','Occurrence'),node('b',entry.occurrence));copy.append(n);
            }
            appendAttribution(copy,entry);
            const ref=alertRef(entry);
            if(!entry.reversed&&Object.hasOwn(entry,'flagToken')){
              copy.append(flag(byId.get(ref)));
              if(alertId===ref&&entry.flagToken){block.open=true;target=row;}
            }
            row.append(formatted(entry.day),copy);
            if(entry.automatic)row.append(node('span','Automatic','penalty-auto'));
            else if(entry.reversed)row.append(node('span','Reversed','penalty-reversed'));
            else row.append(undoButton(entry));
            block.append(row);
          }
          timeline.append(block);
        });
        paintAvailability();
        if(target){revealAlert(target);alertId=null;}
      }
      function undoButton(entry){
        const undo=button('Undo','penalty-undo',()=>save('avr-undo',{id:entry.id}));
        undo.title=categories[entry.category];return undo;
      }
      async function refreshRating(changed){
        const request=++epoch;
        amount.textContent='…';
        const pending=call({action:'player-search',operation:'roster-avr',alliance:'NvSP',server:'1616'});
        if(changed)document.querySelector('.member-directory-card')?.dispatchEvent(new CustomEvent('nova-penalty-saved',{detail:pending}));
        try{
          const response=await pending;
          if(!active()||request!==epoch)return;
          if(response?.allowed===false){deny();return;}
          const value=response?.ratings?.[playerKey]?.deduction;
          amount.textContent=Number.isFinite(value)?'−'+value.toFixed(2):'—';
        }catch{if(request===epoch)amount.textContent='—';}
      }
      async function save(operation,fields){
        if(writing||!active()||panel.querySelector('[data-record-saving=true]'))return;
        if(operation==='avr-add'&&penaltyState(fields.category,fields.day,ledger.today,ledger.entries)!=='available')return;
        const action=call({action:'save-review',operation,playerKey,...fields});
        writing=action;paintAvailability();status.replaceChildren(node('span','Saving…'));
        try{
          const data=await action;
          if(data?.allowed===false){deny();return;}
          if(!data?.allowed||!Array.isArray(data.entries))throw Error();
          if(data.changed)window.dispatchEvent(new Event('nova-penalty-updated'));
          void refreshRating(true);
          if(!active()){onLedger(data);return;}
          drawLedger(data);
          status.replaceChildren(node('span',data.changed?'Saved':'No changes'));
          if(operation==='avr-add'){
            const entry=data.entries.find(r=>!r.reversed&&r.category===fields.category&&r.day===fields.day);
            if(entry&&data.changed){
              status.append(node('span',categories[entry.category]),formatted(entry.day),undoButton(entry));
              if(Object.hasOwn(entry,'flagToken'))status.append(flag(entry));
            }
          }else if(data.changed)status.replaceChildren(node('span','Reversed'));
        }catch{
          // A lost response can follow a committed save. Re-read before any retry.
          if(active())showRetry();
        }finally{
          writing=null;
          if(active()&&tiles.isConnected)paintAvailability();
        }
      }
      function showRetry(){
        panel.replaceChildren(node('p','Unable to verify penalty history.'),button('Try Again','penalty-link',()=>load(true)));
      }
      async function load(retry=false){
        panel.replaceChildren(node('p','Loading…'));
        try{
          if(writing)await writing.catch(()=>{});
          const data=!retry&&first&&Date.now()-started<15000?await first:await read();
          first=null;
          if(!active())return;
          if(adminFallback&&!data?.allowed){
            const eligibility=node('section',null,'eq eq-profile');
            panel.replaceChildren(eligibility);
            mountEligibility(eligibility,call,playerKey);return;
          }
          if(data?.allowed===false){deny();return;}
          if(!data?.allowed||!Array.isArray(data.entries))throw Error();
          status.replaceChildren();
          const eligibility=node('section',null,'eq eq-profile');
          panel.replaceChildren(eligibility,controls,hint,info,tiles,status,loss,summary,history,auto,timeline);
          mountEligibility(eligibility,call,playerKey,suggestions(data.entries,data.today));
          drawLedger(data);void refreshRating(retry);
        }catch{if(active())showRetry();}
      }
      await load();
    }
  };
}
