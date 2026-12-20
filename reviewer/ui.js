const paths={
 panel:'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm4 0v16',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2c6 5 6 15 0 20-6-5-6-15 0-20Z',
 x:'M6 6l12 12M18 6 6 18',plus:'M5 12h14M12 5v14',check:'m5 12 4 4L19 6',
 git:'M9 21v-3.6c-4 1.5-4-2-6-2.4m12 6v-3.6c0-1-.4-1.8-.9-2.2 3.6-.4 6.7-1.8 6.7-6.2 0-1.4-.5-2.6-1.5-3.5.3-.9.2-2.2-.1-3.3-1.6-.1-3.1.8-4 1.3-2.5-.6-4.5-.6-6.7 0-1.3-.8-2.4-1.4-4.1-1.3-.4 1.2-.3 2.4 0 3.3C3.5 6.5 3 7.7 3 9c0 4.4 3 5.8 6.7 6.2-.4.4-.7 1.1-.7 2.2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.5 2.6C12.5 12.2 12 12.8 12 14m0 3h.01',
 shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5L12 2Zm-3.2 9.8 2.2 2.3 4.7-5',
 reset:'M3.5 11a8.5 8.5 0 1 1 2 7m-2-13v6H9',
 undo:'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 6 6v2',
 file:'M6 2h8l5 5v14H5V2Zm7 0v6h6M9 12h6m-6 4h5',
 pencil:'m15 5 4 4M4 16 17 3a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2L8 20l-5 1 1-5Z',
 expand:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
 copy:'M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Zm7-4V3H4a1 1 0 0 0-1 1v12h1',
 seal:'M19 9A7 7 0 1 1 5 9a7 7 0 0 1 14 0ZM8 15l-1 7 5-3 5 3-1-7M9.5 9l1.7 1.7L15 7',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 files:'M8 3h13v14H8zM4 7H3v14h13v-1M12 8h5m-5 4h3',
 chart:'M3 3v17h18M8 16v-5m5 5V5m5 11V8',
 warn:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 7v6m0 4h.01',
 ok:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-14 0 3 3 5-6',
 suggest:'M5 4h10M5 9h7M5 14h3m3 3L20 8l2 2-9 9-3 1z',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 8h.01M12 12v5'
};
Object.assign(paths,{
 down:'m6 9 6 6 6-6',left:'m15 6-6 6 6 6',right:'m9 6 6 6-6 6',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 paper:'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4',
 scan:'M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4m3-4h10m-7-4h4m-4 8h4',
 stack:'M12 3 2 8l10 5 10-5-10-5ZM3 12l9 5 9-5M3 16l9 5 9-5',
 note:'M5 3h14v12l-6 6H5zM13 21v-6h6m-10-7h6m-6 4h3',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6'
});
const $=id=>document.getElementById(id);
function el(tag,text='',cls=''){
  const n=document.createElement(tag);
  n.className=cls;
  if(text)n.textContent=text;
  return n;
}
function icon(key){
  const n=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))n.setAttribute(k,v);
  const p=document.createElementNS(n.namespaceURI,'path');
  p.setAttribute('d',paths[key]);n.append(p);return n;
}
function label(n,text,key,fn){
  n.replaceChildren();
  if(key)n.append(icon(key));
  if(text)n.append(el('span',text,'buttonText'));
  if(fn)n.onclick=fn;
  return n;
}
function btn(text,fn,key,cls=''){
  const n=el('button','',cls);n.type='button';
  return label(n,text,key,fn);
}
function iconBtn(n,key,title,fn){
  n.title=title;n.setAttribute('aria-label',title);return label(n,'',key,fn);
}
const mobile=matchMedia('(max-width:820px)');
const preload=JSON.parse($('preload').textContent);
let lang=preload?.lang==='en'?'en':'zh';
const t=(z,e)=>lang==='zh'?z:e;
const modal=$('modal'),inside=$('inside');
const sessions=new Map();
let w,serial=0,timer;
function notify(msg){
  $('toast').textContent=msg;$('toast').hidden=false;
  clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,2400);
}
function openDialog(title){
  modal.classList.remove('revisionDialog');
  $('modalTitle').textContent=title;inside.replaceChildren();
  iconBtn($('close'),'x',t('关闭','Close'),()=>modal.close());
  if(!modal.open)modal.showModal();
  modal.scrollTop=0;
}
modal.onclick=e=>{
  const b=modal.getBoundingClientRect();
  if(e.target===modal&&(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom))modal.close();
};
const choice=(text,key,fn,active=false)=>btn(text,fn,key,'choice'+(active?' selected':''));
const kinds={
 obligation:['选择变成了要求','Choice became a requirement'],
 intent:['意愿写成了行为','Intent became action'],
 stock:['总数写成了新增量','Total became new additions'],
 scope:['适用范围有变化','Scope changed'], number:['数字需要核对','Check the figure'], unit:['单位有变化','Check the unit'],
 attribution:['缺少信息来源','Attribution missing'], ownership:['权属表述变强','Ownership claim'],
 time:['时间不一致','Check the time frame'], forecast:['预测写成了事实','Uncertainty lost'],frequency:['频率有变化','Frequency changed'],
 preference:['行为写成了偏好','Behavior vs. preference'],negation:['否定含义有变化','Negation changed'],
 conflict:['材料说法不一','Conflicting sources'],independence:['来源独立性待查','Independence unclear'],
 metric:['统计口径有变化','Measure changed'],causal:['关联写成了因果','Causality implied'],other:['建议核对','Check the wording']
};
const kind=k=>t(...(kinds[k]||kinds.other));
const loc=(s,i)=>s.pages?t('第 '+s.pages[i-1]+' 页','Page '+s.pages[i-1]):s.locations?.[i-1]||t('第 '+i+' 行','Line '+i);
// Explicit opt-in for a single draft in this tab. The desktop preloaded
// editor never consults browser storage, even on restore.
let pinned=null;
function forget(){
  try{
    createRecovery(window.sessionStorage).clear();
    pinned=null;
    return true;
  }catch{
    openDialog(t('无法移除恢复副本','Could not remove saved data'));
    inside.append(el('p',t('浏览器阻止了清除操作。请关闭标签页，并检查浏览器的站点数据。','The browser blocked removal. Close this tab and check site data.')));
    return false;
  }
}
function checkpoint(enable=false){
  if(preload||!w||(!enable&&pinned!==w.key))return;
  try{
    const {title,draft,sources,done,selected}=w;
    createRecovery(window.sessionStorage).save({title,draft,sources,lang,done,selected,all:!!w.all,pins:w.pins||{}});
  }catch{
    // The previous draft still owns the storage slot until setItem succeeds.
    const again=pinned===w.key;
    if(again)w.saveFailed=true;
    render();
    openDialog(t('未保存本次修改','Changes not saved'));
    inside.append(el('p',t('刷新时最多只能恢复上次成功保存的内容。当前稿件仍在本页，请先导出。','Only the previous successful save, if any, can be restored. Export this draft before refreshing.')),
      btn(t('重试','Retry'),()=>{modal.close();checkpoint(true)},'reset','ghost'),
      btn(t('导出','Export'),share,'download','mainBtn'));
    return;
  }
  if(enable||w.saveFailed){
    pinned=w.key;w.saveFailed=false;render();
  }
}
function restore(){
  if(preload)return;
  let storage;
  try{storage=createRecovery(window.sessionStorage)}catch{return}
  try{
    const saved=storage.load();
    if(!saved)return;
    lang=saved.lang;
    const rows=compare(saved);
    if(!rows[saved.selected]||Object.keys(saved.done).some(i=>{
      const item=saved.done[i],row=rows[i];
      if(!row)return true;
      if(item.type==='keep')return item.text!==row.text;
      if(item.type==='extract')return !row.evidence.length||row.evidence.map(e=>e.text).join('').replace(/\s/g,'')!==item.text.replace(/\s/g,'');
      return false;
    }))throw Error('Draft no longer aligns');
    pinned='draft'+(++serial);
    w={...saved,rows,key:pinned,undo:[]};sessions.set(w.key,w);
    select(w.selected,false,false);
    notify(t('已恢复本标签页的稿件和选择','Draft and decisions restored'));
  }catch(e){
    try{storage.clear()}catch{}
    notify(e.message==='Recovery expired'?t('上次稿件的恢复期限已过','Saved draft expired'):t('本标签页无法恢复上次稿件','Could not restore this tab’s draft'));
  }
}
function offerRecovery(form,editing){
  if(preload)return null;
  const consent=el('input');consent.type='checkbox';
  consent.checked=editing&&w.key===pinned;
  const line=el('label','','remember');
  line.append(consent,el('span',t('刷新后恢复这篇稿件','Restore this draft on reload')));
  const note=el('p','','hint');
  function describe(){
    note.textContent=consent.checked?t('稿件、材料和已保存的修改将以明文暂存在本标签页，替换上一份。12 小时无操作后，下次读取时清除。','Plain text and saved decisions replace this tab’s previous copy. Removed on next read after 12 hours of inactivity.'):
      t('默认不保存。刷新前请导出。','Off by default. Export before reloading.');
  }
  consent.onchange=describe;describe();
  form.append(line,note);
  return consent;
}

// Reuse one on-demand index for the active set of sources. Keep it out of
// the session snapshot. Editing sources creates a new array and new anchors.
const lookups=new WeakMap();
function finder(sources){
  if(!lookups.has(sources))lookups.set(sources,inspectDraft.finder(sources));
  return lookups.get(sources);
}
function compare(input){
  const rows=inspectDraft(input.draft,input.sources,lang);
  if(!rows.length)throw Error(t('没有可核对的句子。','No sentences to check.'));
  const lines=input.sources.map(s=>s.text.split(/\r\n?|\n/));
  let end=0;
  for(const row of rows){
    if(row.start<end||row.text!==input.draft.slice(row.start,row.end))throw Error('Draft offset mismatch');
    end=row.end;
    for(const hit of row.evidence){
      const line=lines[hit.source][hit.line-1];
      if(!line?.includes(hit.text))throw Error('Source offset mismatch');
    }
  }
  for(const [i,pin] of Object.entries(input.pins||{})){
    if(!rows[i])throw Error('Unknown draft sentence');
    rows[i]=finder(input.sources).select(rows[i],pin,lang);
  }
  return rows;
}
function start(input,rows=compare(input)){
  w={...input,rows,selected:0,done:{},pins:{},undo:[]};
  sessions.set(w.key,w);
  w.selected=pending()[0]??0;
  render();window.scrollTo(0,0);
}
function openExample(i){
  const key=lang+'-'+i;
  if(sessions.has(key)){w=sessions.get(key);render();window.scrollTo(0,0)}
  else start({...examples[lang][i],sample:i,key});
  modal.close();
}
function picker(){
  openDialog(t('切换稿件','Switch drafts'));
  for(const doc of sessions.values()){
    if(doc.sample!=null)continue;
    inside.append(choice(doc.title,'file',()=>{w=doc;w.rows=compare(w);modal.close();render();window.scrollTo(0,0)},doc===w));
  }
  inside.append(el('p',t('虚构示例和你的稿件使用同一套规则。','The same rules apply to fictional examples and your drafts.'),'hint'));
  examples[lang].forEach((e,i)=>inside.append(choice(e.name,['book','chart','seal','paper'][i],()=>openExample(i),w.sample===i)));
  inside.append(choice(t('核对新稿','New review'),'plus',()=>editor('new')));
  if(preload?.sources?.length)inside.append(choice(t('使用预载材料','Use preloaded sources'),'stack',()=>editor('preload')));
  if(w.sample!=null)inside.append(choice(t('重置当前示例','Reset this example'),'reset',()=>{sessions.delete(w.key);openExample(w.sample)}));
  else inside.append(choice(t('移除此稿及材料','Remove this draft and sources'),'x',()=>{
    openDialog(t('移除当前稿件？','Remove this draft?'));
    inside.append(el('p',t('本页中的修改记录与参考材料也会清除。','The sources and edits for this draft will be cleared.')),
      btn(t('确认移除','Remove'),()=>{if(w.key===pinned&&!forget())return;sessions.delete(w.key);openExample(0)},'x','ghost'));
  }));
}
function sourceName(k){
  const name=w.sources[k].name;
  return w.sources.some((doc,i)=>i!==k&&doc.name===name)?(k+1)+' · '+name:name;
}
function status(i){
  const r=w.rows[i];
  return w.done[i]?'saved':r.issues.length?'check':r.automatic?'manual':r.evidence.length?'quiet':'missing';
}
function pending(){
  const ids=w.rows.map((_,i)=>i);
  if(w.all)return ids.filter(i=>!w.done[i]);
  return ['check','manual','missing'].flatMap(type=>ids.filter(i=>status(i)===type));
}
function currentText(i){return w.done[i]?.text??w.rows[i].text}
function revised(){
  let end=0,parts=[];
  w.rows.forEach((r,i)=>{parts.push(w.draft.slice(end,r.start),currentText(i));end=r.end});
  return parts.join('')+w.draft.slice(end);
}
// Retrieval ranks evidence by relevance. Read each source in document
// order without changing the anchor used to open it or to check a decision.
function citationGroups(evidence){
  const groups=new Map();
  for(const e of evidence){
    if(!groups.has(e.source))groups.set(e.source,[]);
    groups.get(e.source).push(e);
  }
  return Array.from(groups,([k,ranked])=>{
    const doc=w.sources[k];
    const hits=ranked.slice().sort((a,b)=>a.line-b.line||(a.start??0)-(b.start??0));
    const lines=[...new Set(hits.map(e=>e.line))];
    const first=lines[0],last=lines.at(-1);
    const contiguous=lines.length>1&&last-first+1===lines.length;
    const location=contiguous&&!doc.locations&&!doc.pages
      ?t('第 '+first+'–'+last+' 行','Lines '+first+'–'+last)
      :[...new Set(lines.map(line=>loc(doc,line)))].join(' · ');
    return {k,hits,ranked,location};
  });
}
function select(i,fromArticle=false,persist=true){
  w.selected=i;render();if(persist)checkpoint();
  const n=$('sentence'+i);
  if(mobile.matches){
    if(fromArticle||$('prose').offsetHeight>innerHeight/2)$('inspector').scrollIntoView({block:'start'});
    else if(n)n.scrollIntoView({block:'center'});
  }else{
    const rect=n?.getBoundingClientRect();
    if(rect&&(rect.top<0||rect.bottom>innerHeight))n.scrollIntoView({block:'center'});
  }
}
function move(dir){
  const ids=pending(),inList=ids.indexOf(w.selected);
  if(!ids.length)return select((w.selected+dir+w.rows.length)%w.rows.length);
  select(ids[(inList<0?(dir>0?0:ids.length-1):(inList+dir+ids.length)%ids.length)]);
}
function apply(text,type){
  const i=w.selected;
  // Preserve the displayed queue, including unmatched rows after the flags.
  const ids=pending();
  const next=w.all?ids.find(n=>n>i):ids[ids.indexOf(i)+1];
  w.undo.push([i,w.done[i]]);w.done[i]={text,type};
  select(next??ids[0]??i);
  notify(type==='keep'?t('已保留原句，可撤销','Kept original · Undo available'):t('已修改，可撤销','Applied · Undo available'));
}
function setPassage(i,pin){
  const row=w.rows[i];
  if(!row||w.done[i])throw Error('Restore sentence before changing its reference');
  if(pin){
    const {source,line,start,end}=pin;
    w.rows[i]=finder(w.sources).select(row,pin,lang);
    (w.pins??={})[i]={source,line,start,end};
  }else{
    w.rows[i]=row.automatic||row;
    if(w.pins)delete w.pins[i];
  }
}
function changePassage(pin){
  const i=w.selected,previous=w.pins?.[i];
  setPassage(i,pin);
  w.undo.push([i,undefined,previous]);
  modal.close();select(i,true);
  notify(pin?t('已更换核对依据，稿件未改动','Passage selected. Draft unchanged.'):t('已恢复自动匹配','Automatic match restored'));
}
function undo(){
  const action=w.undo.pop(),[i,last,pin]=action;
  if(action.length===3)setPassage(i,pin);
  else if(last)w.done[i]=last;else delete w.done[i];
  select(i);
}
function render(){
  document.documentElement.lang=t('zh-CN','en');document.title='Trace · '+t('稿件核对','Draft review');
  const example=$('example');
  example.replaceChildren();
  if(w.sample!=null)example.append(el('span',t('示例','Demo'),'sample'));
  example.append(el('span',w.sample==null?t('我的稿件','My drafts'):w.name,'name'),icon('down'));example.onclick=picker;
  iconBtn($('help'),'help',t('使用说明','Help'),help);
  label($('locale'),t('English','中文'),'globe',()=>{
    lang=t('en','zh');
    if(w.sample!=null)openExample(w.sample);
    else{w.rows=compare(w);render();checkpoint()}
  });
  label($('new'),t('核对新稿','New draft'),'plus',()=>editor('new'));
  label($('showSources'),t('参考材料 ','Sources ')+w.sources.length,'stack',sources);
  label($('edit'),t('编辑稿件','Edit draft'),'pencil',()=>editor('edit'));
  label($('undo'),t('撤销','Undo'),'undo',undo);$('undo').disabled=!w.undo.length;
  $('undo').setAttribute('aria-label',t('撤销','Undo'));
  const hasDecisions=Object.keys(w.done).length>0;
  label($('export'),hasDecisions&&!mobile.matches?t('修订对照与导出','Review & export'):t('导出','Export'),'download',share);
  $('export').title=t('查看修订对照、复制或下载稿件','Compare edits, copy or download your draft');
  label($('scope'),t('本地规则可能漏检，未联网核查','Local rules can miss changes. No web verification.'),'shield',help);
  label($('github'),t('GitHub 项目','GitHub'),'git');
  $('heading').textContent=w.title;
  const text=w.sample!=null?t('虚构示例','Fictional example'):t('待审稿件','Draft');
  $('paperMeta').replaceChildren(icon('paper'),el('span',text),el('span',t(w.rows.length+' 句',w.rows.length+(w.rows.length===1?' sentence':' sentences')),'sub'));
  if(pinned===w.key){
    const off=btn(w.saveFailed?t('恢复副本未更新','Recovery out of date'):t('已开启刷新恢复','Recovery on'),()=>{
      if(forget()){render();notify(t('已清除恢复副本，当前稿件仍在本页','Recovery copy cleared. Draft still open.'))}
    },'shield','recovery');
    off.title=t('关闭并清除本稿的恢复副本','Turn off and remove this recovery copy');
    $('paperMeta').append(off);
  }
  const prose=$('prose');prose.replaceChildren();
  let p=el('p'),end=0;
  prose.append(p);
  w.rows.forEach((r,i)=>{
    const gap=w.draft.slice(end,r.start);end=r.end;
    if(gap.includes('\n')&&i>0){p=el('p');prose.append(p)}
    else if(gap)p.append(gap);
    const n=el('span','','sentence'+(i===w.selected?' selected':''));
    const state=status(i),body=currentText(i);
    n.id='sentence'+i;n.dataset.type=state;n.tabIndex=0;n.setAttribute('role','button');
    n.setAttribute('aria-pressed',String(i===w.selected));
    n.onclick=()=>select(i,true);
    n.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i,true);$('next').focus({preventScroll:true})}};
    if(state==='check'){
      const term=r.issues.find(x=>x.term&&body.includes(x.term))?.term||body.trim().replace(/[。.!?！？]$/,'')||body;
      const j=body.indexOf(term);
      n.append(body.slice(0,j),el('mark',term),body.slice(j+term.length));
    }else if(state==='missing')n.append(el('span',body,'under'));
    else if(body!==r.text)n.append(el('span',body,'changed'));
    else n.append(body);
    p.append(n);
  });
  const legend=$('legend');legend.replaceChildren();
  for(const [key,name] of [['check',t('待核对','To review')],['manual',t('手选待核','Selected')],['missing',t('未匹配','No match')],['saved',t('已处理','Handled')]]){
    const ids=w.rows.map((_,i)=>i).filter(i=>status(i)===key);
    if(!ids.length)continue;
    const b=btn(name+' '+ids.length,()=>select(ids.find(i=>i>w.selected)??ids[0],true));
    b.prepend(el('i','','key '+key));legend.append(b);
  }
  legend.append(el('span',t('点击任意句子查看原文','Select any sentence to see sources')));
  detail();
}
function evidenceBox(r,interactive=true){
  const box=el('div','','refs');
  for(const {k,hits,ranked,location} of citationGroups(r.evidence)){
    const ref=el('div','','ref');
    const link=interactive?btn(sourceName(k),()=>viewSource(k,ranked),'file','refHead'):el('div','','refHead');
    if(!interactive)label(link,sourceName(k),'file');
    link.append(el('span',location,'loc'));
    if(interactive){link.append(icon('expand'));link.title=t('查看上下文','View context')}
    ref.append(link);
    for(const hit of hits){
      const paragraph=el('p');
      const term=r.issues.find(i=>i.sourceTerm&&hit.text.includes(i.sourceTerm))?.sourceTerm;
      if(term){
        const at=hit.text.indexOf(term);
        paragraph.append(hit.text.slice(0,at),el('strong',term,'sourceTerm'),hit.text.slice(at+term.length));
      }else paragraph.textContent=hit.text;
      ref.append(paragraph);
    }
    box.append(ref);
  }
  return box;
}
function detail(){
  const r=w.rows[w.selected],type=status(w.selected),list=pending(),j=list.indexOf(w.selected);
  const modes=$('progress');modes.replaceChildren();
  for(const [all,text] of [[false,t('看疑点','Flags')],[true,t('逐句核对','Every sentence')]]){
    const button=btn(text,()=>{
      w.all=all;
      const ids=pending();
      const target=all?(ids[0]??0):(ids[0]??w.selected);
      select(target,mobile.matches);
    });
    button.setAttribute('aria-pressed',String(!!w.all===all));
    button.title=all?t('按稿件顺序核对所有未处理的句子','Review every remaining sentence in order'):t('只跳转到有提示或未匹配的句子','Jump to flags and unmatched sentences');
    modes.append(button);
  }
  $('counter').textContent=w.all?(w.selected+1)+' / '+w.rows.length:j>=0?(j+1)+' / '+list.length:t('第 '+(w.selected+1)+' 句','Sentence '+(w.selected+1));
  iconBtn($('prev'),'left',t('上一处','Previous'),()=>move(-1));
  iconBtn($('next'),'right',t('下一处','Next'),()=>move(1));
  $('prev').disabled=$('next').disabled=w.rows.length===1||(j>=0&&list.length===1);
  $('inspector').scrollTop=0;
  const body=$('detail');body.replaceChildren();
  if(mobile.matches){
    const snippet=btn(currentText(w.selected),()=>$('sentence'+w.selected).scrollIntoView({block:'center'}),null,'selectedText');
    snippet.title=t('回到稿件','Back to draft');body.append(snippet);
  }
  const explanations={
    manual:[t('已选原文，待复核','Review your selection'),t('所选句未触发规则。请结合上下文判断它是否支持稿件。','No rule fired for this sentence. Check its context before deciding.')],
    quiet:[t('找到相近原文','Related passage'),t('规则没有标出差异。请自行确认这段材料能否支持整句。','No rule fired. Check whether the passage supports the full statement.')],
    saved:[t('已处理','Handled'),t('人工选择只改变稿件，原始证据和核对记录会保留。','Your decision changes the draft. The original evidence and findings remain.')],
    missing:[t('未匹配到原文','No matching passage'),t('现有材料没有匹配到相近的段落。建议补充来源或检查关键词。','No close match was retrieved. Add a source or check the wording.')]
  };
  const h=el('h2','',type);
  h.append(icon(type==='check'?'warn':type==='saved'?'ok':'search'),type==='check'?kind(r.issues[0].kind):explanations[type][0]);
  body.append(h);
  if(type==='check')r.issues.forEach(i=>body.append(el('p',i.reason,'why')));
  else body.append(el('p',explanations[type][1],'why'));
  if(type==='saved'){
    const decision={keep:t('保留原句','Kept original'),edit:t('人工修改','Manual edit'),extract:t('采用原文','Used source')};
    body.append(el('p',decision[w.done[w.selected].type]+(r.issues.length?' · '+r.issues.map(i=>kind(i.kind)).join(' / '):''),'meta'));
  }
  if(r.automatic){
    const old=r.automatic,history=el('details','','originalMatch');
    const title=old.issues.length?t('原提示 · ','Original flags · ')+old.issues.map(i=>kind(i.kind)).join(' / '):t('原自动匹配','Original match');
    history.append(el('summary',title));
    for(const issue of old.issues)history.append(el('p',issue.reason,'why'));
    if(old.evidence.length)history.append(evidenceBox(old));
    else history.append(el('p',t('原先未匹配到原文','No automatic match'),'meta'));
    body.append(history,el('p',t('手选原文 · 仅核对这一句','Selected passage · Checked in isolation'),'pinLabel'));
  }
  if(r.evidence.length)body.append(evidenceBox(r));
  if(type!=='saved'){
    const tools=el('div','','findTools');
    const change=btn(r.automatic?t('更换原文','Change passage'):t('查找原文','Find passage'),choosePassage,'search');
    tools.append(change);
    if(r.automatic)tools.append(btn(t('恢复自动匹配','Restore auto match'),()=>changePassage(null),'reset'));
    body.append(tools);
  }
  const actions=el('div','','actions');
  const author=btn(t('手动修改','Edit sentence'),()=>editOne(),'pencil','ghost');
  if(type==='saved'){
    if(!list.length)body.append(el('p',Object.keys(w.done).length===w.rows.length?t('每句都已处理，可导出修订稿。','All sentences handled. Ready to export.'):t('标记已处理。还有未标记的句子，可切换到「逐句核对」。','Flags handled. Select Every sentence to check the rest.'),'why'));
    actions.append(btn(t('继续修改','Edit again'),()=>editOne(),'pencil','ghost'),btn(t('恢复原句','Restore'),()=>{
      w.undo.push([w.selected,w.done[w.selected]]);delete w.done[w.selected];render();checkpoint();
    },'undo'),btn(t('修订对照','Compare edits'),share,'download','mainBtn'));
  }else{
    const [a,b]=r.evidence;
    const pair=r.evidence.length===2 && a.source===b.source && b.line===a.line+1 &&
      r.issues.every(i=>i.kind==='scope') && /仅限|只覆盖|不代表|restricted to|limited to/i.test(b.text) &&
      a.text.length+b.text.length<=250;
    const blocked=[...r.issues,...(r.automatic?.issues||[])].some(x=>['conflict','independence'].includes(x.kind));
    const suggestion=r.automatic&&a.text.length<=250?a.text:r.suggestion;
    const safe=!blocked&&(pair||suggestion&&r.evidence.some(e=>e.text===suggestion));
    if(safe){
      actions.append(btn(t('采用原文','Use source'),()=>apply(pair?a.text+(/[a-z]$/i.test(a.text.slice(-2,-1))?' ':'')+b.text:suggestion,'extract'),'check','mainBtn'));
      author.className='';
    }else{
      author.className='mainBtn';
      if(type==='missing')actions.append(btn(t('补充材料','Add source'),()=>editor('edit'),'plus','ghost'));
    }
    actions.append(author,btn(t('保留原句','Keep as is'),()=>apply(r.text,'keep')));
  }
  body.append(actions);
  if(w.all)body.append(el('p',t('已处理 '+Object.keys(w.done).length+' 句，共 '+w.rows.length+' 句。',Object.keys(w.done).length+' of '+w.rows.length+' sentences handled.'),'meta'));
  else if(list.length>1&&(type==='check'||type==='manual'||type==='missing'))body.append(el('p',t('处理后自动跳到下一处。','Moves to the next flag after review.'),'meta'));
}
mobile.addEventListener('change',()=>{if(w)render()});
function sources(){
  openDialog(t('参考材料','Sources'));
  w.sources.forEach((s,k)=>{
    inside.append(choice(sourceName(k), 'file',()=>viewSource(k,[])));
    if(s.notices)inside.append(el('p',s.notices.join(' '),'hint fileNotice'));
  });
  inside.append(btn(t('编辑材料','Edit sources'),()=>editor('edit'),'pencil','ghost'));
}
function choosePassage(){
  const row=w.rows[w.selected],index=finder(w.sources);
  const suggested=index.candidates(row.text),pin=w.pins?.[w.selected];
  openDialog(t('查找原文','Find passage'));
  const draft=el('p',row.text,'findDraft');
  const tools=el('div','','findBar');
  const query=el('input');query.type='search';query.spellcheck=false;query.autocomplete='off';
  query.placeholder=t('搜索原文中的词或数字','Search for a phrase or number');
  query.setAttribute('aria-label',query.placeholder);
  const file=el('select');file.setAttribute('aria-label',t('筛选材料','Filter sources'));
  file.append(new Option(t('全部材料','All sources'),'-1'));
  w.sources.forEach((s,k)=>file.append(new Option((k+1)+' · '+s.name,String(k))));
  tools.append(query,file);
  const top=el('div','','findTop'),count=el('span');count.setAttribute('role','status');
  const results=el('div','','findResults'),pages=el('div','','findPages');
  const pageSize=6;
  let browse=!suggested.length,page=0,items=[];
  const filtering=()=>!!query.value.trim()||file.value!=='-1';
  const toggle=btn('',()=>{
    browse=!suggested.length||!(browse||filtering());
    query.value='';file.value='-1';refresh();
  });
  top.append(count,toggle);
  inside.append(draft,tools,top,results,pages,
    el('p',t('选择后只用这一句重新核对。稿件不会自动修改。','Selecting a passage checks just that sentence. Your draft stays unchanged.'),'hint'));

  function draw(){
    results.replaceChildren();pages.replaceChildren();
    const start=page*pageSize;
    for(const hit of items.slice(start,start+pageSize)){
      const doc=w.sources[hit.source],item=el('div','','findItem');
      const active=pin&&pin.source===hit.source&&pin.start===hit.start;
      const meta=el('div','','findMeta');
      const name=el('span',(hit.source+1)+' · '+doc.name);
      name.title=doc.name;
      meta.append(name,el('span',loc(doc,hit.line)));
      const pick=btn(active?t('当前选择','Selected'):t('选这句','Select'),()=>changePassage(hit),null,'ghost');
      pick.disabled=!!active;meta.append(pick);
      const phrase=el('p','','findText');
      const slice=query.value.trim();
      const pos=slice?hit.text.toLowerCase().indexOf(slice.toLowerCase()):-1;
      if(pos>=0&&hit.text.slice(pos,pos+slice.length).toLowerCase()===slice.toLowerCase()){
        phrase.append(hit.text.slice(0,pos),el('mark',hit.text.slice(pos,pos+slice.length)),hit.text.slice(pos+slice.length));
      }else phrase.textContent=hit.text;
      item.append(meta,phrase);
      const around=el('details','','nearby');
      around.append(el('summary',t('查看上下文','Show context')));
      around.ontoggle=()=>{
        if(!around.open||around.childElementCount>1)return;
        const lines=doc.text.split(/\r\n?|\n/);
        for(let n=Math.max(1,hit.line-1);n<=Math.min(lines.length,hit.line+1);n++){
          const line=el('div','','line'),content=el('div');
          if(n===hit.line){
            const from=hit.start-Math.max(doc.text.lastIndexOf('\n',hit.start-1),doc.text.lastIndexOf('\r',hit.start-1))-1;
            content.append(lines[n-1].slice(0,from),el('mark',hit.text),lines[n-1].slice(from+hit.text.length));
          }else content.textContent=lines[n-1]||' ';
          line.append(el('span',loc(doc,n)),content);around.append(line);
        }
      };
      item.append(around);results.append(item);
    }
    if(!items.length)results.append(el('p',t('没有找到。试试更短的词，或切换材料。','No results. Try fewer words or another source.'),'hint'));
    if(items.length>pageSize){
      const turn=step=>{page+=step;draw();modal.scrollTop=0;query.focus({preventScroll:true})};
      const back=btn(t('上一页','Previous page'),()=>turn(-1),'left');
      const next=btn(t('下一页','Next page'),()=>turn(1),'right');
      back.disabled=!page;next.disabled=start+pageSize>=items.length;
      pages.append(back,el('span',(page+1)+' / '+Math.ceil(items.length/pageSize)),next);
    }
  }
  function refresh(){
    page=0;
    const filtered=filtering();
    const showAll=browse||filtered;
    items=showAll?index.search(query.value,Number(file.value)):suggested;
    count.textContent=(showAll?t('按原文顺序','In document order'):t('相关原文','Suggested passages'))+' · '+items.length;
    label(toggle,showAll?t('返回推荐','Show suggestions'):t('浏览全部','Browse all'));
    toggle.hidden=!suggested.length&&!filtered;
    if(!suggested.length&&filtered)label(toggle,t('清除筛选','Clear filters'));
    draw();modal.scrollTop=0;
  }
  query.oninput=refresh;file.onchange=refresh;
  refresh();if(!mobile.matches)query.focus();
}
function viewSource(k,hits){
  const doc=w.sources[k];openDialog(sourceName(k));
  if(doc.notices)inside.append(el('p',doc.notices.join(' '),'hint fileNotice'));
  const chosen=new Set(hits.map(h=>h.line));
  inside.append(el('p',hits.length?t('绿色为匹配行。','Matched lines are green.'):t('全文','Full source'),'hint'));
  const lines=doc.text.split(/\r\n?|\n/);
  let focus=null;
  const limit=lines.length>500;
  const anchor=hits[0]?.line||1;
  let lo=limit?Math.max(0,anchor-40):0, hi=limit?Math.min(lines.length,anchor+40):lines.length;
  const rows=el('div');
  const before=btn(t('前 80 行','Earlier lines'),()=>{lo=Math.max(0,lo-80);paintLines()},'book','sm');
  const after=btn(t('后 80 行','More lines'),()=>{hi=Math.min(lines.length,hi+80);paintLines()},'book','sm');
  function paintLines(){
    rows.replaceChildren();before.hidden=!lo;after.hidden=hi===lines.length;
    for(let i=lo;i<hi;i++){
      const row=el('div','','line'+(chosen.has(i+1)?' active':''));
      row.append(el('span',loc(doc,i+1)),el('div',lines[i]||' '));rows.append(row);
      if(i+1===anchor)focus=row;
    }
  }
  inside.append(before,rows,after);paintLines();
  if(hits.length)requestAnimationFrame(()=>focus?.scrollIntoView({block:'center'}));
}
function editOne(){
  const r=w.rows[w.selected];
  openDialog(t('修改这句话','Edit sentence'));
  if(r.evidence.length)inside.append(evidenceBox(r,false));
  const edit=el('textarea');edit.value=currentText(w.selected);edit.rows=4;edit.maxLength=4000;
  edit.spellcheck=false;
  edit.maxLength=Math.max(edit.maxLength,edit.value.length);
  edit.setAttribute('aria-label',t('修改后的句子','Your revision'));
  const save=btn(t('保存修改','Apply edit'),()=>{
    const s=edit.value.trim();
    if(!s)return;
    modal.close();apply(s,'edit');
  },'check','mainBtn');
  edit.oninput=()=>save.disabled=!edit.value.trim();
  const actions=el('div','','actions');
  actions.append(btn(t('取消','Cancel'),()=>modal.close()),save);
  inside.append(edit,el('p',t('保存后可在「修订对照」中复查这句。要核对全文，选「编辑稿件」。','Recheck this edit in Review & export. For the full text, use Edit draft.'),'hint'),actions);
  edit.focus();
}
function help(){
  openDialog(t('怎样核对稿件','How to review'));
  const copy=[
    [t('放入稿件和参考材料','Add a draft and sources'),t('先粘贴一篇稿件，再逐份添加参考材料。可打开 UTF-8 的 TXT 和 Markdown 文件。在完整版中，可把解析后的 PDF、Word、PPT 等材料带入离线审稿器。','Paste a draft and add each reference separately. Import UTF-8 TXT or Markdown here. The full workspace can prepare a local reviewer with extracted PDF, Word and slide text.')],
    [t('点选稿子里的句子','Select a sentence'),t('黄色是规则发现的疑点，虚线表示没有匹配到原文。点击文件名看上下文。引文不合适时，点「查找原文」搜索材料并选择一句。选「逐句核对」可从头检查所有未处理的句子。','Amber highlights show possible changes. Dashed lines mean no close match. Select the file name for context, or Find passage to choose a different sentence. Select Every sentence to go through all remaining sentences.')],
    [t('检查自己的修改','Compare your edits'),t('点工具栏的导出按钮，看改了哪些句子、哪些保留原样、哪些尚未处理。点「复查」可用本地规则检查改后的句子。','Open Export to see edits, unchanged decisions and pending sentences. Recheck runs local rules on an edited sentence.')],
    [t('哪些地方可能会错','Limits'),t('这是实验性工具。它用中英文词语、数值和相邻句匹配，可能漏报或误报，尤其是跨语言、人物指代和复杂推论。匹配只提供线索，不证明事实。','This experimental tool uses Chinese and English words, figures and nearby sentences. Expect misses and false alarms, especially for translations, pronouns and inference. A match is a lead, not verification.')],
    [t('本页不上传稿件','Your drafts stay on this page'),t('无需模型密钥。默认刷新后清空。可在新建或编辑时选择暂存，点击稿件上的恢复标记即可清除。导出可得到修订稿或包含证据和编辑决定的明文记录，请妥善保管。','No API key. Reload clears your work by default. Opt in when editing a draft. Click Recovery on to remove the copy. Exports are plain text and can include excerpts and editorial decisions. Keep them private.')],
  ];
  if(getPdfReader)copy.splice(1,0,[t('PDF 参考材料','PDF sources'),t('每份最多 10 MB、100 页。仅读取文字层，不识别扫描图片。打开 PDF 时会从本站加载阅读组件，文件留在本机。','Up to 10 MB and 100 pages per file. Text layer only. The PDF reader loads from this site on demand. Files stay on your device.')]);
  for(const [title,text] of copy)inside.append(el('h3',title),el('p',text));
}
function editor(mode){
  const editing=mode==='edit',loaded=mode==='preload';
  openDialog(editing?t('编辑稿件与材料','Edit draft and sources'):t('核对新稿','New review'));
  const drafts=editing?w.sources:loaded?preload.sources:[{name:'',text:''}];
  const form=el('form');form.autocomplete='off';form.spellcheck=false;
  const alert=el('div','','error');alert.setAttribute('role','alert');
  const draft=el('textarea');draft.id='newDraft';draft.rows=5;draft.required=true;draft.spellcheck=false;
  draft.placeholder=t('在这里粘贴需要检查的文章、摘要或脚本…','Paste the article, summary or script to review…');
  if(editing)draft.value=revised();
  const subtitle=el('input');subtitle.placeholder=t('标题（可选）','Title (optional)');subtitle.setAttribute('aria-label',subtitle.placeholder);
  subtitle.maxLength=140;subtitle.value=editing?w.title:'';
  const area=el('div','','sources');
  const blocks=new Map();
  const error=message=>{alert.textContent=message;if(message)alert.scrollIntoView({block:'nearest'})};
  const add=btn(t('添加材料','Add source'),()=>addBlock({name:'',text:''},true),'plus','sm');
  const statusLine=el('div','','readStatus');statusLine.setAttribute('role','status');
  const loadFiles=(multiple)=>{
    const picker=el('input');picker.type='file';picker.accept='.md,.txt,.markdown'+(multiple&&getPdfReader?',.pdf':'');picker.multiple=multiple;
    picker.onchange=async()=>{
      const files=Array.from(picker.files||[]);
      if(!files.length)return;
      const blank=Array.from(blocks.entries()).filter(([,v])=>!v.text.value.trim()&&!v.name.value.trim());
      if(multiple&&files.length+blocks.size-blank.length>10)return error(t('最多可放入 10 份材料。','Up to 10 sources.'));
      if(!form.isConnected)return;
      error('');const imported=[],failures=[];
      const controls=[...form.elements].filter(n=>!n.disabled);
      controls.forEach(n=>n.disabled=true);
      try{
        for(const f of files){
          if(!form.isConnected||!modal.open)return;
          try{
            if(multiple&&getPdfReader&&/\.pdf$/i.test(f.name)){
              statusLine.textContent=t('正在读取 ','Reading ')+f.name;
              let reader;
              try{reader=await getPdfReader()}catch{throw Error(t('PDF 组件无法加载，请粘贴文字。','PDF reader unavailable. Paste the source text.'))}
              const pdf=await reader.readPdf(f,lang,(page,n)=>{statusLine.textContent=f.name+' · '+page+' / '+n});
              imported.push(pdf);
            }else{
              if(f.size>240000||!/\.(txt|md|markdown)$/i.test(f.name))throw Error(t('文字文件限 UTF-8 TXT 或 Markdown，最多 240 KB。','Use UTF-8 TXT or Markdown files up to 240 KB.'));
              let text;
              try{text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer())}catch{}
              if(!text?.trim()||text.includes('\u0000'))throw Error(t('请确认文件为 UTF-8 文本且非空。','Check for non-empty UTF-8 text.'));
              imported.push({name:f.name,text});
            }
          }catch(err){failures.push(f.name+' · '+err.message)}
        }
        if(!form.isConnected||!modal.open)return;
        if(multiple&&imported.length){
          blank.forEach(([b])=>{b.remove();blocks.delete(b)});
          imported.forEach(s=>addBlock(s));
        }else if(imported.length){
          if(draft.value.trim()&&!confirm(t('用文件内容替换输入框中的稿件？','Replace the draft with this file?')))return;
          draft.value=imported[0].text;if(!subtitle.value)subtitle.value=imported[0].name;
        }
        error(failures.join('\n'));
      }finally{
        controls.forEach(n=>n.disabled=false);
        add.disabled=blocks.size>=10;statusLine.textContent='';
      }
    };
    picker.hidden=true;
    picker.addEventListener('cancel',()=>picker.remove(),{once:true});
    picker.addEventListener('change',()=>picker.remove(),{once:true});
    form.append(picker);picker.click();
  };
  function addBlock(source,focus=false){
    const block=el('div','','block'),line=el('div','','group');
    const name=el('input');name.placeholder=t('材料名称（可选）','Source name (optional)');name.setAttribute('aria-label',name.placeholder);name.value=source.name;name.maxLength=180;
    const text=el('textarea');text.rows=3;text.value=source.text;text.spellcheck=false;
    text.placeholder=t('粘贴一份参考材料，不用自己找对应的句子…','Paste a source. No need to find the exact sentence.');text.setAttribute('aria-label',t('参考材料正文','Source text'));
    const remove=iconBtn(btn(''),'x',t('移除材料','Remove source'),()=>{
      block.remove();blocks.delete(block);add.disabled=false;
    });
    line.append(icon('file'),name,remove);
    block.append(line,text);
    if(source.pages||source.locations){
      const note=el('p','','hint fileNotice');
      text.oninput=()=>{
        const same=source.text===text.value;
        note.textContent=same?(source.notices?.join(' ')||t('保留原始位置，请核对解析结果。','Original locations retained. Check the extracted text.')):t('文字已改动，将改用行号定位。','Text changed. Citations will use line numbers.');
      };
      text.oninput();block.append(note);
    }
    area.append(block);
    blocks.set(block,{name,text,source});add.disabled=blocks.size>=10;
    if(focus)text.focus();
  }
  const a=el('div','','fields'),b=el('div','','fields'),lbl=el('label',t('待核对稿件','Your draft'));lbl.htmlFor=draft.id;
  a.append(lbl,btn(t('打开文件','Open file'),()=>loadFiles(false),'file','sm'));
  b.append(el('span',t('参考材料','Source material')),btn(getPdfReader?t('打开 PDF 或文本','Open PDF or text'):t('批量打开','Open files'),()=>loadFiles(true),'files','sm'));
  const hint=el('p',t('稿件限 12,000 字符，材料最多 10 份，共 60,000 字符。','Up to 12,000 characters in your draft and 60,000 across 10 sources.')+(getPdfReader?t(' PDF 仅读文字层，限 10 MB、100 页。',' PDF text only, up to 10 MB and 100 pages.'):'') ,'hint');
  form.append(subtitle,a,draft,b,statusLine,area,add,hint);
  const consent=offerRecovery(form,editing);
  drafts.forEach(s=>addBlock(s));
  const run=btn(t('开始核对','Review draft'),null,'scan','mainBtn');run.type='submit';
  const actions=el('div','','actions');
  actions.append(btn(t('取消','Cancel'),()=>modal.close()),run);
  if(editing&&(w.undo.length||Object.keys(w.done).length||Object.keys(w.pins||{}).length))form.append(el('p',t('重新核对会以当前修订稿为准，并清除之前的手选原文和操作记录。','Reviewing again clears passage selections and edit history.'),'hint'));
  form.append(alert,actions);inside.append(form);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(run.disabled)return;
    const raw=draft.value;
    const sources=Array.from(blocks.values(),({source,name,text},i)=>{
      const entry={name:name.value.trim()||t('材料 ','Source ')+(i+1),text:text.value};
      if(source.text===text.value){
        if(source.pages){entry.pages=source.pages;if(source.notices)entry.notices=source.notices}
        else if(source.locations)entry.locations=source.locations;
      }
      return entry;
    });
    if(!raw.trim()||!sources.length||sources.some(s=>!s.text.trim()))return error(t('请放入稿件和至少一份材料，移除空白的材料框。','Provide a draft and at least one source. Remove any blank source fields.'));
    if(raw.length>12000||sources.length>10||sources.reduce((sum,s)=>sum+s.text.length,0)>60000)return error(t('文字超出上限，请分段核对。没有截断或提交任何文字。','Text exceeds the limit. Split it into smaller reviews. Nothing was truncated or sent.'));
    const input={draft:raw,title:subtitle.value.trim()||t('未命名稿件','Untitled draft'),sources,all:!!(editing&&w.all),key:editing&&w.sample==null?w.key:'draft'+(++serial)};
    run.disabled=true;run.textContent=t('正在匹配…','Matching…');
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(!modal.open||!form.isConnected)return;
    try{
      const remove=editing&&w.key===pinned&&!consent?.checked;
      const rows=compare(input);
      if(remove&&!forget())return;
      start(input,rows);modal.close();
      if(consent?.checked)checkpoint(true);
    }
    catch{error(t('未能完成核对，请将长段落拆成较短的句子后再试。','Review failed. Try splitting long passages into shorter sentences.'))}
    run.disabled=false;label(run,t('开始核对','Review draft'),'scan');
  };
}
function saveFile(name,text){
  const link=el('a');const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function ledger(){
  const {changed,kept,pending,attention}=revisionGroups(w.rows,w.done);
  const counts=t('共 '+w.rows.length+' 句 · 已修改 '+changed.length+' · 已保留 '+kept.length+' · 未处理 '+pending.length+'（其中优先核对 '+attention.length+'）',
    w.rows.length+' sentences · Edited '+changed.length+' · Unchanged decisions '+kept.length+' · Pending '+pending.length+' ('+attention.length+' priority)');
  const lines=[w.title,counts,t('仅本地规则。提示针对原稿，人工决定不等于证据支持。单句复查仅在页面显示。','Local rules only. Flags refer to the original draft. Decisions do not verify claims. One-off rechecks stay in the view.')];
  if(w.sample!=null)lines.push(t('虚构示例','Fictional example'));
  if(changed.length)lines.push('',t('修订对照','Changes'));
  for(const i of changed){
    lines.push('#'+(i+1)+'  '+t('原稿','Before')+'   '+w.rows[i].text,'    '+t('修订','After')+'   '+w.done[i].text);
  }
  lines.push('',t('修订稿','Revised draft'),revised(),'',t('逐句核对记录','Sentence log'),'');
  w.sources.forEach((doc,k)=>{if(doc.notices)lines.push(sourceName(k),...doc.notices,'')});
  w.rows.forEach((r,i)=>{
    lines.push('#'+(i+1)+'  '+r.text);
    if(!r.evidence.length)lines.push(t('没有匹配到原文','No close passage found'));
    else if(!r.issues.length)lines.push(t('仅匹配，未判定事实','Match only. No verdict.'));
    function references(row){
      for(const hit of citationGroups(row.evidence).flatMap(group=>group.hits)){
        const doc=w.sources[hit.source];
        const span=hit.start==null?'':t(' · 全文字符 ',' · Source characters ')+(hit.start+1)+'–'+hit.end+' (UTF-16)';
        lines.push(sourceName(hit.source)+' · '+loc(doc,hit.line)+span+'   '+hit.text);
      }
      for(const issue of row.issues)lines.push(kind(issue.kind)+'   '+issue.reason);
    }
    if(r.automatic){
      lines.push(t('手选原文 · 规则仅对照这一句','Manual selection · Checked in isolation'));
      references(r);
      lines.push(t('原自动匹配与提示','Initial automatic match and flags'));
      if(!r.automatic.evidence.length)lines.push(t('原先未匹配到原文','No automatic match'));
      references(r.automatic);
    }else references(r);
    const action=w.done[i];
    if(action)lines.push(({keep:t('保留','Kept'),edit:t('人工修改','Edited'),extract:t('采用原文','Adopted passage')})[action.type]+'   '+action.text);
    else lines.push(t('未处理','No decision'));
    lines.push('');
  });
  return lines.join('\n');
}
function share(){
  showRevisions();
}
// A public link can select a fictional example only. It cannot supply text
// or override a private preload or a saved review.
const creatorDemo=!preload&&new URLSearchParams(location.search).get('example')==='creator';
if(creatorDemo&&new URLSearchParams(location.search).get('lang')==='en')lang='en';
openExample(creatorDemo?3:0);
if(preload?.sources?.length)editor('preload');else restore();

// The link is limited to a fictional, pre-edited example. Never write example
// decisions into a restored or preloaded draft. Normal demo links stay untouched.
if(creatorDemo&&w.sample===3&&new URLSearchParams(location.search).get('view')==='changes'){
  loadRevisionExample();
}
