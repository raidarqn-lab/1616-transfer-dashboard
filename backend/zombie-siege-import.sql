-- Bind the completed NvSP report header and verified rows separately.
-- Input rows contain rank, player key, profile name, wave, power, source second
-- and optionally the displayed in-game name. Store no player data in Git.
with header as (select $1::jsonb h), incoming as materialized (
 select (x->>0)::int pos,x->>1 k,x->>2 expected,(x->>3)::int wave,(x->>4)::bigint power,
        (x->>5)::numeric sec,coalesce(x->>6,x->>2) label from jsonb_array_elements($2::jsonb) x
), verified as (
 select i.* from incoming i join transfer_private.portal_records p on p.kind='players' and p.key=i.k
 and p.payload->>'name'=i.expected and nova_evidence_private.is_current_nvsp(p.payload)
), event as (
 insert into nova_evidence_private.siege_events(day,server_time,stronghold,waves,source_sha256)
 select (h->>'day')::date,(h->>'time')::time,(h->>'stronghold')::int,(h->>'waves')::int,h->>'sha256'
 from header where (select count(*) from incoming)=(h->>'count')::int
 and (select count(*) from verified)=(h->>'count')::int
 and (select sum(wave) from verified)=(h->>'waves')::int
 and (select max(pos) from verified)=(h->>'count')::int
 returning day
), saved as (
 insert into nova_evidence_private.siege_results(day,player_key,place,wave,power,source_second,label)
 select e.day,i.k,i.pos,i.wave,i.power,i.sec,i.label from event e cross join verified i
 returning wave
)
select count(*) as saved,count(*) filter(where wave=20) as passed,sum(wave) as waves from saved;
