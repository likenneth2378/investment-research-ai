import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const evaluation=fileURLToPath(new URL('evaluate.mjs',import.meta.url));
for (const [split,n] of Object.entries({dev:132,heldout:144,'fresh-public':24,'fresh-synthetic':96,validation:40,challenge:64})){
  test(split+' examples have valid offsets, exact citations and unique IDs',()=>{
    const result=JSON.parse(execFileSync(process.execPath,[evaluation,split,'--json'],{encoding:'utf8',timeout:15000}));
    assert.equal(result.overall.n,n);
    if(['validation','challenge','fresh-public','fresh-synthetic'].includes(split)){
      const pairs=new Map();
      for(const {sources,expected} of result.predictions){
        const key=JSON.stringify(sources);
        if(!pairs.has(key))pairs.set(key,[]);
        pairs.get(key).push(expected);
      }
      for(const pair of pairs.values())assert.deepEqual(pair.sort(),['clean','review']);
    }
  });
}
