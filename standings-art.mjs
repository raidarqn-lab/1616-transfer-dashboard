// Original Hub illustrations. Geometry is static and contains no captured text or URLs.
const paths={
 reload:'M20 10a8 8 0 1 0-.6 6M20 4v6h-6',
 arrow:'M5 12h14m-6-6 6 6-6 6',down:'M6 9l6 6 6-6',
 search:'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
 Table:'M3 4h18v16H3zM3 9h18M3 14.5h18M9 9v11',
 Chart:'M3 20V4m4 2h10v2H7zm0 6h14v2H7zm0 6h6v2H7z',
 Visual:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 filter:'M3 5h18M6 12h12M9 19h6',
 sort:'M8 20V4L4 8m4-4 4 4M16 4v16l4-4m-4 4-4-4',
 asc:'M12 20V4M6 10l6-6 6 6',desc:'M12 4v16M6 14l6 6 6-6',
 members:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-2c0-5 14-5 14 0v2M16 4a4 4 0 0 1 0 8m2 2c3 1 4 2 4 6',
 power:'M12 2l8 3v6c0 5-4 9-8 11-4-2-8-6-8-11V5zM13 6l-4 6h3l-1 5 5-7h-4z',
 hq:'M3 21V4h4v4h3V4h4v4h3V4h4v17H3zm0-9h18M10 21v-4a2 2 0 0 1 4 0v4',
 crown:'M2 6l5 4 5-7 5 7 5-4-3 11H5zM6 21h12M12 10v3',
 kills:'M4 3l4 1 12 13-3 3L4 7zM14 19l5-5m-1 4 3 3M14 8l4-4 3-1-1 4-4 4M9 14l-5 5m1-6 6 6m-5-1-3 3',
 hero:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 medal:'M5 3h14v5c0 10-14 10-14 0zM5 5H2c0 5 1 6 4 6M19 5h3c0 5-1 6-4 6M12 16v5m-5 0h10',
 engineer:'M15 4a5 5 0 0 0-6 6l-6 7a3 3 0 0 0 4 4l7-7a5 5 0 0 0 6-6l-4 3-3-3z',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'
};
function svg(viewBox,cls,markup){
 const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
 el.setAttribute('viewBox',viewBox);el.setAttribute('class',cls);el.setAttribute('aria-hidden','true');
 el.setAttribute('focusable','false');el.innerHTML=markup;return el;
}
export function icon(key){
 return svg('0 0 24 24','sr-icon','<path d="'+paths[key]+'"/>');
}
export function crest(members){
 const device=members?
  '<path fill="var(--badge)" d="M45 18l16 10-2 18-14 16-14-16-2-18z"/><path fill="var(--shine)" d="M45 21l13 8-13 29-12-29z"/><path fill="var(--gem)" d="M45 22l-6 11 6 24 7-24z"/><path fill="var(--sky)" d="M45 27l2.2 9 8.8 2-8.8 2-2.2 10-2-10-9-2 9-2z"/>':
  '<path d="M35 27H26Q26 43 40 43M55 27H64Q64 43 50 43M45 45V55M37 56H53" fill="none" stroke="var(--shine)" stroke-width="4"/><path fill="var(--badge)" d="M32 22H58L56 39Q45 59 34 39Z"/><path fill="var(--shine)" d="M34 24H46V46L37 39Z"/><path fill="var(--ink)" d="M45 26L47 32L53 33L48 36L49 42L45 39L41 42L42 36L37 33L43 32Z"/>';
 const wing='<path d="M30 36L4 27L11 38L6 37L14 48L11 47L21 57L34 60Z" fill="var(--badge)" stroke="var(--ink)" stroke-width="2"/><path d="M10 32L27 39M12 40L29 46M17 49L31 53" stroke="var(--ink)" stroke-width="2"/><path fill="var(--shine)" d="M7 29L29 36L28 38Z"/>';
 return svg('0 0 90 82','sr-crest',wing+'<g transform="translate(90) scale(-1 1)">'+wing+'</g>'+
  '<path d="M45 4L71 18L67 50L45 74L23 50L19 18Z" fill="var(--badge)" stroke="var(--ink)" stroke-width="2.5"/>'+
  '<path d="M45 7L67 20L45 17L23 20Z" fill="var(--shine)"/><path d="M45 11L66 22L62 48L45 68L28 48L24 22Z" fill="var(--ink)" stroke="var(--shade)" stroke-width="2"/>'+
  '<path d="M45 13V65L30 47L26 23Z" fill="var(--gem)" opacity=".26"/>'+device+
  '<path d="M29 60L45 68L61 60L57 68L45 76L33 68Z" fill="var(--badge)" stroke="var(--ink)" stroke-width="2"/><path d="M34 65L45 70L56 65" fill="none" stroke="var(--shine)" stroke-width="2"/>');
}
const rays=Array.from({length:42},(_,i)=>'<path transform="rotate('+i*8.57+' 393 83)" d="M393 26V'+(i%2?-8:-42)+'"/>').join('');
const skyMarks=Array.from({length:63},(_,i)=>'<circle cx="'+(40+i*257%550)+'" cy="'+(3+i*i*11%111)+'" r="'+(.42+(i%6)*.14)+'"/>').join('');
const glints=[[200,27],[333,45],[438,13],[485,47],[534,18],[328,110]].map(([x,y])=>'<path transform="translate('+x+' '+y+')" d="M0-5L1-1 5 0 1 1 0 5-1 1-5 0-1-1Z"/>').join('');
const frontier=`
 <g stroke="var(--badge)" opacity=".45" stroke-width="1">${rays}</g>
 <circle cx="393" cy="83" r="54" fill="none" stroke="var(--shade)" stroke-width="1"/>
 <circle cx="393" cy="83" r="49" fill="var(--badge)"/>
 <path d="M340 65H444M339 74H445M340 86H445M347 96H439" stroke="var(--sky)" stroke-width="2"/>
 <path fill="var(--ink)" opacity=".24" d="M42 103L115 86 160 90 219 69 254 84 288 74 329 96 363 89 391 103 424 82 470 63 500 59 537 84 600 48V150H42Z"/>
 <path d="M177 106L236 89 257 82 268 51 274 49 279 26 308 25 311 34 320 35 323 69 333 72 343 89 381 108 407 103 448 88 463 60 477 59 482 37 504 32 508 22 540 19 545 28 557 29 564 56 573 58 581 85 600 90V150H177Z" fill="var(--ink)" opacity=".69"/>
 <path d="M278 27L303 26 296 32 288 34 278 62 283 33ZM268 51L281 50 270 72 260 81ZM506 24L516 21 506 68 500 72 499 46 480 60 485 38Z" fill="var(--shine)"/>
 <path stroke="var(--sky)" stroke-width="1.2" fill="none" opacity=".8" d="M295 33L289 66M298 34L294 55M301 32L298 44M494 46L484 72M490 53L484 67M517 27L513 52M522 27L519 41M476 65L467 79M472 64L464 77"/>
 <path d="M69 140L143 116 216 110 280 100 336 114 389 118 454 99 520 91 561 75 600 78V150H69Z" fill="var(--ink)"/>
 <path d="M407 111L368 125 303 140H352L391 124 423 111ZM414 124L384 140H429L468 113ZM262 107L193 135H226L295 110Z" fill="var(--badge)" opacity=".68"/>
 <path stroke="var(--ink)" stroke-width="2" fill="var(--ink)" d="M548 100L539 47H558L550 100M537 44V26H560V44ZM533 25L549 13L565 25ZM549 17V1L572 4L549 10Z"/>
 <path stroke="var(--shine)" stroke-width="2" d="M540 30H557M540 34H557M540 38H557M542 49L554 70 544 87M555 49L543 70 552 86"/>
 <path fill="none" stroke="var(--ink)" stroke-width="2" d="M342 22L349 26L356 21M361 15L366 18L372 14M431 27L437 30L442 25"/>
 <g fill="var(--badge)">${glints}</g>`;
const shard='<path fill="var(--gem)" d="M0 0L9-55 38-92 34-42Z"/><path fill="var(--ice)" d="M0 0L19-49 38-92 9-55Z"/><path fill="var(--ink)" d="M0 0L19-49 34-42Z"/><path fill="var(--shine)" d="M9-55L38-92 19-49Z"/><path fill="var(--gem)" d="M19-49L34-42 1-1Z" opacity=".48"/>';
const orbit=`
 <g fill="var(--ice)" opacity=".72">${skyMarks}</g>
 <g fill="var(--shine)">${glints}</g>
 <ellipse cx="366" cy="170" rx="132" ry="82" fill="var(--gem)" opacity=".38"/>
 <circle cx="390" cy="157" r="94" fill="var(--ink)" stroke="var(--gem)" stroke-width="5"/>
 <path d="M307 111A95 95 0 0 1 481 134A99 99 0 0 0 307 111Z" fill="var(--ice)"/>
 <g fill="none" stroke="var(--ice)" transform="rotate(-16 387 94)">
  <ellipse cx="387" cy="94" rx="210" ry="24" opacity=".55"/>
  <ellipse cx="387" cy="94" rx="239" ry="32" opacity=".2"/>
  <path d="M182 100Q327 147 535 109" stroke-width="2"/>
 </g>
 <g transform="translate(350 74)" fill="var(--shine)"><path d="M0-40L2-3L74 0L3 2L0 43L-2 3L-56 0L-2-2Z"/><circle r="9" opacity=".25"/></g>
 <g transform="translate(474 144) rotate(9) scale(1.45)">${shard}</g>
 <g transform="translate(512 150) rotate(-6) scale(1.18)">${shard}</g>
 <g transform="translate(534 150) rotate(17) scale(.9)">${shard}</g>
 <g transform="translate(461 62) rotate(16) scale(.45)">${shard}</g>
 <g transform="translate(567 72) rotate(-6) scale(.32)">${shard}</g>`;
export function landscape(){
 const scene=svg('0 0 600 140','sr-landscape','<g class="sr-frontier">'+frontier+'</g><g class="sr-orbit">'+orbit+'</g>');
 scene.setAttribute('preserveAspectRatio','xMaxYMax meet');return scene;
}
