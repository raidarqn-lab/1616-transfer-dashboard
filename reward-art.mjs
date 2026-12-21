// Original ink and foil artwork. Presentation inherits the current Hub palette.
export function insignia(category){
 const holder=document.createElement('span');
 holder.className='rc-art';holder.setAttribute('aria-hidden','true');
 function burst(x,y,r){
  const rays=Array.from({length:16},(_,i)=>{
   const angle=i*22.5,tip=i%2?r*.75:r;
   return '<g transform="rotate('+angle+')"><path d="M0 -8 Q-2 -18 0 -'+tip+'"/><circle cy="-'+(tip+5)+'" r="1.6" fill="currentColor" stroke="none"/></g>';
  });
  return '<g transform="translate('+x+' '+y+')" fill="none" stroke="currentColor" stroke-width="1.5">'+rays.join('')+'</g>';
 }
 const ribbon='<path class="rc-foil" d="M67 54C26 60 24 24 47 31Q60 33 67 54ZM69 54Q76 24 93 26C112 30 109 54 69 54Z"/>'+
  '<path class="rc-ink" d="M62 51Q39 49 42 39Q53 36 62 51M74 50Q85 32 96 35Q94 46 74 50"/>';
 const gift='<g transform="translate(48 -1) rotate(-8 65 75)" stroke="currentColor" stroke-width="2" stroke-linejoin="round">'+ribbon+
  '<path class="rc-paper" d="M25 65L69 58L110 65V108L66 118L25 106Z"/>'+
  '<path class="rc-ink" d="M66 75L110 65V108L66 118Z"/>'+
  '<path class="rc-foil" d="M39 68L49 70V112L39 110ZM85 68L95 67V111L85 114Z"/>'+
  '<path class="rc-paper" d="M19 57L69 49L116 56V70L66 82L19 70Z"/>'+
  '<path fill="none" d="M19 57L66 68L116 56M66 68V82M24 66L60 75M72 75L112 66"/>'+
  '<path class="rc-foil" d="M59 51L72 49L99 60V74L86 77V64ZM78 51L67 49L34 60V74L47 77V64Z"/>'+
  '<path class="rc-foil" d="M68 71L79 84L68 98L56 84Z"/><path class="rc-ink" d="M68 78L72 84L68 90L63 84Z"/>'+
  '<path d="M28 97L34 103M28 92L35 99M54 109L61 105M54 104L60 101" stroke-width="1"/></g>';
 const rocket='<g transform="rotate(34 111 71)" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round">'+
  '<path d="M111 91V138M104 96L95 121M118 94L123 112" fill="none"/><path class="rc-paper" d="M92 38H130V92H92Z"/>'+
  '<path class="rc-foil" d="M82 42L111 7L140 42ZM92 65L130 44V57L92 78ZM92 84L130 63V75L101 92H92Z"/>'+
  '<path d="M111 8L125 42M101 31L107 22M96 89H128" fill="none"/></g>';
 const party='<g transform="translate(46 7)" stroke="currentColor" stroke-width="2" stroke-linejoin="round">'+
  '<path d="M67 34V14L93 21L67 28Z" class="rc-foil"/><path class="rc-paper" d="M19 62H115V108H19Z"/>'+
  '<path class="rc-ink" d="M26 64H37V108H26ZM47 64H89V108L68 76L47 108ZM99 64H110V108H99Z"/>'+
  '<path class="rc-foil" d="M8 64Q44 57 67 29Q85 54 126 64Q116 86 102 66Q90 85 79 66Q67 86 55 66Q43 85 32 66Q19 86 8 64Z"/>'+
  '<path fill="none" d="M12 64H123M32 65L67 29L102 65M55 64L67 30L79 64M10 109H124"/></g>';
 const dig='<g stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">'+
  '<g transform="rotate(31 127 65)"><path class="rc-foil" d="M124 86V37L112 26V14H142V26L130 37V86Z"/>'+
  '<path class="rc-paper" d="M118 19H136V24L127 32L118 24Z"/><path class="rc-ink" d="M109 67H145V88Q145 99 127 110Q109 99 109 88Z"/>'+
  '<path class="rc-paper" d="M115 73H139V88Q139 95 127 103Q115 95 115 88Z"/><path d="M127 71V93" fill="none"/></g>'+
  '<path class="rc-paper" d="M54 96L62 70Q65 50 85 53L144 62Q157 66 157 80L153 115L119 125L59 113Z"/>'+
  '<path class="rc-ink" d="M119 125L124 85Q125 65 145 63Q158 67 157 80L153 115Z"/>'+
  '<path class="rc-foil" d="M74 116L78 74Q79 59 92 54L104 56Q90 60 89 76L85 118ZM105 122L110 79Q112 64 124 59L135 61Q123 67 121 82L116 124Z"/>'+
  '<path class="rc-foil" d="M58 77L123 88L157 80L156 89L122 98L56 87Z"/>'+
  '<path class="rc-paper" d="M84 81L105 84L103 101L82 98Z"/><path class="rc-ink" d="M93 87L96 90L93 95L90 90Z"/>'+
  '<path class="rc-foil" d="M40 109L51 98L63 103L69 116L47 119ZM143 117L155 103L169 106L179 118Z"/></g>';
 const glint='<path d="M0 -8Q1 -1 7 0Q1 1 0 8Q-1 1 -7 0Q-1 -1 0 -8Z" fill="currentColor"/>';
 // Static SVG geometry only. No record values enter the artwork.
 holder.innerHTML='<svg viewBox="0 0 230 142" focusable="false"><g opacity=".6" fill="none" stroke="currentColor">'+
  '<ellipse cx="115" cy="88" rx="107" ry="26" transform="rotate(-14 115 88)"/><ellipse cx="115" cy="90" rx="102" ry="24" transform="rotate(-14 115 90)" stroke-dasharray="1 5"/></g>'+
  burst(47,48,27)+'<g class="rc-stars">'+burst(175,46,35)+'<g transform="translate(51 110)">'+glint+'</g><g transform="translate(192 94)">'+glint+'</g></g>'+
  (category==='dig'?dig:category==='party'?party:category==='fireworks'?rocket:gift)+'</svg>';
 return holder;
}
