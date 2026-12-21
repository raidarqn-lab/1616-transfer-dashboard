export function firebaseVerifier({projectId,apiKey,fetcher=fetch,clock=()=>Date.now()}){
 if(!projectId||!apiKey)throw Error('Missing Firebase configuration');
 return async token=>{
  if(/^np_[a-f0-9]{64}$/.test(token||'')){
   const r=await fetcher('https://dycbjythqwumyzseskfh.supabase.co/functions/v1/nova-auth',{method:'POST',headers:{Origin:'https://portal.join1616.com',apikey:'sb_publishable_DPRrMoxgV0zEFoH9SKNZFQ_jde16Nzk','Content-Type':'application/json','X-Nova-Session':'Bearer '+token.slice(3)},body:JSON.stringify({action:'session'}),signal:AbortSignal.timeout(10000)});
   const d=await r.json();if(!r.ok||!d.user?.leaderEmail)throw Error('Please sign in again.');
   return {uid:d.user.uid,email:d.user.leaderEmail,name:d.user.playerName};
  }
  if(typeof token!=='string'||token.length>12000)throw Error('Please sign in again.');
  const response=await fetcher('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token}),signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('Please sign in again.');
  const user=(await response.json()).users?.[0];let claims;
  try{claims=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))));}catch{throw Error('Please sign in again.');}
  const now=Math.floor(clock()/1000);
  if(!user||user.disabled||!user.emailVerified||!user.email||claims.aud!==projectId||claims.iss!=='https://securetoken.google.com/'+projectId||claims.sub!==user.localId||!(claims.exp>now)||!(claims.iat<=now+60)||user.validSince&&!(claims.auth_time>=Number(user.validSince)))throw Error('Please sign in again.');
  const email=await linkedGoogleEmail(user.email.toLowerCase(),fetcher);
  return {uid:user.localId,email,name:user.displayName||user.email};
 };
}

// Resolve the already verified Google address only on the portal server.
// The resolver is service-only. A revoked alias must not fall back to a new identity.
export async function linkedGoogleEmail(verifiedEmail,fetcher=fetch,env=globalThis.Deno?.env){
 if(!env)return verifiedEmail;
 const url=env.get('SUPABASE_URL');
 const key=JSON.parse(env.get('SUPABASE_SECRET_KEYS')||'{}').default;
 if(!url||!key)throw Error('Missing server configuration');
 const response=await fetcher(url+'/rest/v1/rpc/nova_manual_accounts',{method:'POST',
  headers:{apikey:key,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(8000),
  body:JSON.stringify({action:'verified-google-login',args:{verifiedEmail}})});
 if(!response.ok)throw Error('Please sign in again.');
 const {email}=await response.json();
 if(typeof email!=='string'||!email.includes('@'))throw Error('Please sign in again.');
 return email;
}
