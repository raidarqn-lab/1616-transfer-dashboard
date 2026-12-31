// A game URL is metadata for matching and import only, never a portrait source.
export function rosterPhotoUrl(value){
 if(typeof value!=='string')return '';
 if(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))return value;
 try{const u=new URL(value);if(u.protocol==='https:'&&u.hostname==='lastwar-cdn.akamaized.net'&&!u.username&&!u.password&&!u.port)return u.href;}catch{}
 return '';
}
