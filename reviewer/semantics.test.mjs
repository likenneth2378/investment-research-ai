import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review} from './engine.mjs';

const compare=(text,draft,alt=[])=>review(draft,[{text},...alt.map(text=>({text}))])[0].issues.map(i=>i.kind);
test('a different speaker is not faithful attribution',()=>{
  assert.ok(compare('The mayor said the tour lasted 10 days.','The lead singer said the tour lasted 10 days.').includes('attribution'));
  assert.ok(compare('主办方表示，活动共售出80张票。','赞助商表示，活动共售出80张票。').includes('attribution'));
  assert.deepEqual(compare('主办方表示，活动共售出80张票。','主办方称，活动共售出80张票。'),[]);
});
test('license, lease and ownership are distinct',()=>{
  assert.ok(compare('Noble Museum leases the boat.','Noble Museum owns the boat.').includes('ownership'));
  assert.ok(compare('北站获准使用月光的图案。','北站取得月光的图案版权。').includes('ownership'));
});
test('same number but changed basis',()=>{
  for(const [source,draft,kind] of [
    ['每单中位数为45元。','每单平均为45元。','metric'],
    ['The average time to settle was 18 days.','The median time to settle was 18 days.','metric'],
    ['粮食产量环比增加4%。','粮食产量同比增加4%。','metric'],
    ['The van held 80 litres of water.','The van held 80 gallons of water.','unit'],
    ['活动报名不包括住宿。','活动报名包括住宿。','negation'],
    ['The trials begin on June 7.','The trials begin on June 8.','time'],
    ['The award covers up to 15 seats.','A group of exactly 15 seats is ineligible for the award.','metric']
  ])assert.ok(compare(source,draft).includes(kind),draft);
});
test('two similar documents disagree, or refer to different periods',()=>{
  const src='The hall held 30 talks in 2024.';
  assert.ok(compare(src,src,['The hall held 40 talks in 2024.']).includes('conflict'));
  assert.deepEqual(compare(src,src,['The hall held 40 talks in 2023.']),[]);
});
test('negative paraphrases and equivalent constraints are preserved',()=>{
  assert.deepEqual(compare('The trial account does not support video calls.','Video calls are unavailable in the trial account.'),[]);
  assert.deepEqual(compare('在无风环境下，列车速度可达300公里。','无风时，列车速度可达300公里。'),[]);
});
test('calendar months bind to the event, not just a matched date',()=>{
  const s='The hall is closed from April to June and reopens in July.';
  assert.ok(compare(s,'The hall reopens in April.').includes('time'));
  assert.deepEqual(compare(s,'The hall reopens in July.'),[]);
});
test('a cap must not become a count',()=>{
  assert.ok(compare('每期最多接待50名游客。','每期接待50名游客。').includes('metric'));
  assert.deepEqual(compare('每期最多接待50名游客。','每期接待不超过50名游客。'),[]);
  assert.ok(compare('The team helped about 300 residents.','The team helped exactly 300 residents.').includes('metric'));
});
test('bounds, length units and negated items retain local meaning',()=>{
  assert.ok(compare('单笔按售价的20%补贴，最多300元。','单笔补贴20%，每人都可以领300元。').includes('metric'));
  assert.ok(compare('A train ran for 95 miles.','A train ran for 95 kilometres.').includes('unit'));
  assert.ok(compare('Library passes include all reading rooms. This does not include guest meals.','Library passes include guest meals.').includes('negation'));
});
test('intake and outcomes across adjacent sentences',()=>{
  const s='The shop took in 48 devices on Sunday. Staff fixed 29 of them.';
  assert.ok(compare(s,'The shop repaired 48 devices on Sunday.').includes('number'));
  assert.deepEqual(compare(s,'The shop repaired 29 devices on Sunday.'),[]);
});
test('a subgroup cannot stand in for the entire population',()=>{
  assert.ok(compare('28% of adults worldwide use public transit.','28% of the global population use public transit.').includes('scope'));
});
test('a result must not borrow its conditions from the next sentence',()=>{
  const source='The fan lasts 11 hours in quiet mode. In boost mode it lasts five hours.';
  assert.ok(compare(source,'The fan lasts 11 hours in boost mode.').includes('scope'));
  assert.deepEqual(compare(source,'In quiet mode the fan lasts 11 hours.'),[]);
});

test('distinguish choice, action and time basis with traceable terms',()=>{
  for(const [source,draft,kind] of [
    ['读者可自主选择使用阅读助手。','读者必须使用阅读助手。','obligation'],
    ['Canopy writers may choose to activate the new editor.','Canopy writers are required to activate the new editor.','obligation'],
    ['问卷中有35%的读者愿意订阅杂志。','问卷中有35%的读者已订阅杂志。','intent'],
    ['22% of users said they would try the new app.','22% of users already tried the new app.','intent'],
    ['到期末平台签约作家总数为800人。','本年平台新增签约作家800人。','stock'],
    ['The library had 400 members as of December.','The library added 400 members this year.','stock']
  ]){
    const result=review(draft,[{text:source}])[0];
    const issue=result.issues.find(x=>x.kind===kind);
    assert.ok(issue,draft+' '+JSON.stringify(result));
    assert.ok(draft.includes(issue.term)&&source.includes(issue.sourceTerm));
  }
});

test('equivalent, negative and conditional statements do not add a contrast',()=>{
  for(const [source,draft] of [
    ['作者可自行决定是否开启智能校对。','作者不必开启智能校对。'],
    ['作者可以自由选择是否参与。','作者并非必须参与。'],
    ['作者可自行开启助手，启用后必须接受提示。','启用助手后，作者必须接受提示。'],
    ['作者可自主决定是否开启辅助审稿。','作者可以自行选择是否开启辅助审稿。'],
    ['读者中有38%愿意购买纸书。','读者中有38%愿意尝试购买纸书。'],
    ['读者中有38%愿意购买纸书。','读者中有38%尚未购买纸书。'],
    ['截至年底，平台年内累计新增作家800人。','平台全年新增作家800人。'],
    ['截至年底，平台共签约300人。','平台年底签约总数为300人。'],
    ['年末电子阅读占比提升3个百分点。','电子阅读占比增加3个百分点。'],
    ['Writers can choose to submit.','Writers are not required to submit.'],
    ['Members are willing to pay.','Members would consider paying.'],
    ['The club added 80 new members by the end of May.','The club added 80 new members.']
  ]){
    assert.deepEqual(compare(source,draft).filter(k=>['stock','intent','obligation'].includes(k)),[],draft);
  }
});

test('a superseding notice can change a date even though the old notice still matches',()=>{
  const sources=[{text:'Registration for the city forum closes on May 12.'},
    {text:'Registration for the city forum closes on May 17. This replaces the previous date and supersedes the original notice.'}];
  const [row]=review('The revised date for registration for the city forum is May 12.',sources,'en');
  assert.equal(row.evidence[0].source,1);
  assert.ok(row.issues.some(x=>x.kind==='time'));
});
