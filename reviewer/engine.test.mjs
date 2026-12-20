import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review} from './engine.mjs';

function inspect(draft, passages, lang='zh'){
  const docs=passages.map((text,i)=>({name:'source-'+i+'.txt',text}));
  const rows=review(draft,docs,lang);
  let pos=0;
  for(const row of rows){
    assert.equal(draft.slice(row.start,row.end),row.text);
    assert.equal(draft.slice(pos,row.start).trim(),'');
    pos=row.end;
    for(const issue of row.issues){
      assert.ok(issue.reason);
      if(issue.term)assert.ok(row.text.includes(issue.term));
    }
    for(const e of row.evidence){
      const line=docs[e.source].text.split(/\r\n?|\n/)[e.line-1];
      assert.ok(line.includes(e.text));
    }
    if(row.suggestion)assert.ok(row.evidence.some(e=>e.text===row.suggestion));
  }
  assert.equal(draft.slice(pos).trim(),'');
  return rows;
}
const kinds=r=>r.issues.map(x=>x.kind).sort();
const check=(source,draft,expected)=>assert.deepEqual(kinds(inspect(draft,[source])[0]),expected.slice().sort());

test('source offsets, punctuation, abbreviations, emoji and blank lines',()=>{
  const src='<title>\r\n\r\n  😀 AI 公司称成本为3.2亿元。 \n In the U.S. in 2024, “read 3.5 books.” Next point!';
  const rows=inspect(src,[src]);
  assert.equal(rows.length,4);
  assert.deepEqual(rows.map(r=>r.evidence[0]?.line),[1,3,4,4]);
  assert.ok(rows.every(row=>!row.issues.length));
});
test('no source or unrelated topic produces no invented excerpt',()=>{
  assert.deepEqual(inspect('海边日出。',[])[0].evidence,[]);
  assert.deepEqual(inspect('海边日出。',['无关的公司材料。'])[0].evidence,[]);
  assert.deepEqual(inspect('',[]),[]);
});
test('population and outcome remain bound to a percentage',()=>{
  const sources=['2025年10月，31%的美国成年人表示过去一年读过电子书。18至29岁的美国成年人中，这一比例为41%。'];
  const draft='31%的美国成年人在过去一年读过电子书。41%的美国成年人在过去一年读过电子书。31%的美国成年人每周都会读电子书。31%的美国成年人最喜欢读电子书。过去一年读过电子书的美国成年人占51%。18至29岁的美国成年人中，有41%的人过去一年读过电子书。';
  const rows=inspect(draft,sources);
  assert.deepEqual(rows.map(kinds),[[],['scope'],['frequency'],['preference'],['number'],[]]);
  assert.equal(rows[1].evidence.length,2);
});
test('new values and a different medium, changed age range',()=>{
  const s='在过去一年，有23%的成年人听过播客。45至55岁的成年人中，该比例为36%。';
  check(s,'36%的成年人在过去一年听过播客。',['scope']);
  check(s,'45至55岁的成年人中，36%在过去一年听过播客。',[]);
  check(s,'23%的成年人每天都会听播客。',['frequency']);
});
test('English frequency and group controls',()=>{
  const s='In 2025, 22% of adults reported reading a magazine in the past year. Among 18-29 year olds, the figure was 46%.';
  const draft='46% of adults read a magazine in the past year. 22% of adults read magazines every week. 22% of adults prefer magazines.';
  const rows=inspect(draft,[s],'en');
  assert.deepEqual(rows.map(kinds),[['scope'],['frequency'],['preference']]);
  assert.match(rows[0].issues[0].reason,/group/);
});
test('distinct sources, conflict, restricted population and opinion',()=>{
  const survey='春林研究院2025年样本为1200人。\n研究发现，受访者中有38%每周阅读电子书。\n本次调查仅限城市居民，不代表全国人口。';
  const press='春林研究院2025年样本为1500人。\n据报道，受访者中有38%每周阅读电子书。\n作者认为，电子书可能成为首选阅读方式。';
  const draft='春林研究院发布了2025年阅读习惯调查。此次调查共访问了1500人。全国有38%的人每周阅读电子书。报道也提到了38%这个数字。两份独立研究得出了相同的结论。电子书已经成为首选阅读方式。';
  for(const refs of [[survey,press],[press,survey]]){
    const rows=inspect(draft,refs);
    assert.deepEqual(rows.map(kinds),[[],['conflict'],['scope'],[],['independence'],['attribution','forecast']]);
    assert.equal(rows[1].suggestion,undefined);
    assert.match(rows[2].issues[0].reason,/仅限城市居民/);
    assert.deepEqual(rows[2].evidence.map(e=>e.line),[2,3]);
    assert.equal(rows[4].evidence.length,2);
  }
  const careful='春林研究院2025年的调查显示，受访城市居民中有38%每周阅读电子书。调查材料列出的样本量为1200人，相关报道写的是1500人，两者相差300人，原因尚不清楚。报道作者认为，电子书可能成为首选阅读方式。';
  assert.deepEqual(inspect(careful,[survey,press]).map(kinds),[[],[],[]]);
});
test('source conflict remains visible even with an exact quote',()=>{
  const own='海港大学2024年样本为800人。';
  const other='海港大学2024年样本为920人。';
  const [row]=inspect(own,[own,other]);
  assert.deepEqual(kinds(row),['conflict']);
  assert.equal(row.evidence.length,2);
});
test('different periods are not automatically conflicts',()=>{
  const own='海港大学2024年样本为800人。';
  const other='海港大学2025年样本为920人。';
  assert.deepEqual(kinds(inspect(own,[own,other])[0]),[]);
});
test('attribution and legal status are separate',()=>{
  const s='公司称目前涉及17项核心专利，其中6项为合作开发。';
  check(s,'公司拥有17项核心专利。',['ownership','attribution']);
  check(s,'公司称拥有17项核心专利。',['ownership']);
  check(s,'公司称目前涉及17项核心专利。',[]);
  check(s,'公司称目前涉及6项核心专利。',['number']);
  check(s,'公司称合作开发了6项核心专利。',[]);
});
test('total vs subset in a different subject',()=>{
  const s='公司现有员工86人，其中研发人员52人。';
  check(s,'公司现有员工52人。',['number']);
  check(s,'公司现有研发人员52人。',[]);
});
test('English ownership, subset and attribution',()=>{
  const s='The company says its work currently involves 14 core patents, including 6 developed jointly.';
  check(s,'The company owns 14 core patents.',['ownership','attribution']);
  check(s,'The company says it is involved in 6 core patents.',['number']);
});
test('conditions in both languages',()=>{
  const s='在安静环境下，转写准确率为96%。';
  check(s,'转写准确率为96%。',['scope']);
  check(s,'安静环境下转写准确率为96%。',[]);
  check('Under quiet conditions, transcription accuracy was 96%.','Transcription accuracy was 96%.',['scope']);
});
test('forecast and unit scaling',()=>{
  const s='管理层将2026年全年营收目标调整为3.2亿元。该目标为内部经营计划，尚未形成已实现收入。';
  check(s,'公司2026年全年营收已达到3.2亿元。',['forecast']);
  check(s,'2026年全年营收目标为32000万元。',[]);
  check('季度增长率为3%。','季度增长率为3个百分点。',['unit']);
  check('The firm reported revenue of USD 4 million.','The firm reported revenue of EUR 4 million.',['unit']);
});
test('dates, causation and negation',()=>{
  check('调查于2023年启动。','调查于2024年启动。',['time']);
  check('研究发现，读书与成绩正相关，不能证明因果关系。','读书导致成绩提高。',['causal']);
  check('研究发现，读书与成绩正相关，不能证明因果关系。','研究发现，读书与成绩呈正相关。',[]);
  check('The intervention was associated with higher reading scores.','The intervention increased reading scores.',['causal']);
  check('产品尚未上市。','产品已上市。',['negation']);
});
test('derived values use exact relative and absolute arithmetic',()=>{
  const s='新用户留存率从20%提高到25%。';
  check(s,'新用户留存率提高了5个百分点。',[]);
  check(s,'新用户留存率相对提高了25%。',[]);
  check(s,'新用户留存率相对提高了5%。',['unit']);
  const sec='Median render time fell from 12 seconds to 9 seconds.';
  check(sec,'Median render time fell by 3 seconds.',[]);
  check(sec,'Median render time fell by 25%.',[]);
  check(sec,'Median render time fell by 3 milliseconds.',['unit']);
});
test('unsupported changes in subject, temporal reference and metric',()=>{
  check('North Corp reported revenue of USD 3 million.','South Corp reported revenue of USD 3 million.',['other']);
  check('2025年净利润为150万元。','2025年营收为150万元。',['other']);
  check('今日气温为18摄氏度。','明日气温为18摄氏度。',['time']);
  check('用户平均阅读时长增长了28%。','用户平均阅读时长未增长。',['negation']);
});
test('a change in environmental conditions is reviewable',()=>{
  check('转写准确率在安静条件下是94%。','在嘈杂环境下转写准确率为94%。',['scope']);
});
test('new institutions, attachment count and paragraph identities',()=>{
  const a='墨岭学院2026年样本为870人。', b='墨岭学院2026年样本为910人。';
  const [r]=inspect('墨岭学院2026年样本为910人。',[a,b,'另一所学校的门牌号为910。']);
  assert.deepEqual(kinds(r),['conflict']);
  assert.deepEqual(r.evidence.map(x=>x.source),[1,0]);
});
test('invalid inputs and whitespace-only passages',()=>{
  assert.throws(()=>review('a',[{text:null}]),TypeError);
  assert.deepEqual(review('  \n \n',[]),[]);
});
