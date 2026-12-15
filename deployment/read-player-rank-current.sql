-- Private operator snapshot: only identities, context, rank values and rank
-- provenance. No full profiles, member Passports, history or login fields.
select key,revision,jsonb_build_object(
 'sourceUid',payload->'sourceUid','server',payload->'server','alliance',payload->'alliance',
 'allianceRank',payload->'allianceRank','sourceAllianceRank',payload->'sourceAllianceRank',
 'deleted',payload->'deleted','status',payload->'status','mergedInto',payload->'mergedInto',
 'fieldSources',case when jsonb_typeof(payload->'fieldSources')='object'
  then jsonb_build_object('sourceAllianceRank',payload#>'{fieldSources,sourceAllianceRank}')
  else payload->'fieldSources' end
) as payload from transfer_private.portal_records where kind='players' order by key;
