import {mountDirectory} from './member-directory.mjs?v=1';
const PASSPORT_URL='https://nova.join1616.com/';
const TEMPLATE_KEY='nvsp-invitation-template-v1';
// Earlier versions could save an unchanged default as a custom message.
const PREVIOUS_DEFAULT=`Hi {name}! Your NvSP Player Passport is ready.\n\n{link}\nUsername: {username}\nTemporary password: {password}\n\nPlease add your squads and powers, Total Hero Power, profession, preferred language, and coupon balance. You can change your password in the Password tab and update your details anytime. Keep your login private.`;

function defaultInvitation(compact=false){
 // Translate the instructions before filling in any member details.
 const translate=line=>window.NovaHubI18n?.t(line)||line;
 return [
  compact?'{name} · NvSP':'Hi {name}! Sign in to your NvSP Player Passport.',
  '{link}',
  'Username: {username}',
  'Temporary password: {password}',
  'Keep your login private.',
  '',
  'Open Player Details from Home (tap More first on mobile).',
  ...(compact?[]:['Add squad types and powers, Total Hero Power, coupon balance, profession and preferred language.']),
  'Complete Main Account & Alts, then tap Update My Passport to save.',
  '',
  'Scroll down to Account Details to change your password. Sign in again.'
 ].map(translate).join('\n');
}

const renderInvitation=(template,values)=>template.replace(/\{(name|username|password|link)\}/g,(_,key)=>values[key]);
function memberInvitation(custom,values){
 const message=renderInvitation(custom||defaultInvitation(),values);
 // Long manual passwords can push the field list past the chat limit.
 if(!custom&&message.length>500){
  const compact=renderInvitation(defaultInvitation(true),values);
  if(compact.length<=500)return compact;
  // Keep the localized credential labels and privacy reminder intact.
  return renderInvitation(defaultInvitation(true).split('\n\n')[0],values);
 }
 return message;
}
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n;};
export function mountMemberIntakeAdmin(panel,call,{openProfile}={}){
 const {editMessage,load}=mountDirectory(panel,{call,openProfile,open:account=>open(account)});
 let customTemplate='';
 try{
  const saved=localStorage.getItem(TEMPLATE_KEY);
  if(saved&&saved!==PREVIOUS_DEFAULT)customTemplate=saved;
 }catch{}
 const editor=el('dialog');editor.className='admin-edit-dialog invitation-template-dialog';editor.setAttribute('aria-label','Edit invitation message');editor.innerHTML='<div class="admin-dialog-bar"><strong>Invitation Message</strong><button type="button" data-close aria-label="Close message editor">×</button></div><section class="hub-card"><p>Write the message members receive with their login details.</p><label>Message Template<textarea data-template rows="11" maxlength="500"></textarea></label><p class="template-hint">Keep {username}, {password}, and {link} in your message. Use {name} for the player’s name. Login details are filled in when you create an invitation.</p><small data-counter aria-live="polite"></small><details><summary>Preview With Example Details</summary><pre data-preview></pre></details><p data-status role="status"></p><div class="hub-actions"><button type="button" data-save class="primary">Save Message</button><button type="button" data-default>Restore Default</button></div><small>Saved in this browser for future invitations. No member passwords are stored in the template.</small></section>';document.body.append(editor);
 const draft=editor.querySelector('[data-template]'),editorStatus=editor.querySelector('[data-status]');
 const preview=()=>{
  const example=renderInvitation(draft.value,{name:'Example Member',username:'example_member',password:'[Temporary Password]',link:PASSPORT_URL});
  editor.querySelector('[data-preview]').textContent=example;
  editor.querySelector('[data-counter]').textContent=draft.value.length+' / 500 template characters · Example invitation: '+example.length+' / 500. Final length depends on the member’s login details.';
 };
 editMessage.onclick=()=>{
  draft.value=customTemplate||defaultInvitation();
  editorStatus.textContent='';
  preview();
  editor.showModal();
 };
 draft.oninput=()=>{editorStatus.textContent='Unsaved changes';preview();};
 editor.querySelector('[data-close]').onclick=()=>editor.close();
 editor.querySelector('[data-default]').onclick=()=>{
  draft.value=defaultInvitation();
  preview();
  editorStatus.textContent='Default restored. Save Message to apply.';
 };
 editor.querySelector('[data-save]').onclick=()=>{
  if(draft.value.length>500){editorStatus.textContent='Keep the template within 500 characters.';return;}
  const missing=['username','password','link'].filter(key=>!draft.value.includes('{'+key+'}'));
  if(missing.length){editorStatus.textContent='Please include '+missing.map(key=>'{'+key+'}').join(', ')+'.';return;}
  try{
   // Only a custom message should override future changes to the default.
   const custom=draft.value===defaultInvitation()?'':draft.value;
   if(custom)localStorage.setItem(TEMPLATE_KEY,custom);
   else localStorage.removeItem(TEMPLATE_KEY);
   customTemplate=custom;
   editorStatus.textContent='Saved. Future invitations in this browser will use this message.';
  }catch{editorStatus.textContent='Your browser could not save this message. Please allow browser storage and try again.';}
 };
 const dialog=el('dialog');dialog.className='admin-edit-dialog member-invitation-dialog';dialog.setAttribute('aria-label','Member invitation');dialog.innerHTML='<div class="admin-dialog-bar"><strong>Member Invitation</strong><button type="button" data-close aria-label="Close invitation">×</button></div><section class="hub-card"><h2 data-name translate="no" dir="auto"></h2><p data-help></p><form data-credentials><label>Username<input name="username" pattern="[a-z0-9_]{3,32}" minlength="3" maxlength="32" autocomplete="off"></label><small data-username-help>3–32 lowercase letters, numbers or underscores.</small><label>Password option<select name="passwordMode"><option value="generate">Generate temporary password</option><option value="manual">Set password manually</option></select></label><div data-manual hidden><label>New temporary password<input name="password" type="password" minlength="10" maxlength="128" autocomplete="new-password" disabled></label><label>Confirm password<input name="confirmation" type="password" minlength="10" maxlength="128" autocomplete="new-password" disabled></label><small>10–128 characters. Members can change their password under Player Details → Account Details.</small></div><button type="submit" class="primary" data-generate>Create Invitation</button></form><textarea data-message maxlength="500" hidden rows="10" aria-label="Private member invitation"></textarea><small data-count hidden></small><p data-status role="status"></p><div class="hub-actions"><button class="primary" type="button" data-copy>Copy Invitation</button></div><small>The temporary password is shown only here. After closing, reset access to issue another; a member’s chosen password is never displayed.</small></section>';document.body.append(dialog);let selected=null,busy=false;
 const credentials=dialog.querySelector('[data-credentials]');
 const passwordMode=()=>{const manual=credentials.elements.passwordMode.value==='manual';dialog.querySelector('[data-manual]').hidden=!manual;for(const name of ['password','confirmation']){credentials.elements[name].disabled=!manual;credentials.elements[name].required=manual;credentials.elements[name].value='';}credentials.elements.confirmation.setCustomValidity('');};
 credentials.elements.passwordMode.onchange=passwordMode;
 credentials.elements.password.oninput=credentials.elements.confirmation.oninput=()=>credentials.elements.confirmation.setCustomValidity('');
 const clear=()=>{dialog.querySelector('textarea').value='';credentials.reset();passwordMode();selected=null;};dialog.addEventListener('close',clear);dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});dialog.querySelector('[data-close]').onclick=()=>{if(!busy)dialog.close();};
 const open=(a,{keepUsername=false,linked=false}={})=>{selected={...a,keepUsername,linked};credentials.reset();credentials.elements.username.readOnly=keepUsername;credentials.hidden=false;credentials.elements.username.value=a.username||'';credentials.elements.username.required=!!a.id;credentials.elements.username.placeholder=a.id?'':'Leave blank to generate a username';dialog.querySelector('[data-username-help]').textContent=keepUsername?'':a.id?'3–32 lowercase letters, numbers or underscores. You can change the username here.':'Choose a username, or leave it blank to generate one.';passwordMode();dialog.querySelector('[data-name]').textContent=a.playerName;dialog.querySelector('[data-help]').textContent=keepUsername?'Only this username’s password will change. Its current sessions will close.':a.id?'This will replace the existing password and sign out current password sessions. You can keep or change the username and choose how to set the new temporary password.':'Choose a username and generate a temporary password or enter one yourself.';dialog.querySelector('textarea').value='';dialog.querySelector('textarea').hidden=true;dialog.querySelector('[data-count]').hidden=true;dialog.querySelector('[data-copy]').hidden=true;dialog.querySelector('[data-copy]').disabled=true;dialog.querySelector('[data-generate]').hidden=false;dialog.querySelector('[data-generate]').textContent=a.state==='disabled'?'Restore access & set password':a.id?'Reset & Create Invitation':'Create Invitation';dialog.querySelector('[data-status]').textContent='';dialog.showModal();};
 credentials.onsubmit=async event=>{
  event.preventDefault();if(busy||!selected)return;
  const manual=credentials.elements.passwordMode.value==='manual';
  if(manual&&credentials.elements.password.value!==credentials.elements.confirmation.value){credentials.elements.confirmation.setCustomValidity('The passwords must match.');credentials.elements.confirmation.reportValidity();return;}
  const username=selected.keepUsername?selected.username:credentials.elements.username.value.trim().toLowerCase();
  const request={...(selected.linked?{action:'hub-login-linked-reset',accountId:selected.id}:{action:'hub-login-invite'}),playerKey:selected.playerKey,version:selected.version??null,reset:!!selected.id,passwordMode:manual?'manual':'generate',...(username?{username}:{}),...(manual?{password:credentials.elements.password.value}:{})};
  busy=true;dialog.querySelectorAll('button,input,select').forEach(b=>b.disabled=true);const s=dialog.querySelector('[data-status]');s.textContent='Preparing a private invitation…';
  try{
   const r=await call(request);if(!r.ok||!r.temporaryPassword)throw Error('Invitation could not be verified. Refresh the roster before retrying.');
   dialog.querySelector('textarea').value=selected.keepUsername?[r.playerName,'https://portal.join1616.com/sign-in.html',r.username,r.temporaryPassword].join('\n'):memberInvitation(customTemplate,{name:r.playerName,username:r.username,password:r.temporaryPassword,link:PASSPORT_URL});dialog.querySelector('textarea').hidden=false;dialog.querySelector('[data-copy]').hidden=false;credentials.hidden=true;s.textContent='Login saved. Ready to copy. You can edit this message before sending it privately.';if(!panel.hidden)void load();
  }catch(e){s.textContent=e.message;}
  finally{delete request.password;busy=false;dialog.querySelectorAll('button,input,select').forEach(b=>b.disabled=false);passwordMode();countMessage();}
 };

 const countMessage=()=>{const value=dialog.querySelector('textarea').value;const count=dialog.querySelector('[data-count]');count.hidden=false;count.textContent=value.length+' / 500 characters'+(value.length>500?' — shorten the message before copying.':'');dialog.querySelector('[data-copy]').disabled=!value.trim()||value.length>500;};dialog.querySelector('textarea').oninput=countMessage;
 dialog.querySelector('[data-copy]').onclick=async()=>{const value=dialog.querySelector('textarea').value;if(!value.trim()||value.length>500){countMessage();return;}try{await navigator.clipboard.writeText(dialog.querySelector('textarea').value);dialog.querySelector('[data-status]').textContent='Invitation copied.';}catch{dialog.querySelector('textarea').select();dialog.querySelector('[data-status]').textContent='Select and copy the message above.';}};

 // Leadership uses this same version-checked member invitation, never the
 // manual leadership password form, which can change the sign-in identity.
 return {invite(account,afterClose,options){
  open(account,options);
  dialog.addEventListener('close',afterClose,{once:true});
 },refresh:()=>{if(!panel.hidden)return load()}};
}
