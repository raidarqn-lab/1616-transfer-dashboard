// Item IDs are scoped by reward type. Only inventory stacks use the Train catalogue.
import {rewards} from './train-rewards.mjs?v=items-1';

export function itemName({type,id}){
 return Number(type)===7&&Object.hasOwn(rewards,id)?rewards[id].name:'';
}
export function itemText(item,t=value=>value){
 const name=itemName(item);
 return (name?t(name):'#'+item.type+'/'+item.id)+' × '+item.quantity;
}
export function validRecord(list,category){
 return list?.category===category&&Array.isArray(list.claims)&&
  (list.claims.length>0||
   (category==='fireworks'&&list.label==='Fireworks observations'&&Number.isInteger(list.capacity)&&
    list.capacity>0&&Number.isInteger(list.remaining)&&list.remaining>=0&&list.remaining<=list.capacity)||
   (category==='dig'&&Array.isArray(list.digTraces)&&list.digTraces.length>0)||((category==='dig'||category==='party')&&
    (!!list.offers?.length||Number.isInteger(list.remaining)||(category==='dig'&&!!list.sharedByUid))));
}
