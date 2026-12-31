// Night Express v1. Same local renderer on the portal and Passport. No network access.
export const posterLanguages={shared:'Shared',en:'English',ar:'العربية',fr:'Français',de:'Deutsch',es:'Español',pt:'Português',ko:'한국어',id:'Bahasa Indonesia','zh-CN':'简体中文','zh-TW':'繁體中文',vi:'Tiếng Việt',pl:'Polski'};
const copy={pl:["Pociąg z nagrodami|Czas serwera|Pociąg rotacyjny Sojuszu|Reset", "Dzień radaru|Dzień budowy|Dzień badań|Dzień bohaterów|Dzień wojsk|Pogromca wrogów|Dzień przygotowań", "Najlepszy wynik VS|Największe darowizny|Wynik w Pustynnej burzy|Rzut kośćmi|Wynik VS|Rotacja dowództwa", "Wkrótce ogłosimy|Golden Hammer · Morale i sugestie|Rotacja członków"],

shared:['Awards train|Server time|Rotation train|Reset','Radar|Building|Research|Hero|Troops|Enemy Buster|Preparation','Top VS|Top donations|Desert Storm|Dice roll|VS|Leadership Rotation','TBA|Golden Hammer · Morale & ideas|Rotation'],
en:['Awards train|Server time|Alliance rotation train|Reset','Radar Day|Building Day|Research Day|Hero Day|Troop Day|Enemy Buster|Preparation Day','Top VS score|Top donations|Desert Storm performance|Dice roll|VS performance|Leadership Rotation','To be announced|Golden Hammer · Morale and suggestions|Member rotation'],
fr:['Train des récompenses|Heure du serveur|Train de rotation|Réinitialisation','Jour du radar|Construction|Recherche|Héros|Troupes|Chasse à l’ennemi|Préparation','Meilleur score VS|Meilleurs dons|Performance en Tempête du désert|Lancer de dés|Performance VS|Rotation des responsables','À confirmer|Marteau d’or · Moral et suggestions|Rotation des membres'],
de:['Prämienzug|Serverzeit|Allianz-Rotationszug|Reset','Radartag|Bautag|Forschungstag|Heldentag|Truppentag|Feindjagd|Vorbereitung','Höchste VS-Punktzahl|Meiste Spenden|Leistung im Wüstensturm|Würfelwurf|VS-Leistung|Leitungsrotation','Noch offen|Goldener Hammer · Teamgeist und Ideen|Mitgliederrotation'],
es:['Tren de premios|Hora del servidor|Tren de rotación|Reinicio','Día del radar|Construcción|Investigación|Héroes|Tropas|Caza de enemigos|Preparación','Mejor puntuación de VS|Más donaciones|Rendimiento en Tormenta del Desierto|Tirada de dados|Rendimiento en VS|Rotación de líderes','Por anunciar|Martillo de oro · Ánimo y sugerencias|Rotación de miembros'],
pt:['Trem de prêmios|Hora do servidor|Trem de rodízio|Reinício','Dia do radar|Construção|Pesquisa|Heróis|Tropas|Caça ao inimigo|Preparação','Maior pontuação no VS|Mais doações|Desempenho na Tempestade do Deserto|Sorteio com dados|Desempenho no VS|Rodízio da liderança','A definir|Martelo de Ouro · Motivação e sugestões|Rodízio de membros'],
vi:['Tàu phần thưởng|Giờ máy chủ|Tàu luân phiên|Đặt lại','Ngày radar|Xây dựng|Nghiên cứu|Anh hùng|Quân đội|Diệt địch|Chuẩn bị','Điểm VS cao nhất|Quyên góp nhiều nhất|Thành tích Bão Sa Mạc|Tung xúc xắc|Thành tích VS|Luân phiên lãnh đạo','Chưa công bố|Búa Vàng · Khích lệ và đóng góp ý kiến|Luân phiên thành viên'],
ko:['보상 열차|서버 시간|연맹 순번 열차|초기화','레이더의 날|건설의 날|연구의 날|영웅의 날|병력의 날|적군 처치|준비의 날','VS 최고 점수|최다 기부|사막의 폭풍 활약|주사위 추첨|VS 활약|운영진 순번','추후 발표|황금 망치 · 사기 진작 및 제안|연맹원 순번'],
ar:['قطار المكافآت|توقيت الخادم|قطار تناوب التحالف|إعادة الضبط','يوم الرادار|يوم البناء|يوم البحث|يوم الأبطال|يوم القوات|سحق الأعداء|يوم الاستعداد','أعلى نقاط VS|أكثر التبرعات|الأداء في عاصفة الصحراء|رمية النرد|الأداء في VS|تناوب القيادة','يُعلن لاحقًا|المطرقة الذهبية · رفع المعنويات وتقديم الاقتراحات|تناوب الأعضاء'],
id:['Kereta penghargaan|Waktu server|Kereta giliran aliansi|Reset','Hari radar|Hari pembangunan|Hari riset|Hari pahlawan|Hari pasukan|Basmi musuh|Hari persiapan','Skor VS tertinggi|Donasi terbanyak|Prestasi di Badai Gurun|Undian dadu|Prestasi VS|Giliran pimpinan','Akan diumumkan|Palu Emas · Semangat dan saran|Giliran anggota'],
'zh-CN':['奖励列车|服务器时间|联盟轮值列车|重置','雷达日|建设日|科研日|英雄日|部队日|歼敌日|准备日','VS 最高分|捐献第一名|沙漠风暴表现|掷骰子|VS 表现|管理层轮值','待公布|金锤奖 · 鼓舞士气和建言献策|成员轮值'],
'zh-TW':['獎勵列車|伺服器時間|聯盟輪值列車|重置','雷達日|建設日|科研日|英雄日|部隊日|殲敵日|準備日','VS 最高分|捐獻第一名|沙漠風暴表現|擲骰子|VS 表現|管理層輪值','待公布|金錘獎 · 鼓舞士氣與提供建議|成員輪值']
};
const icons=['trophy','hand-coins','medal','dice-5','chart-no-axes-column','shield','shield'];

/* Lucide 1.8.0, selected icons converted to paths.
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

---

The following Lucide icons are derived from the Feather project:

airplay, alert-circle, alert-octagon, alert-triangle, aperture, arrow-down-circle, arrow-down-left, arrow-down-right, arrow-down, arrow-left-circle, arrow-left, arrow-right-circle, arrow-right, arrow-up-circle, arrow-up-left, arrow-up-right, arrow-up, at-sign, calendar, cast, check, chevron-down, chevron-left, chevron-right, chevron-up, chevrons-down, chevrons-left, chevrons-right, chevrons-up, circle, clipboard, clock, code, columns, command, compass, corner-down-left, corner-down-right, corner-left-down, corner-left-up, corner-right-down, corner-right-up, corner-up-left, corner-up-right, crosshair, database, divide-circle, divide-square, dollar-sign, download, external-link, feather, frown, hash, headphones, help-circle, info, italic, key, layout, life-buoy, link-2, link, loader, lock, log-in, log-out, maximize, meh, minimize, minimize-2, minus-circle, minus-square, minus, monitor, moon, more-horizontal, more-vertical, move, music, navigation-2, navigation, octagon, pause-circle, percent, plus-circle, plus-square, plus, power, radio, rss, search, server, share, shopping-bag, sidebar, smartphone, smile, square, table-2, tablet, target, terminal, trash-2, trash, triangle, tv, type, upload, x-circle, x-octagon, x-square, x, zoom-in, zoom-out

The MIT License (MIT) (for the icons listed above)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Reset the origin before each independent relative move.
export const glyphs={
 "radar": "M19.07 4.93A10 10 0 0 0 6.99 3.34 M4 6h.01 M2.29 9.62A10 10 0 1 0 21.31 8.35 M16.24 7.76A6 6 0 1 0 8.23 16.67 M12 18h.01 M17.99 11.66A6 6 0 0 1 15.77 16.67 M10 12a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M0 0m13.41 10.59 5.66-5.66",
 "building-2": "M10 12h4 M10 8h4 M14 21v-3a2 2 0 0 0-4 0v3 M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2 M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16",
 "flask-conical": "M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2 M6.453 15h11.094 M8.5 2h7",
 "star": "M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z",
 "users": "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M16 3.128a4 4 0 0 1 0 7.744 M22 21v-2a4 4 0 0 0-3-3.87 M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0",
 "flag": "M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528",
 "clipboard-check": "M8 2h8v4h-8Z M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2 M0 0m9 14 2 2 4-4",
 "trophy": "M10 14.66v1.626a2 2 0 0 1-.976 1.696A5 5 0 0 0 7 21.978 M14 14.66v1.626a2 2 0 0 0 .976 1.696A5 5 0 0 1 17 21.978 M18 9h1.5a1 1 0 0 0 0-5H18 M4 22h16 M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z M6 9H4.5a1 1 0 0 1 0-5H6",
 "train-front": "M8 3.1V7a4 4 0 0 0 8 0V3.1 M0 0m9 15-1-1 M0 0m15 15 1-1 M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z M0 0m8 19-2 3 M0 0m16 19 2 3",
 "hammer": "m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9 M0 0m18 15 4-4 M0 0m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5",
 "repeat-2": "m2 9 3-3 3 3 M13 18H7a2 2 0 0 1-2-2V6 M0 0m22 15-3 3-3-3 M11 6h6a2 2 0 0 1 2 2v10",
 "hand-coins": "M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17 M0 0m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9 M0 0m2 16 6 6 M13.1 9a2.9 2.9 0 1 0 5.8 0a2.9 2.9 0 1 0 -5.8 0 M3 5a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
 "medal": "M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15 M11 12 5.12 2.2 M0 0m13 12 5.88-9.8 M8 7h8 M7 17a5 5 0 1 0 10 0a5 5 0 1 0 -10 0 M12 18v-2h-.5",
 "dice-5": "M3 3h18v18h-18Z M16 8h.01 M8 8h.01 M8 16h.01 M16 16h.01 M12 12h.01",
 "chart-no-axes-column": "M5 21v-6 M12 21V3 M19 21V9",
 "shield": "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
 "orbit": "M20.341 6.484A10 10 0 0 1 10.266 21.85 M3.659 17.516A10 10 0 0 1 13.74 2.152 M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0 M17 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0 M3 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"
};
export const gameIcons=['radar','building-2','flask-conical','star','users','flag','clipboard-check'];
// Common reasons are translated locally. Preserve unfamiliar custom copy from leadership.
const extra={pl:"Meteoryt|Runda|Wynik w Burzy w kanionie|Darowizny Sojuszu|VS w tygodniu oszczędzania|Alliance Standout|Pociągi w tym tygodniu|Pobierz PNG|Nie opublikowano jeszcze rozkładu|Spróbuj ponownie|Ostatni pociąg z nagrodami",

 en:'Meteorite|Round|Canyon Storm performance|Alliance donations|Save Week VS|Alliance Standout|Weekly trains|Download PNG|No published trains yet|Try again|Last Awards train',
 fr:'Météorite|Manche|Performance en Tempête du canyon|Dons à l’alliance|VS en semaine d’économie|Membre à l’honneur|Trains de la semaine|Télécharger le PNG|Aucun train publié|Réessayer|Dernier train de récompenses',
 es:'Meteorito|Ronda|Rendimiento en Tormenta del Cañón|Donaciones de alianza|VS en semana de ahorro|Miembro destacado|Trenes de la semana|Descargar PNG|Aún no hay trenes publicados|Reintentar|Último tren de premios',
 pt:'Meteorito|Rodada|Desempenho na Tempestade do Cânion|Doações da aliança|VS na semana de economia|Destaque da aliança|Trens da semana|Baixar PNG|Nenhum trem publicado|Tentar novamente|Último trem de prêmios',
 de:'Meteorit|Runde|Leistung im Canyon-Sturm|Allianzspenden|VS-Sparwoche|Allianz-Auszeichnung|Wochenfahrplan|PNG herunterladen|Noch keine Züge veröffentlicht|Erneut versuchen|Letzter Prämienzug',
 vi:'Thiên thạch|Vòng|Thành tích Bão Hẻm Núi|Quyên góp liên minh|Tuần tiết kiệm VS|Thành viên nổi bật|Lịch tàu tuần|Tải PNG|Chưa có lịch tàu|Thử lại|Chuyến tàu thưởng gần nhất',
 ko:'운석|라운드|협곡의 폭풍 활약|연맹 기부|VS 절약 주간|연맹 우수 멤버|주간 열차|PNG 다운로드|공개된 열차가 없습니다|다시 시도|최근 보상 열차',
 ar:'النيزك|الجولة|الأداء في عاصفة الوادي|تبرعات التحالف|أسبوع التوفير VS|عضو متميز|قطارات الأسبوع|تنزيل PNG|لا توجد قطارات منشورة|إعادة المحاولة|آخر قطار مكافآت',
 id:'Meteorit|Ronde|Prestasi di Badai Ngarai|Donasi aliansi|Pekan hemat VS|Anggota unggulan|Kereta mingguan|Unduh PNG|Belum ada jadwal kereta|Coba lagi|Kereta penghargaan terakhir',
 'zh-CN':'陨石|轮次|峡谷风暴表现|联盟捐献|VS 储备周|联盟之星|每周列车|下载 PNG|暂无已发布的列车|重试|上次奖励列车',
 'zh-TW':'隕石|輪次|峽谷風暴表現|聯盟捐獻|VS 儲備週|聯盟之星|每週列車|下載 PNG|暫無已發布的列車|重試|上次獎勵列車'
};
export const posterLabels=lang=>(extra[lang]||extra.en).split('|');
export function posterRange(week,lang){
 const start=new Date(week+'T00:00Z'),end=new Date(+start+6*86400000);
 const df=new Intl.DateTimeFormat(lang==='shared'?'en':lang,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 return df.formatRange?df.formatRange(start,end):df.format(start)+' – '+df.format(end);
}
const clean=value=>String(value||'').replace(/\s+/gu,' ').trim();
const defaultAwards=['Top VS Score','Top Donations','Alliance Standout','Dice Roll','Alliance Standout','Leadership Rotation','Leadership Rotation'];
export const leadershipLabel=lang=>(copy[lang]||copy.en)[2].split('|')[5];
// Project only the published departure order, never staff notes or roster data.
export function departureMap(rows){
 const positions=Array.from({length:14},(_,i)=>i);
 for(const row of rows){
  if(row.departureIndex!=null&&row.trainType!=='purchased')positions[row.day*2+(row.slot??1)-1]=row.departureIndex;
 }
 return positions.some((n,i)=>n!==i)?{departures:positions}:{};
}
export function validDepartureOrder(order){
 return Array.isArray(order)&&order.length===14&&new Set(order).size===14&&
  order.every(n=>Number.isInteger(n)&&n>=0&&n<14);
}
export function posterText(promo){
 const code=Object.hasOwn(copy,promo.language)?promo.language:'en',lang=code==='shared'?'en':code;
 const [head,games,why,labels]=copy[code].map(s=>s.split('|')),ui=posterLabels(lang);
 const dayName=new Intl.DateTimeFormat(lang,{weekday:code==='shared'?'short':'long',timeZone:'UTC'});
 const award=(day,i)=>{
  const reason=clean(day.awardsReason),title=clean(day.awardsTitle),first=reason.split(' · ')[0];
  if(title&&title!==defaultAwards[i]&&!(i>=5&&/^R4 rotation$/i.test(title))&&title!=='Save Week VS')return [title,reason!==title?reason:''].filter(Boolean).join(' · ');
  if(!day.awards)return i===3?why[3]:'';
  if(first==='Meteorite')return reason.replace('Meteorite',ui[0]).replace('Round',ui[1]);
  if(first==='Last Awards train')return reason.replace(first,ui[10]);
  const matched=first.match(/^([\d,]+) (VS|donation) points$/);
  const saving=title==='Save Week VS'||first.startsWith('Save Week');
  const score=matched?.[1]||reason.match(/([\d,]+) VS points/)?.[1];
  if(matched||saving){
   const caption=saving?ui[4]:matched[2]==='VS'?(i===0?why[0]:why[4]):i===1?why[1]:ui[3];
   return score?caption+' · '+Number(score.replaceAll(',','')).toLocaleString(lang):caption;
  }
  if(['Star of Desert Storm','Desert Storm performance','Desert Storm','DS'].includes(first))return why[2];
  if(['Alliance Champion','VS performance','VS'].includes(first))return why[4];
  if(['Alliance Sponsor','Alliance donations'].includes(first))return ui[3];
  if(['Canyon Storm performance','CS'].includes(first))return ui[2];
  if(!reason||reason===title||/^R4 (conductor )?rotation[.]?$/i.test(reason)||reason==='Leadership Rotation')return [2,4].includes(i)?ui[5]:why[Math.min(i,5)];
  return reason;
 };
 const original={lang,head,range:posterRange(promo.week,lang),rows:promo.days.map((day,i)=>{
  const d=new Date(day.date+'T00:00Z'),reason=clean(day.rotationReason);
  const hammer=labels[1].split(' · ')[0];
  const rotation=i===0?(!reason||['Selected by leadership.','Golden Hammer Award'].includes(reason)?hammer:
    /^morale and suggestions\.?$/i.test(reason)?labels[1]:hammer+' · '+reason):
    (!reason||['Alliance member rotation.','Regular member rotation turn.','Alliance Rotation'].includes(reason)?labels[2]:reason);
  const detail=award(day,i);
  return [
   [day.awards||labels[0],detail,detail.startsWith(ui[0])?'orbit':icons[i]],
   [dayName.format(d)+' · '+d.getUTCDate(),games[i],gameIcons[i]],
   [day.rotation||labels[0],day.rotation?rotation:i===0?hammer:'',i===0?'hammer':'repeat-2']
  ];
 })};
 // Localize recognition against the original row before moving it. The game
 // day in the middle column always stays on its calendar date.
 const order=promo.departures;
 if(!validDepartureOrder(order))return original;
 const rows=original.rows.map(row=>row.slice());
 const mixed=order.some((n,i)=>n%2!==i%2);
 order.forEach((dest,src)=>{
  const column=src%2*2;
  const cell=original.rows[Math.floor(src/2)][column];
  rows[Math.floor(dest/2)][dest%2*2]=[...cell,head[column]];
 });
 return {...original,rows,mixed};
}
export const trainCaption=(cell,mixed)=>mixed?[cell[3],cell[1]].filter(Boolean).join(' · '):cell[1];

// Member endpoint contains only published weeks. Project the public fields explicitly.
export function memberPoster(week,rows,language){
 return {week,language,...departureMap(rows),days:Array.from({length:7},(_,day)=>{
  const result={date:new Date(Date.parse(week+'T00:00Z')+day*86400000).toISOString().slice(0,10)};
  for(const [index,key] of ['awards','rotation'].entries()){
   const row=rows.find(r=>r.day===day&&Number(r.slot??1)===index+1);
   if(!row?.playerKey||row.trainType==='purchased')continue;
   result[key]=row.currentName||row.name||null;
   result[key+'Title']=row.award;
   result[key+'Reason']=row.reason;
  }
  return result;
 })};
}
const colors=['#ffda87','#a7dfda','#83e4d4'];
const family='"Avenir Next","Source Sans 3",system-ui,"Noto Sans Arabic","Noto Sans KR",sans-serif';
function lines(ctx,text,width){
 const out=[];let line='';
 for(const word of clean(text).split(' ')){
  if(ctx.measureText(line+' '+word).width<=width){line=line?line+' '+word:word;continue;}
  if(line)out.push(line);
  line='';
  if(ctx.measureText(word).width<=width){line=word;continue;}
  const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter().segment(word),g=>g.segment):Array.from(word);
  for(const ch of chars){
   if(line&&ctx.measureText(line+ch).width>width){out.push(line);line='';}
   line+=ch;
  }
 }
 if(line)out.push(line);
 return out;
}
export function renderNightExpress(promo,createCanvas=()=>document.createElement('canvas')){
 const canvas=createCanvas(),ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Image export is unavailable in this browser.');
 const {head,rows,lang,range,mixed}=posterText(promo);
 if(mixed){
  for(const row of rows)for(const i of [0,2])row[i][1]=trainCaption(row[i],true);
  head[0]=head[2]='';
 }
 const width=1680,mid=434,edge=(width-mid)/2;
 const anchors=[edge-38,width/2,width-edge+38],align=['right','center','left'];
 function block(value,col,size,weight,color,symbol){
  const font=weight+' '+size+'px '+family;
  ctx.font=font;
  const parts=lines(ctx,value,(col===1?mid-46:edge-76)-(symbol?42:0));
  return {parts,col,font,color,symbol,height:parts.length*Math.ceil(size*1.32),step:Math.ceil(size*1.32)};
 }
 const grid=[[
  [block(head[0],0,29,700,colors[0],mixed?null:'trophy'),block('00:00',0,65,800,colors[0])],
  [block(head[1],1,29,700,'#fff8ec'),block(head[3]+' · 00:00',1,26,500,'#bcdbed')],
  [block(head[2],2,29,700,colors[2],mixed?null:'train-front'),block('06:00',2,65,800,colors[2])]
 ],...rows.map(row=>row.map(([name,reason,symbol],col)=>[
  block(name,col,col===1?31:37,700,'#fff9ea'),block(reason,col,28,500,col===1?'#afe6e0':'#c5d8e2',symbol)
 ]))];
 const heights=grid.map(row=>Math.max(...row.map(([a,b])=>a.height+b.height))+36);
 canvas.width=width;canvas.height=100+heights.reduce((a,b)=>a+b,0);
 ctx.fillStyle='#071b2a';ctx.fillRect(0,0,width,canvas.height);
 function write(text,x,y,font,color,alignment){
  ctx.font=font;ctx.fillStyle=color;ctx.textAlign=alignment;ctx.textBaseline='middle';
  ctx.direction=/^[^a-zA-Z\u0590-\u08ff]*[\u0590-\u08ff]/.test(text)?'rtl':'ltr';
  ctx.fillText(text,x,y);
 }
 write('✦',39,52,'700 38px '+family,colors[0],'left');
 write('N O V A   S A P P H I R E',96,52,'800 26px '+family,'#fff9ea','left');
 write(range,width-40,52,'700 30px '+family,colors[1],'right');
 canvas.setAttribute('role','img');canvas.setAttribute('lang',lang);
 canvas.setAttribute('aria-label',[range,head[0]+' 00:00',head[2]+' 06:00',head[1],...rows.flatMap(row=>row.flatMap(c=>c.slice(0,2)))].join(' · '));
 let y=100;
 grid.forEach((row,i)=>{
  const h=heights[i];
  ctx.fillStyle=i?'#091f30':'#15394e';ctx.fillRect(0,y,width,h);
  ctx.fillStyle='#113043';ctx.fillRect(edge,y,mid,h);
  ctx.fillStyle='#35546a';ctx.fillRect(0,y+h-2,width,2);
  for(const x of [edge,width-edge]){
   ctx.fillRect(x-1,y,2,h);ctx.beginPath();ctx.arc(x,y+h/2,7,0,Math.PI*2);
   ctx.fillStyle=x===edge?colors[0]:colors[2];ctx.fill();ctx.fillStyle='#35546a';
  }
  row.forEach(([primary,secondary],col)=>{
   let top=y+(h-primary.height-secondary.height)/2;
   for(const b of [primary,secondary]){
    const shift=b.symbol?[ -42,20,42 ][col]:0;
    for(const [n,line] of b.parts.entries()){
     const cy=top+b.step/2;
     write(line,anchors[col]+shift,cy,b.font,b.color,align[col]);
     if(n===0&&b.symbol){
      const x=col===0?anchors[col]-16:col===2?anchors[col]+16:anchors[col]-ctx.measureText(line).width/2-6;
      ctx.save();ctx.translate(x-15,cy-15);ctx.scale(1.25,1.25);
      ctx.lineWidth=2;ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=colors[col];ctx.stroke(new Path2D(glyphs[b.symbol]));ctx.restore();
     }
     top+=b.step;
    }
   }
  });
  y+=h;
 });
 return canvas;
}
