import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {review} from './engine.mjs';
import {revisionGroups} from './revisions.mjs';

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const fixtures=runInNewContext(read('examples.js')+'\nexamples');
const view=read('revision-panel.js');
function panel(w,lang='zh',preload=null,finder=review.finder){
  const ctx={w,lang,preload,inspectDraft:review,finder,t:(z,e)=>lang==='zh'?z:e,
    render(){},showRevisions(){ctx.opened=true}};
  return runInNewContext(view.slice(0,view.indexOf('function revisionCheck('))+
    '\n({loadRevisionExample,checkEdit})',ctx);
}

test('literal changes, no-op decisions, flags, selected passages and unmatched rows partition the draft',()=>{
  const quiet={text:'t',issues:[],evidence:[{}]};
  const rows=[quiet,quiet,quiet,{...quiet,issues:[{}]},{...quiet,automatic:quiet},{...quiet,evidence:[]},quiet];
  const done={0:{type:'edit',text:'t'},1:{type:'extract',text:'t.'},6:{type:'edit',text:'t. t.'}};
  assert.deepEqual(revisionGroups(rows,done),{changed:[1,6],kept:[0],attention:[3,4,5],quiet:[2],pending:[3,4,5,2]});
});

for(const lang of ['zh','en'])test('pre-edited '+lang+' example is fictional and uses the actual evidence',()=>{
  const {draft,sources}=fixtures[lang][3];
  const w={sample:3,sources,rows:review(draft,sources,lang),done:{}};
  const api=panel(w,lang);
  api.loadRevisionExample();
  const groups=revisionGroups(w.rows,w.done);
  assert.deepEqual(groups.changed,[1,2]);
  assert.deepEqual(groups.kept,[0]);
  assert.deepEqual(groups.pending,[3]);
  assert.equal(w.selected,3);
  assert.equal(w.done[2].text,sources[1].text);
  for(const i of groups.changed){
    const [row]=api.checkEdit(i).slice(0,5);
    assert.equal(row.text,w.done[i].text);
    assert.equal(row.evidence[0].source,i-1);
    assert.equal(row.issues.length,0);
  }
});

test('a demo URL cannot insert decisions into a private session or preload',()=>{
  const {draft,sources}=fixtures.zh[3];
  const rows=review(draft,sources);
  for(const [sample,preload] of [[undefined,null],[3,{sources}],[0,null]]){
    const w={sample,rows,done:{1:{type:'keep',text:rows[1].text}}},snapshot=JSON.stringify(w);
    panel(w,'zh',preload).loadRevisionExample();
    assert.equal(JSON.stringify(w),snapshot);
  }
});

test('checking a mistyped edit catches a new number without losing the original issue or changing the draft',()=>{
  const {draft,sources}=fixtures.zh[3];
  const w={sources,rows:review(draft,sources),done:{3:{type:'edit',text:'调查中，39%的受访读者已经付费阅读。'}}};
  const saved=JSON.stringify(w);
  const [row]=panel(w).checkEdit(3).slice(0,5);
  assert.deepEqual(row.issues.map(x=>x.kind).sort(),['intent','number']);
  assert.deepEqual(w.rows[3].issues.map(x=>x.kind),['intent']);
  assert.equal(JSON.stringify(w),saved);
});

test('a pinned rewrite checks only the requested pages against one source and refuses stale anchors',()=>{
  const text='公司拥有11项专利。'.repeat(12);
  const sources=[{text:'公司拥有11项专利。'},{text:'公司称涉及11项专利。'}];
  const lookup=review.finder(sources),pin=lookup.search('涉及')[0];
  let calls=0;
  const w={sources,pins:{0:pin},done:{0:{text}}};
  const api=panel(w,'zh',null,()=>({select(...args){calls++;return lookup.select(...args)}}));
  const checks=api.checkEdit(0);
  assert.equal(checks.length,12);
  assert.equal(calls,0);
  assert.ok(checks.slice(0,5).every(row=>row.evidence[0].source===1));
  checks.slice(0,5);assert.equal(calls,5);
  assert.ok(checks.slice(5,10).every(row=>row.issues.some(issue=>issue.kind==='ownership')));
  assert.equal(calls,10);
  assert.equal(checks.slice(10,15).length,2);
  w.pins[0]={...pin,end:pin.end+1};
  assert.throws(()=>api.checkEdit(0).slice(0,5));
  w.done[0].text='a'.repeat(12001);
  assert.throws(()=>api.checkEdit(0));
});

test('automatic multi-sentence checks retain prior context through page boundaries',()=>{
  const {draft,sources}=fixtures.zh[0];
  const rows=panel({sources,done:{0:{text:draft}}}).checkEdit(0);
  assert.deepEqual([...rows.slice(0,5),...rows.slice(5,10)],review(draft,sources));
});
