-- Display-only flag controls. Never change stored player data or authorization.
begin;
create or replace function nova_evidence_private.profile_flag_display(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $flag$
declare code text; catalog constant jsonb:='{"AF":{"label":"Afghanistan","sort":0},"AX":{"label":"Aland Islands","sort":1},"AL":{"label":"Albania","sort":2},"DZ":{"label":"Algeria","sort":3},"AS":{"label":"American Samoa","sort":4},"AD":{"label":"Andorra","sort":5},"AO":{"label":"Angola","sort":6},"AI":{"label":"Anguilla","sort":7},"AQ":{"label":"Antarctica","sort":8},"AG":{"label":"Antigua and Barbuda","sort":9},"AR":{"label":"Argentina","sort":10},"AM":{"label":"Armenia","sort":11},"AW":{"label":"Aruba","sort":12},"AU":{"label":"Australia","sort":13},"AT":{"label":"Austria","sort":14},"AZ":{"label":"Azerbaijan","sort":15},"BS":{"label":"Bahamas","sort":16},"BH":{"label":"Bahrain","sort":17},"BD":{"label":"Bangladesh","sort":18},"BB":{"label":"Barbados","sort":19},"BY":{"label":"Belarus","sort":20},"BE":{"label":"Belgium","sort":21},"BZ":{"label":"Belize","sort":22},"BJ":{"label":"Benin","sort":23},"BM":{"label":"Bermuda","sort":24},"BT":{"label":"Bhutan","sort":25},"BO":{"label":"Bolivia","sort":26},"BQ":{"label":"Bonaire, Sint Eustatius and Saba","sort":27},"BA":{"label":"Bosnia and Herzegovina","sort":28},"BW":{"label":"Botswana","sort":29},"BV":{"label":"Bouvet Island","sort":30},"BR":{"label":"Brazil","sort":31},"IO":{"label":"British Indian Ocean Territory","sort":32},"BN":{"label":"Brunei Darussalam","sort":33},"BG":{"label":"Bulgaria","sort":34},"BF":{"label":"Burkina Faso","sort":35},"BI":{"label":"Burundi","sort":36},"CV":{"label":"Cabo Verde","sort":37},"KH":{"label":"Cambodia","sort":38},"CM":{"label":"Cameroon","sort":39},"CA":{"label":"Canada","sort":40},"KY":{"label":"Cayman Islands","sort":41},"CF":{"label":"Central African Republic","sort":42},"TD":{"label":"Chad","sort":43},"CL":{"label":"Chile","sort":44},"CN":{"label":"China","sort":45},"CX":{"label":"Christmas Island","sort":46},"CC":{"label":"Cocos (Keeling) Islands","sort":47},"CO":{"label":"Colombia","sort":48},"KM":{"label":"Comoros","sort":49},"CK":{"label":"Cook Islands","sort":50},"CR":{"label":"Costa Rica","sort":51},"CI":{"label":"Côte d''Ivoire","sort":52},"HR":{"label":"Croatia","sort":53},"CU":{"label":"Cuba","sort":54},"CW":{"label":"Curaçao","sort":55},"CY":{"label":"Cyprus","sort":56},"CZ":{"label":"Czechia","sort":57},"CD":{"label":"Democratic Republic of the Congo","sort":58},"DK":{"label":"Denmark","sort":59},"DJ":{"label":"Djibouti","sort":60},"DM":{"label":"Dominica","sort":61},"DO":{"label":"Dominican Republic","sort":62},"EC":{"label":"Ecuador","sort":63},"EG":{"label":"Egypt","sort":64},"SV":{"label":"El Salvador","sort":65},"GB-ENG":{"label":"England","sort":66},"GQ":{"label":"Equatorial Guinea","sort":67},"ER":{"label":"Eritrea","sort":68},"EE":{"label":"Estonia","sort":69},"SZ":{"label":"Eswatini","sort":70},"ET":{"label":"Ethiopia","sort":71},"EU":{"label":"European Union","sort":72},"FK":{"label":"Falkland Islands","sort":73},"FO":{"label":"Faroe Islands","sort":74},"FM":{"label":"Federated States of Micronesia","sort":75},"FJ":{"label":"Fiji","sort":76},"FI":{"label":"Finland","sort":77},"FR":{"label":"France","sort":78},"GF":{"label":"French Guiana","sort":79},"PF":{"label":"French Polynesia","sort":80},"TF":{"label":"French Southern Territories","sort":81},"GA":{"label":"Gabon","sort":82},"GM":{"label":"Gambia","sort":83},"GE":{"label":"Georgia","sort":84},"DE":{"label":"Germany","sort":85},"GH":{"label":"Ghana","sort":86},"GI":{"label":"Gibraltar","sort":87},"GR":{"label":"Greece","sort":88},"GL":{"label":"Greenland","sort":89},"GD":{"label":"Grenada","sort":90},"GP":{"label":"Guadeloupe","sort":91},"GU":{"label":"Guam","sort":92},"GT":{"label":"Guatemala","sort":93},"GG":{"label":"Guernsey","sort":94},"GN":{"label":"Guinea","sort":95},"GW":{"label":"Guinea-Bissau","sort":96},"GY":{"label":"Guyana","sort":97},"HT":{"label":"Haiti","sort":98},"HM":{"label":"Heard Island and McDonald Islands","sort":99},"VA":{"label":"Holy See","sort":100},"HN":{"label":"Honduras","sort":101},"HK":{"label":"Hong Kong","sort":102},"HU":{"label":"Hungary","sort":103},"IS":{"label":"Iceland","sort":104},"IN":{"label":"India","sort":105},"ID":{"label":"Indonesia","sort":106},"IR":{"label":"Iran","sort":107},"IQ":{"label":"Iraq","sort":108},"IE":{"label":"Ireland","sort":109},"IM":{"label":"Isle of Man","sort":110},"IL":{"label":"Israel","sort":111},"IT":{"label":"Italy","sort":112},"JM":{"label":"Jamaica","sort":113},"JP":{"label":"Japan","sort":114},"JE":{"label":"Jersey","sort":115},"JO":{"label":"Jordan","sort":116},"KZ":{"label":"Kazakhstan","sort":117},"KE":{"label":"Kenya","sort":118},"KI":{"label":"Kiribati","sort":119},"XK":{"label":"Kosovo","sort":120},"KW":{"label":"Kuwait","sort":121},"KG":{"label":"Kyrgyzstan","sort":122},"LA":{"label":"Laos","sort":123},"LV":{"label":"Latvia","sort":124},"LB":{"label":"Lebanon","sort":125},"LS":{"label":"Lesotho","sort":126},"LR":{"label":"Liberia","sort":127},"LY":{"label":"Libya","sort":128},"LI":{"label":"Liechtenstein","sort":129},"LT":{"label":"Lithuania","sort":130},"LU":{"label":"Luxembourg","sort":131},"MO":{"label":"Macau","sort":132},"MG":{"label":"Madagascar","sort":133},"MW":{"label":"Malawi","sort":134},"MY":{"label":"Malaysia","sort":135},"MV":{"label":"Maldives","sort":136},"ML":{"label":"Mali","sort":137},"MT":{"label":"Malta","sort":138},"MH":{"label":"Marshall Islands","sort":139},"MQ":{"label":"Martinique","sort":140},"MR":{"label":"Mauritania","sort":141},"MU":{"label":"Mauritius","sort":142},"YT":{"label":"Mayotte","sort":143},"MX":{"label":"Mexico","sort":144},"MD":{"label":"Moldova","sort":145},"MC":{"label":"Monaco","sort":146},"MN":{"label":"Mongolia","sort":147},"ME":{"label":"Montenegro","sort":148},"MS":{"label":"Montserrat","sort":149},"MA":{"label":"Morocco","sort":150},"MZ":{"label":"Mozambique","sort":151},"MM":{"label":"Myanmar","sort":152},"NA":{"label":"Namibia","sort":153},"NR":{"label":"Nauru","sort":154},"NP":{"label":"Nepal","sort":155},"NL":{"label":"Netherlands","sort":156},"NC":{"label":"New Caledonia","sort":157},"NZ":{"label":"New Zealand","sort":158},"NI":{"label":"Nicaragua","sort":159},"NE":{"label":"Niger","sort":160},"NG":{"label":"Nigeria","sort":161},"NU":{"label":"Niue","sort":162},"NF":{"label":"Norfolk Island","sort":163},"KP":{"label":"North Korea","sort":164},"MK":{"label":"North Macedonia","sort":165},"MP":{"label":"Northern Mariana Islands","sort":166},"NO":{"label":"Norway","sort":167},"OM":{"label":"Oman","sort":168},"PK":{"label":"Pakistan","sort":169},"PW":{"label":"Palau","sort":170},"PA":{"label":"Panama","sort":171},"PG":{"label":"Papua New Guinea","sort":172},"PY":{"label":"Paraguay","sort":173},"PE":{"label":"Peru","sort":174},"PH":{"label":"Philippines","sort":175},"PN":{"label":"Pitcairn","sort":176},"PL":{"label":"Poland","sort":177},"PT":{"label":"Portugal","sort":178},"PR":{"label":"Puerto Rico","sort":179},"QA":{"label":"Qatar","sort":180},"CG":{"label":"Republic of the Congo","sort":181},"RE":{"label":"Réunion","sort":182},"RO":{"label":"Romania","sort":183},"RU":{"label":"Russia","sort":184},"RW":{"label":"Rwanda","sort":185},"BL":{"label":"Saint Barthélemy","sort":186},"SH":{"label":"Saint Helena, Ascension and Tristan da Cunha","sort":187},"KN":{"label":"Saint Kitts and Nevis","sort":188},"LC":{"label":"Saint Lucia","sort":189},"MF":{"label":"Saint Martin","sort":190},"PM":{"label":"Saint Pierre and Miquelon","sort":191},"VC":{"label":"Saint Vincent and the Grenadines","sort":192},"WS":{"label":"Samoa","sort":193},"SM":{"label":"San Marino","sort":194},"ST":{"label":"Sao Tome and Principe","sort":195},"SA":{"label":"Saudi Arabia","sort":196},"GB-SCT":{"label":"Scotland","sort":197},"SN":{"label":"Senegal","sort":198},"RS":{"label":"Serbia","sort":199},"SC":{"label":"Seychelles","sort":200},"SL":{"label":"Sierra Leone","sort":201},"SG":{"label":"Singapore","sort":202},"SX":{"label":"Sint Maarten","sort":203},"SK":{"label":"Slovakia","sort":204},"SI":{"label":"Slovenia","sort":205},"SB":{"label":"Solomon Islands","sort":206},"SO":{"label":"Somalia","sort":207},"ZA":{"label":"South Africa","sort":208},"GS":{"label":"South Georgia and the South Sandwich Islands","sort":209},"KR":{"label":"South Korea","sort":210},"SS":{"label":"South Sudan","sort":211},"ES":{"label":"Spain","sort":212},"LK":{"label":"Sri Lanka","sort":213},"PS":{"label":"State of Palestine","sort":214},"SD":{"label":"Sudan","sort":215},"SR":{"label":"Suriname","sort":216},"SJ":{"label":"Svalbard and Jan Mayen","sort":217},"SE":{"label":"Sweden","sort":218},"CH":{"label":"Switzerland","sort":219},"SY":{"label":"Syria","sort":220},"TW":{"label":"Taiwan","sort":221},"TJ":{"label":"Tajikistan","sort":222},"TZ":{"label":"Tanzania","sort":223},"TH":{"label":"Thailand","sort":224},"TL":{"label":"Timor-Leste","sort":225},"TG":{"label":"Togo","sort":226},"TK":{"label":"Tokelau","sort":227},"TO":{"label":"Tonga","sort":228},"TT":{"label":"Trinidad and Tobago","sort":229},"TN":{"label":"Tunisia","sort":230},"TR":{"label":"Türkiye","sort":231},"TM":{"label":"Turkmenistan","sort":232},"TC":{"label":"Turks and Caicos Islands","sort":233},"TV":{"label":"Tuvalu","sort":234},"UG":{"label":"Uganda","sort":235},"UA":{"label":"Ukraine","sort":236},"AE":{"label":"United Arab Emirates","sort":237},"GB":{"label":"United Kingdom","sort":238},"UM":{"label":"United States Minor Outlying Islands","sort":239},"US":{"label":"United States of America","sort":240},"UY":{"label":"Uruguay","sort":241},"UZ":{"label":"Uzbekistan","sort":242},"VU":{"label":"Vanuatu","sort":243},"VE":{"label":"Venezuela","sort":244},"VN":{"label":"Vietnam","sort":245},"VG":{"label":"Virgin Islands (British)","sort":246},"VI":{"label":"Virgin Islands (U.S.)","sort":247},"GB-WLS":{"label":"Wales","sort":248},"WF":{"label":"Wallis and Futuna","sort":249},"EH":{"label":"Western Sahara","sort":250},"YE":{"label":"Yemen","sort":251},"ZM":{"label":"Zambia","sort":252},"ZW":{"label":"Zimbabwe","sort":253}}'::jsonb;
begin
 if jsonb_typeof(value) is distinct from 'string' or length(value#>>'{}')>32 then return null;end if;
 -- Match JavaScript String.trim used by the browser's profileFlagInfo.
 code:=upper(btrim(value#>>'{}',E' \t\n\r\f'||chr(11)||chr(160)||chr(5760)||chr(8192)||chr(8193)||chr(8194)||chr(8195)||chr(8196)||chr(8197)||chr(8198)||chr(8199)||chr(8200)||chr(8201)||chr(8202)||chr(8232)||chr(8233)||chr(8239)||chr(8287)||chr(12288)||chr(65279)));
 code:=case code when 'UK' then 'GB' when 'ENG' then 'GB-ENG' when 'SCO' then 'GB-SCT' when 'WAL' then 'GB-WLS' else code end;
 if not(catalog ? code) then return null;end if;
 return (catalog->code)||jsonb_build_object('code',code);
end $flag$;
revoke all on function nova_evidence_private.profile_flag_display(jsonb) from public,anon,authenticated;

do $migration$
declare definition text; marker text:='profile_flag_filter_v1';
 fields text:='''name'',''allianceRank'',''alliance'',''server'',''power'',''kills'',''profession'',''hardSave'',''anticipatedExit''';
 needle text:='a:=nullif(data->>field,'''');b:=coalesce(node->>''value'','''');';
begin
 definition:=pg_get_functiondef('nova_evidence_private.directory_filter_match(jsonb,jsonb,integer)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if (length(definition)-length(replace(definition,fields,'')))/length(fields)<>1
  or (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Directory filter changed; review profile flag controls';
 end if;
 definition:=replace(definition,fields,fields||',''profileFlag''');
 definition:=replace(definition,needle,$filter$
 -- profile_flag_filter_v1: unknown/custom source values share the blank display.
 if field='profileFlag' then
  if op not in ('eq','ne','empty','notempty') then raise exception 'Invalid profile flag filter';end if;
  a:=nova_evidence_private.profile_flag_display(data->'profileFlag')->>'code';
  if op='empty' then return a is null;elsif op='notempty' then return a is not null;end if;
  b:=nova_evidence_private.profile_flag_display(node->'value')->>'code';
  if b is null then raise exception 'Invalid profile flag filter';end if;
  return a is not null and case op when 'eq' then a=b when 'ne' then a<>b else false end;
 end if;
 a:=nullif(data->>field,'');b:=coalesce(node->>'value','');
 $filter$);
 execute definition;
end $migration$;

do $migration$
declare definition text; marker text:='profile_flag_sort_v1';
 needle text:='select * from matched order by case when args->>''sort''=''server'' then payload->>''server'' when args->>''sort''=''alliance'' then payload->>''alliance'' end,lower(payload->>''name''),key limit page_size offset page_number*page_size';
 validation text:='filter_node:=coalesce(args->''filter'',''{"mode":"all","children":[]}''::jsonb);';
begin
 definition:=pg_get_functiondef('nova_evidence_private.nova_matching_store_before_bonus(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if position('if not nova_evidence_private.hub_reviewer(lower(args->>''staffEmail''))' in definition)=0
  or (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1
  or (length(definition)-length(replace(definition,validation,'')))/length(validation)<>1 then
  raise exception 'Directory query changed; review profile flag controls';
 end if;
 definition:=replace(definition,validation,$validation$
 if args->>'sort'='profileFlag' and coalesce(args->>'direction','asc') not in ('asc','desc') then raise exception 'Invalid profile flag sort';end if;
 filter_node:=coalesce(args->'filter','{"mode":"all","children":[]}'::jsonb);
 $validation$);
 definition:=replace(definition,needle,$sort$
 -- profile_flag_sort_v1: shared English label order, with blanks last in both directions.
 select * from matched order by
  case when args->>'sort'='profileFlag' then nova_evidence_private.profile_flag_display(payload->'profileFlag') is null end,
  case when args->>'sort'='profileFlag' and coalesce(args->>'direction','asc')='asc' then (nova_evidence_private.profile_flag_display(payload->'profileFlag')->>'sort')::integer end asc,
  case when args->>'sort'='profileFlag' and args->>'direction'='desc' then (nova_evidence_private.profile_flag_display(payload->'profileFlag')->>'sort')::integer end desc,
  case when args->>'sort'='server' then payload->>'server' when args->>'sort'='alliance' then payload->>'alliance' end,lower(payload->>'name'),key limit page_size offset page_number*page_size
 $sort$);
 execute definition;
end $migration$;

do $migration$
declare definition text; marker text:='roster_profile_flag_response_v1'; needle text:='return result;';
begin
 definition:=pg_get_functiondef('public.nova_matching_store(text,jsonb)'::regprocedure);
 if position(marker in definition)>0 then return;end if;
 if position('directory_profile_flag_response_v1' in definition)=0
  or (length(definition)-length(replace(definition,needle,'')))/length(needle)<>1 then
  raise exception 'Matching response dispatcher changed; review roster profile flags';
 end if;
 definition:=replace(definition,needle,$response$
 -- roster_profile_flag_response_v1: enrich only exact keys already returned by
 -- the authorized reader, after optional batching. Includes current/VS rosters.
 if action='player-search' and jsonb_typeof(result)='array' then
  select coalesce(jsonb_agg(
   case when jsonb_typeof(roster_row.item)='object'
     and jsonb_typeof(roster_row.item->'key')='string'
     and not(roster_row.item ? 'error') and roster_row.item->>'ok' is distinct from 'false'
    then roster_row.item || jsonb_build_object('profileFlag',
     case when jsonb_typeof(stored_player.payload->'profileFlag')='string'
      then stored_player.payload->'profileFlag' else 'null'::jsonb end)
    else roster_row.item end order by roster_row.ordinal),'[]'::jsonb) into result
  from jsonb_array_elements(result) with ordinality as roster_row(item,ordinal)
  left join transfer_private.portal_records stored_player
   on stored_player.kind='players' and stored_player.key=roster_row.item->>'key';
 end if;
 return result;
 $response$);
 execute definition;
end $migration$;
commit;
