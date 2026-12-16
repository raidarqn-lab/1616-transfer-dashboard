// Stable values are stored on reports. Only labels change with the language.
export const sectionNames={
 general:'General / not sure',access:'Access',announcements:'Announcements',avr:'AVR Rankings',
 canyon:'Canyon Storm',desert:'Desert Storm',trains:'Trains',meteorite:'Meteorite',reports:'Reports',
 players:'Players',squads:'Squads',donations:'Alliance Donations',stars:'Alliance Stars',vs:'Alliance Duel / VS',
 hive:'Hive Planner',leadership:'Leadership',season:'Season Events',events:'Event schedule',planning:'Planning',
 penalties:'Penalties',pairings:'Win Win Pairings',dev:'Developer Tools',guidelines:'Alliance Guidelines',
 profile:'Player profile',language:'Language',images:'Screenshots',messages:'Messages',alliance:'Alliance',
 submit:'Submitting the form',status:'Application status',applicants:'Applicants',groups:'Transfer groups',
 prospects:'Prospects',analytics:'Analytics',settings:'Settings',team:'Team',downloads:'Downloads',
 backgrounds:'Backgrounds',icons:'Icons',artwork:'Artwork',fonts:'Fonts and colours',
 tracker:'Public tracker',discord:'Discord',bounties:'Bounties',stats:'Statistics',shop:'Shop Calendar'
};
export const sectionsByArea={
 hub:['access','announcements','avr','canyon','desert','trains','meteorite','reports','players','squads',
  'donations','stars','vs','hive','leadership','season','events','planning','penalties','pairings','dev','guidelines','shop'],
 transfer:['access','profile','alliance','groups','images','submit','status','messages','language'],
 frontier:['access','applicants','groups','prospects','analytics','messages','reports','settings','team'],
 passport:['access','profile','squads','stats','trains','bounties','announcements','events','guidelines','images','language'],
 art:['artwork','backgrounds','icons','fonts','downloads'],
 other:['discord','tracker','language']
};
export function sectionChoices(area,locale,translate){
 const choices=sectionsByArea[area]||[...new Set(Object.values(sectionsByArea).flat())];
 const byName=new Intl.Collator(locale,{numeric:true});
 return [...choices].sort((a,b)=>byName.compare(translate(sectionNames[a]),translate(sectionNames[b]))).concat('general');
}
