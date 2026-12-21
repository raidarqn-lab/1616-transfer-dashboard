import {firebaseConfig} from './firebase-config.js';
import {createPortalTransport} from './supabase-transport.mjs?v=S5-1';
import {restoreManualSession,manualUser,logoutManual} from './manual-session.js?v=remember-1';
const manual=await restoreManualSession();let auth=null,sdk=null;
async function googleUser(){const [app,module]=await Promise.all([import('https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js'),import('https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js')]);sdk=module;auth=sdk.getAuth(app.getApps()[0]||app.initializeApp(firebaseConfig));return new Promise(resolve=>{const stop=sdk.onAuthStateChanged(auth,value=>{stop();resolve(value);});});}
const messenger=!manual?.user?.leaderEmail&&['applicant_messenger','leadership_report'].includes(manual?.user?.role);
export const landingPage=messenger&&manual?.user?.role==='leadership_report'?'./leadership-report.html':messenger?'./seat-confirmations.html':'./sign-in.html';
if(messenger)location.replace(landingPage);
export const user=messenger?null:manual?manualUser(manual):await googleUser();
if(auth&&user)sdk.onAuthStateChanged(auth,next=>{
 if(next?.uid!==user.uid)location.replace('./sign-in.html');
});
export const api=createPortalTransport({getIdToken:async()=>{if(!user)throw Error('Please sign in to access the portal.');return user.getIdToken();}});
export async function signOut(){await logoutManual();if(auth)await sdk.signOut(auth);location.replace('./sign-in.html');}
