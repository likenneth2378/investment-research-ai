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
      if(index===0){
        assert.deepEqual(result[1].evidence.map(e=>[e.source,e.line]),[[0,2],[0,3]]);
        assert.equal(result[5].evidence[0].source,1);
        assert.equal(result[2].evidence[0].line,4);
      }
    });
  }
}
