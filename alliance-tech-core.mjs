// Two permanent trees. Tiers, connection points and level caps follow
// lw_alliance_science_tab 41200. Icons are references to the S5bg catalogue.
// Columns 2, 4, 6 are the three lanes. 3 and 5 sit between them.
const catalogue=[
 [10011100,'Auto Rally',1,4,[10011200,10011300],1,null,'3c50e6f82d3950b1'],
 [10011200,'Quick Construction',2,2,[10011400],10,2.5,'23c4652007e317d2'],
 [10011300,'Great Helper',2,6,[10011400],10,null,'4eb558194593d904'],
 [10011400,'Quick Gathering',3,4,[10011500,10011600,10011700],10,4,'0870a190bf764748'],
 [10011500,'Iron Output',4,2,[10011800],10,2.5,'57e59048d67c72c9'],
 [10011600,'Food Output',4,4,[10011800,10011900],10,2.5,'ef9dd3935923e1f5'],
 [10011700,'Coin Output',4,6,[10011900],10,2.5,'ad578ce0e99be03f'],
 [10011800,'Quick Research',5,3,[10012000,10012100],10,2.5,'8cc240c46a4684ed'],
 [10011900,'Senior Scientist',5,5,[10012100,10012200],10,-0.5,'851e43471d940d3a'],
 [10012000,'Iron Protection',6,2,[10012300],10,1.25,'9771ead5752f5860'],
 [10012100,'Food Protection',6,4,[10012300,10012400],10,1.25,'b99e23bd3942b0a7'],
 [10012200,'Coin Protection',6,6,[10012400],10,1.25,'102edff22a588c93'],
 [10012300,'Quick Crafting',7,3,[10012500],10,2,'74eec53e9747d909'],
 [10012400,'Expert Blacksmith',7,5,[10012500],10,-1,'caf3a95cc1727819'],
 [10012500,'Veteran Craftsman',8,4,[],10,-0.5,'0e9511d52295b093'],
 [10021100,'Unit Load Capacity',1,4,[10021200,10021300],10,1,'e68e9aa5bdbb552a'],
 [10021200,'Quick Training',2,2,[10021400,10021500],10,0.5,'d37419470d2dfcaa'],
 [10021300,'Expert Trainer',2,6,[10021500,10021600],10,-0.5,'04c23354a0a3d071'],
 [10021400,'World Interception',3,2,[10021700],10,1,'e4de5a06ddbc517c'],
 [10021500,'Rapid Siege',3,4,[10021700],10,1,'60e24f5c114009cd'],
 [10021600,'Quick Garrison',3,6,[10021700],10,5,'deb21cecc8262c18'],
 [10021700,'Troop Movement',4,4,[10021800,10021900,10022000],10,0.5,'21b85350a0ff35ee'],
 [10021800,'Rallied HP',5,2,[10022100],10,1,'0300605ec012f013'],
 [10021900,'Rallied Attack',5,4,[10022100],10,1,'3cbb0889cc03686e'],
 [10022000,'Rallied Defense',5,6,[10022100],10,1,'2a2599c0b548e807'],
 [10022100,'Expert Nurse',6,4,[10022200,10022300,10022400],10,-0.5,'13b5c867deaa9765'],
 [10022200,'Garrison HP',7,2,[10022500],10,1,'81bcd5a59697f9b2'],
 [10022300,'Garrison Attack',7,4,[10022500],10,1,'11ce19b894cd2285'],
 [10022400,'Garrison Defense',7,6,[10022500],10,1,'db70178ba5b405f3'],
 [10022500,'Drill Ground Expansion',8,4,[],10,0.5,'ba081826a9dd345d'],
];
export const technologies=catalogue.map(([id,name,tier,lane,links,cap,bonus,art])=>({
 id,name,tier,lane,links,cap,bonus,branch:id<10020000?'Development':'War',
 icon:'https://join1616.com/S5bg/assets/flat-teal/svg/game-'+art+'--classic.svg'
}));

const valid=n=>Number.isSafeInteger(n)&&n>=0;
function validateReading(reading){
 const time=Date.parse(reading?.observedAt);
 if(!Number.isFinite(time)||!Array.isArray(reading.techs)||reading.techs.length!==technologies.length)
  throw Error('Incomplete Alliance Tech reading');
 const map=new Map(reading.techs.map(row=>[row.scienceId,row]));
 for(const {id,cap} of technologies){
  const row=map.get(id);
  if(!row||!valid(row.level)||row.level>cap||!valid(row.currentPro)||!valid(row.needPro))
   throw Error('Invalid Alliance Tech reading');
 }
 return {time,map};
}
export function readTech(data){
 if(data?.alliance!=='NvSP'||data.server!==1616||!Array.isArray(data.readings)||data.readings.length>2)
  throw Error('Invalid Alliance Tech source');
 if(!data.readings.length)return null;
 const [now,prior]=data.readings.map(validateReading);
 if(prior&&prior.time>=now.time)throw Error('Invalid reading order');
 const nodes=technologies.map(spec=>{
  const {level,currentPro:points,needPro:target}=now.map.get(spec.id);
  const max=level===spec.cap;
  const share=!max&&target>0?Math.min(1,points/target):null;
  const left=share===null?null:Math.max(0,target-points);
  const last=prior?.map.get(spec.id);
  // A level change resets the pool. Never call the difference player donations.
  const change=last&&last.level===level&&last.needPro===target&&share!==null&&points>=last.currentPro
   ?points-last.currentPro:null;
  return {...spec,level,max,points,target,share,left,change};
 });
 return {time:now.time,previous:prior?.time,nodes};
}
export function branchView(reading,branch){
 const nodes=reading.nodes.filter(n=>n.branch===branch);
 const tiers=Array.from({length:8},(_,i)=>nodes.filter(n=>n.tier===i+1));
 const complete=nodes.filter(n=>n.max).length;
 const funded=nodes.filter(n=>n.share!==null).sort((a,b)=>b.share-a.share||a.left-b.left);
 return {nodes,tiers,complete,funded};
}
