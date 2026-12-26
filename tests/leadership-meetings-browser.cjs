// Run in the repository root. Each browser context uses the same in-memory RPC fixture.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN,
    args: ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'] });
  const items = Array.from({length:13}, (_,i) => ({
    id:'d26-'+(i+1), title:i===1?'Coordinate Inventory':'Example '+(i+1),
    owner:i===1?'Alpha & Beta':'Gamma', due:'Friday'
  }));
  const current = {
    meeting_id:'d26',
    meeting:{title:'Fixture', date:'2000-01-01', notes:[['Example notes','Delta and Alpha']], items},
    tasks:items.map(({id}) => ({id,done:false,version:0,comments:[]}))
  };
  const earlier = {
    meeting_id:'d19',
    meeting:{title:'Previous example',date:'1999-12-25',notes:[['History','Earlier sample']],items:[{id:'d19-1',owner:'Gamma',title:'Prior task',due:'Friday'}]},
    tasks:[{id:'d19-1',done:true,version:1,comments:[]}]
  };
  const history=[current,earlier];
  const writes=[], errors=[];
  const body='<img src=x onerror=alert(1)> Check with Delta';
  async function open(viewport, author) {
    const page=await browser.newPage({viewport, hasTouch:viewport.width<500, serviceWorkers:'block'});
    page.setDefaultTimeout(4000);
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/*', route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='https://hub.test') return route.abort();
      if(url.pathname==='/')return route.fulfill({ contentType:'text/html', body:
        '<!doctype html><html lang="en" data-hub-theme="'+(viewport.width<500?'dark':'light')+'"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/hub-theme.css"><link rel="stylesheet" href="/leadership-meetings.css"><body class="hub-page"><main></main></body></html>' });
      if(['/leadership-meetings.mjs','/leadership-meetings.css','/hub-theme.css'].includes(url.pathname))
        return route.fulfill({path:path.resolve('.'+url.pathname)});
      return route.abort();
    });
    await page.exposeFunction('rpc', (name,p)=>{
      if(p?.p_create){
        assert.equal(name,'leadership_meeting_write');
        const next={meeting_id:'fixture-new',meeting:structuredClone(p.p_create)};
        next.meeting.items.forEach((task,i)=>task.id='sample-'+i);
        next.tasks=next.meeting.items.map(({id})=>({id,done:false,version:0,comments:[]}));
        history.unshift(next);
        p.p_meeting=next.meeting_id;
      }
      const snapshot=history.find(s=>s.meeting_id===(p?.p_meeting||'d26'));
      assert.ok(snapshot,'Unknown meeting');
      if(name==='leadership_meeting_write'&&!p.p_create){
        writes.push(p);
        const task=snapshot.tasks.find(t=>t.id===p.p_id);
        if(task.version!==p.p_version) throw Error('Conflict');
        if(p.p_done!==null)task.done=p.p_done;
        else task.comments.push({author,body:p.p_comment,created_at:'2000-01-01T18:00:00Z'});
        task.version++;
      } else if(!p.p_create&&name!=='leadership_meeting_read')throw Error('Unexpected RPC');
      return structuredClone({...snapshot,meetings:history.map(s=>({
        id:s.meeting_id,title:s.meeting.title,date:s.meeting.date,total:s.tasks.length,
        done:s.tasks.filter(t=>t.done).length
      }))});
    });
    await page.addInitScript(()=>{
      window.boot=async()=>{
        const {mountMeetings}=await import('/leadership-meetings.mjs');
        window.dispose=mountMeetings(document.querySelector('main'),{rpc:async(...params)=>{
          if(window.denied)throw Object.assign(Error('Denied'),{status:403});
          if(window.fail){window.fail=false;throw Error('Transient');}
          const result=await window.rpc(...params);
          if(window.delay){window.delay=false;await new Promise(r=>window.release=r);}
          return result;
        }});
      };
    });
    await page.goto('https://hub.test/#meetings');
    await page.evaluate(()=>window.boot());
    await page.locator('.meeting-task').first().waitFor();
    assert.equal(await page.locator('.meeting-task').count(),13);
    return page;
  }
  try{
    const a=await open({width:1280,height:900},'Alpha');
    const b=await open({width:390,height:844},'Beta');
    const task=p=>p.locator('.meeting-task').nth(1);
    const checkbox=p=>task(p).getByRole('checkbox');
    const refresh=p=>p.locator('.meeting-refresh').click();
    const status=(p,hasText)=>p.locator('.meeting-status').filter({hasText}).waitFor();
    const choose=async key=>{
     await a.locator('.meeting-trigger').click();
     await a.locator('.meeting-search').fill(key==='d19'?'Previous example':'Fixture');
     await a.locator('.meeting-results button').click();
    };
    const firstNote=a.locator('.meeting-notes summary').first();
    await firstNote.click();
    assert.equal(await a.getByText('Delta and Alpha').isVisible(),false);
    await firstNote.click();
    await a.getByText('Delta and Alpha').waitFor();
    await a.locator('.meeting-owner').selectOption('Beta');
    assert.equal(await a.locator('.meeting-task:visible').count(),1);
    await task(a).locator('label span').click();
    await status(a,'Saved');
    assert.equal(writes[0].p_id,'d26-2');
    assert.equal(writes[0].p_done,true);
    assert.equal(await checkbox(a).isChecked(),true);
    // A second leader with a stale version cannot overwrite the first change.
    await task(b).locator('summary').tap();
    await task(b).locator('textarea').fill(body);
    await task(b).locator('button').tap();
    await status(b,'Save not confirmed');
    assert.equal(await checkbox(b).isChecked(),true);
    assert.equal(await task(b).locator('textarea').inputValue(),body);
    assert.equal(writes.length,2);
    await task(b).locator('button').tap();
    await status(b,'Saved');
    assert.equal(writes.length,3);
    assert.equal(new Set(writes.map(w=>w.p_request)).size,3);
    await refresh(a);
    await task(a).locator('summary').click();
    await task(a).locator('li p').waitFor();
    assert.equal(await task(a).locator('li p').textContent(),body);
    assert.equal(await task(a).locator('li strong').textContent(),'Beta');
    assert.equal(await task(a).locator('img').count(),0);
    assert.equal(await a.locator('.meeting-owner').inputValue(),'Beta');
    assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await b.reload();
    await b.evaluate(()=>window.boot());
    await checkbox(b).waitFor();
    assert.equal(await checkbox(b).isChecked(),true);
    assert.equal(await task(b).locator('li').count(),1);
    await a.evaluate(()=>window.delay=true);
    await refresh(a);
    await a.waitForFunction(()=>typeof window.release==='function');
    await checkbox(a).press('Space');
    await status(a,'Saved');
    await a.evaluate(()=>window.release());
    assert.equal(await checkbox(a).isChecked(),false);
    assert.equal(writes.length,4);
    await b.evaluate(()=>window.fail=true);
    await refresh(b);
    await status(b,'Could not refresh');
    assert.equal(await checkbox(b).isChecked(),true);
    await refresh(b);
    await status(b,'Updated');
    assert.equal(await checkbox(b).isChecked(),false);
    await b.evaluate(()=>window.denied=true);
    await refresh(b);
    await status(b,'Access unavailable');
    assert.equal(await b.locator('.meeting-task').count(),0);
    assert.doesNotMatch(await b.locator('main').textContent(),/Delta|Gamma|Inventory/);
    // A per-meeting draft and filter survive visiting a different meeting.
    await task(a).locator('textarea').fill('Unsent draft');
    await choose('d19');
    await a.getByRole('heading',{name:'Previous example'}).waitFor();
    assert.equal(await a.locator('.meeting-task').count(),1);
    await choose('d26');
    await task(a).locator('textarea').waitFor();
    assert.equal(await task(a).locator('textarea').inputValue(),'Unsent draft');
    assert.equal(await a.locator('.meeting-owner').inputValue(),'Beta');
    await a.locator('.meeting-state').selectOption('done');
    await a.getByText('No matching tasks').waitFor();
    await a.getByRole('button',{name:'Reset filters'}).click();
    assert.equal(await a.locator('.meeting-task:visible').count(),13);

    // Ignore a late history response after the user reselects the current meeting.
    await a.evaluate(()=>{window.release=null;window.delay=true;});
    await choose('d19');
    await a.waitForFunction(()=>typeof window.release==='function');
    await choose('d26');
    await a.getByRole('heading',{name:'Fixture',exact:true}).waitFor();
    await a.evaluate(()=>window.release());
    assert.match(a.url(),/#meetings\/d26$/);

    // The first task stays assigned to this meeting after a newly created record.
    await a.getByRole('button',{name:'New meeting'}).click();
    const editor=a.locator('.meeting-editor');
    await editor.locator('[name=title]').fill('Training rehearsal');
    await editor.locator('[name=date]').fill('2000-01-02');
    await editor.locator('[name=start]').fill('16:00');
    await editor.locator('[name=end]').fill('17:30');
    await editor.getByRole('button',{name:'Save meeting'}).click();
    await editor.getByRole('alert').filter({hasText:/meeting title/}).waitFor();
    await editor.getByPlaceholder('Topic',{exact:true}).fill('Schedule');
    await editor.getByPlaceholder('Notes',{exact:true}).fill('Next Saturday');
    await editor.getByPlaceholder('Task',{exact:true}).fill('Confirm time');
    await editor.getByPlaceholder('Owner',{exact:true}).fill('Beta');
    await editor.getByPlaceholder('Due',{exact:true}).fill('Thursday');
    await editor.getByRole('button',{name:'Save meeting'}).click();
    await a.getByRole('heading',{name:'Training rehearsal'}).waitFor();
    assert.match(a.url(),/#meetings\/fixture-new$/);
    assert.equal(await a.locator('.meeting-task').count(),1);
    await a.getByText('Confirm time').waitFor();
    await choose('d26');
    await task(a).locator('textarea').waitFor();
    assert.equal(await task(a).locator('textarea').inputValue(),'Unsent draft');
    assert.equal(await task(a).locator('li p').textContent(),body);
    await a.evaluate(()=>window.dispose());
    assert.equal(await a.locator('main').textContent(),'');
    assert.deepEqual(errors,[]);
    console.log('Leadership meetings shared browser workflow passed');
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
