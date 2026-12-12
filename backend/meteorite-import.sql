-- Bind the reviewed event date and JSON array as parameters. The evidence stays
-- outside source control. A conflict, invalid row or stale identity rolls back
-- the whole import. Existing results are never overwritten.
with incoming as (
 select * from jsonb_to_recordset($2::jsonb)
  as t(rd int,rank int,tag text,name text,score text,server text,key text)
)
insert into nova_evidence_private.meteorite_results
 (event_day,round_no,board,place,tag,label,score,server,player_key)
select $1::date,rd,case when i.server is null then 'alliance' else 'player' end,
 rank,i.tag,
 case when i.key is null or p.key is not null then i.name end,
 i.score,i.server,i.key
from incoming i left join transfer_private.portal_records p on p.kind='players' and p.key=i.key
 and p.payload->>'server'=i.server and p.payload->>'name'=i.name
 and coalesce(p.payload->>'deleted','false')<>'true' and nullif(p.payload->>'mergedInto','') is null
 and coalesce(p.payload->>'status','')<>'deleted'
returning board;
