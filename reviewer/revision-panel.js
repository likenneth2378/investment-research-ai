// All text in this view goes through text nodes. The view never stores an
// additional draft or upgrades a sentence's evidence status.
function loadRevisionExample(){
  const source=w.rows[2]?.suggestion;
  if(w.sample!==3||preload||w.rows.length!==4||!source||!w.rows[2].evidence.some(e=>e.text===source))return;
  w.done={
    0:{type:'keep',text:w.rows[0].text},
    1:{type:'edit',text:t('截至年底，该平台共签约作家三千人。','By year-end, the platform had 3,000 authors.')},
    2:{type:'extract',text:source}
  };
  w.selected=3;
  render();
  showRevisions();
}

function revisionPair(before,after){
  const runs=diffText(before,after);
  const pair=el('div','','revisionPair');
  for(const [side,caption,tag] of [['before',t('原稿','Before'),'del'],['after',t('修订','After'),'ins']]){
    const cell=el('div','',side),text=el('p');
    for(const run of runs[side])text.append(run.changed?el(tag,run.text):run.text);
    cell.append(el('span',caption),text);pair.append(cell);
  }
  return pair;
}

// Evaluate the current edit separately. With a manual selection, use the
// chosen passage for every new sentence, even if other matches look closer.
function checkEdit(i){
  const text=w.done[i].text,pin=w.pins?.[i];
  if(text.length>12000)throw Error('Draft limit');
  const rows=inspectDraft.plan(text,pin?[]:w.sources,lang);
  if(!rows.length)throw Error('No complete sentence');
  const it=rows[Symbol.iterator](),seen=[];
  const lookup=pin?finder(w.sources):null;
  return {
    length:rows.length,
    slice(start,end){
      while(seen.length<Math.min(end,rows.length)){
        const row=it.next().value;
        seen.push(pin?lookup.select(row,pin,lang):row);
      }
      return seen.slice(start,end);
    }
  };
}

function revisionCheck(rows,pinnedSource){
  const panel=el('div','','editCheck');
  panel.append(el('strong',pinnedSource?t('复查修订 · 仅手选原文','Recheck · Selected source only'):t('复查修订 · 全部材料','Recheck · All sources')));
  // Large pasted edits can contain hundreds of tiny sentences.
  let start=0;
  const more=btn('',draw);
  function draw(){
    let batch;
    try{batch=rows.slice(start,start+5)}
    catch{
      more.remove();
      panel.append(el('p',t('未完成复查，请回到稿件检查剩余内容。','Recheck incomplete. Inspect the remaining text manually.')));
      return;
    }
    for(const row of batch){
      if(rows.length>1)panel.append(el('p',row.text,'reviewQuote'));
      if(!row.issues.length&&row.evidence.length)panel.append(el('p',t('规则未标出差异，请核对下方引文。','No rule fired. Check the quoted text below.')));
      if(!row.evidence.length)panel.append(el('p',t('未找到对应原文，需人工确认。','No passage matched. Check manually.')));
      for(const issue of row.issues)panel.append(el('p',issue.reason,'recheckIssue'));
      if(row.evidence.length)panel.append(evidenceBox(row,false));
    }
    start+=batch.length;
    if(start>=rows.length){more.remove();return}
    label(more,t('继续复查','Check more')+' · '+start+' / '+rows.length);
    panel.append(more);
  }
  draw();
  return panel;
}

function showRevisions(){
  const groups=revisionGroups(w.rows,w.done);
  const output=revised();
  const counts=[
    ['changed',t('已修改','Edited')],['kept',t('已保留','Kept')],
    ['pending',t('未处理','Pending')],['full',t('全文','Draft')]
  ];
  let active=groups.changed.length?'changed':groups.kept.length?'kept':'full',page=0;
  const results=new Map(),pageSize=6;
  openDialog(w.sample!=null?t('修订对照 · 虚构示例',mobile.matches?'Compare edits · Demo':'Compare edits · Fictional example'):t('修订对照与导出','Review & export'));
  modal.classList.add('revisionDialog');
  const tabs=el('div','','revisionTabs'),list=el('div','','revisionList');
  tabs.setAttribute('role','group');tabs.setAttribute('aria-label',t('查看修订','Review edits'));
  const area=el('textarea');area.spellcheck=false;area.readOnly=true;area.value=output;area.rows=9;
  area.setAttribute('aria-label',t('修订稿','Revised draft'));
  const links=new Map();
  for(const [key,title] of counts){
    const button=btn(title,()=>{active=key;page=0;paint()});
    if(key!=='full')button.append(el('span',String(groups[key].length),'tabCount'));
    tabs.append(button);links.set(key,button);
  }
  const hint=el('div','','revisionHint');
  const actions=el('div','','revisionActions');
  const copy=btn(t('复制修订稿','Copy draft'),async()=>{
    try{
      await navigator.clipboard.writeText(output);
      label(copy,t('已复制','Copied'),'ok');
    }catch{
      active='full';paint();area.focus();area.select();
      hint.textContent=t('已选中修订稿，请手动复制。','Draft selected. Copy it manually.');
    }
  },'copy','mainBtn');
  const log=btn(t('下载核对记录','Save log'),()=>saveFile('Trace-review.txt',ledger()),'note');
  log.title=t('包含稿件、引文与编辑决定 · TXT','Includes draft, quotations and decisions · TXT');
  actions.append(log,el('div','','grow'),btn(t('下载修订稿','Save draft'),()=>saveFile('Trace-draft.txt',output),'download','ghost'),copy);
  inside.append(tabs,hint,list,actions);

  function item(i){
    const r=w.rows[i],action=w.done[i];
    const card=el('div','','revisionItem'),heading=el('div','','revisionTitle');
    const position=t('第 '+(i+1)+' 句','Sentence '+(i+1));
    const method={keep:t('保留原句','Kept original'),edit:t('人工修改','Edited by hand'),extract:t('采用原文','Used source')};
    const flags=r.issues.map(issue=>kind(issue.kind)).join(' / ');
    const info=flags||(!r.evidence.length?t('未匹配原文','No source match'):r.automatic?t('手选原文','Manual selection'):t('未标出差异','No flag'));
    const go=btn(t('回到稿件','Go to text'),()=>{
      modal.close();
      select(i,true);
      $('sentence'+i)?.focus({preventScroll:true});
    },'right');
    go.title=position;
    heading.append(el('strong',position));
    if(action)heading.append(el('span',method[action.type],'method'));
    if(flags||!action||!r.evidence.length){
      const original=action&&!r.evidence.length?t('原稿未匹配原文','No source for original'):info;
      heading.append(el('span',original,'initialFlag'));
    }
    heading.append(el('div','','grow'),go);
    card.append(heading);
    if(active==='changed')card.append(revisionPair(r.text,action.text));
    else card.append(el('p',r.text,'revisionSingle'));

    const tools=el('div','','revisionTools');
    if(r.evidence.length||r.issues.length||r.automatic){
      const ref=el('details','','originalRef'),first=r.evidence[0];
      const where=first?sourceName(first.source)+' · '+loc(w.sources[first.source],first.line):t('查看原提示','Original flags');
      const caption=(r.automatic?t('手选 · ','Selected · '):'')+where+(r.evidence.length>1?' +'+(r.evidence.length-1):'');
      ref.append(el('summary',caption));
      ref.ontoggle=()=>{
        if(!ref.open||ref.childElementCount>1)return;
        for(const issue of r.issues)ref.append(el('p',issue.reason));
        if(r.evidence.length)ref.append(evidenceBox(r,false));
        if(r.automatic){
          ref.append(el('strong',t('原自动匹配','Original match')));
          for(const issue of r.automatic.issues)ref.append(el('p',issue.reason));
          if(r.automatic.evidence.length)ref.append(evidenceBox(r.automatic,false));
          else ref.append(el('p',t('未匹配到原文','No automatic match')));
        }
      };
      tools.append(ref);
    }
    if(active==='changed'){
      const box=el('div','','checkResult');
      box.setAttribute('aria-live','polite');box.hidden=true;
      const check=btn(t('复查','Recheck'),()=>{
        if(box.hidden&&!box.childElementCount){
          try{
            if(!results.has(i)){
              if(results.size>=pageSize)results.delete(results.keys().next().value);
              results.set(i,checkEdit(i));
            }
            box.append(revisionCheck(results.get(i),!!w.pins?.[i]));
          }catch{
            box.append(el('p',t('无法单独复查，请返回稿件查看原文。','Recheck unavailable. Return to the draft and inspect the passage.')));
          }
        }
        box.hidden=!box.hidden;
        check.setAttribute('aria-expanded',String(!box.hidden));
        label(check,box.hidden?t('复查','Recheck'):t('收起复查','Hide recheck'),'scan');
      },'scan','quickCheck');
      check.setAttribute('aria-expanded','false');
      check.title=t('仅用本地规则复查这处修订','Check this edit with local rules');
      tools.append(check);card.append(tools,box);
    }else card.append(tools);
    return card;
  }

  function paint(){
    for(const [key,b] of links)b.setAttribute('aria-pressed',String(key===active));
    list.replaceChildren();list.scrollTop=0;modal.scrollTop=0;
    if(active==='full'){
      hint.textContent=t('修订稿只含正文。核对记录另含引文和编辑决定，请注意保密。','The draft contains text only. The private log also includes source excerpts and decisions.');
      list.append(area);return;
    }
    const ids=groups[active];
    const notes={
      changed:t('提示来自原稿。点「复查」用本地规则单独检查改后的句子。','Flags refer to the original draft. Recheck runs local rules on one edit.'),
      kept:t('这些句子已处理，文字与原稿相同。原先的疑点仍可回看。','The wording stayed the same after review. Original flags remain available.'),
      pending:!groups.quiet.length
        ?t('点「回到稿件」核对原文，再决定是否修改。','Use Go to text to read the source before deciding what to change.')
        :!groups.attention.length
          ?t('这些句子没有标出差异，仍可逐句查看原文。','These sentences had no flags. Review them against their sources.')
          :t('先看前 '+groups.attention.length+' 句。其余 '+groups.quiet.length+' 句未标出差异，也未人工处理。','Review the first '+groups.attention.length+' before the unflagged sentences.')
    };
    hint.textContent=ids.length?notes[active]:'';
    if(!ids.length){
      const empty={changed:t('还没有文字改动。','No wording changes yet.'),kept:t('还没有保留原样的句子。','No sentences kept as written.'),pending:t('每句都已处理。','All sentences handled.')};
      list.append(el('p',empty[active],'revisionEmpty'));return;
    }
    for(const i of ids.slice(page*pageSize,(page+1)*pageSize))list.append(item(i));
    if(ids.length>pageSize){
      const turn=step=>{page+=step;paint();links.get(active).focus({preventScroll:true})};
      const prev=btn(t('上一页','Previous'),()=>turn(-1),'left');
      const next=btn(t('下一页','Next'),()=>turn(1),'right');
      prev.disabled=!page;next.disabled=(page+1)*pageSize>=ids.length;
      const nav=el('div','','findPages');
      nav.append(prev,el('span',(page+1)+' / '+Math.ceil(ids.length/pageSize)),next);list.append(nav);
    }
  }
  paint();
}
