import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
export const copy=JSON.parse(fs.readFileSync(new URL('./r4-point-form.json',import.meta.url),'utf8'));
// One audited board edit. Guard each original description, retain all other fields,
// and use the existing save function's permissions and optimistic revision check.
export function responsibilityCopySql(proposals=copy){
 const json=JSON.stringify(proposals).replaceAll("'","''");
 return `begin;
do $copy$
declare board nova_evidence_private.r4_responsibilities; actor text; proposal jsonb; item jsonb; rewritten jsonb; next_items jsonb; result jsonb; matches integer; new_duties text;
begin
 select admin_email into actor from transfer_private.portal_control where singleton;
 if actor is null then raise exception 'Portal administrator not configured';end if;
 perform pg_advisory_xact_lock(hashtextextended('r4-responsibilities:NvSP',0));
 select * into board from nova_evidence_private.r4_responsibilities where alliance='NvSP' for update;
 if board.alliance is null then raise exception 'NvSP board missing';end if;
 next_items:=board.items;
 for proposal in select value from jsonb_array_elements('${json}'::jsonb) loop
  select count(*) into matches from jsonb_array_elements(next_items) i where lower(trim(i->>'title'))=lower(proposal->>'title');
  if matches<>1 then raise exception 'Expected one responsibility for %, found %',proposal->>'title',matches;end if;
  rewritten:='[]'::jsonb;
  for item in select value from jsonb_array_elements(next_items) loop
   if lower(trim(item->>'title'))=lower(proposal->>'title') then
    if md5(item->>'duties')=proposal->>'afterHash' then null;
    elsif md5(item->>'duties')=proposal->>'beforeHash' then
     select string_agg('- '||value,E'\n' order by ordinal) into new_duties from jsonb_array_elements_text(proposal->'points') with ordinality p(value,ordinal);
     new_duties:=new_duties||E'\n\nDetails:\n'||(item->>'duties');
     if length(new_duties)>3000 or md5(new_duties)<>proposal->>'afterHash' then raise exception 'Invalid replacement for %',proposal->>'title';end if;
     item:=jsonb_set(item,'{duties}',to_jsonb(new_duties));
    else raise exception 'Description changed for %. Review the current notes before applying.',proposal->>'title';
    end if;
   end if;
   rewritten:=rewritten||jsonb_build_array(item);
  end loop;
  next_items:=rewritten;
 end loop;
 if next_items is distinct from board.items then
  result:=nova_evidence_private.r4_responsibilities_store('hub-content-save',jsonb_build_object('staffEmail',actor,'alliance','NvSP','state',board.state,'revision',board.revision,'items',next_items));
  if coalesce((result->>'ok')::boolean,false) is not true then raise exception 'Board save failed: %',result;end if;
 end if;
end $copy$;
commit;`;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)process.stdout.write(responsibilityCopySql());
