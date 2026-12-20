import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {review} from './engine.mjs';

const script=readFileSync(new URL('examples.js',import.meta.url),'utf8');
const examples=JSON.parse(runInNewContext(script+'\nJSON.stringify(examples)'));
const expected=[
  [[],['scope'],['frequency'],[],[],['attribution','forecast']],
  [[],['scope'],[],['forecast']],
  [[],['attribution','ownership'],[]],
  [[],['stock'],['obligation'],['intent']],
];
for(const [lang,items] of Object.entries(examples)){
  for(const [index,article] of items.entries()){
    test(lang+' / '+article.name+' · complete draft and pasted text agree',()=>{
      const {draft,sources}=article;
      const result=review(draft,sources,lang);
      const plain=sources.map(({text},i)=>({text,name:'untitled-'+i}));
      assert.deepEqual(result,review(draft,plain,lang));
      assert.deepEqual(result.map(r=>r.issues.map(i=>i.kind).sort()),expected[index]);
      assert.ok(result.every(r=>r.evidence.length));
      for(const {text,start,end,evidence} of result){
        assert.equal(draft.slice(start,end),text);
        for(const hit of evidence)assert.ok(sources[hit.source].text.split('\n')[hit.line-1].includes(hit.text));
      }
      if(index===3&&lang==='zh')assert.equal(result[1].issues[0].sourceTerm,'截至年底');
      if(index===0){
        assert.deepEqual(result[1].evidence.map(e=>[e.source,e.line]),[[0,2],[0,3]]);
        assert.equal(result[5].evidence[0].source,1);
        assert.equal(result[2].evidence[0].line,4);
      }
    });
  }
}

test('decisions follow the displayed queue, then wrap. Undo returns to the decision',()=>{
  const ui=readFileSync(new URL('ui.js',import.meta.url),'utf8');
  const rows=review(examples.zh[3].draft,examples.zh[3].sources,'zh');
  const w={rows,selected:2,done:{},undo:[],all:false};
  const context={w,select:i=>{w.selected=i},notify:()=>{},t:x=>x};
  const logic=ui.slice(ui.indexOf('function status('),ui.indexOf('function currentText('))+
    ui.slice(ui.indexOf('function apply('),ui.indexOf('\n}',ui.indexOf('function undo('))+2);
  const {apply,undo}=runInNewContext(logic+'\n({apply,undo})',context);
  apply(rows[2].evidence[0].text,'extract');
  assert.equal(w.selected,3);
  undo(); assert.equal(w.selected,2);
  apply(rows[2].text,'keep');
  apply(rows[3].text,'keep');
  assert.equal(w.selected,1);
  apply(rows[1].text,'keep');
  assert.equal(w.selected,1);
});
