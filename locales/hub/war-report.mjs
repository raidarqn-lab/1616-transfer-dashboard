// Shared Attack, Defend, Base attack and resource labels use war-logs.mjs.
const en=['Hits','Wins','Losses','Player','Base defense','Rally attack','Rally defense','Tile attack','Tile defense','View hits','Open profile','NvSP players','Volume','Mix','Hit mix',
 'Each bar shows one player’s mix. Select a player for the breakdown.',
 'Bar length shows hits. Select a player for the breakdown.'];
const translations={pl:["Ataki","Wygrane","Porażki","Gracz","Obrona bazy","Atak rajdu","Obrona przed rajdem","Atak na pole","Obrona pola","Pokaż ataki","Profil otwarty","Gracze NvSP","Liczba","Podział","Rodzaje ataków","Każdy słupek pokazuje rodzaje ataków jednego gracza. Wybierz gracza, aby zobaczyć szczegóły.","Długość słupka odpowiada liczbie ataków. Wybierz gracza, aby zobaczyć szczegóły."],

 de:['Treffer','Siege','Niederlagen','Spieler','Basis verteidigt','Sammelangriff','Sammelangriff abgewehrt','Feld angegriffen','Feld verteidigt','Treffer ansehen','Profil öffnen','NvSP-Spieler','Anzahl','Anteile','Trefferarten',
 'Jeder Balken zeigt die Anteile je Spieler. Spieler für Details auswählen.',
 'Die Balkenlänge zeigt die Trefferzahl. Spieler für Details auswählen.'],
 fr:['Frappes','Victoires','Défaites','Joueur','Défense de base','Attaque en ralliement','Défense contre un ralliement','Attaque de tuile','Défense de tuile','Voir les frappes','Ouvrir le profil','Joueurs NvSP','Volume','Répartition','Types de frappes',
 'Chaque barre présente la répartition par joueur. Sélectionnez un joueur pour voir le détail.',
 'La longueur indique le nombre de frappes. Sélectionnez un joueur pour voir le détail.'],
 es:['Golpes','Victorias','Derrotas','Jugador','Defensa de base','Ataque conjunto','Defensa ante ataque conjunto','Ataque a casilla','Defensa de casilla','Ver golpes','Abrir perfil','Jugadores de NvSP','Cantidad','Proporción','Tipos de golpe',
 'Cada barra indica la proporción por jugador. Elige un jugador para ver los detalles.',
 'La longitud indica el número de golpes. Elige un jugador para ver los detalles.'],
 pt:['Golpes','Vitórias','Derrotas','Jogador','Defesa da base','Ataque conjunto','Defesa contra ataque conjunto','Ataque ao terreno','Defesa do terreno','Ver golpes','Abrir perfil','Jogadores da NvSP','Volume','Proporção','Tipos de golpe',
 'Cada barra mostra a proporção por jogador. Selecione um jogador para ver os detalhes.',
 'O comprimento indica a quantidade de golpes. Selecione um jogador para ver os detalhes.'],
 ar:['الضربات','الفوز','الخسارة','اللاعب','دفاع عن القاعدة','هجوم حشد','دفاع ضد حشد','هجوم على بلاطة','دفاع عن بلاطة','عرض الضربات','فتح الملف','لاعبو NvSP','العدد','النسب','أنواع الضربات',
 'يوضح كل شريط نسب الضربات للاعب واحد. اختر لاعبًا لعرض التفاصيل.',
 'يشير طول الشريط إلى عدد الضربات. اختر لاعبًا لعرض التفاصيل.'],
 vi:['Số trận','Thắng','Thua','Người chơi','Thủ căn cứ','Tấn công tập kết','Thủ trước tập kết','Đánh ô tài nguyên','Thủ ô tài nguyên','Xem trận','Mở hồ sơ','Thành viên NvSP','Số trận','Tỷ lệ','Loại trận',
 'Mỗi thanh thể hiện tỷ lệ của từng người chơi. Chọn người chơi để xem chi tiết.',
 'Độ dài thanh thể hiện số trận. Chọn người chơi để xem chi tiết.'],
 ko:['전투 수','승리','패배','플레이어','기지 방어','집결 공격','집결 방어','자원지 공격','자원지 방어','전투 보기','프로필 열기','NvSP 연맹원','횟수','비율','전투 유형',
 '막대는 플레이어별 전투 유형 비율입니다. 플레이어를 선택하면 상세 내역이 표시됩니다.',
 '막대 길이는 전투 횟수입니다. 플레이어를 선택하면 상세 내역이 표시됩니다.'],
 'zh-CN':['场次','胜利','失败','玩家','基地防守','集结攻击','集结防守','资源地攻击','资源地防守','查看战斗','打开资料','NvSP 成员','场次','占比','战斗类型',
 '每条横条显示该玩家的各类战斗占比。选择玩家查看详情。',
 '横条长度表示战斗场次。选择玩家查看详情。'],
 'zh-TW':['場次','勝利','失敗','玩家','基地防守','集結攻擊','集結防守','資源地攻擊','資源地防守','查看戰鬥','開啟資料','NvSP 成員','場次','占比','戰鬥類型',
 '每條橫條顯示該玩家的各類戰鬥占比。選擇玩家查看詳情。',
 '橫條長度表示戰鬥場次。選擇玩家查看詳情。']
};
export function reportLabels(language){
 const labels=translations[language];
 return labels?Object.fromEntries(en.map((label,i)=>[label,labels[i]])):{};
}
