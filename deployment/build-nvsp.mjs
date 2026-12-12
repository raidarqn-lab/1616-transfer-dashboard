// NvSP Draft 1.2.19. Rebuild only from the reviewed public release, never a live "latest" script.
// node deployment/build-nvsp.mjs /path/to/flat/assets
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {portalRosterClient} from './portal-nvsp-roster.mjs';
import {join} from 'node:path';
const dir=process.argv[2],out=new URL('../vendor/nvsp/',import.meta.url);
const pins=JSON.parse(readFileSync(new URL('nvsp-release.json',import.meta.url)));
mkdirSync(out,{recursive:true});
const replace=(s,a,b)=>{
  if(s.split(a).length!==2)throw Error('Release changed near '+a);
  return s.replace(a,()=>b);
};
function cut(s,from,to,text){
  const a=s.indexOf(from),b=s.indexOf(to,a+from.length);
  if(a<0||b<0)throw Error('Missing boundary '+from);
  return s.slice(0,a)+text+s.slice(b);
}
for(const [name,pin] of Object.entries(pins)){
  const bytes=readFileSync(join(dir,name));
  if(createHash('sha256').update(bytes).digest('hex')!==pin)throw Error('Unreviewed source '+name);
  const file=new URL(name,out);
  if(!/\.(js|css)$/.test(name)){writeFileSync(file,bytes);continue;}
  let s=bytes.toString();
  if(name.startsWith('ui-')){
    // Keep the draft UI, time slots, rules and interaction components, remove the external database.
    s=replace(s,'import{t as d}from"./supabase-Bz9hJJvo.js";','import * as portal from "./portal.mjs";');
    s=cut(s,',_=d(', 'var T=e(t(),1);',',_=null,y=portal.load,ie=portal.save,ae=portal.listen,oe=portal.profile,se=portal.language,ue=portal.backup,le=portal.preview,ce=null,b=null,x=null,S=null,C=null,w=null;');
    s=s.replace('logo:`/logo.png`','logo:`./logo.png`');
  }
  if(name.startsWith('index-')&&name.endsWith('.js')){
    // The hub authenticates leaders and owns roles. No second login, account directory or remote update loop.
    s=cut(s,'function Sr(){','var Cr=','function Sr(){return null}');
    s=cut(s,'function Gr(){','var ri=',[
      'function Gr(){Wr();y(e=>{Z&&Se({language:e}).catch(()=>{})})}',
      'const qr=null,Xr=null;',
      'function ni({phase:e,error:n}){return (0,K.jsx)("div",{className:"page-loading",role:"status",children:e==="loading"?p("common.loading"):n||p("common.error")})}'
    ].join('\n'));
    s=cut(s,'if(c===`view`&&u&&!e)','if(!e||t.phase!==`ready`)','');
    s=cut(s,',Ci=(0,M.lazy)',',wi=(0,M.lazy)','');
    s=cut(s,',Ti=(0,M.lazy)',',Ei=','');
    s=cut(s,',{href:`#/users`','],g;return g=','');
    s=replace(s,'c===`users`?(0,K.jsx)(Ci,{}):','');
    s=cut(s,',(0,K.jsx)(`button`,{className:`btn btn-ghost icon-btn`,onClick:()=>void Zr()',']})]}),(0,K.jsx)(`main`','');
    s=s.replaceAll('assets/supabase-Bz9hJJvo.js','assets/portal.mjs').replaceAll('assets/Users-DLg5ZZwh.js','assets/portal.mjs').replaceAll('assets/Preview-sEAyZpGw.js','assets/portal.mjs');
  }
  if(name.startsWith('dates-'))s=replace(s,'y=function(e){return`/`+e}','y=function(e){return`./`+e.slice(7)}');
  if(name.startsWith('dates-')){
    s=replace(s,'T=[{code:`en`','T=[{code:`ar`,label:`العربية`,locale:`ar`},{code:`en`');
    s=replace(s,'D={de:','D={ar:()=>import("./ar.mjs").then(m=>m.ar),de:');
    s=replace(s,'document.documentElement.lang=j','document.documentElement.lang=j;document.documentElement.dir=j==="ar"?"rtl":"ltr"');
  }
  // The recognition worker, WebAssembly and four models are hosted beside this module.
  if(name.startsWith('src-'))s=replace(s,'workerPath:`https://cdn.jsdelivr.net/npm/tesseract.js@v${r}/dist/worker.min.js`','workerPath:new URL("./worker.min.js",import.meta.url).href,corePath:new URL(".",import.meta.url).href.slice(0,-1),langPath:new URL(".",import.meta.url).href.slice(0,-1)');
  if(name.startsWith('de-'))s=replace(s,'{name}: als „nicht erschienen“ markiert','{name}: nicht erschienen → für {n} Tage gesperrt');
  if(name.startsWith('MapPlanner-'))s=s.replaceAll('img:`/maps/','img:`./');
  if(name.startsWith('Board-'))s=replace(s,'`${location.origin}${location.pathname}#/view/${l.id}`','`${location.origin}/alliance-hub.html#pvp/view/${encodeURIComponent(l.id)}`');
  if(name.endsWith('.css'))s=s.replaceAll('url(/assets/','url(./').replace(/,url\(\.\/[^)]+\.woff\)format\([^)]*\)/g,'');
  if(/supabase\.co|sb_publishable_|\.auth\.sign|\.from\(`profiles`/.test(s))throw Error('Unexpected backend in '+name);
  writeFileSync(file,portalRosterClient(name,s));
}
