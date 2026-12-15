-- Read-only, narrow projection. Preserve absent provenance keys and Passport key presence.
-- Include every player UID so duplicates outside the requested server range also block writes.
select r.key,r.revision,
 coalesce((select jsonb_object_agg(k,v) from jsonb_each(r.payload) f(k,v) where k=any(array[
  'sourceUid','server','alliance','source','general','prospect','deleted','status','mergedInto',
  'sourceFetchedAt','updatedAt','power','heroPowerRaw','kills'])),'{}')
 ||jsonb_build_object('hasMemberIntake',r.payload ? 'memberIntake')
 ||case when r.payload ? 'fieldSources' then jsonb_build_object('fieldSources',case
  when jsonb_typeof(r.payload->'fieldSources')='object' then coalesce((select jsonb_object_agg(k,case when jsonb_typeof(v)='object' then coalesce((select jsonb_object_agg(ek,ev) from jsonb_each(v) e(ek,ev) where ek=any(array['source','value','observedAt','retrievedAt'])),'{}') else 'null'::jsonb end) from jsonb_each(r.payload->'fieldSources') f(k,v) where k=any(array['power','heroPowerRaw','kills'])),'{}')
  when r.payload->'fieldSources'='null'::jsonb then 'null'::jsonb else 'false'::jsonb end) else '{}'::jsonb end
 ||case when r.payload ? 'lastDirectoryRefresh' then jsonb_build_object('lastDirectoryRefresh',jsonb_build_object('coreUpdated',r.payload#>'{lastDirectoryRefresh,coreUpdated}')) else '{}'::jsonb end
 ||jsonb_build_object('latestHistorySource',r.payload#>'{history,0,source}') as payload
from transfer_private.portal_records r where r.kind='players' order by r.key;
