import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {diffText} from './diff.mjs';

const join = runs => runs.map(r=>r.text).join('');
const changed = runs => runs.filter(r=>r.changed).map(r=>r.text);

function check(before, after, fn=diffText) {
  const result=fn(before,after);
  const common=[];
  for(const [text,runs] of [[before,result.before],[after,result.after]]) {
    assert.equal(join(runs),text);
    let previous;
    for(const run of runs){
      assert.ok(run.text.length);
      assert.equal(typeof run.changed,'boolean');
      assert.notEqual(run.changed,previous);
      previous=run.changed;
    }
    common.push(join(runs.filter(r=>!r.changed)));
  }
  assert.equal(common[0],common[1]);
  return result;
}

test('preserves attribution, repeated words and disjoint edits',()=>{
  const patents=check('公司拥有11项核心专利。','公司称目前涉及11项核心专利。');
  assert.deepEqual(changed(patents.before),['拥有']);
  assert.deepEqual(changed(patents.after),['称目前涉及']);
  const zh=check('公司已在2025年上线。','公司预计在2026年上线。');
  assert.deepEqual(changed(zh.before),['已','2025']);
  assert.deepEqual(changed(zh.after),['预计','2026']);
  const repeated=check('We will will pay.','We will pay.');
  assert.deepEqual(changed(repeated.before),['will ']);
  assert.deepEqual(changed(repeated.after),[]);
  const en=check('The 38.1% share will grow.','The 38.0% share may grow.');
  assert.deepEqual(changed(en.before),['38.1','will']);
  assert.deepEqual(changed(en.after),['38.0','may']);
});

test('highlights complete words and values but preserves unchanged units',()=>{
  const value=check('Our authors paid $1,742.30.','Our author paid $1,742.39.');
  assert.deepEqual(changed(value.before),['authors','1,742.30']);
  assert.deepEqual(changed(value.after),['author','1,742.39']);
  const unit=check('增长了12%。','增长了12个百分点。');
  assert.deepEqual(changed(unit.before),['%']);
  assert.deepEqual(changed(unit.after),['个百分点']);
  assert.deepEqual(changed(check('比例是３．２％。','比例是３．４％。').after),['３．４']);
});

test('graphemes, not code units, delimit replacements',()=>{
  for(const [a,b] of [['👩🏽‍💻','👩🏻‍💻'],['🇫🇮','🇫🇷'],['e\u0301','e\u0300'],['1️⃣','2️⃣'],['🧑‍🎨','🧑‍🚀']]){
    const result=check('「'+a+'」','「'+b+'」');
    assert.deepEqual(changed(result.before),[a]);
    assert.deepEqual(changed(result.after),[b]);
  }
});

test('handles punctuation, plain markup, whitespace, insertion, deletion and empty inputs',()=>{
  const literal='<script> & " \n \r\n\t';
  assert.deepEqual(check('',''),{before:[],after:[]});
  assert.deepEqual(check(literal,literal).after,[{text:literal,changed:false}]);
  assert.deepEqual(changed(check('',literal).after),[literal]);
  assert.deepEqual(changed(check(literal,'').before),[literal]);
  assert.deepEqual(changed(check('通过审核。','通过审核？').after),['？']);
  assert.deepEqual(changed(check('A\r\nB','A\nB').before),['\r\n']);
  assert.deepEqual(changed(check('今年\t盈利。','今年\t可能盈利。').after),['可能']);
  assert.deepEqual(changed(check('1  2','1 2').before),[' ']);
});

test('large edits use bounded comparisons and keep intact text',()=>{
  const a='甲'.repeat(5000), b='乙'.repeat(5000);
  const large=check('首'+a+'尾','首'+b+'尾');
  assert.deepEqual(changed(large.before),[a]);
  assert.deepEqual(changed(large.after),[b]);
  const small=check(a+'1'+b,a+'2'+b);
  assert.deepEqual(changed(small.after),['2']);
  const huge=check(a.repeat(12),b.repeat(12));
  assert.equal(huge.before.length,1);
  assert.equal(huge.after.length,1);
});

test('older engines can compare simple text without splitting complex graphemes',()=>{
  const src=readFileSync(new URL('diff.mjs',import.meta.url),'utf8');
  const fn=runInNewContext(src.replace(/^export /m,'')+'\ndiffText',{Intl:{}});
  const basic=check('一二三','一四三',fn);
  assert.equal(join(basic.before.filter(r=>r.changed)),'二');
  const emoji=check('Go 🚴🏽','Go 🚴🏻',fn);
  assert.equal(emoji.before.length,1);
  assert.equal(emoji.after.length,1);
});

test('coalescing preserves common spans on short ambiguous sequences',()=>{
  let seed=37;
  const next=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const alphabet=['书','稿',' ','\n','？','10','30%','is','it','㐀','💡','e\u0301'];
  const sample=()=>Array.from({length:next()%32},()=>alphabet[next()%alphabet.length]).join('');
  for(let i=0;i<500;i++) check(sample(),sample());
});
