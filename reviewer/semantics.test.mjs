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
