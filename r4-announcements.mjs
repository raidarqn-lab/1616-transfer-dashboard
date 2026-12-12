const el = (tag, text, className) => {const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node;};
export function selectAnnouncements(posts, {query = '', archived = false} = {}) {
  const term = query.trim().toLocaleLowerCase();
  return posts.filter(post => !!post.archived === archived && [post.title, post.body, post.author].some(value => String(value || '').toLocaleLowerCase().includes(term)))
    .sort((a,b) => Number(!!b.pinned) - Number(!!a.pinned) || Date.parse(b.createdAt) - Date.parse(a.createdAt) || String(a.id).localeCompare(String(b.id)));
}
export function announcementRequest(post, values) {
  const title = values.title.trim(), body = values.body.trim();
  if (!title || !body || title.length > 120 || body.length > 8000) throw Error('Add a title and message within the character limits.');
  if (!['normal','important','urgent'].includes(values.priority)) throw Error('Choose a priority.');
  return {action:'hub-content-save',kind:'r4-announcements',alliance:'NvSP',operation:'save',id:post.id,revision:post.revision,title,body,priority:values.priority,pinned:!!values.pinned};
}
export function setupR4Announcements({call}) {
  const nav = document.querySelector('.rail [data-hub-view="home"]') || el('button'); nav.type = 'button'; nav.dataset.hubView = 'home'; nav.title = 'R4 announcements'; nav.setAttribute('aria-label','R4 announcements');
  nav.innerHTML = '<svg aria-hidden="true"><use href="#megaphone"></use></svg><span>R4 announcements</span>';
  if(!nav.isConnected)document.querySelector('.rail nav').prepend(nav);
  const section = el('section',undefined,'hub-section leadership-home'); section.dataset.section = 'home'; section.hidden = true;
  section.innerHTML = `<header class="leadership-heading"><div><h1>R4 announcements</h1><p>NvSP · Private to R4/R5 leadership</p></div><button type="button" class="leadership-primary" data-new disabled>New announcement</button></header>
  <nav class="leadership-shortcuts" aria-label="Leadership shortcuts"><button type="button" data-go="roster">Member roster</button><button type="button" data-go="responsibilities">R4 responsibilities</button></nav>
  <div class="leadership-feed"><div class="leadership-toolbar"><input type="search" aria-label="Search R4 announcements" placeholder="Search announcements"><div role="group" aria-label="Announcement view"><button type="button" data-view="active" aria-pressed="true">Latest</button><button type="button" data-view="archived" aria-pressed="false">Archived</button></div><button type="button" data-refresh>Refresh</button></div><p class="leadership-feedback" role="status" aria-live="polite">Loading leadership updates…</p><div data-posts></div></div>
  <p class="leadership-private-note">Only available in the Alliance Hub. These posts are not published to the member site.</p>`;
  document.querySelector('.hub-section').before(section);
  const list = section.querySelector('[data-posts]'), feedback = section.querySelector('[role=status]'), search = section.querySelector('input'), create = section.querySelector('[data-new]'), refresh = section.querySelector('[data-refresh]');
  let posts = [], archived = false, loaded = false, loading = false;
  const date = value => new Date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  const request = async body => {const result = await call(body); if (result?.error) throw Error(result.error); return result;};
  const apply = post => {posts = [post,...posts.filter(item => item.id !== post.id)]; draw();};
  function draw() {
    list.replaceChildren();
    if (!loaded) return;
    const visible = selectAnnouncements(posts,{query:search.value,archived});
    if (!visible.length) {
      const empty = el('div',undefined,'leadership-empty');
      empty.append(el('h2',search.value ? 'No matching announcements' : archived ? 'No archived announcements' : 'No leadership announcements yet'),el('p',search.value ? 'Try another title, player name or keyword.' : archived ? 'Archived posts stay here for reference and can be restored.' : 'Post the first update for the R4/R5 team. Use a pin for notices everyone needs to see.'));
      list.append(empty); return;
    }
    for (const pinned of [true,false]) {
      const group = visible.filter(post => !!post.pinned === pinned); if (!group.length) continue;
      const groupSection = el('section',undefined,'leadership-post-group'); groupSection.append(el('h2',pinned ? 'Pinned' : archived ? 'Earlier updates' : 'Recent updates'));
      for (const post of group) {
        const article = el('article',undefined,'leadership-post'); article.dataset.priority = post.priority;
        const top = el('div',undefined,'leadership-post-top'), heading = el('h3',post.title), badges = el('div',undefined,'leadership-post-badges');
        if (post.priority !== 'normal') badges.append(el('span',post.priority === 'urgent' ? 'Urgent' : 'Important','leadership-priority'));
        if (post.pinned) badges.append(el('span','Pinned','leadership-pin'));
        top.append(heading,badges);
        const meta = el('p',`${post.author || 'Leadership'} · ${date(post.createdAt)}`,'leadership-post-meta');
        if (post.revision > 1) meta.title = `Last updated by ${post.updatedBy || 'Leadership'} · ${date(post.updatedAt)}`;
        const message = el('div',post.body,'leadership-post-body'); article.append(top,meta,message);
        const actions = el('div',undefined,'leadership-post-actions');
        if (post.body.length > 320 || post.body.split('\n').length > 3) {
          message.classList.add('is-collapsed'); const more = el('button','Read more'); more.type = 'button'; more.setAttribute('aria-expanded','false');
          more.onclick = () => {const collapsed = message.classList.toggle('is-collapsed'); more.textContent = collapsed ? 'Read more' : 'Show less'; more.setAttribute('aria-expanded',String(!collapsed));}; actions.append(more);
        }
        if (post.canEdit) {
          const edit = el('button','Edit'), archive = el('button',post.archived ? 'Restore' : 'Archive'); edit.type = archive.type = 'button'; edit.onclick = () => editor(post);
          archive.onclick = async () => {archive.disabled = true; try {const result = await request({action:'hub-content-save',kind:'r4-announcements',alliance:'NvSP',operation:post.archived?'restore':'archive',id:post.id,revision:post.revision}); apply(result.post); feedback.textContent = post.archived ? 'Announcement restored.' : 'Announcement moved to Archived.';} catch(error) {feedback.textContent = 'Not saved. '+error.message; archive.disabled = false;}};
          actions.append(edit,archive);
        }
        article.append(actions); groupSection.append(article);
      }
      list.append(groupSection);
    }
  }
  let loadedAt=0;
  async function load(force=false) {
    if(!force&&loadedAt&&Date.now()-loadedAt<30000)return;
    if (loading) return; loading = true; refresh.disabled = true; feedback.textContent = 'Loading leadership updates…';
    try {const result = await request({action:'hub-content-list',kind:'r4-announcements',alliance:'NvSP'}); if (!Array.isArray(result.posts)) throw Error('Announcements could not load. Try Refresh.'); posts = result.posts; loaded = true; loadedAt=Date.now(); create.disabled = !result.canPost; draw(); feedback.textContent = '';}
    catch(error) {feedback.textContent = error.message+' Select Refresh to try again.';} finally {loading = false; refresh.disabled = false;}
  }
  function editor(existing) {
    const post = existing || {id:crypto.randomUUID(),revision:0,title:'',body:'',priority:'normal',pinned:false};
    const dialog = el('dialog',undefined,'leadership-editor'); dialog.setAttribute('aria-label',existing ? 'Edit R4 announcement' : 'New R4 announcement');
    dialog.innerHTML = `<form><h2>${existing ? 'Edit announcement' : 'New announcement'}</h2><p class="leadership-editor-audience">NvSP R4/R5 leadership only</p><label>Title<input name="title" maxlength="120" required placeholder="What does the team need to know?"></label><label>Message<textarea name="body" rows="7" maxlength="8000" required placeholder="Add the update, next steps and any key dates."></textarea></label><div class="leadership-editor-options"><label>Priority<select name="priority"><option value="normal">Normal</option><option value="important">Important</option><option value="urgent">Urgent</option></select></label><label class="leadership-pin-option"><input name="pinned" type="checkbox"> Pin to the top</label></div><p role="status" class="leadership-editor-status"></p><footer><button type="button" data-cancel>Cancel</button><button type="submit" class="leadership-primary">${existing ? 'Save changes' : 'Post to leadership'}</button></footer></form>`;
    const form = dialog.querySelector('form'), status = dialog.querySelector('[role=status]'); let dirty = false, busy = false;
    for (const name of ['title','body','priority']) form.elements[name].value = post[name]; form.elements.pinned.checked = post.pinned;
    form.oninput = () => {dirty = true;};
    const leave = () => {if (busy) return; if (dirty && !confirm('Discard this unsaved announcement?')) return; dialog.close();};
    dialog.querySelector('[data-cancel]').onclick = leave; dialog.addEventListener('cancel',event => {event.preventDefault(); leave();});
    const guard = event => {if (dirty || busy) {event.preventDefault(); event.returnValue = '';}}; window.addEventListener('beforeunload',guard);
    form.onsubmit = async event => {
      event.preventDefault(); if (busy) return;
      let body; try {body = announcementRequest(post,{title:form.elements.title.value,body:form.elements.body.value,priority:form.elements.priority.value,pinned:form.elements.pinned.checked});} catch(error) {status.textContent = error.message; return;}
      busy = true; [...form.elements].forEach(input => input.disabled = true); status.textContent = 'Saving…';
      try {const result = await request(body); if (!result.post) throw Error('The saved announcement could not be verified. Your draft is still here.'); apply(result.post); dirty = false; dialog.close(); feedback.textContent = 'Announcement saved for NvSP leadership.';}
      catch(error) {status.textContent = 'Not saved. '+error.message;} finally {busy = false; [...form.elements].forEach(input => input.disabled = false);}
    };
    dialog.addEventListener('close',() => {window.removeEventListener('beforeunload',guard); dialog.remove(); create.focus();}); section.append(dialog); dialog.showModal(); form.elements.title.focus();
  }
  create.onclick = () => editor(); refresh.onclick = ()=>load(true); search.oninput = draw;
  section.querySelectorAll('[data-view]').forEach(button => button.onclick = () => {archived = button.dataset.view === 'archived'; section.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed',String(b === button))); draw();});
  section.querySelectorAll('[data-go]').forEach(button => button.onclick = () => document.querySelector(`[data-hub-view="${button.dataset.go}"]`).click());
  window.addEventListener('nova-home-open',()=>load());
}
