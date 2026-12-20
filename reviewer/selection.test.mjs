import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {review} from './engine.mjs';
import {revisionGroups} from './revisions.mjs';
import {createRecovery} from './session.mjs';

test('pick one intact sentence even with repeated text, surrogate pairs and CRLF',()=>{
  const docs=[{text:'👋 前言。 公司称项目涉及11项专利。\r\n\r\n公司称项目涉及11项专利。'},
    {text:'Cost (ＵＳＤ) $10.50. Cost (USD) $10.50.'}];
  const finder=review.finder(docs);
  const [first,last]=finder.search('专利');
  assert.equal(first.line,1);assert.equal(last.line,3);
  assert.equal(finder.search('专利',1).length,0);
  assert.equal(finder.search('usd',1).length,2);
  assert.equal(finder.search('.*').length,0);
  const row=review('公司拥有11项专利。',docs)[0];
  const selected=finder.select(row,{...last,text:'forged'});
  assert.deepEqual(selected.evidence,[last]);
  assert.equal(selected.automatic,row);
  assert.equal(finder.select(selected,first).automatic,row);
  assert.ok(selected.issues.some(i=>i.kind==='ownership'));
  for(const bad of [{source:5},{start:last.start+1},{end:last.end-1},{line:1}]){
    assert.throws(()=>finder.select(row,{...last,...bad}));
  }
  docs[0].text='Changed';
  assert.throws(()=>finder.select(row,last));
});

test('a chosen passage stays separate from automatic claims and adjacent facts',()=>{
  const docs=[{text:'The publisher says the software involves 11 patents.\nThe publisher owns 11 patents.\nThe tablet features a clock.'}];
  const [row]=review('The publisher owns 11 patents.',docs,'en');
  const finder=review.finder(docs);
  const alternative=finder.select(row,finder.search('involves')[0],'en');
  assert.ok(alternative.issues.some(i=>i.kind==='ownership'));
  assert.equal(alternative.evidence.length,1);
  assert.equal(alternative.evidence[0].line,1);
  assert.deepEqual(row,review(row.text,docs,'en')[0]);
  assert.ok(finder.candidates(row.text).length<=5);
});

// Exercise the same state transitions as the view, without a network or DOM.
function workflow(draft,sources){
  const ui=readFileSync(new URL('ui.js',import.meta.url),'utf8');
  const block=(from,to)=>ui.slice(ui.indexOf(from),ui.indexOf(to,ui.indexOf(from)+from.length));
  const code=block('const lookups=', 'function start(')+block('function sourceName(', 'function select(')+
    block('function apply(', 'function render(')+block('function ledger(', 'function share(');
  const w={title:'Test',sources,draft,selected:0,rows:review(draft,sources),pins:{},done:{},undo:[]};
  const context={w,revisionGroups,inspectDraft:review,lang:'zh',modal:{close(){}},t:z=>z,
    loc:(doc,i)=>doc.pages?'p.'+doc.pages[i-1]:doc.locations?.[i-1]||'L'+i,
    kind:x=>x,select:i=>{w.selected=i},notify:()=>{}};
  return runInNewContext(code+'\n({w,changePassage,apply,undo,compare,ledger,revised,pending,status,citationGroups})',context);
}

test('manual anchor on an unmatched draft remains pending. Export, recover, undo twice',()=>{
  const sources=[{name:'notice.pdf',text:'前言。\n每逢周五，阅览室闭馆时间由20时推迟至21时30分。',pages:[1,4]}];
  const draft='北汀书房延长了开放时间，周五能一直看书到晚上九点半。';
  const ui=workflow(draft,sources), {w}=ui;
  const hit=review.finder(sources).search('周五')[0];
  assert.equal(ui.status(0),'missing');
  ui.changePassage(hit);
  assert.equal(ui.status(0),'manual');
  assert.deepEqual([...ui.pending()],[0]);
  assert.equal(ui.revised(),draft);
  assert.match(ui.ledger(),/notice.pdf · p.4 · 全文字符/);
  assert.match(ui.ledger(),/原先未匹配到原文/);
  ui.apply(hit.text,'extract');
  assert.equal(ui.status(0),'saved');
  assert.equal(ui.revised(),hit.text);
  assert.throws(()=>ui.changePassage(null));
  const snapshot=JSON.parse(JSON.stringify({draft,sources,title:w.title,lang:'zh',selected:0,pins:w.pins,done:w.done}));
  let raw;
  const storage=createRecovery({setItem:(_,v)=>{raw=v},getItem:()=>raw});
  storage.save(snapshot);
  assert.equal(ui.compare(storage.load())[0].evidence[0].text,hit.text);
  assert.throws(()=>ui.compare({...snapshot,pins:{1:w.pins[0]}}));
  ui.undo();assert.equal(ui.status(0),'manual');
  ui.undo();assert.equal(ui.status(0),'missing');
  assert.equal(ui.revised(),draft);
  assert.deepEqual(Object.keys(w.pins),[]);
});

test('restoring the auto match can itself be undone. Both quotes survive export',()=>{
  const sources=[{name:'brief',text:'公司称目前涉及11项核心专利。\n注册簿登载该公司持有专利。',locations:['¶1','¶2']}];
  const ui=workflow('公司拥有11项核心专利。',sources);
  const hit=review.finder(sources).search('注册簿')[0];
  ui.changePassage(hit);
  const text=ui.ledger();
  assert.match(text,/手选原文[\s\S]*¶2[\s\S]*原自动匹配与提示[\s\S]*¶1/);
  assert.match(text,/ownership/);
  ui.changePassage(null);
  assert.equal(ui.status(0),'check');
  ui.undo();assert.equal(ui.w.rows[0].evidence[0].line,2);
  ui.undo();assert.equal(ui.w.rows[0].evidence[0].line,1);
});

test('identical names still identify distinct sources in the log',()=>{
  const docs=[{name:'note.txt',text:'The guild has 25 members.'},{name:'note.txt',text:'The count excludes guests.'}];
  const ui=workflow('The guild has 25 members.',docs);
  ui.changePassage(review.finder(docs).search('guests')[0]);
  assert.match(ui.ledger(),/2 · note.txt[\s\S]+1 · note.txt/);
});

test('present the speaker before the quote, preserve retrieval rank and never bridge missing lines',()=>{
  const ui=workflow('全国公司拥有11项专利。',[{name:'notes',text:'公司称：\n公司涉及11项专利。\n本次调查仅限城市居民。'}]);
  const evidence=ui.w.rows[0].evidence;
  const [g]=ui.citationGroups(evidence);
  assert.equal(g.location,'第 1–3 行');
  assert.deepEqual([...g.hits].map(e=>e.line),[1,2,3]);
  assert.match(ui.ledger(),/L1   公司称：\nnotes · L2   公司涉及11项专利。\nnotes · L3/);
  assert.equal(g.ranked[0].line,2);
  assert.deepEqual(evidence.map(e=>e.line),[2,1,3]);
  assert.equal(ui.citationGroups([evidence[2],evidence[1],evidence[1]])[0].location,'L1 · L3');
  ui.w.sources[0].pages=[2,2,4];
  assert.equal(ui.citationGroups(evidence)[0].location,'p.2 · p.4');
});

test('re-edit and undo preserve exact paragraph breaks, log one current change and separate pending work',()=>{
  const draft='该平台全年新增签约作家三千人。\r\n\r\n其他事宜。  再见。';
  const ui=workflow(draft,[{name:'报告',text:'截至年底，该平台共签约了三千名作家。'}]);
  ui.apply('截至年底，共有三千名作家。','edit');
  ui.w.selected=0;
  ui.apply('截至年底，共有三百名作家。','edit');
  assert.match(ui.revised(),/三百名作家/);
  ui.undo();
  assert.equal(ui.revised(),'截至年底，共有三千名作家。\r\n\r\n其他事宜。  再见。');
  ui.w.selected=1;ui.apply('其他事宜。','edit');
  const log=ui.ledger();
  assert.match(log,/已修改 1 · 已保留 1 · 未处理 1/);
  assert.match(log,/修订对照\n#1  原稿   该平台全年新增签约作家三千人。\n    修订   截至年底，共有三千名作家。/);
  assert.doesNotMatch(log,/三百名作家/);
  ui.undo();ui.undo();
  assert.equal(ui.revised(),draft);
  assert.doesNotMatch(ui.ledger(),/修订对照/);
});
