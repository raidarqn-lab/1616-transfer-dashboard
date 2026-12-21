// In-game thumbnail and subject reference for the original winter scene from
// https://lastwarsurvival.com/guides/christmas-event. Bundled locally, without
// any third-party requests. The catalog is shared with the offline Scout UI.
import './christmas-2026.js?v=1';

const event=globalThis.NovaChristmas2026;
export function settlement(points){
 if(!Number.isSafeInteger(points)||points<0||points>999999999)return null;
 const row=event.levels.findLast(r=>points>=r.minimum);
 return {level:row.level,speedups:Math.ceil((points-row.minimum)/event.bonus.perPoints)};
}

export function showChristmas(root){
 root.innerHTML=`<article class="winterEvent" data-activity="${event.activity}">
  <header class="sleighHero">
   <div><p>Seasonal Events</p><h2>Christmas Celebration 2026</h2><span>December 21–27</span></div>
   <img class="winterArt" src="./christmas-flight.webp" width="1774" height="887" alt="">
  </header>
  <div class="sleighGrid">
   <section><h3>Sleigh level rewards</h3>
    <p>Each sleigh pays out at its own final popularity level.</p>
    ${event.table('./train-art/rewards.svg?v=1')}
    <p>Every 100 points above the level threshold earns one 5-minute Universal Speedup. Round up partial hundreds.</p>
    <div class="sleighCalc">
     <label><span>Popularity of one sleigh</span>
      <input inputmode="numeric" type="text" maxlength="11" autocomplete="off" placeholder="10,000" dir="ltr"></label>
     <output aria-live="polite" hidden><span>Level</span> <b></b> · <span>Bonus speedups</span> <b></b></output>
    </div>
   </section>
   <section><h3 class="sleighTitle"><img src="./christmas-sleigh.webp" width="60" height="48" alt=""><span>Sleigh ranking</span></h3>
    <p>Rankings use total popularity across all settled sleighs. You need 2,000 points to qualify.</p>
    <p>For ties, the first commander to reach the score ranks higher.</p>
    <p>You can like each of the top three commanders once per day.</p>
    <h3>Ranking prizes</h3>
    <p>No separate prizes for placing on the sleigh leaderboard have been verified.</p>
    <h3>Event chests</h3>
    <p>When a sleigh levels up, commanders in the same Warzone can collect Popularity Level Chests nearby.</p>
    <p>Only the commander who cheers receives the Cheer Chest.</p>
   </section>
  </div>
 </article>`;
 const field=root.querySelector('input'),result=root.querySelector('output');
 const [level,bonus]=result.querySelectorAll('b');
 field.oninput=()=>{
  const value=field.value.trim();
  const payout=/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})$/.test(value)?settlement(Number(value.replaceAll(',',''))):null;
  field.setAttribute('aria-invalid',String(Boolean(value&&!payout)));
  result.hidden=!payout;
  if(payout){level.textContent=payout.level;bonus.textContent=payout.speedups.toLocaleString();}
  for(const row of root.querySelectorAll('tr')){
   [...row.cells].forEach((cell,i)=>cell.classList.toggle('sleighSelected',i===payout?.level));
  }
 };
}
