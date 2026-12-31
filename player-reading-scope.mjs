// Directory records may display a leading #. Observations always carry an integer server.
export function readingServer(server){
 if(typeof server==='number')return Number.isInteger(server)&&server>0&&server<1e6?server:null;
 return typeof server==='string'&&/^#?[1-9]\d{0,5}$/.test(server)?Number(server.replace(/^#/,'')):null;
}
export function matchesReading(item,server,legacy=false){
 if(!item||typeof item!=='object'||Array.isArray(item))return false;
 const expected=readingServer(server);
 if(!expected)return false;
 // Older directories and rankings were restricted to 1616. A supplied but
 // malformed scope must never fall through to that compatibility rule.
 return Object.hasOwn(item,'server')?item.server===expected:legacy&&expected===1616;
}
