// Train settings share a revision. A cooldown edit must never send a VIP choice.
export const validDays=days=>Number.isInteger(days)&&days>=0&&days<=365;
export const settingsAvailable=data=>Number.isInteger(data.settingsRevision)&&validDays(data.cooldownDays);

export async function saveTrainSetting(call,data,field,value){
 if(!data.canConfigure)throw Error('Only the portal owner can change these settings.');
 if(!settingsAvailable(data))throw Error('Reload train settings and try again.');
 const settings={revision:data.settingsRevision,cooldownDays:data.cooldownDays};
 if(field==='cooldownDays'){
  if(!validDays(value))throw Error('Enter a whole number from 0 to 365 days.');
  settings.cooldownDays=value;
 }else if(field==='defaultVipPlayerKey'&&typeof value==='string'){
  settings.defaultVipPlayerKey=value;
 }else throw Error('Reload train settings and try again.');
 const result=await call({action:'train-save',settings});
 if(result?.settingsRevision!==settings.revision+1||result.cooldownDays!==settings.cooldownDays||
    (field==='defaultVipPlayerKey'&&(result.defaultVipPlayerKey??'')!==value)){
  throw Error('Reload train settings and try again.');
 }
 const saved={cooldownDays:result.cooldownDays,settingsRevision:result.settingsRevision};
 if(field==='defaultVipPlayerKey')saved.defaultVipPlayerKey=result.defaultVipPlayerKey??null;
 return saved;
}
