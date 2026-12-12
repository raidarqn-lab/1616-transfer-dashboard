// The portal already manages identities, membership, ranks and imports.
// Keep the release's draft settings, nicknames, first-squad power and backups.
export function portalRosterClient(name,source){
 let s=source;
 function replace(from,to){
  if(s.split(from).length!==2)throw Error('Unexpected Draft source at '+from);
  s=s.replace(from,()=>to);
 }
 function cut(start,end,to=''){
  const i=s.indexOf(start),j=s.indexOf(end,i+start.length);
  if(i<0||j<0)throw Error('Missing Draft boundary '+start);
  replace(s.slice(i,j),to);
 }
 if(name.startsWith('index-')&&name.endsWith('.js')){
  // Portal language is authoritative. The event display zone remains independent.
  replace('(0,K.jsx)(Ir,{}),(0,K.jsx)(Mr,{compact:!0}),','(0,K.jsx)(Ir,{}),');
  cut('function Ir(){','function Lr(',portalEventTimes.toString().replace('portalEventTimes','Ir'));

  replace('f=z(e=>fi(e.settings.lastRosterImport,Object.values(e.players).some(e=>!e.demo)))','f=false');
 }
 if(!name.startsWith('Members-'))return s;
 cut(',J=`https://lwservers.com/home`','var De=', ';');
 cut(',[P,L]=',',[B,V]=');
 cut(',[H,U]=',',[W,G]=');
 cut(',[J,Ae]=',',je=');
 cut(',n.inAlliance?{label:c(`member.kick`)',']:[]},Ve=');
 replace('onSelect:()=>location.hash=`#/player/${encodeURIComponent(t)}`', "onSelect:()=>parent.postMessage({type:'nvsp:member',uid:t},location.origin)");
 cut(',Ve=Y.filter',',Ue=Y.filter');
 cut(',Ge=Y.some',',Ke=()=>');
 cut(',e.settings.lastRosterImport&&c(',']})]}),u&&(0,q.jsxs)(`div`,{className:`row`');
 cut('u&&(0,q.jsxs)(`div`,{className:`row`,children:[(0,q.jsxs)(`button`,{className:`btn btn-primary`,onClick:()=>U',
  '(0,q.jsxs)(`button`,{className:`btn`,onClick:()=>G',
  '(0,q.jsxs)(`div`,{className:`row`,children:[(0,q.jsx)(PortalRosterLink,{}),u&&');
 cut(',He&&(0,q.jsxs)(`div`,{className:`stale-banner`',',(0,q.jsxs)(`section`,{className:`panel`');
 cut('c(`members.emptyHint`',']}):(e=>(0,q.jsx)(`div`,{className:`table-wrap`','portalRosterLabel()})');
 cut('(0,q.jsxs)(`select`,{className:`select inline-select`,value:e.rank','}),(0,q.jsx)(`td`,{children:(0,q.jsx)(ke,','e.rank||`–`');
 cut('(0,q.jsxs)(`label`,{className:`field`,children:[(0,q.jsx)(`span`,{children:c(`members.rosterUrl`',
  '(0,q.jsxs)(`div`,{className:`row`,children:[(0,q.jsxs)(`button`,{className:`btn`,onClick:Ke');
 cut(',f&&ae()&&',',(0,q.jsx)(Ce,{uid:de',']})');
 cut(',(0,q.jsx)(Ee,{open:H',',(0,q.jsx)(_e,{anchor:');
 return s+'\n'+portalRosterLabel.toString()+'\n'+PortalRosterLink.toString()+'\n';
}
function portalRosterLabel(){
 const labels={
  en:'Auto-sync · NvSP Roster',ar:'مزامنة تلقائية · قائمة NvSP',
  de:'Automatisch synchronisiert · NvSP-Kader',es:'Sincronización automática · Lista NvSP',
  fr:'Synchronisation automatique · Effectif NvSP',ko:'자동 동기화 · NvSP 명단',
  pt:'Sincronização automática · Lista NvSP',vi:'Tự đồng bộ · Danh sách NvSP'
 };
 return labels[document.documentElement.lang.split('-')[0]]||labels.en;
}
function PortalRosterLink(){
 return q.jsx('button',{type:'button',className:'btn btn-sm',onClick:()=>{
  parent.postMessage('nvsp:roster',location.origin);
 },children:portalRosterLabel()+' ↗'});
}
function portalEventTimes(){
 l();
 const mode=je(),[open,setOpen]=M.useState(false);
 const label=({en:'Event times',de:'Eventzeiten',es:'Horas de eventos',pt:'Horários dos eventos',
  ar:'أوقات الفعاليات',fr:'Heures des événements',vi:'Giờ sự kiện',ko:'이벤트 시간'})[document.documentElement.lang.split('-')[0]]||'Event times';
 const value=mode.mode==='server'?Pr():p('time.mineShort');
 return K.jsxs(K.Fragment,{children:[
  K.jsxs('button',{className:'btn btn-sm',type:'button',onClick:()=>setOpen(true),
   title:p('time.settings'),'aria-haspopup':'dialog','aria-expanded':open,
   children:[K.jsx(lt,{'aria-hidden':true}),label,' · ',value]}),
  open&&Nr.createPortal(K.jsx(Lr,{onClose:()=>setOpen(false)}),document.body)
 ]});
}
