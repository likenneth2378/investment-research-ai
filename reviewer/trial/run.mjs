// Run the same candidate sentences and complete documents against any checkout.
// Expected labels and target line numbers are never passed to review().
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const {review}=await import(process.argv[2]?pathToFileURL(resolve(process.argv[2])):'../engine.mjs');
const groups = [
  ...JSON.parse(read('content.json')).map(r=>({...r,split:'creator'})),
  ...JSON.parse(read('cases.json')).map(r=>({...r,split:'report',source:read('source.txt')}))
];
const output=[];
const seen=new Set();
for(const {id,lang,line,source,drafts,split} of groups){
  assert.ok(id&&!seen.has(id)&&['zh','en'].includes(lang));
  seen.add(id);
  const lines=source.split(/\r\n?|\n/);
  assert.ok(Number.isInteger(line)&&lines[line-1]?.trim());
  assert.deepEqual(drafts.map(d=>d.expected).sort(),['clean','review']);
  for(const {text,expected} of drafts){
    const results=review(text,[{text:source,name:'source.txt'}],lang);
    assert.equal(results.length,1,'Single sentence required for '+id);
    const [{issues,evidence,start,end}]=results;
    assert.equal(text.slice(start,end),text);
    for(const hit of evidence){
      assert.ok(hit.source===0&&hit.text.trim()&&lines[hit.line-1].includes(hit.text));
    }
    output.push({id,split,lang,draft:text,expected,target:line,
      first:evidence[0]?.line??null,found:evidence.some(hit=>hit.line===line),
      passage:evidence[0]?.text??null,issues:issues.map(i=>i.kind)});
  }
}
console.log(JSON.stringify(output));
