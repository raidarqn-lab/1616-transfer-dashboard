// Plain text stays editable/exportable. Only explicit list markers become bullets.
export function parseResponsibilityDuties(value='') {
 const text=String(value||'').trim();
 const lines=text.split(/\r?\n/),split=lines.findIndex(line=>/^Details:\s*$/i.test(line.trim()));
 const summary=(split<0?lines:lines.slice(0,split)).join('\n').trim();
 const notes=split<0?'':lines.slice(split+1).join('\n').trim();
 const blocks=[];
 for(const paragraph of summary.split(/\n\s*\n/).filter(Boolean)){
  for(const line of paragraph.split('\n')){
   const match=line.match(/^\s*[-*•]\s+(.+)$/);
   if(match){let block=blocks.at(-1);if(block?.type!=='list'){block={type:'list',items:[]};blocks.push(block);}block.items.push(match[1].trim());}
   else {const block=blocks.at(-1);if(block?.type==='paragraph'&&!block.breakAfter)block.text+='\n'+line;else blocks.push({type:'paragraph',text:line});}
  }
  if(blocks.at(-1)?.type==='paragraph')blocks.at(-1).breakAfter=true;
 }
 return {blocks:blocks.map(({breakAfter,...block})=>block),notes};
}
export function renderResponsibilityDuties(value,{document:doc=document}={}) {
 const {blocks,notes}=parseResponsibilityDuties(value),root=doc.createElement('div');root.className='responsibility-duty-content';
 const appendParagraphs=(parent,text)=>{for(const paragraph of text.split(/\n\s*\n/).filter(Boolean)){const p=doc.createElement('p');p.textContent=paragraph;parent.append(p);}};
 for(const block of blocks){if(block.type==='list'){const list=doc.createElement('ul');for(const text of block.items){const item=doc.createElement('li');item.textContent=text;list.append(item);}root.append(list);}else appendParagraphs(root,block.text);}
 if(notes){const details=doc.createElement('details'),summary=doc.createElement('summary');details.className='responsibility-long-notes';summary.textContent='More detail & handoff notes';details.append(summary);appendParagraphs(details,notes);root.append(details);}
 if(!blocks.length&&!notes)appendParagraphs(root,'No duties added yet.');
 return root;
}
