import {serverValue} from './season-events-core.js?v=checkbox-20260930';

export const ABSENCE_REASONS=Object.freeze(['Vacation','Sick','Personal','Other']);
export const MAX_ABSENCE_NOTES=2000;
export const serverDay=(value=new Date())=>serverValue(value instanceof Date?value.toISOString():value).slice(0,10);
export function validDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T12:00:00Z');
 return Number.isFinite(+date)&&date.toISOString().slice(0,10)===value;
}
export const overlaps=(a,b)=>validDate(a.start)&&validDate(a.end)&&validDate(b.start)&&validDate(b.end)&&a.start<=b.end&&b.start<=a.end;
export function absenceStatus(record,date=serverDay()){
 if(record.cancelled)return 'cancelled';
 if(!validDate(record.start)||!validDate(record.end)||record.end<record.start)return 'unknown';
 return record.start>date?'upcoming':record.end<date?'past':'away';
}
export function absencesForDay(records,key,date=serverDay()){
 if(!validDate(date))return [];
 return records.filter(record=>String(record.playerKey)===String(key)&&absenceStatus(record,date)==='away');
}
export function validateAbsence(input,{records=[],recorders=[]}={}){
 const draft={id:input.id||null,revision:Number(input.revision??0),playerKey:String(input.playerKey??''),start:input.start,end:input.end,reason:input.reason,notes:String(input.notes??'').trim(),recorderKey:String(input.recorderKey??'')};
 if(!draft.playerKey)throw Error('Choose an NvSP member.');
 if(!Number.isSafeInteger(draft.revision)||draft.revision<0)throw Error('Reload this absence before saving.');
 if(!validDate(draft.start)||!validDate(draft.end))throw Error('Enter valid From and Through dates.');
 if(draft.end<draft.start)throw Error('Through must be on or after From.');
 if(!ABSENCE_REASONS.includes(draft.reason))throw Error('Choose an absence reason.');
 if(draft.notes.length>MAX_ABSENCE_NOTES)throw Error('Keep notes to 2,000 characters or fewer.');
 if(!draft.recorderKey||!recorders.some(person=>String(person.key)===draft.recorderKey))throw Error('Choose Recorded By from the current leadership list.');
 const conflict=records.find(record=>String(record.playerKey)===draft.playerKey&&!record.cancelled&&record.id!==draft.id&&overlaps(record,draft));
 if(conflict)throw Error('These dates overlap another absence for this member. Edit the existing absence instead.');
 return draft;
}
export function formatAbsenceDate(value){return validDate(value)?new Date(value+'T12:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'Date not recorded';}
export function absenceRange(record){return formatAbsenceDate(record.start)+' – '+formatAbsenceDate(record.end);}
