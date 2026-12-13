export function placeholders(value){return [...value.matchAll(/⟦(\d+)⟧/g)].map(match=>match[1]).sort();}
export function validateCatalog(source,catalog){
 const errors=[];
 for(const key of Object.keys(source)){
  if(typeof catalog[key]!=='string'||!catalog[key].trim())errors.push('Missing: '+key);
  else if(JSON.stringify(placeholders(key))!==JSON.stringify(placeholders(catalog[key])))errors.push('Placeholders: '+key);
 }
 return errors;
}
